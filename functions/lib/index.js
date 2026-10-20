"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.exportMyData = exports.requestAccountDeletion = exports.cancelSubscription = exports.stripeWebhook = exports.createCheckoutSession = exports.reassignTerritory = exports.reassignTerritoryImpl = exports.resolveFraudFlag = exports.resolveFraudFlagImpl = exports.setUserSuspended = exports.setUserSuspendedImpl = exports.rejectUser = exports.rejectUserImpl = exports.approveUser = exports.approveUserImpl = exports.setUserRole = exports.setUserRoleImpl = exports.claimFirstAdmin = exports.claimFirstAdminImpl = exports.syncMyPublicProfile = exports.syncMyPublicProfileImpl = exports.syncPublicProfile = exports.redeemInvite = exports.redeemInviteImpl = exports.validateInvite = exports.validateInviteImpl = exports.createInvite = exports.createInviteImpl = exports.onLeadCreated = exports.requestQuote = exports.requestQuoteImpl = exports.verifyProperty = exports.verifyPropertyImpl = exports.sendSMS = exports.sendSMSImpl = exports.verifyOTP = exports.verifyOTPImpl = exports.sendOTP = exports.sendOTPImpl = exports.SECRETS = void 0;
exports.stampLeadFees = stampLeadFees;
exports.writePublicProfile = writePublicProfile;
exports.syncPublicProfileFor = syncPublicProfileFor;
const functions = __importStar(require("firebase-functions"));
const admin = __importStar(require("firebase-admin"));
// Imported from the subpath rather than reached through `admin.firestore.*`:
// TypeScript's __importStar namespace copy loses the FieldValue/Timestamp
// properties, so `FieldValue` is undefined at runtime and every
// serverTimestamp() call throws.
const firestore_1 = require("firebase-admin/firestore");
const crypto_1 = require("crypto");
const twilio_1 = __importDefault(require("twilio"));
const stripe_1 = __importDefault(require("stripe"));
// Initialised in adminApp.ts, not here: Netlify has no default credentials,
// so the app needs an explicit service-account credential there and the
// ambient one everywhere else. Importing for the side effect, before any
// `admin.*` call in this module.
require("./adminApp");
const db = admin.firestore();
// ─── Secrets ──────────────────────────────────────────────────────────────────
//
// A secret set with `firebase functions:secrets:set NAME` is NOT visible to a
// function unless that function DECLARES it. Nothing here declared anything, so
// every credential resolved to the empty string in production no matter how
// correctly it had been set — and the first casualty was `claimFirstAdmin`,
// which refuses with "Admin bootstrap is not enabled." when the token is empty.
// That is the step the runbook calls the one that blocks everything else: no
// admin, so no approvals, so no vendors, so an empty catalogue.
//
// Each export below is attached to the functions that need it via
// `.runWith({ secrets: [...] })`. Adding a new credential means adding it here
// AND to every function that reads it; the failure mode for forgetting is an
// empty string at runtime, not a deploy error.
//
// Only genuine secrets belong in Secret Manager. Price ids, the Twilio sending
// number and APP_URL are public identifiers and live in `functions/.env`
// instead — see `.env.example`.
exports.SECRETS = {
    twilio: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_VERIFY_SID'],
    attom: ['ATTOM_API_KEY'],
    admin: ['ADMIN_BOOTSTRAP_TOKEN'],
    stripe: ['STRIPE_SECRET_KEY'],
};
// ─── Config accessors ─────────────────────────────────────────────────────────
//
// Read lazily, inside the handler, rather than once at module load.
//
// A secret is mounted into the environment of the container running a function
// that declared it, and index.js is loaded in every container — so a top-level
// `const TWILIO_TOKEN = process.env.TWILIO_AUTH_TOKEN` captures '' in any
// container whose function did not declare it, and captures it permanently.
// Reading at call time means the value is whatever the invoking function was
// actually granted, which is the only thing that is ever correct here.
//
// `functions.config()` is kept as a fallback only because an existing
// deployment may still carry values there. It is the retired v1 runtime config;
// new values should go to Secret Manager or `.env`.
const cfg = () => functions.config();
const twilioSid = () => { var _a; return ((_a = cfg().twilio) === null || _a === void 0 ? void 0 : _a.account_sid) || process.env.TWILIO_ACCOUNT_SID || ''; };
const twilioToken = () => { var _a; return ((_a = cfg().twilio) === null || _a === void 0 ? void 0 : _a.auth_token) || process.env.TWILIO_AUTH_TOKEN || ''; };
const twilioVerify = () => { var _a; return ((_a = cfg().twilio) === null || _a === void 0 ? void 0 : _a.verify_sid) || process.env.TWILIO_VERIFY_SID || ''; };
const twilioFrom = () => { var _a; return ((_a = cfg().twilio) === null || _a === void 0 ? void 0 : _a.phone_number) || process.env.TWILIO_PHONE_NUMBER || ''; };
const stripeSecret = () => { var _a; return ((_a = cfg().stripe) === null || _a === void 0 ? void 0 : _a.secret_key) || process.env.STRIPE_SECRET_KEY || ''; };
/** Built per invocation. Cheap, and avoids binding a client to an empty key. */
const twilioClient = () => (0, twilio_1.default)(twilioSid(), twilioToken());
const stripeClient = () => new stripe_1.default(stripeSecret(), { apiVersion: '2023-10-16' });
// ─── Abuse controls ───────────────────────────────────────────────────────────
//
// Every Twilio message costs money and every SMS goes to a real person's phone,
// so these callables need throttling. Without it an unauthenticated caller can
// loop `sendSMS` and run up the Twilio bill (toll fraud) or use the app as an
// SMS spam relay. Counters live in Firestore so they hold across instances.
/** E.164, loosely: a leading + and 8–15 digits. */
const E164 = /^\+[1-9]\d{7,14}$/;
function assertValidPhone(phone) {
    if (typeof phone !== 'string' || !E164.test(phone)) {
        throw new functions.https.HttpsError('invalid-argument', 'phoneNumber must be in E.164 format, e.g. +13035550142');
    }
    return phone;
}
/**
 * Fixed-window rate limit. Throws `resource-exhausted` once `limit` calls have
 * been made for `key` inside `windowSeconds`.
 */
async function enforceRateLimit(key, limit, windowSeconds) {
    const ref = db.collection('rateLimits').doc(key);
    const now = Date.now();
    await db.runTransaction(async (tx) => {
        var _a, _b;
        const snap = await tx.get(ref);
        const data = snap.data();
        const start = (_a = data === null || data === void 0 ? void 0 : data.windowStart) !== null && _a !== void 0 ? _a : 0;
        const count = (_b = data === null || data === void 0 ? void 0 : data.count) !== null && _b !== void 0 ? _b : 0;
        if (now - start > windowSeconds * 1000) {
            tx.set(ref, { windowStart: now, count: 1 });
            return;
        }
        if (count >= limit) {
            throw new functions.https.HttpsError('resource-exhausted', 'Too many requests. Please wait and try again.');
        }
        tx.set(ref, { windowStart: start, count: count + 1 }, { merge: true });
    });
}
// ─── Send OTP via Twilio Verify ───────────────────────────────────────────────
// Intentionally callable while unauthenticated: phone verification happens
// during signup, before an account exists. Protected by per-number and
// per-caller rate limits instead of an auth check.
const sendOTPImpl = async (data, context) => {
    var _a, _b, _c, _d;
    const phoneNumber = assertValidPhone(data === null || data === void 0 ? void 0 : data.phoneNumber);
    const caller = (_d = (_b = (_a = context.auth) === null || _a === void 0 ? void 0 : _a.uid) !== null && _b !== void 0 ? _b : (_c = context.rawRequest) === null || _c === void 0 ? void 0 : _c.ip) !== null && _d !== void 0 ? _d : 'unknown';
    await enforceRateLimit(`otp_send_num_${phoneNumber}`, 5, 60 * 60);
    await enforceRateLimit(`otp_send_ip_${caller}`, 15, 60 * 60);
    try {
        await twilioClient().verify.v2.services(twilioVerify()).verifications.create({
            to: phoneNumber, channel: 'sms',
        });
        return { success: true };
    }
    catch (e) {
        functions.logger.error('[sendOTP] Twilio error', { code: e.code, message: e.message });
        // Don't echo the provider message back to the client — it can leak account detail.
        throw new functions.https.HttpsError('internal', 'Could not send verification code.');
    }
};
exports.sendOTPImpl = sendOTPImpl;
/** Firebase target. Netlify runs sendOTPImpl through netlifyAdapter. */
exports.sendOTP = functions.runWith({ secrets: [...exports.SECRETS.twilio] }).https.onCall(exports.sendOTPImpl);
// ─── Verify OTP ───────────────────────────────────────────────────────────────
// Rate-limited per number so a 6-digit code cannot be brute-forced (10^6 space,
// but 10 tries/hour makes that hopeless).
const verifyOTPImpl = async (data) => {
    const phoneNumber = assertValidPhone(data === null || data === void 0 ? void 0 : data.phoneNumber);
    const code = typeof (data === null || data === void 0 ? void 0 : data.code) === 'string' ? data.code : '';
    if (!/^\d{4,10}$/.test(code)) {
        throw new functions.https.HttpsError('invalid-argument', 'code must be numeric.');
    }
    await enforceRateLimit(`otp_check_${phoneNumber}`, 10, 60 * 60);
    try {
        const check = await twilioClient().verify.v2.services(twilioVerify()).verificationChecks.create({
            to: phoneNumber, code,
        });
        return { valid: check.status === 'approved' };
    }
    catch (e) {
        functions.logger.error('[verifyOTP] Twilio error', { code: e.code, message: e.message });
        // A rejected code is an expected outcome, not a server fault.
        return { valid: false, reason: 'invalid_or_expired' };
    }
};
exports.verifyOTPImpl = verifyOTPImpl;
/** Firebase target. Netlify runs verifyOTPImpl through netlifyAdapter. */
exports.verifyOTP = functions.runWith({ secrets: [...exports.SECRETS.twilio] }).https.onCall(exports.verifyOTPImpl);
// ─── Send plain SMS ───────────────────────────────────────────────────────────
// Requires auth: this one is only ever used by a signed-in realtor contacting
// their own buyer. Previously it had no guard, so anyone who knew the project ID
// could send arbitrary texts to arbitrary numbers on our Twilio bill.
const sendSMSImpl = async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
    }
    const to = assertValidPhone(data === null || data === void 0 ? void 0 : data.to);
    const message = typeof (data === null || data === void 0 ? void 0 : data.message) === 'string' ? data.message.trim() : '';
    if (!message || message.length > 480) {
        throw new functions.https.HttpsError('invalid-argument', 'message must be 1–480 characters.');
    }
    // Only *approved, unsuspended* realtors and admins send outbound SMS.
    // Checking the role alone was an open relay: creating a `users` doc with
    // `role: 'realtor'` needs no approval, so anyone could sign up and send 50
    // messages a day to arbitrary numbers on our Twilio account — SMS spam and a
    // toll-fraud bill, repeatable per free signup.
    const senderSnap = await db.collection('users').doc(context.auth.uid).get();
    const sender = senderSnap.data();
    const role = sender === null || sender === void 0 ? void 0 : sender.role;
    if (!['realtor', 'admin'].includes(role)) {
        throw new functions.https.HttpsError('permission-denied', 'Not permitted to send SMS.');
    }
    if (role !== 'admin' && ((sender === null || sender === void 0 ? void 0 : sender.approved) !== true || (sender === null || sender === void 0 ? void 0 : sender.suspended) === true)) {
        throw new functions.https.HttpsError('permission-denied', 'Your account is not approved to send messages.');
    }
    await enforceRateLimit(`sms_${context.auth.uid}`, 50, 24 * 60 * 60);
    try {
        await twilioClient().messages.create({ body: message, from: twilioFrom(), to });
        functions.logger.info('[sendSMS] sent', { uid: context.auth.uid });
        return { success: true };
    }
    catch (e) {
        functions.logger.error('[sendSMS] Twilio error', { code: e.code, message: e.message });
        throw new functions.https.HttpsError('internal', 'Could not send message.');
    }
};
exports.sendSMSImpl = sendSMSImpl;
/** Firebase target. Netlify runs sendSMSImpl through netlifyAdapter. */
exports.sendSMS = functions.runWith({ secrets: [...exports.SECRETS.twilio] }).https.onCall(exports.sendSMSImpl);
// ─── Property verification (ATTOM) ────────────────────────────────────────────
// Moved server-side so the billable ATTOM key stops shipping in the app bundle.
const verifyPropertyImpl = async (data, context) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k, _l, _m, _o, _p, _q, _r, _s, _t, _u, _v, _w, _x, _y, _z, _0;
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
    }
    const address = typeof (data === null || data === void 0 ? void 0 : data.address) === 'string' ? data.address.trim() : '';
    const zip = typeof (data === null || data === void 0 ? void 0 : data.zip) === 'string' ? data.zip.trim() : '';
    if (!address || !zip) {
        throw new functions.https.HttpsError('invalid-argument', 'address and zip are required.');
    }
    await enforceRateLimit(`attom_${context.auth.uid}`, 100, 24 * 60 * 60);
    const apiKey = ((_a = cfg().attom) === null || _a === void 0 ? void 0 : _a.api_key) || process.env.ATTOM_API_KEY || '';
    if (!apiKey) {
        functions.logger.error('[verifyProperty] ATTOM key not configured');
        return null;
    }
    try {
        const params = new URLSearchParams({ address1: address, address2: zip });
        const res = await fetch(`https://api.gateway.attomdata.com/propertyapi/v1.0.0/property/basicprofile?${params}`, { headers: { apikey: apiKey, Accept: 'application/json' } });
        if (!res.ok)
            return null;
        const json = (await res.json());
        const prop = (_b = json === null || json === void 0 ? void 0 : json.property) === null || _b === void 0 ? void 0 : _b[0];
        if (!prop)
            return null;
        return {
            address: (_d = (_c = prop.address) === null || _c === void 0 ? void 0 : _c.oneLine) !== null && _d !== void 0 ? _d : address,
            city: (_f = (_e = prop.address) === null || _e === void 0 ? void 0 : _e.locality) !== null && _f !== void 0 ? _f : '',
            state: (_h = (_g = prop.address) === null || _g === void 0 ? void 0 : _g.countrySubd) !== null && _h !== void 0 ? _h : '',
            zip: (_k = (_j = prop.address) === null || _j === void 0 ? void 0 : _j.postal1) !== null && _k !== void 0 ? _k : zip,
            bedrooms: (_o = (_m = (_l = prop.building) === null || _l === void 0 ? void 0 : _l.rooms) === null || _m === void 0 ? void 0 : _m.beds) !== null && _o !== void 0 ? _o : 0,
            bathrooms: (_r = (_q = (_p = prop.building) === null || _p === void 0 ? void 0 : _p.rooms) === null || _q === void 0 ? void 0 : _q.bathsTotal) !== null && _r !== void 0 ? _r : 0,
            sqft: (_u = (_t = (_s = prop.building) === null || _s === void 0 ? void 0 : _s.size) === null || _t === void 0 ? void 0 : _t.livingSize) !== null && _u !== void 0 ? _u : 0,
            yearBuilt: (_w = (_v = prop.summary) === null || _v === void 0 ? void 0 : _v.yearBuilt) !== null && _w !== void 0 ? _w : 0,
            lastSaleDate: (_y = (_x = prop.sale) === null || _x === void 0 ? void 0 : _x.saleAmountDate) !== null && _y !== void 0 ? _y : '',
            lastSaleAmt: (_0 = (_z = prop.sale) === null || _z === void 0 ? void 0 : _z.saleamt) !== null && _0 !== void 0 ? _0 : 0,
            verified: true,
        };
    }
    catch (e) {
        functions.logger.error('[verifyProperty] ATTOM error', { message: e.message });
        return null;
    }
};
exports.verifyPropertyImpl = verifyPropertyImpl;
/** Firebase target. Netlify runs verifyPropertyImpl through netlifyAdapter. */
exports.verifyProperty = functions.runWith({ secrets: [...exports.SECRETS.attom] }).https.onCall(exports.verifyPropertyImpl);
/**
 * A buyer asks a vendor for a quote. This is the product's core action.
 *
 * It has to be a callable rather than a client write, for three reasons:
 *   * the Firestore rules forbid a device write to `leads` outright, and rightly
 *     so — a lead carries billing fields;
 *   * the buyer must not choose their own `realtorId`, because that attribution
 *     decides who gets paid the referral share;
 *   * the vendor has to be checked as real and currently approved, or a buyer
 *     could raise a lead against a suspended or non-existent listing.
 *
 * Until this existed, the "Get Quote" flow was an animation. The screen told the
 * buyer "Your info has been sent" and "$50 Discount Confirmed", and no lead was
 * ever written — so vendor inboxes stayed empty and the $30/lead fee never fired.
 */
const requestQuoteImpl = async (data, context) => {
    var _a, _b, _c, _d, _e, _f, _g, _h, _j, _k;
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
    }
    const uid = context.auth.uid;
    /**
     * The `vendors` document id, which is the vendor's minted `vendorId`.
     *
     * It is called `serviceId` because that is the name the buyer screens use for
     * a catalogue entry (`Service.id` is the listing's document id). It is NOT the
     * service *category* slug like 'security' — those live in
     * `data/serviceCategories.ts` and are stored on the vendor's user doc.
     */
    const serviceId = typeof (data === null || data === void 0 ? void 0 : data.serviceId) === 'string' ? data.serviceId.trim() : '';
    if (!serviceId) {
        throw new functions.https.HttpsError('invalid-argument', 'A vendor is required.');
    }
    const buyerSnap = await db.collection('users').doc(uid).get();
    const buyer = buyerSnap.data();
    if (!buyer || buyer.role !== 'buyer') {
        throw new functions.https.HttpsError('permission-denied', 'Only buyers can request quotes.');
    }
    // Generous, but enough to stop a loop spamming a vendor's inbox and their
    // lead-fee bill.
    await enforceRateLimit(`quote_${uid}`, 20, 24 * 60 * 60);
    const vendorSnap = await db.collection('vendors').doc(serviceId).get();
    const vendor = vendorSnap.data();
    if (!vendorSnap.exists || (vendor === null || vendor === void 0 ? void 0 : vendor.approved) !== true) {
        throw new functions.https.HttpsError('not-found', 'That vendor is not currently accepting requests.');
    }
    const profile = ((_a = buyer.profile) !== null && _a !== void 0 ? _a : {});
    const buyerName = [profile.firstName, profile.lastName]
        .filter((s) => typeof s === 'string' && s)
        .join(' ') || buyer.name || '';
    // One open request per buyer+vendor: tapping twice should not bill the vendor
    // twice, and a duplicate row reads as two different buyers in their inbox.
    const existing = await db.collection('leads')
        .where('buyerUid', '==', uid)
        .where('vendorId', '==', serviceId)
        .where('status', 'in', ['vendor_selected', 'vendor_contacted', 'quoted'])
        .limit(1)
        .get();
    if (!existing.empty) {
        return { ok: true, leadId: existing.docs[0].id, alreadyRequested: true };
    }
    const referrerUid = typeof buyer.invitedByUid === 'string' ? buyer.invitedByUid : '';
    /**
     * The referring realtor's minted `realtorId`, resolved from the server's
     * record of who invited this buyer.
     *
     * `referrerUid` alone does not make the lead reachable by the realtor who
     * generated it: `fetchRealtorDashboard` queries `where('realtorId', '==', …)`
     * and the Firestore `isParty()` rule matches buyerUid/realtorId/vendorId but
     * not `referrerUid`. Stamping only `referrerUid` meant a realtor could
     * neither read nor count their own leads — permanently, for every new one.
     *
     * It is read off the *referrer's* user document rather than the buyer's: role
     * ids are identity, minted by `approveUser` on professional accounts only, so
     * a buyer never carries one.
     */
    let referrerRealtorId = '';
    if (referrerUid) {
        try {
            const referrerSnap = await db.collection('users').doc(referrerUid).get();
            const id = (_b = referrerSnap.data()) === null || _b === void 0 ? void 0 : _b.realtorId;
            if (typeof id === 'string' && id) {
                referrerRealtorId = id;
            }
            else {
                // No id yet (the referrer is still pending approval) or a historical
                // inspector account. Attribution is degraded, not fatal — the buyer is
                // not at fault for their realtor's account state, so the quote still
                // goes through and the gap is logged for follow-up.
                functions.logger.warn('[requestQuote] referrer has no realtorId', { uid, referrerUid });
            }
        }
        catch (e) {
            // Same reasoning: a failed attribution lookup must not cost the vendor a
            // lead or the buyer their quote.
            functions.logger.error('[requestQuote] could not resolve referrer', {
                uid, referrerUid, message: e === null || e === void 0 ? void 0 : e.message,
            });
        }
    }
    const ref = await db.collection('leads').add(Object.assign(Object.assign(Object.assign({ buyerUid: uid, buyerName, buyerPhone: (_d = (_c = profile.phone) !== null && _c !== void 0 ? _c : buyer.phone) !== null && _d !== void 0 ? _d : '', buyerEmail: (_f = (_e = profile.email) !== null && _e !== void 0 ? _e : buyer.email) !== null && _f !== void 0 ? _f : '', propertyAddress: (_g = profile.address) !== null && _g !== void 0 ? _g : '', walkThrough: (_h = profile.walkThrough) !== null && _h !== void 0 ? _h : '', closingDate: (_j = profile.closingDate) !== null && _j !== void 0 ? _j : '', vendorId: serviceId, vendorUid: (_k = vendor.uid) !== null && _k !== void 0 ? _k : '' }, (referrerUid ? { referrerUid } : {})), (referrerRealtorId ? { realtorId: referrerRealtorId } : {})), { status: 'vendor_selected', source: 'buyer_app', createdAt: firestore_1.FieldValue.serverTimestamp(), updatedAt: firestore_1.FieldValue.serverTimestamp() }));
    // Stamp the fee here rather than relying on the onCreate trigger, which does
    // not exist on Netlify. On Firebase the trigger also fires; `stampLeadFees`
    // is idempotent so whichever arrives second is a no-op.
    //
    // Awaited deliberately: the buyer's confirmation screen reads the lead back
    // immediately, and a lead with no `leadFee` reads as $0 in the vendor's
    // inbox until the next write.
    await stampLeadFees(ref);
    functions.logger.info('[requestQuote] lead created', { uid, serviceId, leadId: ref.id });
    return { ok: true, leadId: ref.id, alreadyRequested: false };
};
exports.requestQuoteImpl = requestQuoteImpl;
/** Firebase target. Netlify runs requestQuoteImpl through netlifyAdapter. */
exports.requestQuote = functions.https.onCall(exports.requestQuoteImpl);
// ─── Stamp lead fees server-side ──────────────────────────────────────────────
// The client no longer writes leadFee/inspectorEarning (and the Firestore rules
// reject it), because a device that sets its own fee can bill itself $0.
const LEAD_FEE_CENTS = 3000; // $30 per converted lead
const INSPECTOR_SHARE_PCT = 0.8;
/**
 * Stamp the fee fields on a newly created lead.
 *
 * Extracted from the Firestore trigger because triggers are a Firebase-native
 * mechanism with no Netlify equivalent — nothing there can subscribe to a
 * database write. `requestQuote` calls this directly after creating the lead,
 * so the behaviour is identical on both hosts.
 *
 * Idempotent on purpose. On Firebase BOTH paths run: the explicit call from
 * `requestQuote` and the trigger below, which still fires. Without the guard
 * that is two writes per lead with the same values — harmless but wasteful,
 * and it would double the `updatedAt` churn on a document the vendor dashboard
 * watches.
 */
async function stampLeadFees(ref, existing) {
    if (existing && existing.leadFee !== undefined)
        return;
    const fee = LEAD_FEE_CENTS;
    await ref.update({
        leadFee: fee,
        inspectorEarning: Math.round(fee * INSPECTOR_SHARE_PCT),
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    functions.logger.info('[stampLeadFees] fees stamped', { leadId: ref.id, fee });
}
/**
 * Firebase target. Retained as a safety net rather than as the primary path:
 * if a lead is ever created by something other than `requestQuote` — a
 * migration script, a console edit — it still gets its fee on Firebase.
 * Netlify has no such net, which is one reason the rules forbid client writes
 * to `leads` outright.
 */
exports.onLeadCreated = functions.firestore
    .document('leads/{leadId}')
    .onCreate(async (snap) => {
    await stampLeadFees(snap.ref, snap.data());
});
// ─── Create or get Stripe customer ────────────────────────────────────────────
async function getOrCreateStripeCustomer(uid, email, name) {
    const userRef = db.collection('users').doc(uid);
    const userSnap = await userRef.get();
    const userData = userSnap.data() || {};
    if (userData.stripeCustomerId) {
        return userData.stripeCustomerId;
    }
    const customer = await stripeClient().customers.create({ email, name, metadata: { uid } });
    await userRef.update({ stripeCustomerId: customer.id });
    return customer.id;
}
// ─── Create PaymentIntent for subscription ────────────────────────────────────
// Called by the app before showing the Stripe payment sheet.
// ─────────────────────────────────────────────────────────────────────────────
// `createPaymentIntent` and `activateSubscription` were removed here.
//
// They predated Stripe Checkout and nothing in the app called them, but being
// exported meant they were deployed as public callables that any signed-in user
// could invoke. Each one:
//   * never verified the PaymentIntent belonged to the caller (`pi.metadata.uid`
//     was stamped and then never compared to `context.auth.uid`);
//   * had no idempotency, so one succeeded PaymentIntent could be replayed to
//     create any number of live monthly subscriptions;
//   * charged the PaymentIntent up front and then created a subscription that
//     invoices immediately, double-charging the first month;
//   * used amounts that contradicted `PLANS` in stripe.ts ($99/$49 vs
//     $29.99/$19.99), and created subscriptions with no metadata, so the webhook
//     could not resolve them and `subscriptionRate` was never written;
//   * had no rate limit and no role check, so a buyer could subscribe.
//
// Billing now runs through `createCheckoutSession` (Stripe-hosted, price looked
// up server-side) and `stripeWebhook`.
// ─────────────────────────────────────────────────────────────────────────────
// ─── Invite codes ────────────────────────────────────────────────────────────
/** How long an unredeemed invite stays valid. */
const INVITE_TTL_DAYS = 90;
/**
 * Code alphabet with the visually ambiguous characters removed (no I, O, 0, 1).
 * Invite codes get read aloud over the phone and typed by hand.
 */
const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
function generateInviteCode() {
    let body = '';
    for (let i = 0; i < 5; i++) {
        body += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
    }
    return `RSC-${body}`;
}
const createInviteImpl = async (data, context) => {
    var _a, _b, _c, _d;
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
    }
    const snap = await db.collection('users').doc(context.auth.uid).get();
    const me = snap.data();
    if (!me || me.role !== 'realtor') {
        throw new functions.https.HttpsError('permission-denied', 'Only realtors can invite buyers.');
    }
    if (me.approved !== true) {
        throw new functions.https.HttpsError('failed-precondition', 'Your account is still pending approval.');
    }
    // Suspension has to block this too, or a suspended professional keeps minting
    // buyer invites and attributing new buyers to themselves.
    if (me.suspended === true) {
        throw new functions.https.HttpsError('permission-denied', 'Your account is suspended.');
    }
    await enforceRateLimit(`invite_${context.auth.uid}`, 40, 24 * 60 * 60);
    const buyerName = typeof (data === null || data === void 0 ? void 0 : data.buyerName) === 'string'
        ? data.buyerName.trim().slice(0, 80)
        : '';
    // Retry on the astronomically unlikely code collision.
    for (let attempt = 0; attempt < 5; attempt++) {
        const code = generateInviteCode();
        const ref = db.collection('invites').doc(code);
        try {
            const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86400000);
            await ref.create(Object.assign(Object.assign({ code, createdByUid: context.auth.uid, createdByName: (_a = me.name) !== null && _a !== void 0 ? _a : '', createdByRole: me.role, brokerage: (_c = (_b = me.brokerage) !== null && _b !== void 0 ? _b : me.company) !== null && _c !== void 0 ? _c : '', phone: (_d = me.phone) !== null && _d !== void 0 ? _d : '' }, (buyerName ? { buyerName } : {})), { expiresAt: firestore_1.Timestamp.fromDate(expiresAt), createdAt: firestore_1.FieldValue.serverTimestamp() }));
            functions.logger.info('[createInvite] issued', { uid: context.auth.uid, code });
            return { code, expiresAt: expiresAt.toISOString() };
        }
        catch (e) {
            // ALREADY_EXISTS -> collision; anything else is a real failure.
            if ((e === null || e === void 0 ? void 0 : e.code) !== 6)
                throw e;
        }
    }
    throw new functions.https.HttpsError('internal', 'Could not allocate an invite code.');
};
exports.createInviteImpl = createInviteImpl;
/** Firebase target. Netlify runs createInviteImpl through netlifyAdapter. */
exports.createInvite = functions.https.onCall(exports.createInviteImpl);
/** Look up an invite without consuming it, so the UI can fail fast. */
const validateInviteImpl = async (data) => {
    var _a, _b, _c, _d, _e;
    const code = typeof (data === null || data === void 0 ? void 0 : data.code) === 'string' ? data.code.trim().toUpperCase() : '';
    if (!code) {
        throw new functions.https.HttpsError('invalid-argument', 'A code is required.');
    }
    await enforceRateLimit(`invite_check_${code}`, 20, 60 * 60);
    const snap = await db.collection('invites').doc(code).get();
    if (!snap.exists) {
        throw new functions.https.HttpsError('not-found', 'That invite code was not recognised.');
    }
    const invite = snap.data();
    if (invite.redeemedByUid) {
        throw new functions.https.HttpsError('failed-precondition', 'That code has already been used.');
    }
    if (((_b = (_a = invite.expiresAt) === null || _a === void 0 ? void 0 : _a.toDate) === null || _b === void 0 ? void 0 : _b.call(_a)) && invite.expiresAt.toDate() < new Date()) {
        throw new functions.https.HttpsError('failed-precondition', 'That code has expired.');
    }
    // Only non-sensitive detail, so the buyer can confirm who invited them.
    return {
        valid: true,
        invitedByName: (_c = invite.createdByName) !== null && _c !== void 0 ? _c : '',
        invitedByRole: (_d = invite.createdByRole) !== null && _d !== void 0 ? _d : '',
        brokerage: (_e = invite.brokerage) !== null && _e !== void 0 ? _e : '',
    };
};
exports.validateInviteImpl = validateInviteImpl;
/** Firebase target. Netlify runs validateInviteImpl through netlifyAdapter. */
exports.validateInvite = functions.https.onCall(exports.validateInviteImpl);
/**
 * Consume an invite and create the buyer's profile.
 *
 * The caller must already be authenticated: the client creates the Firebase Auth
 * user first, then calls this to claim the code. The transaction is what
 * guarantees a code onboards exactly one buyer.
 */
const redeemInviteImpl = async (data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
    }
    const code = typeof (data === null || data === void 0 ? void 0 : data.code) === 'string' ? data.code.trim().toUpperCase() : '';
    const name = typeof (data === null || data === void 0 ? void 0 : data.name) === 'string' ? data.name.trim().slice(0, 120) : '';
    if (!code || !name) {
        throw new functions.https.HttpsError('invalid-argument', 'code and name are required.');
    }
    const uid = context.auth.uid;
    const inviteRef = db.collection('invites').doc(code);
    const userRef = db.collection('users').doc(uid);
    // Codes are one-time, but before this limit *accounts* were not one-code:
    // nothing stopped a caller walking a list of codes to find a live one.
    await enforceRateLimit(`redeem_${uid}`, 5, 60 * 60);
    const user = await db.runTransaction(async (tx) => {
        var _a, _b, _c;
        // Both reads first: a Firestore transaction rejects a read issued after a
        // write.
        const [inviteSnap, existingSnap] = await Promise.all([
            tx.get(inviteRef),
            tx.get(userRef),
        ]);
        // An account may be established exactly once.
        //
        // This callable writes with `{ merge: true }` through the Admin SDK, so the
        // `invitedByUid` deny-list in firestore.rules never applied to it — that
        // list stops the *device* rewriting attribution, not a second call to this
        // function. Without this guard:
        //
        //  * a buyer could redeem another realtor's code and silently re-point
        //    their own attribution, so a realtor could capture a rival's buyer
        //    simply by getting a code in front of them;
        //  * an approved professional could redeem any code and become
        //    `role: 'buyer'` while `merge` preserved their minted `realtorId` —
        //    making one account both the buyer and the referrer on every lead it
        //    then generated.
        const existing = existingSnap.data();
        if (existing === null || existing === void 0 ? void 0 : existing.role) {
            throw new functions.https.HttpsError('failed-precondition', existing.role === 'buyer'
                ? 'This account has already joined with an invite code.'
                : 'This account is registered as a professional and cannot join as a buyer.');
        }
        if (!inviteSnap.exists) {
            throw new functions.https.HttpsError('not-found', 'That invite code was not recognised.');
        }
        const invite = inviteSnap.data();
        if (invite.redeemedByUid) {
            throw new functions.https.HttpsError('failed-precondition', 'That code has already been used.');
        }
        if (((_b = (_a = invite.expiresAt) === null || _a === void 0 ? void 0 : _a.toDate) === null || _b === void 0 ? void 0 : _b.call(_a)) && invite.expiresAt.toDate() < new Date()) {
            throw new functions.https.HttpsError('failed-precondition', 'That code has expired.');
        }
        const newUser = {
            uid,
            email: (_c = context.auth.token.email) !== null && _c !== void 0 ? _c : '',
            role: 'buyer',
            name,
            // Buyers need no vetting: the role carries no privileges beyond their own
            // record. Set here rather than client-side so the rules stay strict.
            approved: true,
            onboarded: false,
            invitedByUid: invite.createdByUid,
            invitedByRole: invite.createdByRole,
            createdAt: firestore_1.FieldValue.serverTimestamp(),
        };
        tx.set(userRef, newUser, { merge: true });
        tx.update(inviteRef, {
            redeemedByUid: uid,
            redeemedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        return newUser;
    });
    functions.logger.info('[redeemInvite] redeemed', { uid, code });
    // createdAt is a server sentinel in the transaction; null it for the wire.
    return { user: Object.assign(Object.assign({}, user), { createdAt: null }) };
};
exports.redeemInviteImpl = redeemInviteImpl;
/** Firebase target. Netlify runs redeemInviteImpl through netlifyAdapter. */
exports.redeemInvite = functions.https.onCall(exports.redeemInviteImpl);
// ─────────────────────────────────────────────────────────────────────────────
// Public profile projection
//
// Buyers need their realtor's name, brokerage and phone for the attribution bar
// that runs through every buyer screen. They must not get the rest of the `users`
// document, which holds email, Stripe customer ids and subscription state.
//
// So `users` stays private and this trigger maintains a thin, safe projection.
// Doing it server-side means the projection cannot drift from the source or be
// written by a client.
// ─────────────────────────────────────────────────────────────────────────────
const PUBLIC_ROLES = ['realtor', 'vendor'];
function initialsOf(name) {
    return name
        .split(' ')
        .map((w) => { var _a; return (_a = w[0]) !== null && _a !== void 0 ? _a : ''; })
        .join('')
        .toUpperCase()
        .slice(0, 2);
}
/**
 * Write (or remove) the public projection for one user.
 *
 * Extracted from the Firestore trigger for the same reason as `stampLeadFees`:
 * Netlify cannot subscribe to database writes, so every path that changes a
 * projected field has to say so explicitly.
 *
 * Takes the document data rather than reading it, so the trigger can pass what
 * it already has. `syncPublicProfileFor` below is the convenience wrapper for
 * callers that have only a uid.
 */
async function writePublicProfile(uid, after) {
    var _a, _b, _c, _d, _e;
    const ref = db.collection('publicProfiles').doc(uid);
    // Deleted, or not a role anyone else needs to look up — drop the projection.
    if (!after || !PUBLIC_ROLES.includes(after.role)) {
        await ref.delete().catch(() => undefined);
        return;
    }
    const name = (_a = after.name) !== null && _a !== void 0 ? _a : '';
    await ref.set({
        uid,
        role: after.role,
        name,
        initials: initialsOf(name),
        brokerage: (_c = (_b = after.brokerage) !== null && _b !== void 0 ? _b : after.company) !== null && _c !== void 0 ? _c : '',
        phone: (_d = after.phone) !== null && _d !== void 0 ? _d : '',
        // Buyers see their own professional's intro video, so it belongs in the
        // safe projection rather than requiring a read of the users document.
        welcomeVideoUrl: (_e = after.welcomeVideoUrl) !== null && _e !== void 0 ? _e : '',
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    }, { merge: true });
}
/** Re-read a user and refresh their projection. For callers holding only a uid. */
async function syncPublicProfileFor(uid) {
    const snap = await db.collection('users').doc(uid).get();
    await writePublicProfile(uid, snap.exists ? snap.data() : null);
}
/**
 * Firebase target.
 *
 * Keeps its own change detection, which the explicit callers cannot have:
 * `onWrite` fires for every user update including subscription and billing
 * changes that touch nothing public, and without this guard that is a wasted
 * projection write on each one.
 *
 * Note the comparison must name every projected field. A field added to the
 * projection but not to this list is written once and then never updated
 * again — the realtor changes it, nothing public changes, and nobody sees an
 * error. That already happened once with `welcomeVideoUrl`.
 */
exports.syncPublicProfile = functions.firestore
    .document('users/{uid}')
    .onWrite(async (change, context) => {
    var _a, _b;
    const { uid } = context.params;
    const after = change.after.exists ? change.after.data() : null;
    if (after && change.before.exists) {
        const prev = change.before.data();
        const unchanged = prev.name === after.name &&
            prev.phone === after.phone &&
            ((_a = prev.brokerage) !== null && _a !== void 0 ? _a : prev.company) === ((_b = after.brokerage) !== null && _b !== void 0 ? _b : after.company) &&
            prev.welcomeVideoUrl === after.welcomeVideoUrl &&
            prev.role === after.role;
        if (unchanged)
            return;
    }
    await writePublicProfile(uid, after);
});
/**
 * Refresh the caller's own public projection.
 *
 * The gap this closes: on Firebase the trigger above catches every write to a
 * user document, including the ones the APP makes directly — `signUpPro`
 * creating the account and `updateProfile` changing a name or phone number.
 * Netlify has no trigger, and those writes never touch a server, so there is
 * no hook to hang a sync on. Without this a realtor could change their name
 * and buyers would keep seeing the old one, indefinitely, with no error.
 *
 * Scoped to the caller's own uid and takes no parameters — it cannot be used
 * to touch anyone else's projection, and it needs no admin check because
 * refreshing your own projection from your own user document grants nothing.
 */
const syncMyPublicProfileImpl = async (_data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
    }
    await syncPublicProfileFor(context.auth.uid);
    return { ok: true };
};
exports.syncMyPublicProfileImpl = syncMyPublicProfileImpl;
exports.syncMyPublicProfile = functions.https.onCall(exports.syncMyPublicProfileImpl);
/** Assert the caller is an approved admin, and return who they are. */
async function assertAdmin(context) {
    var _a;
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
    }
    const snap = await db.collection('users').doc(context.auth.uid).get();
    const me = snap.data();
    if (!me || me.role !== 'admin') {
        throw new functions.https.HttpsError('permission-denied', 'Admin only.');
    }
    return { uid: context.auth.uid, name: (_a = me.name) !== null && _a !== void 0 ? _a : 'Admin' };
}
/**
 * Append to the audit log.
 *
 * Deliberately never throws: losing an audit entry is bad, but failing the action
 * the operator just took because the log write failed is worse and more confusing.
 * A failure is logged for follow-up instead.
 */
async function audit(entry) {
    var _a, _b, _c;
    try {
        await db.collection('auditLog').add({
            action: entry.action,
            actorUid: entry.actor.uid,
            actorName: entry.actor.name,
            targetUid: (_a = entry.targetUid) !== null && _a !== void 0 ? _a : null,
            targetName: (_b = entry.targetName) !== null && _b !== void 0 ? _b : null,
            detail: (_c = entry.detail) !== null && _c !== void 0 ? _c : null,
            at: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    catch (e) {
        functions.logger.error('[audit] failed to record event', {
            action: entry.action, message: e.message,
        });
    }
}
/**
 * Promote the calling user to admin — once, when the platform has no admin yet.
 *
 * Why this has to exist: `approveUser` requires an admin, the Firestore rules
 * make `role` and `approved` server-only, and signup can only create
 * realtor/vendor. So on a fresh project *every* professional signup
 * would sit in the approval queue forever with nobody able to clear it. This is
 * the one-time seam that breaks that deadlock.
 *
 * Two independent locks, because a callable that grants admin is the most
 * dangerous endpoint in the system:
 *
 *   1. A shared secret from functions config. Without it configured, the
 *      endpoint is disabled outright rather than open.
 *   2. Zero existing admins. After the first admin exists this always fails,
 *      so the endpoint cannot be replayed to add a second one — further admins
 *      are promoted by an existing admin through `setUserRole`.
 *
 * Set the secret, call it once from the app's Admin Login, then unset it:
 *
 *   firebase functions:config:set admin.bootstrap_token="$(openssl rand -hex 24)"
 *   firebase functions:config:unset admin.bootstrap_token
 */
/**
 * Split from its wrapper so the same code can run on Firebase and on Netlify.
 *
 * The implementation is a plain `(data, context)` function with no knowledge
 * of its host. `functions.https.onCall` wraps it below for Firebase;
 * `netlifyAdapter` wraps it for HTTP. Neither changes a line of the logic.
 */
const claimFirstAdminImpl = async (data, context) => {
    var _a, _b, _c;
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Create an account and sign in first.');
    }
    const expected = ((_a = cfg().admin) === null || _a === void 0 ? void 0 : _a.bootstrap_token)
        || process.env.ADMIN_BOOTSTRAP_TOKEN
        || '';
    if (!expected) {
        throw new functions.https.HttpsError('failed-precondition', 'Admin bootstrap is not enabled.');
    }
    const provided = typeof (data === null || data === void 0 ? void 0 : data.token) === 'string' ? data.token : '';
    // Length check first so the comparison below cannot leak length by timing.
    if (provided.length !== expected.length || provided !== expected) {
        functions.logger.warn('[claimFirstAdmin] bad token', { uid: context.auth.uid });
        throw new functions.https.HttpsError('permission-denied', 'Invalid token.');
    }
    const existing = await db.collection('users')
        .where('role', '==', 'admin')
        .limit(1)
        .get();
    if (!existing.empty) {
        throw new functions.https.HttpsError('already-exists', 'An admin already exists. Ask them to grant you access.');
    }
    const ref = db.collection('users').doc(context.auth.uid);
    const snap = await ref.get();
    if (!snap.exists) {
        throw new functions.https.HttpsError('failed-precondition', 'Finish creating your account first.');
    }
    const me = snap.data();
    await ref.update({
        role: 'admin',
        approved: true,
        suspended: false,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    const actor = { uid: context.auth.uid, name: (_b = me.name) !== null && _b !== void 0 ? _b : 'Admin' };
    await audit({
        action: 'admin.bootstrap',
        actor,
        targetUid: context.auth.uid,
        targetName: (_c = me.name) !== null && _c !== void 0 ? _c : '',
        detail: 'First admin claimed via bootstrap token',
    });
    functions.logger.info('[claimFirstAdmin] promoted', { uid: context.auth.uid });
    return { ok: true };
};
exports.claimFirstAdminImpl = claimFirstAdminImpl;
/** Firebase target. The Netlify target wraps the same impl in netlify/api.ts. */
exports.claimFirstAdmin = functions
    .runWith({ secrets: [...exports.SECRETS.admin] })
    .https.onCall(exports.claimFirstAdminImpl);
/**
 * Grant or revoke admin on another account.
 *
 * Kept separate from `claimFirstAdmin`: once one admin exists, adding more is a
 * normal audited admin action rather than a bootstrap.
 */
const setUserRoleImpl = async (data, context) => {
    var _a, _b;
    const actor = await assertAdmin(context);
    const uid = typeof (data === null || data === void 0 ? void 0 : data.uid) === 'string' ? data.uid : '';
    const role = typeof (data === null || data === void 0 ? void 0 : data.role) === 'string' ? data.role : '';
    if (!uid || !['admin', 'realtor', 'vendor', 'buyer'].includes(role)) {
        throw new functions.https.HttpsError('invalid-argument', 'uid and a valid role are required.');
    }
    // Losing the last admin would lock the platform out of its own approvals
    // queue, exactly the deadlock claimFirstAdmin exists to escape.
    const snap = await db.collection('users').doc(uid).get();
    if (!snap.exists) {
        throw new functions.https.HttpsError('not-found', 'No such user.');
    }
    const target = snap.data();
    if (target.role === 'admin' && role !== 'admin') {
        const admins = await db.collection('users').where('role', '==', 'admin').get();
        if (admins.size <= 1) {
            throw new functions.https.HttpsError('failed-precondition', 'This is the only admin — promote someone else first.');
        }
    }
    // A role that carries an id needs one minted here, not just on approval.
    //
    // This is the migration path off the retired inspector role: those accounts
    // are already `approved: true`, so `approveUser` returns `alreadyApproved`
    // and exits before its minting branch. Without this the account becomes a
    // realtor with no `realtorId` — and nothing else in the backend can ever
    // give it one. The consequence is silent and permanent: `requestQuote`
    // finds no id on the referrer and stamps `referrerUid` alone, and
    // `fetchRealtorDashboard` bails without an id, so every lead that realtor
    // generates is invisible to them and their "Leads Generated" reads 0 forever.
    const idField = roleIdField(role);
    const needsId = idField !== null && !target[idField];
    await db.collection('users').doc(uid).update(Object.assign(Object.assign(Object.assign({ role }, (role === 'admin' ? { approved: true, suspended: false } : {})), (needsId ? { [idField]: mintRoleId(role === 'vendor' ? 'VN' : 'RA') } : {})), { updatedAt: firestore_1.FieldValue.serverTimestamp() }));
    // `role` is projected, so the public record is wrong until this runs — and
    // on Netlify nothing else will ever run it.
    await syncPublicProfileFor(uid);
    await audit({
        action: 'user.role_changed',
        actor,
        targetUid: uid,
        targetName: (_a = target.name) !== null && _a !== void 0 ? _a : '',
        detail: `${(_b = target.role) !== null && _b !== void 0 ? _b : 'unknown'} -> ${role}`,
    });
    return { ok: true };
};
exports.setUserRoleImpl = setUserRoleImpl;
/** Firebase target. Netlify runs setUserRoleImpl through netlifyAdapter. */
exports.setUserRole = functions.https.onCall(exports.setUserRoleImpl);
/**
 * Mint a role id server-side.
 *
 * These ids are *identity*: lead reads are authorised by comparing the caller's
 * `realtorId`/`vendorId` against the lead's, so a client that could choose its
 * own id could read another professional's entire buyer list — names, phone
 * numbers, property addresses. The client therefore no longer sends them (the
 * Firestore `create` allow-list rejects them); they are issued here at approval.
 *
 * 12 hex characters rather than the previous 7 random digits: at a few thousand
 * professionals the old space made an accidental collision likely by the
 * birthday bound, and a collision means two real professionals reading each
 * other's leads with no attacker involved.
 */
function mintRoleId(prefix) {
    return `${prefix}${(0, crypto_1.randomBytes)(6).toString('hex').toUpperCase()}`;
}
/** The `users` field that carries a role's id. */
function roleIdField(role) {
    if (role === 'realtor')
        return 'realtorId';
    if (role === 'vendor')
        return 'vendorId';
    return null;
}
/** Deterministic key for one service+metro holding. */
function territoryKey(serviceId, metro) {
    return `${serviceId}__${metro.trim().toLowerCase().replace(/\s+/g, '-')}`;
}
/**
 * Approve a pending realtor or vendor.
 *
 * For a vendor this is the point where the exclusive-territory promise is either
 * kept or broken, so the territory claim and the approval happen in one
 * transaction: `create` on a deterministic territory id fails if somebody already
 * holds that service in that metro, and the approval rolls back with it. Two
 * admins approving competing vendors at the same instant cannot both win.
 *
 * Pass `overrideCollision: true` to approve a vendor onto a non-exclusive tier
 * anyway — Page 1 Standard and Page 2 Local do not include a lock, so they are
 * allowed to share a metro.
 */
const approveUserImpl = async (data, context) => {
    var _a, _b, _c;
    const actor = await assertAdmin(context);
    const uid = typeof (data === null || data === void 0 ? void 0 : data.uid) === 'string' ? data.uid : '';
    if (!uid) {
        throw new functions.https.HttpsError('invalid-argument', 'uid is required.');
    }
    const userRef = db.collection('users').doc(uid);
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
        throw new functions.https.HttpsError('not-found', 'No such account.');
    }
    const user = userSnap.data();
    if (!['realtor', 'vendor'].includes(user.role)) {
        throw new functions.https.HttpsError('failed-precondition', 'Only realtors and vendors need approval.');
    }
    if (user.approved === true) {
        // Already approved, but backfill a missing role id rather than returning
        // blind. An account can reach this state without one — a legacy role that
        // was approved under a different id field, or any future path that
        // approves before minting — and an approved professional with no role id
        // can neither read nor count their own leads, with no other route to a fix.
        const existingField = roleIdField(user.role);
        if (existingField && !user[existingField]) {
            await userRef.update({
                [existingField]: mintRoleId(user.role === 'vendor' ? 'VN' : 'RA'),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
            await audit({
                action: 'approve_user', actor, targetUid: uid, targetName: user.name,
                detail: `Backfilled missing ${existingField} on an already-approved ${user.role}`,
            });
            return { ok: true, alreadyApproved: true, backfilledRoleId: true };
        }
        return { ok: true, alreadyApproved: true };
    }
    // ─── Realtor: claim the NRDS id and approve atomically ────────────────────
    //
    // Realtors carry no territory, so approval used to be a simple field flip.
    // It is a transaction now for the same reason the vendor branch is one: the
    // NRDS id has to be unique across the platform, and uniqueness cannot be
    // enforced anywhere else.
    //
    // Firestore rules cannot query other documents, so "nobody else claims this
    // id" is not expressible as a rule — the approval queue's duplicate warning
    // is advisory and computed client-side. A deterministic document id plus a
    // create-only write is the same mechanism `territories` uses: a second claim
    // on the same key fails rather than silently overwriting, and because it is
    // inside the transaction the approval rolls back with it.
    if (user.role !== 'vendor') {
        const field = roleIdField(user.role);
        const nrdsId = typeof user.nrdsId === 'string' ? user.nrdsId.replace(/\D/g, '') : '';
        await db.runTransaction(async (tx) => {
            var _a;
            // Applications filed before the field existed have no id. Approving them
            // is still allowed — refusing would strand accounts that did nothing
            // wrong — but nothing is claimed, so nothing protects them either. The
            // queue shows the admin that the id is missing.
            if (nrdsId) {
                const claimRef = db.collection('nrdsRegistry').doc(nrdsId);
                const held = await tx.get(claimRef);
                if (held.exists && held.data().uid !== uid) {
                    throw new functions.https.HttpsError('already-exists', `NRDS ID ${nrdsId} is already registered to another account. `
                        + 'Confirm the applicant\'s identity before approving.');
                }
                // Idempotent: re-approving the same account rewrites its own claim
                // rather than colliding with it.
                tx.set(claimRef, {
                    nrdsId,
                    uid,
                    name: (_a = user.name) !== null && _a !== void 0 ? _a : '',
                    claimedAt: firestore_1.FieldValue.serverTimestamp(),
                    claimedBy: actor.uid,
                });
            }
            tx.update(userRef, Object.assign(Object.assign({ approved: true, approvedAt: firestore_1.FieldValue.serverTimestamp(), approvedBy: actor.uid }, (field && !user[field] ? { [field]: mintRoleId('RA') } : {})), { 
                // What was actually checked, recorded alongside the decision. A bare
                // "approved" cannot distinguish an id confirmed against NAR from one
                // that merely looked well-formed, and those are very different claims
                // to be making about a realtor six months from now.
                nrdsVerification: nrdsId
                    ? { status: 'claimed', checkedAgainst: 'format + RSC registry', at: firestore_1.FieldValue.serverTimestamp() }
                    : { status: 'absent', checkedAgainst: 'none', at: firestore_1.FieldValue.serverTimestamp() }, updatedAt: firestore_1.FieldValue.serverTimestamp() }));
        });
        // Explicit, because Netlify has no onWrite trigger. On Firebase the
        // trigger also fires; the projection write is idempotent.
        await syncPublicProfileFor(uid);
        await audit({
            action: 'approve_user', actor, targetUid: uid, targetName: user.name,
            detail: nrdsId
                ? `Approved ${user.role} · NRDS ${nrdsId} claimed`
                : `Approved ${user.role} · no NRDS ID on file`,
        });
        return { ok: true };
    }
    // ─── Vendor: claim the territory and approve atomically ───────────────────
    // `vendorId` is minted here when absent. The client used to generate it at
    // signup, which is now rejected by the rules — see `mintRoleId`.
    const vendorId = user.vendorId || mintRoleId('VN');
    const serviceId = typeof (data === null || data === void 0 ? void 0 : data.serviceId) === 'string' ? data.serviceId : ((_a = user.serviceId) !== null && _a !== void 0 ? _a : '');
    const metro = typeof (data === null || data === void 0 ? void 0 : data.metro) === 'string' ? data.metro : ((_b = user.metro) !== null && _b !== void 0 ? _b : '');
    const tier = typeof (data === null || data === void 0 ? void 0 : data.tier) === 'string' ? data.tier : ((_c = user.requestedTier) !== null && _c !== void 0 ? _c : 'tier1');
    // serviceId and metro come from the vendor's application at signup; an admin
    // may override them on the approve call. Both are required because together
    // they are the exclusive-territory key.
    if (!serviceId || !metro) {
        throw new functions.https.HttpsError('invalid-argument', 'This vendor has no service category or market on file. Ask them to '
            + 'reapply with both, or supply them when approving.');
    }
    // Only Tier 1 buys exclusivity; the lower tiers may share a metro.
    const wantsExclusive = tier === 'tier1';
    const key = territoryKey(serviceId, metro);
    const territoryRef = db.collection('territories').doc(key);
    await db.runTransaction(async (tx) => {
        var _a, _b;
        if (wantsExclusive) {
            const held = await tx.get(territoryRef);
            if (held.exists && held.data().vendorUid !== uid) {
                throw new functions.https.HttpsError('already-exists', `${held.data().vendorName} already holds ${serviceId} in ${metro}.`);
            }
            tx.set(territoryRef, {
                serviceId,
                metro,
                vendorUid: uid,
                vendorId,
                vendorName: (_a = user.name) !== null && _a !== void 0 ? _a : '',
                tier,
                claimedAt: firestore_1.FieldValue.serverTimestamp(),
            });
        }
        tx.update(userRef, {
            approved: true,
            approvedAt: firestore_1.FieldValue.serverTimestamp(),
            approvedBy: actor.uid,
            serviceId,
            metro,
            vendorId,
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        });
        // Publish the catalogue listing so buyers can see them.
        // `serviceId` and `name` travel onto the listing, not just the user doc.
        //
        // Without them the catalogue card has nothing to render: `toService`
        // defaulted the name to an empty string and the icon to a generic house,
        // so every approved vendor appeared as an unnamed house with no phone
        // number until somebody hand-edited Firestore. With the category present
        // the card can at least name itself and show the right icon from the
        // moment it is published, and anything the vendor later edits overwrites
        // these.
        tx.set(db.collection('vendors').doc(vendorId), {
            uid, approved: true, tier: tier === 'tier1' ? 'premium' : 'local',
            serviceId,
            name: (_b = user.name) !== null && _b !== void 0 ? _b : '',
            updatedAt: firestore_1.FieldValue.serverTimestamp(),
        }, { merge: true });
    });
    await audit({
        action: 'approve_vendor', actor, targetUid: uid, targetName: user.name,
        detail: wantsExclusive
            ? `Approved on ${tier} with exclusive ${serviceId} in ${metro}`
            : `Approved on ${tier} (shared) for ${serviceId} in ${metro}`,
    });
    return { ok: true, territory: wantsExclusive ? key : null };
};
exports.approveUserImpl = approveUserImpl;
/** Firebase target. Netlify runs approveUserImpl through netlifyAdapter. */
exports.approveUser = functions.https.onCall(exports.approveUserImpl);
/** Decline an application, with a reason the applicant can be told. */
const rejectUserImpl = async (data, context) => {
    const actor = await assertAdmin(context);
    const uid = typeof (data === null || data === void 0 ? void 0 : data.uid) === 'string' ? data.uid : '';
    const reason = typeof (data === null || data === void 0 ? void 0 : data.reason) === 'string' ? data.reason.trim().slice(0, 300) : '';
    if (!uid)
        throw new functions.https.HttpsError('invalid-argument', 'uid is required.');
    const userRef = db.collection('users').doc(uid);
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
        throw new functions.https.HttpsError('not-found', 'No such account.');
    }
    await userRef.update({
        approved: false,
        rejected: true,
        rejectionReason: reason || null,
        rejectedAt: firestore_1.FieldValue.serverTimestamp(),
        rejectedBy: actor.uid,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await audit({
        action: 'reject_user', actor, targetUid: uid,
        targetName: userSnap.data().name,
        detail: reason || 'No reason given',
    });
    return { ok: true };
};
exports.rejectUserImpl = rejectUserImpl;
/** Firebase target. Netlify runs rejectUserImpl through netlifyAdapter. */
exports.rejectUser = functions.https.onCall(exports.rejectUserImpl);
/**
 * Suspend or reinstate an account.
 *
 * A suspended vendor also releases its territory, so a metro is not left locked
 * by an account that can no longer serve it.
 */
const setUserSuspendedImpl = async (data, context) => {
    const actor = await assertAdmin(context);
    const uid = typeof (data === null || data === void 0 ? void 0 : data.uid) === 'string' ? data.uid : '';
    const suspended = (data === null || data === void 0 ? void 0 : data.suspended) === true;
    const reason = typeof (data === null || data === void 0 ? void 0 : data.reason) === 'string' ? data.reason.trim().slice(0, 300) : '';
    if (!uid)
        throw new functions.https.HttpsError('invalid-argument', 'uid is required.');
    if (uid === actor.uid) {
        throw new functions.https.HttpsError('failed-precondition', 'You cannot suspend your own account.');
    }
    const userRef = db.collection('users').doc(uid);
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
        throw new functions.https.HttpsError('not-found', 'No such account.');
    }
    const user = userSnap.data();
    await userRef.update({
        suspended,
        suspendedReason: suspended ? (reason || null) : null,
        suspendedAt: suspended ? firestore_1.FieldValue.serverTimestamp() : null,
        updatedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    // Unlist the vendor, and release or restore their market.
    //
    // Suspension frees the metro so another vendor can serve those buyers. That is
    // the right call, but it means reinstating has to try to take the territory
    // back — otherwise a reinstated Tier 1 vendor keeps paying $149 for an
    // exclusivity they no longer hold, and nothing tells anyone.
    let territoryRestored = false;
    let territoryTakenBy = null;
    if (user.role === 'vendor' && user.vendorId) {
        await db.collection('vendors').doc(user.vendorId).set({ approved: !suspended, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true });
        if (user.serviceId && user.metro) {
            const ref = db.collection('territories').doc(territoryKey(user.serviceId, user.metro));
            if (suspended) {
                const held = await ref.get();
                if (held.exists && held.data().vendorUid === uid)
                    await ref.delete();
            }
            else {
                // Reinstating: reclaim the market only if it is still free. Doing this in
                // a transaction means a concurrent approval cannot be overwritten.
                await db.runTransaction(async (tx) => {
                    var _a, _b;
                    const held = await tx.get(ref);
                    if (held.exists && held.data().vendorUid !== uid) {
                        territoryTakenBy = (_a = held.data().vendorName) !== null && _a !== void 0 ? _a : 'another vendor';
                        return;
                    }
                    tx.set(ref, {
                        serviceId: user.serviceId,
                        metro: user.metro,
                        vendorUid: uid,
                        vendorId: user.vendorId,
                        vendorName: (_b = user.name) !== null && _b !== void 0 ? _b : '',
                        tier: 'tier1',
                        claimedAt: firestore_1.FieldValue.serverTimestamp(),
                    });
                    territoryRestored = true;
                });
            }
        }
    }
    const territoryNote = suspended
        ? undefined
        : territoryRestored
            ? 'Territory restored'
            : territoryTakenBy
                ? `Territory now held by ${territoryTakenBy}`
                : undefined;
    await audit({
        action: suspended ? 'suspend_user' : 'reinstate_user',
        actor, targetUid: uid, targetName: user.name,
        detail: [reason, territoryNote].filter(Boolean).join(' · ') || undefined,
    });
    return { ok: true, territoryRestored, territoryTakenBy };
};
exports.setUserSuspendedImpl = setUserSuspendedImpl;
/** Firebase target. Netlify runs setUserSuspendedImpl through netlifyAdapter. */
exports.setUserSuspended = functions.https.onCall(exports.setUserSuspendedImpl);
/** Mark a fraud flag handled. Routed through here so the log records who did it. */
const resolveFraudFlagImpl = async (data, context) => {
    const actor = await assertAdmin(context);
    const id = typeof (data === null || data === void 0 ? void 0 : data.id) === 'string' ? data.id : '';
    const note = typeof (data === null || data === void 0 ? void 0 : data.note) === 'string' ? data.note.trim().slice(0, 300) : '';
    if (!id)
        throw new functions.https.HttpsError('invalid-argument', 'id is required.');
    const ref = db.collection('fraudFlags').doc(id);
    if (!(await ref.get()).exists) {
        throw new functions.https.HttpsError('not-found', 'No such flag.');
    }
    await ref.update({
        resolved: true,
        resolvedAt: firestore_1.FieldValue.serverTimestamp(),
        resolvedBy: actor.uid,
        resolutionNote: note || null,
    });
    await audit({ action: 'resolve_fraud_flag', actor, detail: `${id}${note ? `: ${note}` : ''}` });
    return { ok: true };
};
exports.resolveFraudFlagImpl = resolveFraudFlagImpl;
/** Firebase target. Netlify runs resolveFraudFlagImpl through netlifyAdapter. */
exports.resolveFraudFlag = functions.https.onCall(exports.resolveFraudFlagImpl);
/** Hand a held territory to a different vendor, or free it. */
const reassignTerritoryImpl = async (data, context) => {
    var _a, _b;
    const actor = await assertAdmin(context);
    const serviceId = typeof (data === null || data === void 0 ? void 0 : data.serviceId) === 'string' ? data.serviceId : '';
    const metro = typeof (data === null || data === void 0 ? void 0 : data.metro) === 'string' ? data.metro : '';
    const toUid = typeof (data === null || data === void 0 ? void 0 : data.toUid) === 'string' ? data.toUid : '';
    if (!serviceId || !metro) {
        throw new functions.https.HttpsError('invalid-argument', 'serviceId and metro are required.');
    }
    const ref = db.collection('territories').doc(territoryKey(serviceId, metro));
    // No target means release the territory.
    if (!toUid) {
        await ref.delete();
        await audit({ action: 'release_territory', actor, detail: `${serviceId} in ${metro}` });
        return { ok: true, released: true };
    }
    const userSnap = await db.collection('users').doc(toUid).get();
    const user = userSnap.data();
    if (!user || user.role !== 'vendor') {
        throw new functions.https.HttpsError('failed-precondition', 'Target is not a vendor.');
    }
    await ref.set({
        serviceId, metro,
        vendorUid: toUid,
        vendorId: (_a = user.vendorId) !== null && _a !== void 0 ? _a : '',
        vendorName: (_b = user.name) !== null && _b !== void 0 ? _b : '',
        tier: 'tier1',
        claimedAt: firestore_1.FieldValue.serverTimestamp(),
    });
    await audit({
        action: 'reassign_territory', actor, targetUid: toUid, targetName: user.name,
        detail: `${serviceId} in ${metro}`,
    });
    return { ok: true };
};
exports.reassignTerritoryImpl = reassignTerritoryImpl;
/** Firebase target. Netlify runs reassignTerritoryImpl through netlifyAdapter. */
exports.reassignTerritory = functions.https.onCall(exports.reassignTerritoryImpl);
// ─────────────────────────────────────────────────────────────────────────────
// Re-exported modules
//
// Firebase deploys whatever the entry point exports, so a function living in
// another file is invisible until it is re-exported here. These are kept in
// separate modules because index.ts is already long, and because billing and
// account-lifecycle code is easier to review in isolation.
//
// `admin.initializeApp()` above runs before these modules' handlers execute, but
// AFTER their top level is evaluated (ES imports hoist), which is why each of
// them takes its Firestore handle lazily rather than at module scope.
// ─────────────────────────────────────────────────────────────────────────────
var stripe_2 = require("./stripe");
// Subscription lifecycle. The webhook is the important one: without it a
// subscription is created and then never updated again, so renewals,
// cancellations and failed payments would silently never reach Firestore and
// every revenue figure would drift from reality.
Object.defineProperty(exports, "createCheckoutSession", { enumerable: true, get: function () { return stripe_2.createCheckoutSession; } });
Object.defineProperty(exports, "stripeWebhook", { enumerable: true, get: function () { return stripe_2.stripeWebhook; } });
Object.defineProperty(exports, "cancelSubscription", { enumerable: true, get: function () { return stripe_2.cancelSubscription; } });
var account_1 = require("./account");
// App Store Guideline 5.1.1(v) requires in-app account deletion for any app
// with account creation, and Google Play requires an equivalent path.
Object.defineProperty(exports, "requestAccountDeletion", { enumerable: true, get: function () { return account_1.requestAccountDeletion; } });
Object.defineProperty(exports, "exportMyData", { enumerable: true, get: function () { return account_1.exportMyData; } });
//# sourceMappingURL=index.js.map