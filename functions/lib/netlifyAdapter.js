"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.createHandler = createHandler;
const adminApp_1 = __importDefault(require("./adminApp"));
/**
 * Firebase's canonical code-to-HTTP mapping.
 *
 * Kept exact rather than approximated: the app distinguishes these. A
 * `failed-precondition` is "that step is not available yet" and a
 * `permission-denied` is "that account type cannot be created here", and they
 * are shown to different people in different places.
 */
const HTTP_STATUS = {
    ok: 200,
    cancelled: 499,
    unknown: 500,
    'invalid-argument': 400,
    'deadline-exceeded': 504,
    'not-found': 404,
    'already-exists': 409,
    'permission-denied': 403,
    unauthenticated: 401,
    'resource-exhausted': 429,
    'failed-precondition': 400,
    aborted: 409,
    'out-of-range': 400,
    unimplemented: 501,
    internal: 500,
    unavailable: 503,
    'data-loss': 500,
};
function isHttpsError(e) {
    return !!e && typeof e === 'object' && typeof e.code === 'string';
}
const json = (status, body) => new Response(JSON.stringify(body), {
    status,
    headers: {
        'Content-Type': 'application/json',
        // The app is not browser-hosted in production, but Expo web and the admin
        // console both call these from a browser, so preflight has to work.
        'Access-Control-Allow-Origin': '*',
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
function createHandler(impls) {
    return async (req) => {
        var _a, _b, _c, _d, _e, _f, _g, _h, _j;
        if (req.method === 'OPTIONS')
            return json(204, null);
        if (req.method !== 'POST') {
            return json(405, { error: { status: 'INVALID_ARGUMENT', message: 'POST only.' } });
        }
        const name = (_a = new URL(req.url).pathname.split('/').filter(Boolean).pop()) !== null && _a !== void 0 ? _a : '';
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
        const ip = (_d = (_b = req.headers.get('x-nf-client-connection-ip')) !== null && _b !== void 0 ? _b : ((_c = req.headers.get('x-forwarded-for')) !== null && _c !== void 0 ? _c : '').split(',')[0].trim()) !== null && _d !== void 0 ? _d : undefined;
        let context = { rawRequest: { ip: ip || undefined } };
        const header = (_e = req.headers.get('authorization')) !== null && _e !== void 0 ? _e : '';
        const bearer = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
        if (bearer) {
            try {
                const decoded = await adminApp_1.default.auth().verifyIdToken(bearer);
                context = { auth: { uid: decoded.uid, token: decoded } };
            }
            catch (_k) {
                // Expired or malformed. Deliberately not fatal here — see above.
            }
        }
        let data = {};
        try {
            const body = await req.text();
            data = body ? (_f = JSON.parse(body).data) !== null && _f !== void 0 ? _f : {} : {};
        }
        catch (_l) {
            return json(400, { error: { status: 'INVALID_ARGUMENT', message: 'Body must be JSON.' } });
        }
        try {
            const result = await impl(data, context);
            return json(200, { result: result !== null && result !== void 0 ? result : null });
        }
        catch (e) {
            if (isHttpsError(e)) {
                const code = (_g = e.code) !== null && _g !== void 0 ? _g : 'internal';
                return json((_h = HTTP_STATUS[code]) !== null && _h !== void 0 ? _h : 500, {
                    error: { status: code.toUpperCase().replace(/-/g, '_'), message: (_j = e.message) !== null && _j !== void 0 ? _j : '' },
                });
            }
            // An unexpected throw. Log it in full and tell the caller nothing — the
            // same posture Firebase takes, so a stack trace never reaches a device.
            console.error(`[${name}] unhandled`, e);
            return json(500, { error: { status: 'INTERNAL', message: 'Something went wrong.' } });
        }
    };
}
//# sourceMappingURL=netlifyAdapter.js.map