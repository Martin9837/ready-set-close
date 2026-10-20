/**
 * Runs the existing Cloud Function implementations on Netlify.
 *
 * ── Why this exists ─────────────────────────────────────────────────────────
 *
 * Deploying Cloud Functions requires the Firebase Blaze plan. The decision was
 * to stay on Spark and host the backend on Netlify's free tier instead.
 * Firestore, Auth and the security rules are unaffected — they run on Spark
 * and are already deployed. Only the compute moves.
 *
 * ── Why an adapter rather than a rewrite ────────────────────────────────────
 *
 * Every callable keeps its implementation exactly as written, as a plain
 * `(data, context)` function. Firebase wraps it with `functions.https.onCall`;
 * this wraps it for HTTP. Nothing in the business logic knows which one is
 * running it, and both targets stay alive — so enabling Blaze later is a
 * deploy, not a migration back.
 *
 * ── What this has to reproduce ──────────────────────────────────────────────
 *
 * The callable protocol, closely enough that the client cannot tell:
 *
 *   request   POST { "data": {...} }  with  Authorization: Bearer <idToken>
 *   success   200  { "result": {...} }
 *   failure   4xx  { "error": { "status": "...", "message": "..." } }
 *
 * The status strings and HTTP codes are Firebase's own mapping. The client
 * shim turns them back into `code: 'functions/<status>'`, which is what
 * `getFriendlyError` already matches on — so no error handling in the app
 * changes.
 *
 * ── What this does NOT reproduce ────────────────────────────────────────────
 *
 * Firestore triggers. `onLeadCreated` and `syncPublicProfile` fire on database
 * writes, which is a Firebase-native mechanism with no equivalent here. They
 * are invoked explicitly by the callables that cause those writes — see
 * `runTriggers` below.
 */
import type { https } from 'firebase-functions';
import admin from './adminApp';

/**
 * The shape every callable implementation is written against.
 *
 * A narrowed `functions.https.CallableContext` — just the parts the
 * implementations actually touch, so both hosts can supply it. Firebase's own
 * type carries far more, and all of it is still present at runtime on the
 * Firebase target; this only describes the subset that has to exist on both.
 *
 * `rawRequest` is here because `sendOTP` rate-limits an unauthenticated caller
 * by IP, and dropping it would silently remove the only abuse control on the
 * endpoint that sends text messages. The adapter fills it from Netlify's
 * client-IP header.
 */
export type CallableContext = {
  auth?: { uid: string; token: Record<string, unknown> };
  rawRequest?: { ip?: string };
};
export type CallableImpl = (data: any, context: CallableContext) => Promise<any>;

/**
 * Firebase's canonical code-to-HTTP mapping.
 *
 * Kept exact rather than approximated: the app distinguishes these. A
 * `failed-precondition` is "that step is not available yet" and a
 * `permission-denied` is "that account type cannot be created here", and they
 * are shown to different people in different places.
 */
const HTTP_STATUS: Record<string, number> = {
  ok:                  200,
  cancelled:           499,
  unknown:             500,
  'invalid-argument':  400,
  'deadline-exceeded': 504,
  'not-found':         404,
  'already-exists':    409,
  'permission-denied': 403,
  unauthenticated:     401,
  'resource-exhausted': 429,
  'failed-precondition': 400,
  aborted:             409,
  'out-of-range':      400,
  unimplemented:       501,
  internal:            500,
  unavailable:         503,
  'data-loss':         500,
};

type HttpsErrorLike = { code?: string; message?: string; httpErrorCode?: unknown };

function isHttpsError(e: unknown): e is https.HttpsError & HttpsErrorLike {
  return !!e && typeof e === 'object' && typeof (e as HttpsErrorLike).code === 'string';
}

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), {
  status,
  headers: {
    'Content-Type': 'application/json',
    // The app is not browser-hosted in production, but Expo web and the admin
    // console both call these from a browser, so preflight has to work.
    'Access-Control-Allow-Origin':  '*',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
  },
});

/**
 * Turn a map of implementations into a single Netlify request handler.
 *
 * One function rather than twenty files: Netlify's free tier meters
 * invocations, not endpoints, so there is no cost argument for splitting them,
 * and a single bundle means one cold start to warm rather than twenty.
 */
/**
 * Endpoints that may also be reached with GET.
 *
 * Everything else is POST-only, and deliberately so: a callable that changes
 * state should not be triggerable by a URL in an image tag or a link someone
 * clicks. But a liveness check is the one thing people and uptime monitors
 * reach for with a browser, and answering it with "POST only" reads as an
 * outage when the service is in fact fine.
 */
const GET_ALLOWED = new Set(['health']);

export function createHandler(impls: Record<string, CallableImpl>) {
  return async (req: Request): Promise<Response> => {
    if (req.method === 'OPTIONS') return json(204, null);

    const name = new URL(req.url).pathname.split('/').filter(Boolean).pop() ?? '';

    if (req.method !== 'POST' && !(req.method === 'GET' && GET_ALLOWED.has(name))) {
      return json(405, {
        error: {
          status: 'INVALID_ARGUMENT',
          message: `Use POST. ${name || 'This endpoint'} is a callable, not a page.`,
        },
      });
    }
    const impl = Object.prototype.hasOwnProperty.call(impls, name) ? impls[name] : undefined;
    if (!impl) {
      return json(404, { error: { status: 'NOT_FOUND', message: `No such function: ${name}` } });
    }

    // ── Authenticate ────────────────────────────────────────────────────────
    // `context.auth` is absent rather than forged when there is no usable
    // token. Every implementation already guards on that and throws
    // `unauthenticated`, so an invalid token behaves exactly as it does on
    // Firebase instead of being rejected here with a different message.
    // Netlify sets the real client address here; `x-forwarded-for` is the
    // fallback and may be a comma-separated chain, of which the first entry is
    // the client.
    const ip = req.headers.get('x-nf-client-connection-ip')
      ?? (req.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()
      ?? undefined;

    let context: CallableContext = { rawRequest: { ip: ip || undefined } };
    const header = req.headers.get('authorization') ?? '';
    const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';

    if (bearer) {
      try {
        const decoded = await admin.auth().verifyIdToken(bearer);
        context = { auth: { uid: decoded.uid, token: decoded as unknown as Record<string, unknown> } };
      } catch {
        // Expired or malformed. Deliberately not fatal here — see above.
      }
    }

    let data: unknown = {};
    try {
      const body = await req.text();
      data = body ? (JSON.parse(body) as { data?: unknown }).data ?? {} : {};
    } catch {
      return json(400, { error: { status: 'INVALID_ARGUMENT', message: 'Body must be JSON.' } });
    }

    try {
      const result = await impl(data, context);
      return json(200, { result: result ?? null });
    } catch (e) {
      if (isHttpsError(e)) {
        const code = e.code ?? 'internal';
        return json(HTTP_STATUS[code] ?? 500, {
          error: { status: code.toUpperCase().replace(/-/g, '_'), message: e.message ?? '' },
        });
      }
      // An unexpected throw. Log it in full and tell the caller nothing — the
      // same posture Firebase takes, so a stack trace never reaches a device.
      console.error(`[${name}] unhandled`, e);
      return json(500, { error: { status: 'INTERNAL', message: 'Something went wrong.' } });
    }
  };
}
