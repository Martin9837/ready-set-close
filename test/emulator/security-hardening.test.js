/**
 * Regression tests for five holes found while scoping the client's feedback.
 *
 * Every one of them was reachable from a device against the rules as written,
 * and the existing 131 assertions passed the whole time — which is the reason
 * this file exists. Each test below names the exploit it forecloses, so a
 * future edit that reopens one fails here instead of in production.
 *
 * The five:
 *
 *  1. `vendors` create asked only that you were signed in. Any user — a buyer
 *     included — could publish a listing at an id of their choosing carrying
 *     `verified: true` and their own phone number, and `fetchServiceById`
 *     served it to a deep link without checking `approved`.
 *  2. `vendors` update was a deny-list naming five fields, so a vendor could
 *     self-write `verified`, `rating` and `reviews` — the three signals the
 *     buyer-facing grid badges and sorts on.
 *  3. `leads` create validated the caller's role and nothing about the
 *     document, and `onLeadCreated` stamps $30 on anything written to the
 *     collection.
 *  4. `leads` update omitted `status` from its deny-list, so the *buyer* could
 *     mark their own lead `closed_won` — the status every revenue figure in
 *     both codebases counts.
 *  5. `rejected` was absent from `noPrivilegeEscalation()`, so a declined
 *     applicant could clear their own rejection and re-enter the queue.
 *
 * Sections A-C run against an isolated rules project. Section D needs the real
 * functions emulator and the seeded data, so this file runs after `npm run
 * seed` in the suite order.
 */

const fs   = require('fs');
const path = require('path');
const {
  initializeTestEnvironment, assertFails, assertSucceeds,
} = require('@firebase/rules-unit-testing');
const {
  doc, getDoc, setDoc, updateDoc, deleteField, serverTimestamp,
} = require('firebase/firestore');

const { initializeApp, deleteApp } = require('firebase/app');
const {
  getAuth, connectAuthEmulator, createUserWithEmailAndPassword,
  signInWithEmailAndPassword, signOut,
} = require('firebase/auth');
const { getFirestore, connectFirestoreEmulator } = require('firebase/firestore');
const { getFunctions, connectFunctionsEmulator, httpsCallable } = require('firebase/functions');

const RULES = fs.readFileSync(path.join(__dirname, '..', '..', 'firestore.rules'), 'utf8');

let pass = 0, fail = 0;
const out = [];
async function t(label, fn) {
  try { await fn(); pass++; out.push(`  ✓ ${label}`); }
  catch (e) { fail++; out.push(`  ✗ ${label}\n      ${e.message.split('\n')[0]}`); }
}
const section = (s) => out.push(`\n${s}`);

async function main() {
  const env = await initializeTestEnvironment({
    projectId: 'demo-rsc-hardening',
    firestore: { rules: RULES, host: '127.0.0.1', port: 8080 },
  });
  await env.clearFirestore();

  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/buyerA'),   { role: 'buyer',   approved: true, invitedByUid: 'realA' });
    await setDoc(doc(db, 'users/realA'),    { role: 'realtor', approved: true, realtorId: 'RA100' });
    await setDoc(doc(db, 'users/vendA'),    { role: 'vendor',  approved: true, vendorId: 'VN100' });
    await setDoc(doc(db, 'users/vendB'),    { role: 'vendor',  approved: true, vendorId: 'VN200' });
    await setDoc(doc(db, 'users/inspA'),    { role: 'inspector', approved: true, inspectorId: 'HI100' });
    await setDoc(doc(db, 'users/adminA'),   { role: 'admin',   approved: true });
    await setDoc(doc(db, 'users/declined'), {
      role: 'realtor', approved: false, rejected: true, rejectionReason: 'Could not verify licence',
    });
    await setDoc(doc(db, 'users/pendingR'),   { role: 'realtor', approved: false });
    await setDoc(doc(db, 'users/suspendedR'), { role: 'realtor', approved: true, suspended: true });
    // Section G needs its own declined fixture: section C ends with an admin
    // reversing `users/declined`, so by the time G runs that account is
    // approved and in good standing. Reusing it tested nothing.
    await setDoc(doc(db, 'users/declinedG'), {
      role: 'realtor', approved: false, rejected: true,
    });

    // `verified` seeded FALSE deliberately. The escalation worth testing is
    // false -> true; seeding true and re-writing true is a no-op that diff()
    // correctly reports as no change, which makes the assertion vacuous — the
    // same trap already documented in firestore.rules.test.js.
    await setDoc(doc(db, 'vendors/VN100'), {
      uid: 'vendA', approved: true, verified: false, rating: 4.6, reviews: 120,
      discount: 50, tier: 'tier1', name: 'SecureHome', vendor: 'SecureHome Ltd',
      tagline: 'Locks and alarms', phone: '+13035550111',
    });

    // The live shape: created by requestQuote, buyer and vendor both parties,
    // realtor attributed through referrerUid.
    await setDoc(doc(db, 'leads/leadA'), {
      buyerUid: 'buyerA', vendorId: 'VN100', vendorUid: 'vendA',
      referrerUid: 'realA', realtorId: 'RA100',
      status: 'vendor_selected', leadFee: 3000, inspectorEarning: 2400,
      source: 'buyer_app',
    });
  });

  const buyer    = env.authenticatedContext('buyerA').firestore();
  const realtor  = env.authenticatedContext('realA').firestore();
  const vendor   = env.authenticatedContext('vendA').firestore();
  const vendor2  = env.authenticatedContext('vendB').firestore();
  const inspector= env.authenticatedContext('inspA').firestore();
  const admin    = env.authenticatedContext('adminA').firestore();
  const declined = env.authenticatedContext('declined').firestore();

  // ── A. Forged vendor listings ─────────────────────────────────────────────
  section('A. A listing cannot be forged or self-promoted');

  await t('a BUYER cannot create a vendor listing (the forged VERIFIED listing)', () =>
    assertFails(setDoc(doc(buyer, 'vendors/EVIL'), {
      uid: 'buyerA', approved: false, verified: true, rating: 5, reviews: 99999,
      name: 'Totally Real Plumbing', phone: '+13035550666',
    })));

  await t('a VENDOR cannot create a listing either — approveUser publishes them', () =>
    assertFails(setDoc(doc(vendor, 'vendors/VN999'), {
      uid: 'vendA', approved: false, name: 'Second Listing',
    })));

  await t('...so a listing cannot be pre-poisoned before approval merges it live', () =>
    assertFails(setDoc(doc(vendor2, 'vendors/VN200'), {
      uid: 'vendB', approved: false, verified: true, rating: 5.0, reviews: 4000,
    })));

  await t('a vendor CAN still edit their own descriptive copy', () =>
    assertSucceeds(updateDoc(doc(vendor, 'vendors/VN100'), {
      tagline: 'Locks, alarms and smart cameras', about: 'Family run since 2004',
    })));

  await t('a vendor CANNOT award itself the VERIFIED badge', () =>
    assertFails(updateDoc(doc(vendor, 'vendors/VN100'), { verified: true })));

  await t('a vendor CANNOT inflate its own rating (the grid sorts on this)', () =>
    assertFails(updateDoc(doc(vendor, 'vendors/VN100'), { rating: 5.0 })));

  await t('a vendor CANNOT invent review counts', () =>
    assertFails(updateDoc(doc(vendor, 'vendors/VN100'), { reviews: 99999 })));

  await t('a vendor CANNOT change the buyer-facing discount', () =>
    assertFails(updateDoc(doc(vendor, 'vendors/VN100'), { discount: 0 })));

  await t('a vendor CANNOT edit a competitor\'s listing', () =>
    assertFails(updateDoc(doc(vendor2, 'vendors/VN100'), { tagline: 'Out of business' })));

  await t('an admin can still correct a listing', () =>
    assertSucceeds(updateDoc(doc(admin, 'vendors/VN100'), { verified: true, rating: 4.7 })));

  await t('fetchServiceById filters unapproved listings (the deep-link half)', () => {
    // The read rule deliberately allows any signed-in user to read `vendors` —
    // it is catalogue data. So the approved check has to live in the repo, and
    // it did not: `fetchServices` filtered, `fetchServiceById` did not, and
    // `VendorDetail` is a deep-linked route. Asserted against the source
    // because the module pulls in the app's Firebase config and cannot be
    // required from this package.
    const src = fs.readFileSync(
      path.join(__dirname, '..', '..', 'src', 'data', 'repos', 'index.ts'), 'utf8',
    );
    const fn = src.match(/export async function fetchServiceById[\s\S]*?\n}/)[0];
    if (!/approved\s*!==\s*true/.test(fn)) {
      throw new Error('fetchServiceById must reject listings that are not approved');
    }
  });

  // ── B. Fabricated leads ───────────────────────────────────────────────────
  section('B. Leads cannot be fabricated or converted by the wrong party');

  await t('a REALTOR cannot write a lead document directly ($30 auto-stamped)', () =>
    assertFails(setDoc(doc(realtor, 'leads/forged1'), {
      buyerUid: 'buyerA', vendorId: 'VN100', status: 'closed_won',
      buyerName: 'Made Up', source: 'buyer_app',
    })));

  await t('an INSPECTOR cannot write a lead document directly either', () =>
    assertFails(setDoc(doc(inspector, 'leads/forged2'), {
      buyerUid: 'buyerA', vendorId: 'VN100', status: 'closed_won',
    })));

  await t('a BUYER cannot mark their own lead won (fabricating $30 of revenue)', () =>
    assertFails(updateDoc(doc(buyer, 'leads/leadA'), { status: 'closed_won' })));

  await t('the referring REALTOR cannot mark the lead won either', () =>
    assertFails(updateDoc(doc(realtor, 'leads/leadA'), { status: 'closed_won' })));

  await t('the assigned VENDOR CAN still advance status — their dashboard needs it', () =>
    assertSucceeds(updateDoc(doc(vendor, 'leads/leadA'), { status: 'vendor_contacted' })));

  await t('the assigned VENDOR can mark it won — conversion is theirs to declare', () =>
    assertSucceeds(updateDoc(doc(vendor, 'leads/leadA'), { status: 'closed_won' })));

  await t('a party cannot re-point a lead at another vendor', () =>
    assertFails(updateDoc(doc(buyer, 'leads/leadA'), { vendorId: 'VN200' })));

  await t('a party cannot redirect the referral share', () =>
    assertFails(updateDoc(doc(vendor, 'leads/leadA'), { referrerUid: 'vendA' })));

  await t('a party cannot reassign the lead to a different buyer', () =>
    assertFails(updateDoc(doc(vendor, 'leads/leadA'), { buyerUid: 'vendA' })));

  await t('the fee still cannot be written from a device', () =>
    assertFails(updateDoc(doc(vendor, 'leads/leadA'), { leadFee: 0 })));

  await t('a party CAN still annotate a lead', () =>
    assertSucceeds(updateDoc(doc(vendor, 'leads/leadA'), { notes: 'Left a voicemail' })));

  await t('a stranger still cannot touch the lead at all', () =>
    assertFails(updateDoc(doc(vendor2, 'leads/leadA'), { notes: 'nope' })));

  // ── C. Self-reversed rejection ────────────────────────────────────────────
  section('C. A declined application cannot un-decline itself');

  await t('a rejected applicant CANNOT clear their own rejection', () =>
    assertFails(updateDoc(doc(declined, 'users/declined'), { rejected: false })));

  await t('...nor launder it by rewriting the reason', () =>
    assertFails(updateDoc(doc(declined, 'users/declined'), { rejectionReason: 'n/a' })));

  await t('...nor erase the field entirely', () =>
    assertFails(updateDoc(doc(declined, 'users/declined'), { rejected: deleteField() })));

  await t('...nor backdate who declined them', () =>
    assertFails(updateDoc(doc(declined, 'users/declined'), { rejectedBy: 'declined' })));

  await t('they CAN still correct their own contact details', () =>
    assertSucceeds(updateDoc(doc(declined, 'users/declined'), { phone: '+13035550999' })));

  await t('an admin CAN still reverse a rejection', () =>
    assertSucceeds(updateDoc(doc(admin, 'users/declined'), { rejected: false, approved: true })));

  // ── E. Legal acceptance cannot be backdated ───────────────────────────────
  section('E. An acceptance record is stamped by the server, not the device');

  const newPro = env.authenticatedContext('newpro1').firestore();
  const BACKDATED = new Date('2020-01-01T00:00:00Z');

  const signupDoc = (extra) => ({
    uid: 'newpro1', email: 'new@pro.example', role: 'realtor', name: 'New Pro',
    approved: false, createdAt: serverTimestamp(), ...extra,
  });

  await t('a signup CAN record acceptance stamped with the server clock', () =>
    assertSucceeds(setDoc(doc(newPro, 'users/newpro1'), signupDoc({
      legalAcceptedVersion: '2026-10-01',
      legalAcceptedAt:      serverTimestamp(),
    }))));

  await t('a signup CANNOT choose its own acceptance date', () =>
    assertFails(setDoc(doc(newPro, 'users/newpro1'), signupDoc({
      legalAcceptedVersion: '2026-10-01',
      legalAcceptedAt:      BACKDATED,
    }))));

  await t('re-acceptance CAN be written with the server clock', () =>
    assertSucceeds(updateDoc(doc(newPro, 'users/newpro1'), {
      legalAcceptedVersion: '2027-01-01',
      legalAcceptedAt:      serverTimestamp(),
    })));

  await t('re-acceptance CANNOT be backdated to before a term changed', () =>
    // The scenario the rule is for: claiming you accepted the old terms, on a
    // date that precedes the clause now in dispute.
    assertFails(updateDoc(doc(newPro, 'users/newpro1'), {
      legalAcceptedVersion: '2027-01-01',
      legalAcceptedAt:      BACKDATED,
    })));

  await t('the version CANNOT be moved without a fresh stamp', () =>
    // Bumping the version alone would claim acceptance of terms never shown.
    // The old timestamp is untouched, so `legalStampIsServerTime()` passes on
    // the stamp — this must fail on the stamp being absent from the write.
    assertFails(updateDoc(doc(newPro, 'users/newpro1'), {
      legalAcceptedVersion: '2028-06-01',
    })));

  await t('an ordinary profile edit is unaffected by the stamp rule', () =>
    assertSucceeds(updateDoc(doc(newPro, 'users/newpro1'), { phone: '+13035550123' })));

  // ── F. The NRDS id is an identity claim, fixed at application ─────────────
  section('F. An NRDS ID cannot be changed, forged or enumerated');

  const applicant = env.authenticatedContext('nrdspro').firestore();

  await t('a realtor CAN state their NRDS ID at signup', () =>
    assertSucceeds(setDoc(doc(applicant, 'users/nrdspro'), {
      uid: 'nrdspro', email: 'r@example.com', role: 'realtor', name: 'Dana Reed',
      approved: false, createdAt: serverTimestamp(), nrdsId: '123456789',
    })));

  await t('...but CANNOT change it afterwards', () =>
    // The attack the pairing of allow-list and deny-list closes: sign up with a
    // placeholder, get approved on it, then swap in a real agent's id — or
    // launder one that has been flagged.
    assertFails(updateDoc(doc(applicant, 'users/nrdspro'), { nrdsId: '987654321' })));

  await t('...nor erase it', () =>
    assertFails(updateDoc(doc(applicant, 'users/nrdspro'), { nrdsId: deleteField() })));

  await t('a realtor CANNOT forge their own verification verdict', () =>
    // `nrdsVerification` is written by approveUser and records what was
    // actually checked. A self-written one would make the audit trail claim a
    // check that never happened.
    assertFails(updateDoc(doc(applicant, 'users/nrdspro'), {
      nrdsVerification: { status: 'claimed', checkedAgainst: 'NAR' },
    })));

  await t('they CAN still edit ordinary details', () =>
    assertSucceeds(updateDoc(doc(applicant, 'users/nrdspro'), { phone: '+13035550144' })));

  await env.withSecurityRulesDisabled(async (ctx) => {
    await setDoc(doc(ctx.firestore(), 'nrdsRegistry/123456789'), {
      nrdsId: '123456789', uid: 'nrdspro', name: 'Dana Reed',
    });
  });

  await t('a realtor CANNOT enumerate the registry (every id, with names)', () =>
    assertFails(getDoc(doc(applicant, 'nrdsRegistry/123456789'))));

  await t('a vendor cannot read it either', () =>
    assertFails(getDoc(doc(vendor, 'nrdsRegistry/123456789'))));

  await t('an admin CAN read it', () =>
    assertSucceeds(getDoc(doc(admin, 'nrdsRegistry/123456789'))));

  await t('nobody can write a claim from a device — only approveUser may', () =>
    assertFails(setDoc(doc(applicant, 'nrdsRegistry/555555555'), {
      nrdsId: '555555555', uid: 'nrdspro',
    })));

  await t('not even an admin writes it directly — it must stay transactional', () =>
    // The claim has to be made inside approveUser's transaction or it is not
    // atomic with the approval, and a half-applied approval is how an id ends
    // up claimed by an account that was never approved.
    assertFails(setDoc(doc(admin, 'nrdsRegistry/666666666'), {
      nrdsId: '666666666', uid: 'someone',
    })));

  // ── G. Tips are vetted, shaped, and attributable ──────────────────────────
  section('G. The tips collection cannot be used as an open megaphone');

  const pendingR   = env.authenticatedContext('pendingR').firestore();
  const suspendedR = env.authenticatedContext('suspendedR').firestore();

  const tip = (extra) => ({
    authorUid: 'realA', author: 'Dana Reed', initials: 'DR',
    title: 'Clear your gutters', body: 'Before the first freeze.',
    category: 'SEASONAL', date: 'Oct 1', ...extra,
  });

  await t('an approved realtor CAN publish a tip', () =>
    assertSucceeds(setDoc(doc(realtor, 'tips/t1'), tip())));

  await t('a PENDING realtor cannot publish before anyone has vetted them', () =>
    assertFails(setDoc(doc(pendingR, 'tips/t2'), tip({ authorUid: 'pendingR' }))));

  await t('a SUSPENDED realtor loses the megaphone, not just the dashboard', () =>
    assertFails(setDoc(doc(suspendedR, 'tips/t3'), tip({ authorUid: 'suspendedR' }))));

  await t('a DECLINED applicant cannot publish', () =>
    assertFails(setDoc(
      doc(env.authenticatedContext('declinedG').firestore(), 'tips/t4'),
      tip({ authorUid: 'declinedG' }),
    )));

  await t('a buyer cannot publish at all', () =>
    assertFails(setDoc(doc(buyer, 'tips/t5'), tip({ authorUid: 'buyerA' }))));

  await t('nobody can publish under another realtor\'s name', () =>
    assertFails(setDoc(doc(vendor, 'tips/t6'), tip())));

  await t('arbitrary fields are rejected — the body is not a free-form document', () =>
    // Was unconstrained: any shape, any size, readable by every signed-in user.
    assertFails(setDoc(doc(realtor, 'tips/t7'), tip({
      link: 'https://example.com', verified: true, sponsored: true,
    }))));

  await t('an author CAN edit their own tip', () =>
    assertSucceeds(updateDoc(doc(realtor, 'tips/t1'), { body: 'Before the first hard freeze.' })));

  await t('...but CANNOT hand authorship to another realtor', () =>
    // The update rule keyed on the EXISTING authorUid and did not pin the new
    // one, so a tip could be reassigned and published under someone else's
    // name, to their buyers.
    assertFails(updateDoc(doc(realtor, 'tips/t1'), { authorUid: 'realtor2' })));

  await t('...nor smuggle a new field in through an edit', () =>
    assertFails(updateDoc(doc(realtor, 'tips/t1'), { sponsored: true })));

  await t('an admin can still moderate', () =>
    assertSucceeds(updateDoc(doc(admin, 'tips/t1'), { title: 'Gutters' })));

  await env.cleanup();

  // ── D. redeemInvite guards (real callables) ───────────────────────────────
  section('D. An account can be established exactly once');

  const PROJECT = 'homehub-49c95';
  const app  = initializeApp({ projectId: PROJECT, apiKey: 'fake-api-key' }, `hard-${Date.now()}`);
  const auth = getAuth(app);
  const fns  = getFunctions(app);
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFunctionsEmulator(fns, '127.0.0.1', 5001);
  connectFirestoreEmulator(getFirestore(app), '127.0.0.1', 8080);

  const uniq = () => Math.random().toString(36).slice(2, 8);
  let codes = [];

  await t('the seeded realtor can mint two invite codes', async () => {
    await signInWithEmailAndPassword(auth, 'sarah@kw.example', 'secret123');
    const a = await httpsCallable(fns, 'createInvite')({ buyerName: 'First Buyer' });
    const b = await httpsCallable(fns, 'createInvite')({ buyerName: 'Second Buyer' });
    codes = [a.data.code, b.data.code];
    if (!codes[0] || !codes[1]) throw new Error('expected two codes');
  });

  await t('a PROFESSIONAL cannot redeem a code and become a buyer', async () => {
    // Was: `merge: true` turned the realtor into role 'buyer' while preserving
    // their minted realtorId — one account acting as buyer and referrer on
    // every lead it then raised.
    let threw = null;
    try { await httpsCallable(fns, 'redeemInvite')({ code: codes[0], name: 'Sneaky' }); }
    catch (e) { threw = e; }
    if (!threw) throw new Error('a realtor was allowed to become a buyer');
    if (!/professional|already/i.test(threw.message)) {
      throw new Error(`wrong rejection: ${threw.message}`);
    }
  });

  const email = `hardening-${uniq()}@example.com`;

  await t('a brand-new account CAN redeem a code', async () => {
    await signOut(auth);
    await createUserWithEmailAndPassword(auth, email, 'Passw0rd!23');
    const r = await httpsCallable(fns, 'redeemInvite')({ code: codes[0], name: 'Real Buyer' });
    if (!r.data?.user?.invitedByUid) throw new Error('expected attribution to be set');
  });

  await t('...but CANNOT redeem a second one to re-point their attribution', async () => {
    // Was: a rival realtor could capture an existing buyer just by getting a
    // code in front of them. The rules deny-list never applied here — this
    // callable writes through the Admin SDK.
    let threw = null;
    try { await httpsCallable(fns, 'redeemInvite')({ code: codes[1], name: 'Real Buyer' }); }
    catch (e) { threw = e; }
    if (!threw) throw new Error('a buyer re-redeemed and changed their own attribution');
    if (!/already joined|already/i.test(threw.message)) {
      throw new Error(`wrong rejection: ${threw.message}`);
    }
  });

  await t('the second code is still unredeemed — a failed attempt must not burn it', async () => {
    await signOut(auth);
    const other = `hardening-${uniq()}@example.com`;
    await createUserWithEmailAndPassword(auth, other, 'Passw0rd!23');
    const r = await httpsCallable(fns, 'redeemInvite')({ code: codes[1], name: 'Other Buyer' });
    if (!r.data?.user?.invitedByUid) throw new Error('the code should still have been live');
  });

  await signOut(auth);
  await deleteApp(app);

  console.log(out.join('\n'));
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

main().catch((e) => {
  console.log(out.join('\n'));
  console.error('\nFATAL:', e);
  process.exit(1);
});
