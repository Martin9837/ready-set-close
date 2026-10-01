import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { initializeAuth, getAuth, connectAuthEmulator, Auth } from 'firebase/auth';
import { getFirestore, connectFirestoreEmulator, Firestore } from 'firebase/firestore';
import { getFunctions, connectFunctionsEmulator, Functions } from 'firebase/functions';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { USE_EMULATOR, EMULATOR } from './env';

/**
 * Firebase config. These values are public by design — a Firebase apiKey
 * identifies the project, it does not authorise access. What protects the data
 * is `firestore.rules` (see `test/rules/` for the assertions that cover it).
 */
const firebaseConfig = {
  apiKey:            'AIzaSyCpeDeOJDKVHUUoK6DEAxHDIBjz5xaSGr8',
  authDomain:        'homehub-49c95.firebaseapp.com',
  projectId:         'homehub-49c95',
  storageBucket:     'homehub-49c95.firebasestorage.app',
  messagingSenderId: '18481861862',
  appId:             '1:18481861862:web:4071cae3aa340be801d727',
  measurementId:     'G-NL3FP4B0ZX',
};

// getReactNativePersistence IS in the firebase/auth runtime for v9+
// but is omitted from the v12 TS type declarations — bypass via require()
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { getReactNativePersistence } = require('firebase/auth');

const app: FirebaseApp = getApps().length === 0
  ? initializeApp(firebaseConfig)
  : getApp();

// initializeAuth can only be called once per app instance.
// On Expo/Metro hot-reload the app is already initialized — fall back to getAuth().
let auth: Auth;
try {
  auth = initializeAuth(app, {
    persistence: getReactNativePersistence(AsyncStorage),
  });
} catch (e) {
  // Expected on Metro hot-reload: initializeAuth throws if the app instance
  // already has an Auth. Anything else means persistence is NOT configured and
  // the session will die with the JS context, so say so rather than swallowing
  // it — a silent fallback here looks exactly like "the app logs me out".
  const alreadyInitialised = (e as { code?: string })?.code === 'auth/already-initialized';
  if (!alreadyInitialised) {
    console.error(
      '[firebase] initializeAuth failed; auth state will NOT persist across restarts.',
      e,
    );
  }
  auth = getAuth(app);
}

const db: Firestore            = getFirestore(app);
const functions: Functions     = getFunctions(app);

// ─── Emulator wiring ─────────────────────────────────────────────────────────
// Guarded by __DEV__ inside USE_EMULATOR, and by a module-level latch because
// Metro hot-reload re-runs this file and the connect* helpers throw if called
// twice on the same instance.
declare global {
  // eslint-disable-next-line no-var
  var __rscEmulatorsConnected: boolean | undefined;
}

if (USE_EMULATOR && !global.__rscEmulatorsConnected) {
  global.__rscEmulatorsConnected = true;
  try {
    connectAuthEmulator(auth, `http://${EMULATOR.authHost}:${EMULATOR.authPort}`, {
      disableWarnings: true,
    });
    connectFirestoreEmulator(db, EMULATOR.firestoreHost, EMULATOR.firestorePort);
    connectFunctionsEmulator(functions, EMULATOR.functionsHost, EMULATOR.functionsPort);
    // eslint-disable-next-line no-console
    console.log('[firebase] connected to local emulator suite');
  } catch (e) {
    console.warn('[firebase] emulator connection failed', e);
  }
}

export { auth, db, functions };
export default app;
