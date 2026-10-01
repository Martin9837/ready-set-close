/**
 * Exercises requestAccountDeletion end to end against the emulator.
 * This is the App Store 5.1.1(v) blocker, so "it typechecks" is not enough.
 */
const admin = require('../../functions/node_modules/firebase-admin');

const PROJECT = 'homehub-49c95';
process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';
admin.initializeApp({ projectId: PROJECT });
const db = admin.firestore();

let pass = 0, fail = 0;
const check = async (name, fn) => {
  try { await fn(); console.log('  ✓ ' + name); pass++; }
  catch (e) { console.log('  ✗ ' + name); console.log('      ' + e.message); fail++; }
};
const expect = (c, m) => { if (!c) throw new Error(m); };

async function idToken(uid) {
  const t = await admin.auth().createCustomToken(uid);
  const r = await fetch(`http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: t, returnSecureToken: true }) });
  const j = await r.json();
  if (!j.idToken) throw new Error('token exchange failed: ' + JSON.stringify(j));
  return j.idToken;
}
async function call(uid, name, data) {
  const tok = await idToken(uid);
  const r = await fetch(`http://127.0.0.1:5001/${PROJECT}/us-central1/${name}`,
    { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok },
      body: JSON.stringify({ data }) });
  const j = await r.json().catch(() => ({}));
  return { result: j.result, error: j.error };
}

(async () => {
  // Reset anything a previous run left behind, so this suite can be run
  // repeatedly against a warm emulator (the other suites do the same).
  for (const id of ['del-lead-1', 'del-deal-1']) {
    await db.collection('leads').doc(id).delete().catch(() => {});
    await db.collection('deals').doc(id).delete().catch(() => {});
  }

  // A buyer with a lead, a deal, and a public profile.
  const UID = 'del-buyer-1';
  await admin.auth().createUser({ uid: UID, email: 'del@example.com', password: 'secret123' })
    .catch(e => { if (!String(e.code).includes('already')) throw e; });
  await db.collection('users').doc(UID).set({
    uid: UID, role: 'buyer', name: 'Deletable Buyer', email: 'del@example.com',
    approved: true, createdAt: new Date(),
  });
  await db.collection('publicProfiles').doc(UID).set({ uid: UID, name: 'Deletable Buyer' });
  await db.collection('deals').doc('del-deal-1').set({ buyerUid: UID, amount: 50 });
  await db.collection('leads').doc('del-lead-1').set({
    buyerUid: UID, buyerName: 'Deletable Buyer', buyerPhone: '+13035550001',
    vendorId: 'security', status: 'closed_won', leadFee: 3000,
  });

  console.log('\nConfirmation is required:');
  await check('a wrong confirmation string is refused', async () => {
    const { error } = await call(UID, 'requestAccountDeletion', { confirmText: 'yes' });
    expect(error && error.status === 'INVALID_ARGUMENT', 'expected INVALID_ARGUMENT, got ' + JSON.stringify(error));
    expect((await db.collection('users').doc(UID).get()).exists, 'account was deleted anyway');
  });

  console.log('\nDeletion:');
  await check('deletes the account with DELETE typed', async () => {
    const { result, error } = await call(UID, 'requestAccountDeletion', { confirmText: 'DELETE' });
    expect(!error, 'unexpected error: ' + JSON.stringify(error));
    expect(result.ok === true, 'not ok');
    expect(result.anonymisedLeads === 1, 'expected 1 anonymised lead, got ' + result.anonymisedLeads);
  });
  await check('user doc is gone', async () =>
    expect(!(await db.collection('users').doc(UID).get()).exists, 'user doc survived'));
  await check('public profile is gone', async () =>
    expect(!(await db.collection('publicProfiles').doc(UID).get()).exists, 'publicProfile survived'));
  await check('deals are gone', async () =>
    expect(!(await db.collection('deals').doc('del-deal-1').get()).exists, 'deal survived'));
  await check('Firebase Auth user is gone', async () => {
    let gone = false;
    try { await admin.auth().getUser(UID); } catch { gone = true; }
    expect(gone, 'auth user survived');
  });

  console.log("\nThe vendor's business record survives, anonymised:");
  await check('lead kept, but buyer identity stripped', async () => {
    const l = (await db.collection('leads').doc('del-lead-1').get()).data();
    expect(l, 'lead was destroyed — that is the vendor and inspector record too');
    expect(l.buyerName === 'Deleted user', 'name not anonymised: ' + l.buyerName);
    expect(l.buyerPhone === null, 'phone not cleared');
    expect(l.buyerUid === null, 'uid not cleared');
    expect(l.leadFee === 3000, 'fee was destroyed — that is the vendor\'s money record');
    expect(l.status === 'closed_won', 'status was destroyed');
  });
  await check('the deletion is in the audit log', async () => {
    const s = await db.collection('auditLog').where('action', '==', 'delete_account').get();
    expect(s.size >= 1, 'no audit entry');
  });

  console.log('\nThe last admin cannot strand the platform:');
  await check('sole admin is refused', async () => {
    const admins = await db.collection('users').where('role', '==', 'admin').get();
    expect(admins.size === 1, 'test needs exactly one admin, found ' + admins.size);
    const only = admins.docs[0].id;
    await admin.auth().createUser({ uid: only, email: 'a@x.example', password: 'secret123' })
      .catch(e => { if (!String(e.code).includes('already')) throw e; });
    const { error } = await call(only, 'requestAccountDeletion', { confirmText: 'DELETE' });
    expect(error && error.status === 'FAILED_PRECONDITION', 'expected FAILED_PRECONDITION, got ' + JSON.stringify(error));
    expect((await db.collection('users').doc(only).get()).exists, 'the only admin was deleted');
  });

  // Leave no trace: the anonymised lead is attributed to the seeded SecureHome
  // vendor, so leaving it behind breaks auth-flow.test.js's arithmetic.
  await db.collection('leads').doc('del-lead-1').delete().catch(() => {});
  await db.collection('deals').doc('del-deal-1').delete().catch(() => {});
  const stale = await db.collection('auditLog').where('action', '==', 'delete_account').get();
  await Promise.all(stale.docs.map((d) => d.ref.delete().catch(() => {})));
  console.log('\n  (cleaned up the records this suite created)');

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('harness error:', e); process.exit(2); });
