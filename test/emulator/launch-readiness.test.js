/**
 * End-to-end launch readiness, against the emulator suite.
 *
 * This walks the real production path now that `DEMO_MODE` is gone: a fresh
 * project with zero users, an admin bootstrapped from nothing, a professional
 * signing up and being approved, a buyer redeeming an invite, and the vendor
 * catalogue becoming visible. If this file passes, the app works without any
 * fixture data.
 *
 * Deliberately covers the two deadlocks that would block a real launch:
 *   - no admin can exist, so nobody can approve anyone (claimFirstAdmin)
 *   - the bootstrap must not be replayable to mint a second admin
 */

const assert = require('assert');
const { initializeApp, deleteApp } = require('firebase/app');
const {
  getAuth, connectAuthEmulator, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut,
} = require('firebase/auth');
const {
  getFirestore, connectFirestoreEmulator, doc, setDoc, getDoc, updateDoc,
  collection, query, where, getDocs, deleteDoc,
} = require('firebase/firestore');
const { getFunctions, connectFunctionsEmulator, httpsCallable } = require('firebase/functions');

const PROJECT = 'homehub-49c95';
const BOOTSTRAP_TOKEN = 'test-bootstrap-token-0123456789abcdef';

const app = initializeApp({ projectId: PROJECT, apiKey: 'fake-api-key' }, `launch-${Date.now()}`);
const auth = getAuth(app);
const db   = getFirestore(app);
const fns  = getFunctions(app);
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
connectFirestoreEmulator(db, '127.0.0.1', 8080);
connectFunctionsEmulator(fns, '127.0.0.1', 5001);

let pass = 0, fail = 0;
const results = [];
async function t(label, fn) {
  try {
    await fn();
    pass++; results.push(`  ✓ ${label}`);
  } catch (e) {
    fail++; results.push(`  ✗ ${label}\n      ${e.message}`);
  }
}
const section = (s) => results.push(`\n${s}`);

/**
 * Reset Firestore and Auth between runs.
 *
 * Uses the emulators' own admin endpoints rather than the client SDK: the
 * security rules (correctly) forbid a client from listing `users`, so a
 * client-side sweep cannot clear state.
 */
async function wipe() {
  await fetch(
    `http://127.0.0.1:8080/emulator/v1/projects/${PROJECT}/databases/(default)/documents`,
    { method: 'DELETE' },
  );
  await fetch(
    `http://127.0.0.1:9099/emulator/v1/projects/${PROJECT}/accounts`,
    { method: 'DELETE', headers: { Authorization: 'Bearer owner' } },
  );
}

const uniq = () => Math.random().toString(36).slice(2, 8);

/**
 * Read one field off a user document with rules bypassed.
 *
 * Needed because a buyer cannot read their realtor's `users` document — that is
 * the point of the rules — but a test asserting attribution has to see both
 * sides without signing out and disturbing the session the surrounding tests
 * depend on.
 */
async function ownerReadUserField(uid, field) {
  const res = await fetch(
    `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/users/${uid}`,
    { headers: { Authorization: 'Bearer owner' } },
  );
  const doc = await res.json();
  return doc?.fields?.[field]?.stringValue;
}

/** How many admins exist, read with rules bypassed. */
async function countAdmins() {
  const res = await fetch(
    `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents:runQuery`,
    {
      method: 'POST',
      headers: { Authorization: 'Bearer owner', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        structuredQuery: {
          from: [{ collectionId: 'users' }],
          where: {
            fieldFilter: {
              field: { fieldPath: 'role' },
              op: 'EQUAL',
              value: { stringValue: 'admin' },
            },
          },
        },
      }),
    },
  );
  const rows = await res.json();
  return (Array.isArray(rows) ? rows : []).filter((r) => r.document).length;
}

async function main() {
  await wipe();

  // ── The deadlock this whole bootstrap exists to break ────────────────────
  section('Fresh project: nobody can approve anyone yet');

  const proEmail = `vendor-${uniq()}@example.com`;
  let proUid;

  await t('a vendor can sign up (approved: false, per the rules)', async () => {
    const cred = await createUserWithEmailAndPassword(auth, proEmail, 'Passw0rd!23');
    proUid = cred.user.uid;
    await setDoc(doc(db, 'users', proUid), {
      // Exactly the field set `signUpPro` writes: no vendorId — that is minted
      // server-side by approveUser, because a self-chosen id authorises lead reads.
      uid: proUid, email: proEmail, role: 'vendor', name: 'Acme Security',
      phone: '(720) 555-0111', approved: false, createdAt: new Date().toISOString(),
      serviceId: 'security', metro: 'Denver Metro', requestedTier: 'tier1',
    });
    const snap = await getDoc(doc(db, 'users', proUid));
    assert.strictEqual(snap.data().approved, false, 'should not be self-approved');
  });

  await t('a vendor CANNOT self-approve', async () => {
    await assert.rejects(
      () => updateDoc(doc(db, 'users', proUid), { approved: true }),
      /permission|PERMISSION/i,
    );
  });

  await t('a vendor CANNOT make itself admin', async () => {
    await assert.rejects(
      () => updateDoc(doc(db, 'users', proUid), { role: 'admin' }),
      /permission|PERMISSION/i,
    );
  });

  await t('there is no admin in the system', async () => {
    // Read this through the emulator's admin REST API, not the client SDK: a
    // vendor is signed in here and the rules rightly refuse to let a vendor
    // list `users`, so a client query would fail for the wrong reason.
    assert.strictEqual(await countAdmins(), 0);
  });

  // ── Bootstrap the first admin ────────────────────────────────────────────
  section('Bootstrapping the first admin');

  const adminEmail = `admin-${uniq()}@example.com`;
  let adminUid;

  await t('claimFirstAdmin rejects a wrong token', async () => {
    await signOut(auth);
    const cred = await createUserWithEmailAndPassword(auth, adminEmail, 'Passw0rd!23');
    adminUid = cred.user.uid;
    await setDoc(doc(db, 'users', adminUid), {
      // Any role the signup allow-list currently permits. It must be a
      // permitted one: firestore.rules rejects the create on `role` before
      // anything else is evaluated, and claimFirstAdmin then reads this very
      // document — so an unpermitted role fails the whole bootstrap section
      // with an error that looks nothing like its cause.
      uid: adminUid, email: adminEmail, role: 'realtor', name: 'Ops Owner',
      approved: false, createdAt: new Date().toISOString(),
    });
    await assert.rejects(
      () => httpsCallable(fns, 'claimFirstAdmin')({ token: 'nope-wrong-token-value-here' }),
      /Invalid token|permission/i,
    );
  });

  await t('claimFirstAdmin promotes the caller with the right token', async () => {
    const { data } = await httpsCallable(fns, 'claimFirstAdmin')({ token: BOOTSTRAP_TOKEN });
    assert.strictEqual(data.ok, true);
    const snap = await getDoc(doc(db, 'users', adminUid));
    assert.strictEqual(snap.data().role, 'admin');
    assert.strictEqual(snap.data().approved, true);
  });

  await t('the promotion is audited', async () => {
    const snap = await getDocs(query(collection(db, 'auditLog'),
      where('action', '==', 'admin.bootstrap')));
    assert.strictEqual(snap.size, 1, `expected 1 audit entry, got ${snap.size}`);
  });

  await t('claimFirstAdmin CANNOT be replayed to mint a second admin', async () => {
    await signOut(auth);
    const second = `admin2-${uniq()}@example.com`;
    const cred = await createUserWithEmailAndPassword(auth, second, 'Passw0rd!23');
    await setDoc(doc(db, 'users', cred.user.uid), {
      uid: cred.user.uid, email: second, role: 'realtor', name: 'Impostor',
      approved: false, createdAt: new Date().toISOString(),
    });
    await assert.rejects(
      () => httpsCallable(fns, 'claimFirstAdmin')({ token: BOOTSTRAP_TOKEN }),
      /already/i,
    );
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    assert.notStrictEqual(snap.data().role, 'admin');
  });

  // ── The admin can now clear the queue ────────────────────────────────────
  section('Admin approves the waiting professional');

  await t('admin sees the vendor in the pending queue', async () => {
    await signOut(auth);
    await signInWithEmailAndPassword(auth, adminEmail, 'Passw0rd!23');
    const snap = await getDocs(collection(db, 'users'));
    const pending = snap.docs.map((d) => d.data())
      .filter((u) => ['inspector', 'realtor', 'vendor'].includes(u.role) && u.approved !== true);
    assert.ok(pending.length >= 1, `expected a pending application, got ${pending.length}`);
  });

  await t('approveUser approves the vendor and claims its territory', async () => {
    const { data } = await httpsCallable(fns, 'approveUser')({
      uid: proUid, serviceId: 'security', metro: 'Denver Metro', tier: 'tier1',
    });
    assert.ok(data.ok !== false, 'approveUser should succeed');
    const snap = await getDoc(doc(db, 'users', proUid));
    assert.strictEqual(snap.data().approved, true, 'vendor should be approved');
  });

  await t('the exclusive territory is now held', async () => {
    const snap = await getDocs(collection(db, 'territories'));
    assert.ok(snap.size >= 1, `expected a territory holding, got ${snap.size}`);
  });

  await t('a second vendor CANNOT take the same service+metro', async () => {
    await signOut(auth);
    const rivalEmail = `rival-${uniq()}@example.com`;
    const cred = await createUserWithEmailAndPassword(auth, rivalEmail, 'Passw0rd!23');
    await setDoc(doc(db, 'users', cred.user.uid), {
      uid: cred.user.uid, email: rivalEmail, role: 'vendor', name: 'Rival Security',
      approved: false, createdAt: new Date().toISOString(),
      serviceId: 'security', metro: 'Denver Metro', requestedTier: 'tier1',
    });
    await signOut(auth);
    await signInWithEmailAndPassword(auth, adminEmail, 'Passw0rd!23');
    await assert.rejects(
      () => httpsCallable(fns, 'approveUser')({
        uid: cred.user.uid, serviceId: 'security', metro: 'Denver Metro', tier: 'tier1',
      }),
      /taken|exclusive|already|held/i,
    );
  });

  // ── Sign-in works for a real account ────────────────────────────────────
  section('Sign-in and session');

  await t('the approved vendor can sign in and read its own record', async () => {
    await signOut(auth);
    await signInWithEmailAndPassword(auth, proEmail, 'Passw0rd!23');
    const snap = await getDoc(doc(db, 'users', proUid));
    assert.ok(snap.exists(), 'own user doc should be readable');
    assert.strictEqual(snap.data().approved, true);
  });

  await t('a wrong password is rejected', async () => {
    await signOut(auth);
    await assert.rejects(
      () => signInWithEmailAndPassword(auth, proEmail, 'WrongPassword!1'),
      /auth\/(invalid-credential|wrong-password|invalid-login-credentials)/,
    );
  });

  // ── Buyer onboarding via invite ─────────────────────────────────────────
  section('Buyer joins by invite (the only buyer path)');

  const realtorEmail = `realtor-${uniq()}@example.com`;
  let realtorUid, inviteCode;

  await t('an approved realtor can issue an invite', async () => {
    await signOut(auth);
    const cred = await createUserWithEmailAndPassword(auth, realtorEmail, 'Passw0rd!23');
    realtorUid = cred.user.uid;
    await setDoc(doc(db, 'users', realtorUid), {
      uid: realtorUid, email: realtorEmail, role: 'realtor', name: 'Dana Reed',
      phone: '(720) 555-0222',
      approved: false, createdAt: new Date().toISOString(),
    });

    await signOut(auth);
    await signInWithEmailAndPassword(auth, adminEmail, 'Passw0rd!23');
    await httpsCallable(fns, 'approveUser')({ uid: realtorUid });

    await signOut(auth);
    await signInWithEmailAndPassword(auth, realtorEmail, 'Passw0rd!23');
    const { data } = await httpsCallable(fns, 'createInvite')({ buyerName: 'Sam Buyer' });
    inviteCode = data.code;
    assert.ok(inviteCode && inviteCode.length >= 4, 'should return an invite code');
  });

  await t('an UNapproved professional cannot issue invites', async () => {
    await signOut(auth);
    const rawEmail = `raw-${uniq()}@example.com`;
    const cred = await createUserWithEmailAndPassword(auth, rawEmail, 'Passw0rd!23');
    await setDoc(doc(db, 'users', cred.user.uid), {
      uid: cred.user.uid, email: rawEmail, role: 'realtor', name: 'Unvetted',
      approved: false, createdAt: new Date().toISOString(),
    });
    await assert.rejects(
      () => httpsCallable(fns, 'createInvite')({}),
      /pending|approval|precondition/i,
    );
  });

  await t('validateInvite accepts the code without consuming it', async () => {
    const { data } = await httpsCallable(fns, 'validateInvite')({ code: inviteCode });
    assert.strictEqual(data.valid, true);
  });

  await t('a buyer redeems the invite and is linked to the realtor', async () => {
    await signOut(auth);
    const buyerEmail = `buyer-${uniq()}@example.com`;
    const cred = await createUserWithEmailAndPassword(auth, buyerEmail, 'Passw0rd!23');
    const { data } = await httpsCallable(fns, 'redeemInvite')({
      code: inviteCode, name: 'Sam Buyer',
    });
    assert.strictEqual(data.user.role, 'buyer');
    assert.strictEqual(data.user.invitedByUid, realtorUid,
      'buyer should be attributed to the inviting realtor');
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    assert.ok(snap.exists(), 'buyer profile should exist after redeem');
  });

  await t('the same invite cannot be redeemed twice', async () => {
    await signOut(auth);
    const other = `buyer2-${uniq()}@example.com`;
    await createUserWithEmailAndPassword(auth, other, 'Passw0rd!23');
    await assert.rejects(
      () => httpsCallable(fns, 'redeemInvite')({ code: inviteCode, name: 'Gatecrasher' }),
      /used|invalid|expired|not found/i,
    );
  });

  // ── The holes closed after the security audit ────────────────────────────
  section('Privilege escalation at signup is blocked');

  await t('a signup CANNOT self-assert inspectorId (the buyer-PII hole)', async () => {
    await signOut(auth);
    const email = `attacker-${uniq()}@example.com`;
    const cred = await createUserWithEmailAndPassword(auth, email, 'Passw0rd!23');
    // Lead reads are keyed on this id, so asserting a victim inspector's id
    // returned every one of their buyers' names, phones and addresses.
    await assert.rejects(
      () => setDoc(doc(db, 'users', cred.user.uid), {
        uid: cred.user.uid, email, role: 'vendor', name: 'Attacker',
        approved: false, createdAt: new Date().toISOString(),
        inspectorId: 'HI4821993',
      }),
      /permission|PERMISSION/i,
    );
  });

  await t('a signup CANNOT self-assert a subscriptionRate (fake MRR)', async () => {
    const email = `fakerate-${uniq()}@example.com`;
    await signOut(auth);
    const cred = await createUserWithEmailAndPassword(auth, email, 'Passw0rd!23');
    await assert.rejects(
      () => setDoc(doc(db, 'users', cred.user.uid), {
        // The role MUST be one the signup allow-list currently permits.
        // firestore.rules evaluates `role in [...]` before
        // `onlySelfSignupFields()`, so a retired role is rejected on the role
        // and this assertion passes without ever exercising the allow-list it
        // exists to guard. It read `inspector` until that role was removed on
        // 2026-10-01, at which point it went green for the wrong reason.
        uid: cred.user.uid, email, role: 'realtor', name: 'Freeloader',
        approved: false, createdAt: new Date().toISOString(),
        subscriptionRate: 29.99, subscriptionStatus: 'active',
      }),
      /permission|PERMISSION/i,
    );
  });

  await t('a signup CANNOT self-assert invitedByUid (stealing attribution)', async () => {
    const email = `attrib-${uniq()}@example.com`;
    await signOut(auth);
    const cred = await createUserWithEmailAndPassword(auth, email, 'Passw0rd!23');
    await assert.rejects(
      () => setDoc(doc(db, 'users', cred.user.uid), {
        // A currently-permitted role, for the reason given above.
        uid: cred.user.uid, email, role: 'realtor', name: 'Poacher',
        approved: false, createdAt: new Date().toISOString(),
        invitedByUid: 'somebody-elses-uid',
      }),
      /permission|PERMISSION/i,
    );
  });

  await t('a vendor CANNOT move its metro after approval (orphaning the lock)', async () => {
    await signOut(auth);
    await signInWithEmailAndPassword(auth, proEmail, 'Passw0rd!23');
    // Every release path recomputes `${serviceId}__${metro}` from the *current*
    // user doc, so an edit here left the original market locked forever with
    // nobody billed for it — and handed a free lock on the new one.
    await assert.rejects(
      () => updateDoc(doc(db, 'users', proUid), { metro: 'Boulder' }),
      /permission|PERMISSION/i,
    );
    await assert.rejects(
      () => updateDoc(doc(db, 'users', proUid), { serviceId: 'plumbing' }),
      /permission|PERMISSION/i,
    );
  });

  await t('a vendor CANNOT cancel a stranger by planting subscriptionId', async () => {
    await assert.rejects(
      () => updateDoc(doc(db, 'users', proUid), { subscriptionId: 'sub_victim123' }),
      /permission|PERMISSION/i,
    );
  });

  await t('a signup CAN still write its own legitimate fields', async () => {
    await signOut(auth);
    const email = `legit-${uniq()}@example.com`;
    const cred = await createUserWithEmailAndPassword(auth, email, 'Passw0rd!23');
    // The allow-list must not have broken real signup.
    await setDoc(doc(db, 'users', cred.user.uid), {
      uid: cred.user.uid, email, role: 'vendor', name: 'Legit Plumbing',
      phone: '(720) 555-0999', approved: false, createdAt: new Date().toISOString(),
      serviceId: 'plumbing', metro: 'Boulder', requestedTier: 'page2',
    });
    const snap = await getDoc(doc(db, 'users', cred.user.uid));
    assert.strictEqual(snap.data().serviceId, 'plumbing');
    assert.strictEqual(snap.data().requestedTier, 'page2');
  });

  section('Abusable endpoints require approval');

  await t('an UNapproved professional cannot send SMS (was an open relay)', async () => {
    await signOut(auth);
    const email = `smsrelay-${uniq()}@example.com`;
    const cred = await createUserWithEmailAndPassword(auth, email, 'Passw0rd!23');
    await setDoc(doc(db, 'users', cred.user.uid), {
      uid: cred.user.uid, email, role: 'realtor', name: 'Spammer',
      approved: false, createdAt: new Date().toISOString(),
    });
    await assert.rejects(
      () => httpsCallable(fns, 'sendSMS')({ to: '+15555550123', message: 'spam' }),
      /not approved|permission/i,
    );
  });

  await t('the double-charging legacy payment callables are gone', async () => {
    await assert.rejects(
      () => httpsCallable(fns, 'createPaymentIntent')({ plan: 'pro' }),
      // A deleted callable surfaces as `internal`/`not-found` depending on host.
      /not-found|not found|NOT_FOUND|internal/i,
    );
    await assert.rejects(
      () => httpsCallable(fns, 'activateSubscription')({ paymentIntentId: 'pi_x', plan: 'pro' }),
      /not-found|not found|NOT_FOUND|internal/i,
    );
  });

  // ── The product's core loop ──────────────────────────────────────────────
  section('Buyer requests a quote and the vendor receives it');

  let buyerEmail2, buyerUid2, vendorListingId;

  await t('a buyer can request a quote from an approved vendor', async () => {
    // The vendors-collection doc id is the vendor's *minted* vendorId, not the
    // category slug — approveUser writes the listing at doc(vendorId).
    const proDoc = await fetch(
      `http://127.0.0.1:8080/v1/projects/${PROJECT}/databases/(default)/documents/users/${proUid}`,
      { headers: { Authorization: 'Bearer owner' } },
    ).then((r) => r.json());
    vendorListingId = proDoc.fields?.vendorId?.stringValue;
    assert.ok(vendorListingId, 'the approved vendor should have a minted vendorId');

    // Fresh buyer via a real invite, so attribution is server-established.
    await signOut(auth);
    await signInWithEmailAndPassword(auth, realtorEmail, 'Passw0rd!23');
    const { data: inv } = await httpsCallable(fns, 'createInvite')({});

    await signOut(auth);
    buyerEmail2 = `quotebuyer-${uniq()}@example.com`;
    const cred = await createUserWithEmailAndPassword(auth, buyerEmail2, 'Passw0rd!23');
    buyerUid2 = cred.user.uid;
    await httpsCallable(fns, 'redeemInvite')({ code: inv.code, name: 'Quote Buyer' });

    const { data } = await httpsCallable(fns, 'requestQuote')({ serviceId: vendorListingId });
    assert.strictEqual(data.ok, true);
    assert.ok(data.leadId, 'should return a lead id');
  });

  await t('the lead exists and is attributed to the vendor', async () => {
    const snap = await getDocs(query(collection(db, 'leads'),
      where('buyerUid', '==', buyerUid2)));
    assert.strictEqual(snap.size, 1, `expected 1 lead, got ${snap.size}`);
    const lead = snap.docs[0].data();
    assert.strictEqual(lead.vendorId, vendorListingId);
    assert.strictEqual(lead.status, 'vendor_selected');
    assert.strictEqual(lead.buyerName, 'Quote Buyer');
  });

  await t('the lead is attributed to the referring realtor, by id and by uid', async () => {
    // The fix that shipped with the inspector removal. `requestQuote` used to
    // stamp `referrerUid` alone, but `fetchRealtorDashboard` queries
    // `where('realtorId','==',…)` and `isParty()` authorises a lead read by
    // role id. So the realtor who generated the lead could neither read it nor
    // count it — permanently, for every new lead, and it would have become the
    // only professional tier's core view.
    //
    // Both fields are asserted: the uid is the durable link to the referrer,
    // the id is what the dashboard query and the rules actually match on.
    const snap = await getDocs(query(collection(db, 'leads'),
      where('buyerUid', '==', buyerUid2)));
    const lead = snap.docs[0].data();

    // Read with rules bypassed: the caller here is the buyer, who correctly
    // cannot read their realtor's user document.
    const realtorId = await ownerReadUserField(realtorUid, 'realtorId');
    assert.ok(realtorId, 'the approved realtor should hold a minted realtorId');

    assert.strictEqual(lead.referrerUid, realtorUid, 'referrerUid should be the inviting realtor');
    assert.strictEqual(lead.realtorId, realtorId, 'realtorId should be resolved from the referrer');
  });

  await t('the $30 fee was stamped by the server, not the client', async () => {
    // `onLeadCreated` is a Firestore trigger, so poll rather than sleeping a
    // fixed interval — a fixed wait is flaky when the emulator is under load.
    let lead;
    for (let i = 0; i < 30; i++) {
      const snap = await getDocs(query(collection(db, 'leads'),
        where('buyerUid', '==', buyerUid2)));
      lead = snap.docs[0]?.data();
      if (lead?.leadFee !== undefined) break;
      await new Promise((r) => setTimeout(r, 500));
    }
    assert.ok(lead, 'lead should exist');
    assert.strictEqual(lead.leadFee, 3000, `expected 3000 cents, got ${lead.leadFee}`);
    assert.strictEqual(lead.inspectorEarning, 2400);
  });

  await t('tapping twice does not bill the vendor twice', async () => {
    const { data } = await httpsCallable(fns, 'requestQuote')({ serviceId: vendorListingId });
    assert.strictEqual(data.alreadyRequested, true);
    const snap = await getDocs(query(collection(db, 'leads'),
      where('buyerUid', '==', buyerUid2)));
    assert.strictEqual(snap.size, 1, 'a second tap must not create a second lead');
  });

  await t('the vendor can read the lead in their inbox', async () => {
    await signOut(auth);
    await signInWithEmailAndPassword(auth, proEmail, 'Passw0rd!23');
    const me = await getDoc(doc(db, 'users', proUid));
    const vendorId = me.data().vendorId;
    assert.ok(vendorId, 'vendor should have a server-minted vendorId');
    // This is the exact query the vendor dashboard runs.
    const snap = await getDocs(query(collection(db, 'leads'),
      where('vendorId', '==', vendorId)));
    assert.ok(snap.size >= 1, `vendor should see their lead, got ${snap.size}`);
    assert.strictEqual(snap.docs[0].data().buyerName, 'Quote Buyer');
  });

  await t('the REALTOR can read their own pipeline — the half that was broken', async () => {
    // Placed after the buyer- and vendor-session tests because it signs in as
    // a third actor.
    //
    // This is the exact query fetchRealtorDashboard runs, made as the realtor,
    // so it exercises isParty() rather than an admin bypass. Before the
    // inspector removal `requestQuote` stamped only `referrerUid`, which
    // isParty() did not match and the dashboard did not query — so a realtor's
    // own leads were invisible to them and "Leads Generated" read 0 forever.
    await signOut(auth);
    await signInWithEmailAndPassword(auth, realtorEmail, 'Passw0rd!23');
    const me = await getDoc(doc(db, 'users', realtorUid));
    const realtorId = me.data().realtorId;
    assert.ok(realtorId, 'realtor should have a server-minted realtorId');

    const snap = await getDocs(query(collection(db, 'leads'),
      where('realtorId', '==', realtorId)));
    assert.ok(snap.size >= 1, `realtor should see their own leads, got ${snap.size}`);
    assert.strictEqual(snap.docs[0].data().buyerName, 'Quote Buyer');
  });

  await t('a non-buyer cannot raise a quote request', async () => {
    await assert.rejects(
      () => httpsCallable(fns, 'requestQuote')({ serviceId: vendorListingId }),
      /Only buyers|permission/i,
    );
  });

  await t('a quote cannot be raised against an unknown vendor', async () => {
    await signOut(auth);
    await signInWithEmailAndPassword(auth, buyerEmail2, 'Passw0rd!23');
    await assert.rejects(
      () => httpsCallable(fns, 'requestQuote')({ serviceId: 'no-such-vendor' }),
      /accepting requests|not-found|not found/i,
    );
  });

  // ── Stripe is intentionally not configured yet ───────────────────────────
  section('Stripe pending (client will supply keys)');

  await t('createCheckoutSession fails with a friendly, not a raw Stripe, error', async () => {
    await signOut(auth);
    await signInWithEmailAndPassword(auth, proEmail, 'Passw0rd!23');
    try {
      await httpsCallable(fns, 'createCheckoutSession')({ plan: 'tier1' });
      throw new Error('expected checkout to be refused while Stripe is unconfigured');
    } catch (e) {
      const msg = String(e.message || '');
      assert.ok(
        /not set up yet|not configured/i.test(msg),
        `expected a friendly not-configured message, got: ${msg}`,
      );
      assert.ok(
        !/api key/i.test(msg),
        `raw Stripe error leaked to the client: ${msg}`,
      );
    }
  });

  await t('everything else still works with Stripe absent', async () => {
    const snap = await getDoc(doc(db, 'users', proUid));
    assert.strictEqual(snap.data().approved, true,
      'the vendor should still be fully usable without billing');
  });

  await wipe();
  await signOut(auth).catch(() => {});
  await deleteApp(app);

  console.log(results.join('\n'));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.log(results.join('\n'));
  console.error('\nFATAL:', e);
  process.exit(1);
});
