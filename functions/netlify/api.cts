/**
 * The Netlify entry point for the Ready Set Close backend.
 *
 * One function serving every callable, routed on the last path segment:
 *
 *     POST /api/approveUser      { "data": { "uid": "..." } }
 *
 * Netlify's free tier meters invocations rather than endpoints, so there is no
 * cost argument for twenty separate files — and a single bundle means one cold
 * start to warm instead of twenty.
 *
 * Implementations come from `../src`, the same source Firebase deploys.
 * Netlify's bundler compiles the TypeScript, so this does not depend on
 * `npm run build` having been run.
 *
 * NOTE: this file is `.cts`, i.e. CommonJS, deliberately. As `.mts` it ran as
 * an ES module, and `firebase-admin` is CommonJS and sits in
 * `external_node_modules` so esbuild does not bundle it. Importing a
 * non-bundled CJS package from ESM yields a namespace object whose properties
 * are not reachable — `admin.apps` came back `undefined` and the function died
 * on its first line. The backend is written against `import * as admin`, which
 * only behaves under CommonJS.
 *
 * NOT here: `stripeWebhook`. It is an `onRequest` handler that verifies a
 * Stripe signature against the RAW request body, so it needs its own function
 * with body parsing disabled rather than a slot in this map. Stripe is not
 * configured yet; it goes in when the keys arrive.
 */
import type { Config, Context } from '@netlify/functions';
import { createHandler, type CallableImpl } from '../src/netlifyAdapter';
import {
  approveUserImpl,
  claimFirstAdminImpl,
  createInviteImpl,
  reassignTerritoryImpl,
  redeemInviteImpl,
  rejectUserImpl,
  requestQuoteImpl,
  resolveFraudFlagImpl,
  sendOTPImpl,
  sendSMSImpl,
  setUserRoleImpl,
  setUserSuspendedImpl,
  syncMyPublicProfileImpl,
  validateInviteImpl,
  verifyOTPImpl,
  verifyPropertyImpl,
} from '../src/index';
import {
  cancelSubscriptionImpl,
  createCheckoutSessionImpl,
} from '../src/stripe';
import {
  exportMyDataImpl,
  requestAccountDeletionImpl,
} from '../src/account';

/**
 * Every callable reachable over HTTP.
 *
 * An explicit map rather than a glob: this is the public attack surface, and
 * it should be impossible to expose a function by accident. A name absent here
 * returns 404.
 */
const IMPLS: Record<string, CallableImpl> = {
  approveUser: approveUserImpl,
  cancelSubscription: cancelSubscriptionImpl,
  claimFirstAdmin: claimFirstAdminImpl,
  createCheckoutSession: createCheckoutSessionImpl,
  createInvite: createInviteImpl,
  exportMyData: exportMyDataImpl,
  reassignTerritory: reassignTerritoryImpl,
  redeemInvite: redeemInviteImpl,
  rejectUser: rejectUserImpl,
  requestAccountDeletion: requestAccountDeletionImpl,
  requestQuote: requestQuoteImpl,
  resolveFraudFlag: resolveFraudFlagImpl,
  sendOTP: sendOTPImpl,
  sendSMS: sendSMSImpl,
  setUserRole: setUserRoleImpl,
  setUserSuspended: setUserSuspendedImpl,
  syncMyPublicProfile: syncMyPublicProfileImpl,
  validateInvite: validateInviteImpl,
  verifyOTP: verifyOTPImpl,
  verifyProperty: verifyPropertyImpl,

  /**
   * Unauthenticated liveness check.
   *
   * Reports whether the service account actually resolved, which is the one
   * thing that silently breaks everything else: without it every call fails as
   * `internal` with nothing in the response to say the credential is the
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
