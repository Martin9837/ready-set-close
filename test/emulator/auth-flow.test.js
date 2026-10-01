/**
 * End-to-end check of the RSC auth + data flow against the emulator suite.
 *
 * Exercises the same Firestore reads the app's repositories perform, under real
 * user credentials and the real security rules — so a rule that blocks a
 * legitimate screen shows up here rather than in the app.
 */
const { initializeApp } = require('firebase/app');
const {
  getAuth, connectAuthEmulator,
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut,
} = require('firebase/auth');
const {
  getFirestore, connectFirestoreEmulator,
  collection, doc, getDoc, getDocs, query, where, setDoc, updateDoc,
} = require('firebase/firestore');

const path = require('path');

// Defaults to the project id the app is configured with, so one emulator run +
// one seed serves both the app and this suite. Overriding it without re-seeding
// that namespace is what produces confusing "returns 0 vendors" failures.
const PROJECT_ID = process.env.GCLOUD_PROJECT || 'homehub-49c95';

const app  = initializeApp({ projectId: PROJECT_ID, apiKey: 'fake-api-key' });
const auth = getAuth(app);
const db   = getFirestore(app);
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
connectFirestoreEmulator(db, '127.0.0.1', 8080);

// Admin SDK, standing in for the Cloud Functions that provision buyer profiles.
// It bypasses the rules, which is exactly the privilege the functions have.
process.env.FIRESTORE_EMULATOR_HOST = process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080';
const admin = require(path.join(__dirname, '..', '..', 'functions', 'node_modules', 'firebase-admin'));
admin.initializeApp({ projectId: PROJECT_ID });
const adminDb = admin.firestore();

const REALTOR_UID = 'seed-realtor-sarah';

let passed = 0, failed = 0;
async function check(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch (e) { console.log(`  ✗ ${name}\n      ${String(e.message).split('\n')[0]}`); failed++; }
}
function expect(cond, msg) { if (!cond) throw new Error(msg); }

(async () => {
  // Unique per run so re-runs don't collide on email addresses.
  const stamp = Number(process.hrtime.bigint() % 100000n);
  const proEmail   = `insp${stamp}@example.com`;
  const buyerEmail = `buyer${stamp}@example.com`;

  console.log('\nProfessional signup (what SignUpScreen does):');

  let proUid;
  await check('can create a realtor account', async () => {
    const cred = await createUserWithEmailAndPassword(auth, proEmail, 'secret123');
    proUid = cred.user.uid;
    // Mirrors AuthContext.signUpPro. Note there is no `realtorId`: role ids
    // authorise lead reads, so the client is no longer allowed to choose one —
    // the Firestore create allow-list rejects it and `approveUser` mints it.
    await setDoc(doc(db, 'users', proUid), {
      uid: proUid, email: proEmail, role: 'realtor', name: 'Test Realtor',
      approved: false, createdAt: new Date(),
    });
  });

  await check('new pro is NOT approved (gates on ApprovalPending)', async () => {
    const snap = await getDoc(doc(db, 'users', proUid));
    expect(snap.exists(), 'profile missing');
    expect(snap.data().approved === false, 'should not be pre-approved');
  });

  await check('pro cannot self-approve', async () => {
    let denied = false;
    try { await updateDoc(doc(db, 'users', proUid), { approved: true }); }
    catch { denied = true; }
    expect(denied, 'self-approval was allowed');
  });

  await check('pro CAN read the vendor catalogue', async () => {
    const snap = await getDocs(query(collection(db, 'vendors'), where('approved', '==', true)));
    expect(snap.size === 12, `expected 12 vendors, got ${snap.size}`);
  });

  console.log('\nBuyer reads (what the repositories do):');

  await signOut(auth);
  let buyerUid;

  await check('a client CANNOT create its own buyer profile', async () => {
    const cred = await createUserWithEmailAndPassword(auth, buyerEmail, 'secret123');
    buyerUid = cred.user.uid;

    // This is the important negative: if a device could write its own buyer doc
    // it could set `invitedByUid` to any realtor and inherit their whole vendor
    // network. The rules restrict client creates to the professional roles, so
    // buyer profiles must come from the redeemInvite function.
    let denied = false;
    try {
      await setDoc(doc(db, 'users', buyerUid), {
        uid: buyerUid, email: buyerEmail, role: 'buyer', name: 'Test Buyer',
        approved: true, invitedByUid: REALTOR_UID, createdAt: new Date(),
      });
    } catch { denied = true; }
    expect(denied, 'client was able to forge its own buyer profile');
  });

  await check('server (Admin SDK) provisions the buyer, as redeemInvite does', async () => {
    await adminDb.collection('users').doc(buyerUid).set({
      uid: buyerUid, email: buyerEmail, role: 'buyer', name: 'Test Buyer',
      approved: true, onboarded: false,
      invitedByUid: REALTOR_UID, invitedByRole: 'realtor', createdAt: new Date(),
    });
    const snap = await getDoc(doc(db, 'users', buyerUid));
    expect(snap.exists(), 'buyer profile not readable by its owner');
    expect(snap.data().role === 'buyer', 'role not set');
  });

  await check('fetchServices("premium") returns 6', async () => {
    const snap = await getDocs(query(
      collection(db, 'vendors'),
      where('approved', '==', true), where('tier', '==', 'premium'),
    ));
    expect(snap.size === 6, `got ${snap.size}`);
  });

  await check('fetchServices("local") returns 6', async () => {
    const snap = await getDocs(query(
      collection(db, 'vendors'),
      where('approved', '==', true), where('tier', '==', 'local'),
    ));
    expect(snap.size === 6, `got ${snap.size}`);
  });

  await check('fetchServiceById("security") resolves the vendor', async () => {
    const snap = await getDoc(doc(db, 'vendors', 'security'));
    expect(snap.exists(), 'missing');
    expect(snap.data().vendor === 'SecureHome Systems', 'wrong vendor');
    expect(snap.data().discount === 50, 'discount should be 50');
  });

  await check('fetchRealtor resolves the referring realtor', async () => {
    const snap = await getDoc(doc(db, 'publicProfiles', REALTOR_UID));
    expect(snap.exists(), 'realtor public profile not readable by buyer');
    expect(snap.data().name === 'Sarah Johnson', 'wrong realtor');
    expect(snap.data().brokerage === 'Keller Williams Realty', 'missing brokerage');
    expect(snap.data().phone === '(720) 555-0182', 'missing phone');
  });

  await check('public profile leaks no email or billing fields', async () => {
    const snap = await getDoc(doc(db, 'publicProfiles', REALTOR_UID));
    const keys = Object.keys(snap.data());
    const leaked = keys.filter((k) =>
      ['email', 'stripeCustomerId', 'subscriptionId', 'subscriptionPlan', 'profile'].includes(k));
    expect(leaked.length === 0, `projection exposes ${leaked.join(', ')}`);
  });

  await check('buyer still cannot read the realtor\'s private user doc', async () => {
    let denied = false;
    try { await getDoc(doc(db, 'users', REALTOR_UID)); }
    catch { denied = true; }
    expect(denied, 'private realtor doc was readable');
  });

  await check('fetchTips returns the realtor\'s 5 tips', async () => {
    const snap = await getDocs(query(
      collection(db, 'tips'), where('authorUid', '==', REALTOR_UID),
    ));
    expect(snap.size === 5, `got ${snap.size}`);
  });

  await check('buyer can save their own profile (ProfileSetup)', async () => {
    await updateDoc(doc(db, 'users', buyerUid), {
      profile: {
        firstName: 'Test', lastName: 'Buyer', email: buyerEmail,
        phone: '(555) 000-1111', address: '1 Test St, Denver',
        walkThrough: 'September 2, 2026', closingDate: 'October 15, 2026',
      },
      onboarded: true,
    });
    const snap = await getDoc(doc(db, 'users', buyerUid));
    expect(snap.data().onboarded === true, 'onboarded not set');
    expect(snap.data().profile.address === '1 Test St, Denver', 'address not saved');
  });

  await check('buyer cannot read the invites collection', async () => {
    let denied = false;
    try { await getDoc(doc(db, 'invites', 'RSC-DEMO1')); }
    catch { denied = true; }
    expect(denied, 'invite codes were readable — allows attaching to any realtor');
  });

  await check('buyer cannot read another user\'s profile', async () => {
    let denied = false;
    try { await getDoc(doc(db, 'users', proUid)); }
    catch { denied = true; }
    expect(denied, 'buyer could read a pro\'s full profile');
  });

  // ─── Dashboards ───────────────────────────────────────────────────────────
  // The stat tiles are derived, not stored, so these assert the arithmetic the
  // seeded data should produce. A wrong number here is a wrong number on screen.
  console.log('\nDashboard stats derive correctly from seeded data:');

  const REALTOR_SEED   = 'seed-realtor-sarah';
  // Was `seed-inspector-mike`. Both referrers are realtors since the inspector
  // role was retired on 2026-10-01; the seed split is now which realtor, not
  // which role.
  const REALTOR2_SEED  = 'seed-realtor-mike';
  const VENDOR_LISTING = 'security';

  // Counted over seeded documents only. Earlier steps in this suite redeem a real
  // invite from the same realtor, so an unfiltered count grows every run.
  const seededOnly = (snap) => snap.docs.filter((d) => d.id.startsWith('seed-'));

  await check('realtor has 3 seeded referred buyers', async () => {
    const snap = await adminDb.collection('users')
      .where('invitedByUid', '==', REALTOR_SEED).get();
    const n = seededOnly(snap).length;
    expect(n === 3, `got ${n}`);
  });

  await check('the second realtor has 2 referred buyers and 3 peers', async () => {
    const buyers = await adminDb.collection('users')
      .where('invitedByUid', '==', REALTOR2_SEED).get();
    // `referredByUid` no longer authorises any read — the rules branch went
    // with the colleague-referral mechanic. These rows survive as deny
    // fixtures, so the count still has to hold.
    const peers = await adminDb.collection('users')
      .where('referredByUid', '==', REALTOR2_SEED).get();
    expect(seededOnly(buyers).length === 2, `buyers: ${seededOnly(buyers).length}`);
    expect(seededOnly(peers).length === 3, `peers: ${seededOnly(peers).length}`);
  });

  await check('vendor conversion rate is 50% (1 won of 2 decided)', async () => {
    const snap = await adminDb.collection('leads')
      .where('vendorId', '==', VENDOR_LISTING).get();
    const rows    = snap.docs.map((d) => d.data());
    const won     = rows.filter((l) => l.status === 'closed_won').length;
    const lost    = rows.filter((l) => l.status === 'closed_lost').length;
    expect(won === 1 && lost === 1, `won ${won}, lost ${lost}`);
    expect(Math.round((won / (won + lost)) * 100) === 50, 'rate should be 50%');
  });

  await check('vendor lead fees count only leads won (1 x $30)', async () => {
    const snap = await adminDb.collection('leads')
      .where('vendorId', '==', VENDOR_LISTING).get();
    const cents = snap.docs.map((d) => d.data())
      .filter((l) => l.status === 'closed_won')
      .reduce((sum, l) => sum + (l.leadFee ?? 0), 0);
    expect(cents === 3000, `got ${cents} cents`);
  });

  await check('a buyer inside 14 days of closing counts as Closing', async () => {
    const snap = await adminDb.collection('users')
      .where('invitedByUid', '==', REALTOR_SEED).get();
    // `seededOnly`, like its neighbours. Without it this counts any buyer any
    // other suite attributed to the seeded realtor — security-hardening mints
    // invites as that realtor and redeems them, and those accounts persist —
    // so it passed alone and failed in sequence.
    const soon = seededOnly(snap).map((d) => d.data()).filter((b) => {
      const ms = Date.parse(b.profile?.closingDate ?? '');
      if (Number.isNaN(ms)) return false;
      const days = Math.ceil((ms - Date.now()) / 86_400_000);
      return days >= 0 && days <= 14;
    });
    expect(soon.length === 1, `expected 1 closing soon, got ${soon.length}`);
  });

  await check('every buyer has a matching redeemed invite', async () => {
    const buyers = await adminDb.collection('users')
      .where('role', '==', 'buyer').get();
    const seeded = buyers.docs.filter((d) => d.id.startsWith('seed-buyer-'));
    const invites = await adminDb.collection('invites').get();
    const redeemed = new Set(
      invites.docs.map((d) => d.data().redeemedByUid).filter(Boolean),
    );
    const missing = seeded.filter((d) => !redeemed.has(d.id)).map((d) => d.id);
    expect(missing.length === 0, `no invite for: ${missing.join(', ')}`);
  });

  console.log('\nSigned out:');
  await signOut(auth);

  await check('signed-out user cannot read vendors', async () => {
    let denied = false;
    try { await getDocs(collection(db, 'vendors')); }
    catch { denied = true; }
    expect(denied, 'catalogue was public');
  });

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
})().catch((e) => { console.error('harness error:', e); process.exit(2); });
