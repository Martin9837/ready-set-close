/**
 * Runtime switches, resolved once at startup.
 *
 * Resolution order, highest first:
 *
 *   1. An `EXPO_PUBLIC_*` build-time env var, which is what the EAS build
 *      profiles in `eas.json` set. Highest precedence so a build profile can
 *      always override whatever `app.json` happens to say.
 *   2. `app.json → expo.extra`, for local runs and `expo start`.
 *   3. The fallback passed in.
 */

import { Platform } from 'react-native';
import Constants from 'expo-constants';

/** Build-time flags, inlined by Metro. Must be read as literal member accesses. */
const ENV: Record<string, string | undefined> = {
  useEmulator: process.env.EXPO_PUBLIC_USE_EMULATOR,
};

function flag(key: string, fallback: boolean): boolean {
  const fromEnv = ENV[key];
  if (typeof fromEnv === 'string' && fromEnv.length > 0) {
    return fromEnv.toLowerCase() === 'true';
  }

  const value = (Constants.expoConfig?.extra as Record<string, unknown> | undefined)?.[key];
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string')  return value === 'true';
  return fallback;
}

/**
 * Point Firebase at the local emulator suite. Only honoured in development —
 * a production build must never silently talk to localhost.
 */
export const USE_EMULATOR = __DEV__ && flag('useEmulator', false);

/**
 * Emulator hosts and ports, matching firebase.json defaults.
 *
 * `localhost` rather than `127.0.0.1` on web: Expo serves the page from
 * http://localhost:<port>, and the callables emulator answers preflight only for
 * a matching origin — pointing at 127.0.0.1 makes every `httpsCallable` fail CORS
 * in the browser while working fine on device. Native has no CORS, so it does not
 * care either way.
 *
 * An Android emulator reaches the host through 10.0.2.2, not localhost.
 */
const HOST = Platform.select({
  android: '10.0.2.2',
  default: 'localhost',
}) as string;

export const EMULATOR = {
  authHost:      HOST,
  authPort:      9099,
  firestoreHost: HOST,
  firestorePort: 8080,
  functionsHost: HOST,
  functionsPort: 5001,
} as const;
