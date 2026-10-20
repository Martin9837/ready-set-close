/**
 * The Netlify entry point for the Ready Set Close backend.
 *
 * One function serving every callable, routed on the last path segment:
 *
 *     POST /api/claimFirstAdmin      { "data": { "token": "..." } }
 *
 * Netlify's free tier meters invocations rather than endpoints, so there is no
 * cost argument for twenty separate files — and a single bundle means one cold
 * start to warm instead of twenty.
 *
 * Implementations are imported from `../src`, the same source Firebase
 * deploys. Netlify's bundler compiles the TypeScript, so this does not depend
 * on `npm run build` having been run.
 *
 * ── Adding a callable ───────────────────────────────────────────────────────
 *
 * Split it in src/index.ts the way `claimFirstAdminImpl` is split — the plain
 * implementation exported separately from its `functions.https.onCall`
 * wrapper — then add it to IMPLS below. Both deployment targets keep working.
 */
/*
 * NOTE: this file is `.cts`, i.e. CommonJS, deliberately.
 *
 * As `.mts` it ran as an ES module, and `firebase-admin` is CommonJS and sits
 * in `external_node_modules` so esbuild does not bundle it. Importing a
 * non-bundled CJS package from ESM yields a namespace object whose properties
 * are not reachable — `admin.apps` came back `undefined` and the function died
 * on its first line with a TypeError.
 *
 * The whole backend is written against `import * as admin from
 * 'firebase-admin'`, which only behaves under CommonJS. The same interop trap
 * is already documented in src/index.ts for FieldValue. Keeping this entry CJS
 * means the source Firebase deploys and the source Netlify runs are identical.
 */
import type { Config, Context } from '@netlify/functions';
import { createHandler, type CallableImpl } from '../src/netlifyAdapter';
import { claimFirstAdminImpl } from '../src/index';

/**
 * Every callable reachable over HTTP.
 *
 * An explicit map rather than a glob: this is the public attack surface, and
 * it should be impossible to expose a function by accident. A name absent
 * here 404s.
 */
const IMPLS: Record<string, CallableImpl> = {
  claimFirstAdmin: claimFirstAdminImpl,

  /**
   * Unauthenticated liveness check.
   *
   * Reports whether the service account actually resolved, which is the one
   * thing that silently breaks everything else: without it every call fails
   * as `internal` with nothing in the response to say the credential is the
   * problem. Deliberately says nothing about the project or the key itself.
   */
  health: async () => ({
    ok: true,
    credential: process.env.FIREBASE_SERVICE_ACCOUNT ? 'service-account' : 'application-default',
  }),
};

const handler = createHandler(IMPLS);

export default async (req: Request, _context: Context): Promise<Response> => handler(req);

export const config: Config = {
  // Matches /api/<name>. The client shim builds exactly this.
  path: '/api/:name',
};
