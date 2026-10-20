/**
 * The one place the Admin SDK gets initialised.
 *
 * It used to be a bare `admin.initializeApp()` at the top of index.ts, which
 * works on Firebase and in the emulator because both supply default
 * credentials from the environment. Netlify supplies nothing, so the same call
 * there throws on the first Firestore read with an error that points at
 * authentication rather than at configuration.
 *
 * Both paths now run through here:
 *
 *   * `FIREBASE_SERVICE_ACCOUNT` set  — parse it and use an explicit
 *     credential. This is how Netlify authenticates.
 *   * not set — fall back to application default credentials, which is
 *     Firebase Functions and the local emulator.
 *
 * The guard on `admin.apps.length` matters because the Netlify entry point
 * imports several modules that each pull this in, and a second
 * `initializeApp()` throws `app/duplicate-app`.
 */
import * as admin from 'firebase-admin';

if (!admin.apps.length) {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT;

  if (raw) {
    let parsed: admin.ServiceAccount;
    try {
      parsed = JSON.parse(raw);
    } catch {
      // Worth failing loudly. The usual cause is pasting the key into the
      // Netlify UI with the surrounding quotes, or with newlines mangled, and
      // the symptom otherwise is every call returning "internal" with nothing
      // in the logs to say why.
      throw new Error(
        'FIREBASE_SERVICE_ACCOUNT is set but is not valid JSON. Paste the '
        + 'whole service-account file contents, unquoted.',
      );
    }
    admin.initializeApp({ credential: admin.credential.cert(parsed) });
  } else {
    admin.initializeApp();
  }
}

export default admin;
