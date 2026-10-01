/**
 * Behavioural tests for Ready Set Close's Firestore rules.
 *
 * Asserts the things the rules are *claimed* to do, rather than trusting that
 * they compiled. Run against the Firestore emulator.
 */
const fs = require('fs');
const {
  initializeTestEnvironment,
  assertFails,
  assertSucceeds,
} = require('@firebase/rules-unit-testing');
const { doc, getDoc, setDoc, updateDoc, collection, getDocs, query, where } =
  require('firebase/firestore');

const path = require('path');

const RULES = fs.readFileSync(
  path.join(__dirname, '..', '..', 'firestore.rules'),
  'utf8',
);

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (e) {
    console.log(`  ✗ ${name}`);
    console.log(`      ${e.message.split('\n')[0]}`);
    failed++;
  }
}

(async () => {
  const testEnv = await initializeTestEnvironment({
    projectId: 'demo-rsc-rules',
    firestore: { rules: RULES, host: '127.0.0.1', port: 8080 },
  });

  // Seed data bypassing rules.
  await testEnv.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, 'users/buyer1'),  { role: 'buyer',     approved: true });
    await setDoc(doc(db, 'users/insp1'),   { role: 'inspector', approved: true, inspectorId: 'HI001' });
    // Seeded unapproved on purpose: the escalation to test is false -> true.
    // Seeding `true` and re-writing `true` is a no-op that diff() rightly
    // reports as no change, which made an earlier version of this test vacuous.
    await setDoc(doc(db, 'users/vend1'),   { role: 'vendor',    approved: false, vendorId: 'VN001' });
    await setDoc(doc(db, 'users/vend2'),   { role: 'vendor',    approved: true, vendorId: 'VN002' });
    await setDoc(doc(db, 'users/admin1'),  { role: 'admin',     approved: true });

    // Dashboard actors. `insp1` is already seeded above with inspectorId HI001.
    await setDoc(doc(db, 'users/realtor1'), { role: 'realtor', approved: true, realtorId: 'RA001' });
    await setDoc(doc(db, 'users/realtor2'), { role: 'realtor', approved: true, realtorId: 'RA002' });

    await setDoc(doc(db, 'users/b-r1'), { role: 'buyer', approved: true, invitedByUid: 'realtor1' });
    await setDoc(doc(db, 'users/b-r2'), { role: 'buyer', approved: true, invitedByUid: 'realtor2' });
    await setDoc(doc(db, 'users/c-i1'), { role: 'inspector', approved: true, referredByUid: 'insp1' });

    await setDoc(doc(db, 'invites/RSC-AAAAA'), { code: 'RSC-AAAAA', createdByUid: 'realtor1' });
    await setDoc(doc(db, 'invites/RSC-BBBBB'), { code: 'RSC-BBBBB', createdByUid: 'insp1' });

    await setDoc(doc(db, 'leads/l-r1'), { realtorId: 'RA001', buyerUid: 'b-r1', status: 'vendor_selected' });
    await setDoc(doc(db, 'leads/l-r9'), { realtorId: 'RA999', buyerUid: 'b-r2', status: 'vendor_selected' });

    await setDoc(doc(db, 'leads/lead1'), {
      inspectorId: 'HI001', vendorId: 'VN001', buyerUid: 'buyer1',
      clientName: 'Alex Martinez', clientPhone: '+13035550142',
      status: 'vendor_selected', leadFee: 3000, inspectorEarning: 2400,
    });
    await setDoc(doc(db, 'otps/13035550142'),      { code: '123456' });
    await setDoc(doc(db, 'rateLimits/sms_insp1'),  { count: 1 });
    await setDoc(doc(db, 'vendors/VN001'),         { uid: 'vend1', approved: true, plan: 'tier1' });
    await setDoc(doc(db, 'fraudFlags/f1'),         { severity: 'high' });
  });

  const anon    = testEnv.unauthenticatedContext().firestore();
  const buyer   = testEnv.authenticatedContext('buyer1').firestore();
  const insp    = testEnv.authenticatedContext('insp1').firestore();
  const vendor1 = testEnv.authenticatedContext('vend1').firestore();
  const vendor2 = testEnv.authenticatedContext('vend2').firestore();
  const admin   = testEnv.authenticatedContext('admin1').firestore();
  const realtor = testEnv.authenticatedContext('realtor1').firestore();

  console.log('\nUnauthenticated access (the old ruleset allowed all of this):');
  await check('anon cannot read a user profile', () =>
    assertFails(getDoc(doc(anon, 'users/buyer1'))));
  await check('anon cannot read a lead (buyer PII)', () =>
    assertFails(getDoc(doc(anon, 'leads/lead1'))));
  await check('anon cannot write a lead', () =>
    assertFails(setDoc(doc(anon, 'leads/evil'), { clientName: 'x' })));
  await check('anon cannot browse vendors', () =>
    assertFails(getDoc(doc(anon, 'vendors/VN001'))));

  console.log('\nOTP codes must never be client-readable (auth bypass):');
  await check('anon cannot read an OTP code', () =>
    assertFails(getDoc(doc(anon, 'otps/13035550142'))));
  await check('signed-in user cannot read an OTP code', () =>
    assertFails(getDoc(doc(buyer, 'otps/13035550142'))));

  console.log('\nRate-limit counters are server-only:');
  await check('user cannot reset their own rate limit', () =>
    assertFails(setDoc(doc(insp, 'rateLimits/sms_insp1'), { count: 0 })));

  console.log('\nPrivilege escalation:');
  await check('user cannot make themselves admin', () =>
    assertFails(updateDoc(doc(buyer, 'users/buyer1'), { role: 'admin' })));
  await check('vendor cannot self-approve (false -> true)', () =>
    assertFails(updateDoc(doc(vendor1, 'users/vend1'), { approved: true })));
  await check('vendor cannot grant itself an inspectorId', () =>
    assertFails(updateDoc(doc(vendor1, 'users/vend1'), { inspectorId: 'HI001' })));
  await check('vendor cannot change their own plan/tier', () =>
    assertFails(updateDoc(doc(vendor1, 'vendors/VN001'), { plan: 'page2' })));
  await check('user can still edit their own harmless fields', () =>
    assertSucceeds(updateDoc(doc(buyer, 'users/buyer1'), { name: 'Alex M' })));

  // The rules log an "evaluation error" on the denied branch above. Confirm that
  // does not also break the legitimate admin paths the business depends on.
  await check('admin CAN approve a vendor (approval workflow works)', () =>
    assertSucceeds(updateDoc(doc(admin, 'users/vend1'), { approved: true })));
  await check('admin CAN approve a vendor listing', () =>
    assertSucceeds(updateDoc(doc(admin, 'vendors/VN001'), { approved: true })));
  await check('admin CAN list all users', () =>
    assertSucceeds(getDocs(collection(admin, 'users'))));

  console.log('\nLead visibility is limited to the parties involved:');
  await check('assigned vendor can read its lead', () =>
    assertSucceeds(getDoc(doc(vendor1, 'leads/lead1'))));
  await check('unrelated vendor cannot read that lead', () =>
    assertFails(getDoc(doc(vendor2, 'leads/lead1'))));
  await check('buyer can read their own lead', () =>
    assertSucceeds(getDoc(doc(buyer, 'leads/lead1'))));
  await check('unfiltered "all leads" query is rejected', () =>
    assertFails(getDocs(collection(vendor1, 'leads'))));
  await check('vendor-scoped lead query is allowed', () =>
    assertSucceeds(getDocs(query(collection(vendor1, 'leads'), where('vendorId', '==', 'VN001')))));

  console.log('\nBilling fields cannot be forged from a device:');
  await check('vendor cannot rewrite leadFee', () =>
    assertFails(updateDoc(doc(vendor1, 'leads/lead1'), { leadFee: 0 })));
  await check('vendor can still advance lead status', () =>
    assertSucceeds(updateDoc(doc(vendor1, 'leads/lead1'), { status: 'vendor_contacted' })));

  console.log('\nDashboards: a professional can read their own referrals, nobody else\'s:');
  await check('realtor can list the buyers they referred', () =>
    assertSucceeds(getDocs(query(
      collection(realtor, 'users'), where('invitedByUid', '==', 'realtor1'),
    ))));
  await check('realtor cannot list another realtor\'s buyers', () =>
    assertFails(getDocs(query(
      collection(realtor, 'users'), where('invitedByUid', '==', 'realtor2'),
    ))));
  await check('realtor cannot list every user', () =>
    assertFails(getDocs(collection(realtor, 'users'))));
  // The colleague-referral mechanic was withdrawn with the inspector role on
  // 2026-10-01, so `isMyReferral()` no longer has a `referredByUid` branch.
  // This asserted the query SUCCEEDED; it is inverted rather than deleted
  // because the deny is now the thing worth proving — `referredByUid` is still
  // in the signup allow-list and the update deny-list, so without this the
  // field could quietly become a read channel into other people's user
  // documents again.
  await check('referredByUid no longer grants a read into other users', () =>
    assertFails(getDocs(query(
      collection(insp, 'users'), where('referredByUid', '==', 'insp1'),
    ))));
  await check('realtor can list their own invites (referral count)', () =>
    assertSucceeds(getDocs(query(
      collection(realtor, 'invites'), where('createdByUid', '==', 'realtor1'),
    ))));
  await check('realtor cannot list another professional\'s invites', () =>
    assertFails(getDocs(query(
      collection(realtor, 'invites'), where('createdByUid', '==', 'insp1'),
    ))));
  await check('realtor can list leads for their own realtorId', () =>
    assertSucceeds(getDocs(query(
      collection(realtor, 'leads'), where('realtorId', '==', 'RA001'),
    ))));
  await check('realtor cannot list leads for another realtorId', () =>
    assertFails(getDocs(query(
      collection(realtor, 'leads'), where('realtorId', '==', 'RA999'),
    ))));

  console.log('\nFraud flags are admin-only:');
  await check('vendor cannot read fraud flags', () =>
    assertFails(getDoc(doc(vendor1, 'fraudFlags/f1'))));
  await check('admin can read fraud flags', () =>
    assertSucceeds(getDoc(doc(admin, 'fraudFlags/f1'))));

  console.log('\nUnknown collections are denied by default:');
  await check('nobody can write to an undeclared collection', () =>
    assertFails(setDoc(doc(admin, 'randomStuff/x'), { a: 1 })));

  await testEnv.cleanup();

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
})().catch((e) => {
  console.error('harness error:', e);
  process.exit(2);
});
