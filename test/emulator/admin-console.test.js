/**
 * Admin console behaviour, against the emulator suite.
 *
 * These exercise the callables directly rather than through the UI, because the
 * approval path is the one that unblocks every professional signup and the
 * territory guard is what makes the $149 exclusive tier honest. Both are business
 * logic, and both must hold regardless of which client calls them.
 *
 * Needs firestore + auth + functions emulators running, and scripts/seed.js
 * applied to the same project id.
 */

const admin = require('../../functions/node_modules/firebase-admin');

const PROJECT_ID = process.env.GCLOUD_PROJECT || 'homehub-49c95';
const FUNCTIONS_HOST = process.env.FUNCTIONS_EMULATOR_HOST || '127.0.0.1:5001';

process.env.FIRESTORE_EMULATOR_HOST ||= '127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST ||= '127.0.0.1:9099';

admin.initializeApp({ projectId: PROJECT_ID });
const db = admin.firestore();

let passed = 0;
let failed = 0;

async function check(name, fn) {
  try {
    await fn();
    console.log(`  ✓ ${name}`);
    passed++;
  } catch (e) {
    console.log(`  ✗ ${name}`);
    console.log(`      ${String(e.message).split('\n')[0]}`);
    failed++;
  }
}

function expect(cond, msg) {
  if (!cond) throw new Error(msg);
}

/**
 * Mint an ID token for a seeded uid via the Auth emulator.
 *
 * The emulator accepts a custom token exchange without signing keys, which is the
 * only way to call an onCall function as a specific user from Node.
 */
async function idTokenFor(uid) {
  const customToken = await admin.auth().createCustomToken(uid);
  const res = await fetch(
    `http://${process.env.FIREBASE_AUTH_EMULATOR_HOST}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=fake-api-key`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    },
  );
  const json = await res.json();
  if (!json.idToken) throw new Error(`token exchange failed: ${JSON.stringify(json)}`);
  return json.idToken;
}

/** Invoke an onCall function as `uid`. Returns { ok, result, error }. */
async function callAs(uid, name, data) {
  const idToken = await idTokenFor(uid);
  const res = await fetch(
    `http://${FUNCTIONS_HOST}/${PROJECT_ID}/us-central1/${name}`,
    {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${idToken}`,
      },
      body: JSON.stringify({ data }),
    },
  );
  const json = await res.json().catch(() => ({}));
  return { ok: res.ok, result: json.result, error: json.error };
}

const ADMIN     = 'seed-admin-alex';
const INSPECTOR = 'seed-inspector-mike';
const VENDOR    = 'seed-vendor-securehome';

/**
 * Put this suite's subjects back to "pending".
 *
 * An approval test needs an unapproved subject, and `approveUser` short-circuits
 * on an already-approved account — so without this the suite passes once and then
 * fails on every rerun until someone reseeds. Resetting here rather than relying
 * on the seed keeps it runnable repeatedly against a warm emulator.
 */
async function resetFixtures() {
  await Promise.all([
    db.collection('users').doc('seed-pend-priya').set(
      { approved: false, rejected: false, approvedBy: null }, { merge: true },
    ),
    db.collection('users').doc('seed-pend-bright').set(
      { approved: false, rejected: false, approvedBy: null, suspended: false }, { merge: true },
    ),
    db.collection('users').doc('seed-pend-clear').set(
      { approved: false, rejected: false, approvedBy: null, suspended: false }, { merge: true },
    ),
    db.collection('fraudFlags').doc('seed-flag-vol').set(
      { resolved: false, resolvedBy: null, resolutionNote: null }, { merge: true },
    ),
    // The exclusive holding these tests collide against must exist.
    db.collection('territories').doc('security__denver-metro').set({
      serviceId: 'security', metro: 'Denver Metro',
      vendorUid: VENDOR, vendorId: 'security', vendorName: 'SecureHome Systems',
      tier: 'tier1', claimedAt: new Date(),
    }),
    // The metro the claim test expects to be free.
    db.collection('territories').doc('cleaning__boulder').delete(),
    // Same reasoning as the territory resets: an NRDS claim survives the run,
    // so without clearing it the second pass would collide with its own first.
    db.collection('nrdsRegistry').doc('412880537').delete(),
    db.collection('nrdsRegistry').doc('999000111').delete(),
    db.collection('users').doc('seed-pend-dupe').delete(),
    db.collection('vendors').doc('security-brightguard').delete(),
    db.collection('vendors').doc('cleaning-clearview').delete(),
  ]);
}

(async () => {
  await resetFixtures();

  console.log('\nOnly an admin may act:');

  await check('a non-admin cannot approve anyone', async () => {
    const { error } = await callAs(INSPECTOR, 'approveUser', { uid: 'seed-pend-priya' });
    expect(error, 'expected a rejection');
    expect(error.status === 'PERMISSION_DENIED', `got ${error.status}`);
  });

  await check('a non-admin cannot suspend anyone', async () => {
    const { error } = await callAs(VENDOR, 'setUserSuspended', {
      uid: INSPECTOR, suspended: true,
    });
    expect(error, 'expected a rejection');
    expect(error.status === 'PERMISSION_DENIED', `got ${error.status}`);
  });

  console.log('\nApproval — the path that unblocks every professional signup:');

  await check('admin approves a pending realtor', async () => {
    const { error } = await callAs(ADMIN, 'approveUser', { uid: 'seed-pend-priya' });
    expect(!error, `unexpected error: ${JSON.stringify(error)}`);
    const u = (await db.collection('users').doc('seed-pend-priya').get()).data();
    expect(u.approved === true, 'still not approved');
    expect(!!u.approvedBy, 'approvedBy not recorded');
    expect(!!u.realtorId, 'realtorId was not minted');
  });

  await check('approval claims the realtor\'s NRDS ID in the registry', async () => {
    const claim = await db.collection('nrdsRegistry').doc('412880537').get();
    expect(claim.exists, 'no registry claim was written');
    expect(claim.data().uid === 'seed-pend-priya', 'claim points at the wrong account');
  });

  await check('the approval records WHAT was checked, not just that it passed', async () => {
    // A bare `approved: true` cannot distinguish an id confirmed against NAR
    // from one that merely looked well-formed. Six months on, that difference
    // is the whole value of the record.
    const u = (await db.collection('users').doc('seed-pend-priya').get()).data();
    expect(!!u.nrdsVerification, 'no verification record');
    expect(u.nrdsVerification.status === 'claimed', `got ${u.nrdsVerification?.status}`);
    expect(
      u.nrdsVerification.checkedAgainst === 'format + RSC registry',
      'must name what was actually consulted, not imply NAR',
    );
  });

  await check('a SECOND realtor claiming the same NRDS ID is refused', async () => {
    // The whole point of the registry. Firestore rules cannot enforce
    // uniqueness — they cannot query other documents — so if this does not
    // hold, nothing stops two accounts asserting the same membership.
    await db.collection('users').doc('seed-pend-dupe').set({
      uid: 'seed-pend-dupe', role: 'realtor', name: 'Impostor Realty',
      email: 'dupe@example.com', approved: false, rejected: false,
      nrdsId: '412880537', createdAt: new Date(),
    });
    const { error } = await callAs(ADMIN, 'approveUser', { uid: 'seed-pend-dupe' });
    expect(error, 'the duplicate was approved');
    expect(/already registered/i.test(error.message ?? ''), `got ${error.message}`);
  });

  await check('...and the refusal rolled the whole approval back', async () => {
    // The claim and the approval are one transaction. If the account came out
    // approved anyway, the id check is decorative.
    const u = (await db.collection('users').doc('seed-pend-dupe').get()).data();
    expect(u.approved !== true, 'the duplicate was approved despite the refusal');
    expect(!u.realtorId, 'a realtorId was minted for a refused approval');
  });

  await check('the approval is recorded in the audit log', async () => {
    const snap = await db.collection('auditLog')
      .where('targetUid', '==', 'seed-pend-priya').get();
    expect(snap.size >= 1, 'no audit entry');
    const e = snap.docs[0].data();
    expect(e.action === 'approve_user', `action was ${e.action}`);
    expect(e.actorUid === ADMIN, 'actor not recorded');
  });

  console.log('\nExclusive territory — what the $149 tier actually buys:');

  await check('approving into a held metro on Tier 1 is refused', async () => {
    const { error } = await callAs(ADMIN, 'approveUser', {
      uid: 'seed-pend-bright', serviceId: 'security',
      metro: 'Denver Metro', tier: 'tier1',
    });
    expect(error, 'expected a rejection — SecureHome already holds Denver security');
    expect(error.status === 'ALREADY_EXISTS', `got ${error.status}`);
    const u = (await db.collection('users').doc('seed-pend-bright').get()).data();
    expect(u.approved !== true, 'approved anyway despite the collision');
  });

  await check('the held territory still belongs to the original vendor', async () => {
    const t = (await db.collection('territories').doc('security__denver-metro').get()).data();
    expect(t.vendorUid === VENDOR, `holder changed to ${t.vendorUid}`);
  });

  await check('the same vendor CAN be approved on a shared tier', async () => {
    const { error } = await callAs(ADMIN, 'approveUser', {
      uid: 'seed-pend-bright', serviceId: 'security',
      metro: 'Denver Metro', tier: 'page1',
    });
    expect(!error, `unexpected error: ${JSON.stringify(error)}`);
    const u = (await db.collection('users').doc('seed-pend-bright').get()).data();
    expect(u.approved === true, 'not approved on the shared tier');
    // A shared tier must not steal the exclusive holding.
    const t = (await db.collection('territories').doc('security__denver-metro').get()).data();
    expect(t.vendorUid === VENDOR, 'shared-tier approval stole the exclusive holding');
  });

  await check('approving an unheld metro claims it', async () => {
    const { error } = await callAs(ADMIN, 'approveUser', {
      uid: 'seed-pend-clear', serviceId: 'cleaning',
      metro: 'Boulder', tier: 'tier1',
    });
    expect(!error, `unexpected error: ${JSON.stringify(error)}`);
    const t = (await db.collection('territories').doc('cleaning__boulder').get()).data();
    expect(t && t.vendorUid === 'seed-pend-clear', 'territory not claimed');
  });

  await check('a newly approved vendor publishes a card that can render itself', async () => {
    // The case the seed hides. Seeded vendors are written straight to
    // `vendors/{categoryId}` with a hand-authored name and icon, so the
    // catalogue always looked right in testing. A REAL vendor gets a random
    // hex vendorId from approveUser and nothing else — so `toService`
    // defaulted the name to '' and the icon to a generic house, and every
    // genuinely approved vendor rendered as an unnamed house. The client
    // spotted it before a single vendor had been approved.
    const u = (await db.collection('users').doc('seed-pend-clear').get()).data();
    expect(u.vendorId, 'no vendorId was minted');
    expect(!/^(cleaning|security|solar)$/.test(u.vendorId),
      'vendorId should be a minted id, not a category slug — otherwise this test proves nothing');

    const listing = (await db.collection('vendors').doc(u.vendorId).get()).data();
    expect(listing, 'no catalogue listing was published');
    expect(listing.serviceId === 'cleaning',
      `listing must carry its category so the card can pick an icon, got ${listing.serviceId}`);
    expect(typeof listing.name === 'string' && listing.name.length > 0,
      'listing must carry a name, or the card renders blank');
  });

  await check('the catalogue mapper falls back to the category, not a house', async () => {
    // The client half. `src/data/repos/index.ts` imports the app's Firebase
    // config, so it cannot be required from this package — asserted on source,
    // the same way the web-console suite checks its own mapper.
    const src = require('fs').readFileSync(
      require('path').join(__dirname, '..', '..', 'src', 'data', 'repos', 'index.ts'), 'utf8',
    );
    const fn = src.match(/function toService[\s\S]*?\n}/)[0];
    expect(/serviceCategory\(/.test(fn), 'toService must resolve the service category');
    expect(/category\?\.icon/.test(fn), 'the icon must fall back to the category icon');
    expect(!/icon: *d\.icon *\?\? *'🏠'/.test(fn), 'the bare house fallback is back');
  });

  console.log('\nSuspension releases a market, and reinstating tries to reclaim it:');

  await check('suspending a vendor releases their territory', async () => {
    const { error } = await callAs(ADMIN, 'setUserSuspended', {
      uid: 'seed-pend-clear', suspended: true, reason: 'Test suspension',
    });
    expect(!error, `unexpected error: ${JSON.stringify(error)}`);
    const held = await db.collection('territories').doc('cleaning__boulder').get();
    expect(!held.exists, 'territory was not released');
  });

  await check('reinstating restores the territory when still free', async () => {
    const { result, error } = await callAs(ADMIN, 'setUserSuspended', {
      uid: 'seed-pend-clear', suspended: false,
    });
    expect(!error, `unexpected error: ${JSON.stringify(error)}`);
    expect(result.territoryRestored === true, 'territoryRestored not reported');
    const held = await db.collection('territories').doc('cleaning__boulder').get();
    expect(held.exists, 'territory not restored');
  });

  await check('reinstating reports honestly when the market was taken', async () => {
    // Suspend, let somebody else take the market, then reinstate.
    await callAs(ADMIN, 'setUserSuspended', { uid: 'seed-pend-clear', suspended: true });
    await callAs(ADMIN, 'reassignTerritory', {
      serviceId: 'cleaning', metro: 'Boulder', toUid: VENDOR,
    });

    const { result } = await callAs(ADMIN, 'setUserSuspended', {
      uid: 'seed-pend-clear', suspended: false,
    });
    expect(result.territoryRestored !== true, 'claimed a restore that did not happen');
    expect(!!result.territoryTakenBy, 'did not report who holds it');

    const t = (await db.collection('territories').doc('cleaning__boulder').get()).data();
    expect(t.vendorUid === VENDOR, 'the new holder was overwritten');
  });

  console.log('\nAn admin cannot suspend themselves:');
  await check('self-suspension is refused', async () => {
    const { error } = await callAs(ADMIN, 'setUserSuspended', {
      uid: ADMIN, suspended: true,
    });
    expect(error, 'expected a rejection');
    expect(error.status === 'FAILED_PRECONDITION', `got ${error.status}`);
  });

  console.log('\nFraud resolution is audited:');
  await check('admin resolves a flag', async () => {
    const { error } = await callAs(ADMIN, 'resolveFraudFlag', {
      id: 'seed-flag-vol', note: 'Verified with the inspector',
    });
    expect(!error, `unexpected error: ${JSON.stringify(error)}`);
    const f = (await db.collection('fraudFlags').doc('seed-flag-vol').get()).data();
    expect(f.resolved === true, 'not resolved');
    expect(f.resolvedBy === ADMIN, 'resolver not recorded');
  });

  await check('a non-admin cannot resolve a flag', async () => {
    const { error } = await callAs(INSPECTOR, 'resolveFraudFlag', { id: 'seed-flag-dup' });
    expect(error, 'expected a rejection');
    expect(error.status === 'PERMISSION_DENIED', `got ${error.status}`);
  });

  // ─── Clean up ─────────────────────────────────────────────────────────────
  // Approving a vendor publishes a catalogue listing, so this suite adds vendor
  // documents as a side effect. Left behind, they inflate the counts that
  // auth-flow.test.js asserts on ("fetchServices('local') returns 6"), which made
  // that suite fail depending on run order. Each suite has to leave the emulator
  // as it found it.
  const CREATED_LISTINGS = ['security-brightguard', 'cleaning-clearview'];
  const CREATED_TERRITORIES = ['cleaning__boulder'];

  await Promise.all([
    ...CREATED_LISTINGS.map((id) => db.collection('vendors').doc(id).delete()),
    ...CREATED_TERRITORIES.map((id) => db.collection('territories').doc(id).delete()),
  ]);
  console.log('\n  (cleaned up listings and territories created by this suite)');

  console.log(`\n${passed} passed, ${failed} failed`);
  process.exit(failed === 0 ? 0 : 1);
})().catch((e) => {
  console.error('harness error:', e);
  process.exit(2);
});
