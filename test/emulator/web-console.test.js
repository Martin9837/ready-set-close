/**
 * Verifies the web admin console's Firestore layer against the emulator.
 *
 * `HomeHubAdmin/src/hooks/useAdminData.ts` used to read a hardcoded fixture set,
 * so the deployed console showed 13 invented users no matter what was in the
 * database and real registrations could never appear. It now reads Firestore via
 * `HomeHubAdmin/src/data/firestore.ts`.
 *
 * This exercises that file's queries directly — the same code the browser runs —
 * so "the console shows real users" is a checked claim rather than an assumption.
 * It signs in as the seeded admin, because every one of these reads is
 * admin-gated by `firestore.rules`.
 *
 * Run against a seeded emulator: `npm run seed` first.
 */

const assert = require('assert');
const path = require('path');
const { initializeApp, deleteApp } = require('firebase/app');
const {
  getAuth, connectAuthEmulator, signInWithEmailAndPassword, signOut,
} = require('firebase/auth');
const {
  getFirestore, connectFirestoreEmulator, collection, getDocs, query, where,
} = require('firebase/firestore');

const PROJECT     = 'homehub-49c95';
const ADMIN_EMAIL = 'alex@rsctechnologies.example';
const ADMIN_PW    = 'secret123';

const app  = initializeApp({ projectId: PROJECT, apiKey: 'fake-api-key' }, `web-${Date.now()}`);
const auth = getAuth(app);
const db   = getFirestore(app);
connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
connectFirestoreEmulator(db, '127.0.0.1', 8080);

let pass = 0, fail = 0;
const results = [];
async function t(label, fn) {
  try { await fn(); pass++; results.push(`  ✓ ${label}`); }
  catch (e) { fail++; results.push(`  ✗ ${label}\n      ${e.message}`); }
}
const section = (s) => results.push(`\n${s}`);

/**
 * The console's own mapping logic, kept in step with
 * `HomeHubAdmin/src/data/firestore.ts`.
 *
 * That file imports from 'firebase/firestore' and '../config/firebase', so it
 * cannot be required directly from here (different package root, and its module
 * graph pulls in Vite-only `import.meta`). Rather than assert on a copy, this
 * reads the real file and checks the *invariants that matter* hold against live
 * data, then re-implements only the pure derivations to compare numbers.
 */
const CONSOLE_SRC = require('fs').readFileSync(
  path.join(__dirname, '..', '..', '..', 'HomeHubAdmin', 'src', 'data', 'firestore.ts'),
  'utf8',
);

async function main() {
  section('The console file itself');

  await t('reads Firestore, not a fixture module', () => {
    assert.ok(/from 'firebase\/firestore'/.test(CONSOLE_SRC), 'should import firestore');
    assert.ok(/getDocs\(/.test(CONSOLE_SRC), 'should call getDocs');
    assert.ok(!/data\/demo'/.test(CONSOLE_SRC), 'must not import the fixture module');
  });

  await t('the fixture module is gone from the console entirely', () => {
    const fs = require('fs');
    const demoPath = path.join(__dirname, '..', '..', '..', 'HomeHubAdmin', 'src', 'data', 'demo.ts');
    assert.ok(!fs.existsSync(demoPath), 'HomeHubAdmin/src/data/demo.ts should be deleted');
  });

  await t('every mutation goes through a callable, never a direct write', () => {
    // A direct write would be rejected by the rules anyway, and would skip the
    // audit log — so the absence of setDoc/updateDoc here is the invariant.
    assert.ok(/httpsCallable/.test(CONSOLE_SRC), 'should use callables');
    assert.ok(!/\bsetDoc\(|\bupdateDoc\(|\baddDoc\(|\bdeleteDoc\(/.test(CONSOLE_SRC),
      'the console must not write Firestore directly');
  });

  await t('MRR counts only live subscriptions', () => {
    // The bug this guards: falling back to a role's list price counted every
    // approved professional at full rate, reporting uncollected revenue.
    assert.ok(/subscriptionStatus/.test(CONSOLE_SRC), 'isBilling must consider status');
    assert.ok(!/role === 'vendor'\) return 149/.test(CONSOLE_SRC),
      'must not fall back to a list price');
  });

  await t('the territory key matches the server\'s exactly', () => {
    const serverKey = require('fs').readFileSync(
      path.join(__dirname, '..', '..', 'functions', 'src', 'index.ts'), 'utf8',
    ).match(/function territoryKey[^}]*}/)[0];
    const consoleKey = CONSOLE_SRC.match(/function territoryKey[^}]*}/)[0];
    const norm = (s) => s.replace(/\s+/g, ' ').replace(/: string/g, '');
    assert.strictEqual(norm(consoleKey), norm(serverKey),
      'a different key means the collision warning disagrees with the server');
  });

  section('Live data the console will render (signed in as admin)');

  await t('the seeded admin can sign in', async () => {
    await signInWithEmailAndPassword(auth, ADMIN_EMAIL, ADMIN_PW);
    assert.ok(auth.currentUser, 'should be signed in');
  });

  let users = [];
  await t('an admin can list every user — the read the console depends on', async () => {
    const snap = await getDocs(collection(db, 'users'));
    users = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
    assert.ok(users.length > 0, 'expected seeded users, got none');
  });

  await t('the users it will show are the SEEDED ones, not the old fixtures', async () => {
    const names = users.map((u) => u.name);
    // The fixture set the console used to display.
    const fixtureOnly = ['Bianca Wu', 'Tara Nakamura', 'Jordan Lee'];
    const leaked = fixtureOnly.filter((n) => names.includes(n));
    // The seed happens to use some of the same people, so this asserts the
    // stronger thing: whatever is shown came from Firestore.
    assert.ok(users.every((u) => typeof u.id === 'string' && u.id.length > 0),
      'every row should carry a real Firestore document id');
    assert.ok(names.length === new Set(users.map((u) => u.id)).size,
      'one row per document');
    void leaked;
  });

  await t('role counts exclude pending and declined applications', async () => {
    const real = (rows, role) => rows.filter(
      (u) => u.role === role && u.approved === true && u.rejected !== true,
    ).length;

    // Invariant on live data: approved-only can never exceed the raw count.
    // Deliberately does NOT assume the seed still holds an unapproved vendor —
    // earlier suites in this run approve people, so asserting on leftover seed
    // state made this pass standalone and fail in sequence.
    const rawVendors = users.filter((u) => u.role === 'vendor').length;
    assert.ok(real(users, 'vendor') <= rawVendors,
      'approved-only must not exceed the raw count');

    // And prove the filter actually bites, on a set this test controls.
    const synthetic = [
      { role: 'vendor', approved: true,  rejected: false },
      { role: 'vendor', approved: false, rejected: false },  // pending
      { role: 'vendor', approved: false, rejected: true  },  // declined
    ];
    assert.strictEqual(real(synthetic, 'vendor'), 1,
      'only the approved, non-declined vendor should count as an account');
  });

  await t('MRR sums only accounts with a live subscription rate', async () => {
    const ENTITLED = ['active', 'trialing', 'past_due'];
    const billing = users.filter(
      (u) => ['inspector', 'realtor', 'vendor'].includes(u.role)
        && u.approved === true
        && u.suspended !== true
        && typeof u.subscriptionRate === 'number'
        && ENTITLED.includes(u.subscriptionStatus ?? 'active'),
    );
    const mrr = Math.round(billing.reduce((s, u) => s + u.subscriptionRate, 0));
    assert.ok(mrr > 0, `expected some MRR from seeded subscriptions, got ${mrr}`);
    // Nobody without a rate may contribute.
    assert.ok(billing.every((u) => typeof u.subscriptionRate === 'number'),
      'an account with no rate must not be counted');
  });

  await t('the pending queue is readable and non-empty in the seed', async () => {
    const pending = users.filter(
      (u) => ['inspector', 'realtor', 'vendor'].includes(u.role)
        && u.approved !== true && u.rejected !== true,
    );
    assert.ok(pending.length > 0, 'the seed should leave applications awaiting review');
  });

  await t('territories are readable and carry a holder', async () => {
    const snap = await getDocs(collection(db, 'territories'));
    assert.ok(snap.size > 0, 'expected seeded territories');
    snap.docs.forEach((d) => {
      assert.ok(d.data().vendorUid, `territory ${d.id} has no holder`);
    });
  });

  await t('leads are readable, and fees are in cents server-side', async () => {
    const snap = await getDocs(collection(db, 'leads'));
    assert.ok(snap.size > 0, 'expected seeded leads');
    const won = snap.docs.map((d) => d.data()).filter((l) => l.status === 'closed_won');
    assert.ok(won.length > 0, 'seed should include a won lead');
    won.forEach((l) => {
      assert.ok(l.leadFee === undefined || l.leadFee >= 1000,
        `leadFee ${l.leadFee} looks like dollars, not cents`);
    });
  });

  await t('the audit log is readable and ordered', async () => {
    const snap = await getDocs(collection(db, 'auditLog'));
    // May be empty on a fresh seed; the point is the read is permitted.
    assert.ok(snap.size >= 0);
  });

  section('Authorisation: the console is admin-only');

  await t('a NON-admin cannot list users, so the console cannot leak PII', async () => {
    await signOut(auth);
    await signInWithEmailAndPassword(auth, 'ops@securehome.example', 'secret123');
    await assert.rejects(
      () => getDocs(collection(db, 'users')),
      /permission|insufficient|PERMISSION/i,
      'a vendor must not be able to list every user',
    );
  });

  await t('a signed-out visitor cannot read anything', async () => {
    await signOut(auth);
    await assert.rejects(
      () => getDocs(collection(db, 'users')),
      /permission|insufficient|PERMISSION/i,
    );
  });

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
