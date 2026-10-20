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
exports.exportMyData = exports.exportMyDataImpl = exports.requestAccountDeletion = exports.requestAccountDeletionImpl = void 0;
const functions = __importStar(require("firebase-functions"));
const admin = __importStar(require("firebase-admin"));
const stripe_1 = __importDefault(require("stripe"));
const firestore_1 = require("firebase-admin/firestore");
// Read per call. A Secret Manager value only reaches containers whose function
// declared it, so a module-level capture freezes '' everywhere else — see the
// SECRETS block in index.ts.
const stripeSecret = () => {
    var _a;
    return ((_a = functions.config().stripe) === null || _a === void 0 ? void 0 : _a.secret_key)
        || process.env.STRIPE_SECRET_KEY
        || '';
};
/**
 * Cancel a departing user's subscription before their records are deleted.
 *
 * Without this, deletion released the territory, unlisted the vendor and removed
 * the user document — and left Stripe billing them every month. Every later
 * webhook then found no user doc and returned early, so there was no
 * operator-visible trace of the account still being charged. Chargebacks, and an
 * App Store 5.1.1(v) problem on the very flow added to satisfy that guideline.
 *
 * Never throws: a Stripe outage must not block a deletion the user is entitled
 * to. A failure is logged loudly so it can be settled by hand.
 */
async function cancelSubscriptionForDeletion(uid, user) {
    const subscriptionId = typeof user.subscriptionId === 'string' ? user.subscriptionId : '';
    if (!subscriptionId)
        return 'no subscription on file';
    if (!stripeSecret()) {
        // Stripe is not configured yet, so there is nothing live to cancel.
        functions.logger.warn('[requestAccountDeletion] Stripe unconfigured; not cancelling', { uid });
        return 'Stripe not configured';
    }
    try {
        const stripe = new stripe_1.default(stripeSecret(), { apiVersion: '2023-10-16' });
        await stripe.subscriptions.cancel(subscriptionId);
        functions.logger.info('[requestAccountDeletion] subscription cancelled', { uid, subscriptionId });
        return 'subscription cancelled';
    }
    catch (e) {
        // `resource_missing` just means it was already gone — not a failure.
        if ((e === null || e === void 0 ? void 0 : e.code) === 'resource_missing')
            return 'subscription already gone';
        functions.logger.error('[requestAccountDeletion] SUBSCRIPTION NOT CANCELLED — cancel it manually', { uid, subscriptionId, message: e === null || e === void 0 ? void 0 : e.message });
        return `subscription cancel FAILED (${subscriptionId})`;
    }
}
/**
 * Account deletion and data export.
 *
 * App Store Guideline 5.1.1(v) makes in-app account deletion mandatory for any
 * app that offers account creation, and Google Play has an equivalent
 * data-deletion requirement. RSC had neither, so it would have been rejected at
 * review — this module is a hard submission blocker, not a nicety.
 *
 * `admin.initializeApp()` lives in index.ts. ES import hoisting evaluates this
 * module's top level before that call runs, so taking the Firestore handle
 * eagerly would throw "the default Firebase app does not exist". It is fetched
 * lazily instead, the same way stripe.ts does it.
 */
let firestore;
function db() {
    if (!firestore)
        firestore = admin.firestore();
    return firestore;
}
/** Matches the convention in index.ts, so territory ids line up exactly. */
function territoryKey(serviceId, metro) {
    return `${serviceId}__${metro.trim().toLowerCase().replace(/\s+/g, '-')}`;
}
/**
 * Append to the audit log.
 *
 * Deliberately never throws: losing a log line is bad, but failing the deletion
 * the user just asked for because the log write failed is worse.
 */
async function audit(entry) {
    var _a, _b, _c;
    try {
        await db().collection('auditLog').add({
            action: entry.action,
            actorUid: entry.actorUid,
            actorName: entry.actorName,
            targetUid: (_a = entry.targetUid) !== null && _a !== void 0 ? _a : null,
            targetName: (_b = entry.targetName) !== null && _b !== void 0 ? _b : null,
            detail: (_c = entry.detail) !== null && _c !== void 0 ? _c : null,
            at: firestore_1.FieldValue.serverTimestamp(),
        });
    }
    catch (e) {
        functions.logger.error('[audit] failed to record event', {
            action: entry.action, message: e === null || e === void 0 ? void 0 : e.message,
        });
    }
}
/** Firestore caps a batch at 500 writes, so large sets are committed in chunks. */
const BATCH_LIMIT = 450;
/** Cap on documents returned per collection by the export. */
const EXPORT_LIMIT = 1000;
/**
 * Delete the caller's own account.
 *
 * Two decisions here are deliberate and worth stating plainly, because the UI
 * promises them to the user:
 *
 *  * **Leads are anonymised, not deleted.** A lead is simultaneously the buyer's
 *    record, the vendor's customer record and the referring realtor's earnings
 *    record.
 *    Deleting it would corrupt two other parties' books and their reported
 *    income. The buyer's identifying fields are stripped; the fee and status,
 *    which belong to the other parties, remain.
 *  * **A vendor's territory is released.** They are no longer serving that
 *    market, and leaving it locked would block every other vendor from it
 *    forever.
 *
 * The last remaining admin cannot delete themselves: a platform with no operator
 * can never approve another account, which would strand every future signup.
 */
const requestAccountDeletionImpl = async (data, context) => {
    var _a, _b, _c;
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
    }
    // A typed confirmation, so a mis-tap cannot destroy an account.
    const confirmText = typeof (data === null || data === void 0 ? void 0 : data.confirmText) === 'string' ? data.confirmText.trim() : '';
    if (confirmText.toUpperCase() !== 'DELETE') {
        throw new functions.https.HttpsError('invalid-argument', 'Type DELETE to confirm account deletion.');
    }
    const uid = context.auth.uid;
    const userRef = db().collection('users').doc(uid);
    const userSnap = await userRef.get();
    if (!userSnap.exists) {
        throw new functions.https.HttpsError('not-found', 'No account to delete.');
    }
    const user = userSnap.data();
    const role = user.role;
    const name = (_a = user.name) !== null && _a !== void 0 ? _a : '';
    // Never leave the platform without an operator.
    if (role === 'admin') {
        const admins = await db().collection('users').where('role', '==', 'admin').get();
        const others = admins.docs.filter((d) => d.id !== uid).length;
        if (others === 0) {
            throw new functions.https.HttpsError('failed-precondition', 'You are the only administrator. Promote another admin before deleting ' +
                'this account, or no further applications could ever be approved.');
        }
    }
    // ─── Anonymise leads the user is a party to ───────────────────────────────
    let anonymisedLeads = 0;
    const leadSnap = await db().collection('leads').where('buyerUid', '==', uid).get();
    for (let i = 0; i < leadSnap.docs.length; i += BATCH_LIMIT) {
        const batch = db().batch();
        for (const doc of leadSnap.docs.slice(i, i + BATCH_LIMIT)) {
            // The field names matter more than they look.
            //
            // This cleared `clientName`/`clientPhone`/`clientEmail` — HomeHub-era
            // names that `requestQuote` has never written — while leaving
            // `buyerEmail` and `propertyAddress`, which it does. So a buyer who
            // deleted their account left the assigned vendor and the referring
            // realtor holding their email address and full street address on a
            // record kept for seven years.
            //
            // That is an erasure failure under GDPR Art.17 and CCPA 1798.105, and the
            // privacy policy states the opposite in terms: name, phone and email
            // removed, street address reduced to a postcode. A house address
            // re-identifies a person on its own, so leaving it undoes the whole
            // exercise.
            //
            // The postcode is kept deliberately rather than nulled: the vendor's
            // historical record of which markets they served is the legitimate
            // interest this retention rests on, and a postcode carries that without
            // identifying anybody.
            const address = typeof doc.data().propertyAddress === 'string'
                ? doc.data().propertyAddress
                : '';
            const postcode = (_c = (_b = address.match(/\b\d{5}(?:-\d{4})?\b/)) === null || _b === void 0 ? void 0 : _b[0]) !== null && _c !== void 0 ? _c : '';
            batch.update(doc.ref, {
                buyerUid: null,
                buyerName: 'Deleted user',
                buyerPhone: null,
                buyerEmail: null,
                propertyAddress: postcode,
                walkThrough: null,
                closingDate: null,
                // Legacy HomeHub field names. Retained in the clear-list because
                // documents written before the RSC rename still carry them.
                clientName: 'Deleted user',
                clientPhone: null,
                clientEmail: null,
                anonymisedAt: firestore_1.FieldValue.serverTimestamp(),
                updatedAt: firestore_1.FieldValue.serverTimestamp(),
            });
            anonymisedLeads += 1;
        }
        await batch.commit();
    }
    // ─── Stop the billing before the records that identify it are deleted ─────
    const billingOutcome = await cancelSubscriptionForDeletion(uid, user);
    // ─── Release a vendor's exclusive market ──────────────────────────────────
    if (role === 'vendor') {
        if (user.serviceId && user.metro) {
            const ref = db().collection('territories').doc(territoryKey(user.serviceId, user.metro));
            const held = await ref.get();
            // Only if it is actually theirs — never release someone else's holding.
            if (held.exists && held.data().vendorUid === uid)
                await ref.delete();
        }
        if (user.vendorId) {
            // Unlist them from the buyer-facing catalogue.
            await db().collection('vendors').doc(user.vendorId)
                .set({ approved: false, updatedAt: firestore_1.FieldValue.serverTimestamp() }, { merge: true })
                .catch(() => { });
        }
    }
    // ─── Release a realtor's NRDS claim ───────────────────────────────────────
    //
    // Mirrors the territory release above, and for a sharper reason. The claim is
    // keyed on the NRDS id itself, so leaving it behind burns that id out of the
    // platform for good: the genuine holder could never be approved, because
    // `approveUser` would find the id registered to a uid that no longer exists
    // and refuse.
    //
    // That is a denial-of-service with a very short recipe — claim a rival's real
    // NRDS id, get approved, delete your own account, and they can never join.
    // The ownership check is what keeps the release itself from becoming the same
    // weapon pointed the other way.
    if (role === 'realtor' && typeof user.nrdsId === 'string' && user.nrdsId) {
        const ref = db().collection('nrdsRegistry').doc(user.nrdsId.replace(/\D/g, ''));
        const held = await ref.get();
        if (held.exists && held.data().uid === uid)
            await ref.delete();
    }
    // ─── Delete the user's own records ────────────────────────────────────────
    const deals = await db().collection('deals').where('buyerUid', '==', uid).get();
    for (let i = 0; i < deals.docs.length; i += BATCH_LIMIT) {
        const batch = db().batch();
        deals.docs.slice(i, i + BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
        await batch.commit();
    }
    // Only unredeemed invites: a redeemed one is the joining buyer's provenance.
    const invites = await db().collection('invites').where('createdByUid', '==', uid).get();
    const unredeemed = invites.docs.filter((d) => !d.data().redeemedByUid);
    for (let i = 0; i < unredeemed.length; i += BATCH_LIMIT) {
        const batch = db().batch();
        unredeemed.slice(i, i + BATCH_LIMIT).forEach((d) => batch.delete(d.ref));
        await batch.commit();
    }
    // Log BEFORE the user doc goes, since afterwards there is nothing to name.
    await audit({
        action: 'delete_account',
        actorUid: uid,
        actorName: name || 'Deleted user',
        targetUid: uid,
        targetName: name,
        detail: `Self-deleted ${role !== null && role !== void 0 ? role : 'account'}; ${anonymisedLeads} lead(s) anonymised` +
            (role === 'vendor' ? '; territory released' : '') +
            `; ${billingOutcome}`,
    });
    await db().collection('publicProfiles').doc(uid).delete().catch(() => { });
    await userRef.delete();
    // Auth last: without it the account could still sign in and find no profile.
    try {
        await admin.auth().deleteUser(uid);
    }
    catch (e) {
        functions.logger.error('[requestAccountDeletion] auth delete failed', {
            uid, code: e === null || e === void 0 ? void 0 : e.code, message: e === null || e === void 0 ? void 0 : e.message,
        });
        // The Firestore data is already gone, so report success rather than leaving
        // the user believing nothing happened — but log loudly for follow-up.
    }
    functions.logger.info('[requestAccountDeletion] completed', { uid, role, anonymisedLeads });
    return { ok: true, anonymisedLeads };
};
exports.requestAccountDeletionImpl = requestAccountDeletionImpl;
/** Firebase target. Netlify runs requestAccountDeletionImpl through netlifyAdapter. */
exports.requestAccountDeletion = functions
    .runWith({ secrets: ['STRIPE_SECRET_KEY'] }).https.onCall(exports.requestAccountDeletionImpl);
/**
 * Return everything RSC holds about the caller.
 *
 * Covers the GDPR/CCPA portability right, and is cheap to provide because the
 * data is small and already scoped by uid. Each collection is capped and the
 * response says so, rather than silently truncating.
 */
const exportMyDataImpl = async (_data, context) => {
    if (!context.auth) {
        throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
    }
    const uid = context.auth.uid;
    const userSnap = await db().collection('users').doc(uid).get();
    if (!userSnap.exists) {
        throw new functions.https.HttpsError('not-found', 'No account found.');
    }
    const profile = userSnap.data();
    const role = profile.role;
    /** Serialise Firestore Timestamps so the payload is plain JSON. */
    const plain = (v) => {
        const ts = v;
        if (v && typeof (ts === null || ts === void 0 ? void 0 : ts.toDate) === 'function')
            return ts.toDate().toISOString();
        return v !== null && v !== void 0 ? v : null;
    };
    const mapDocs = (snap) => snap.docs.slice(0, EXPORT_LIMIT).map((d) => {
        const row = { id: d.id };
        Object.entries(d.data()).forEach(([k, v]) => { row[k] = plain(v); });
        return row;
    });
    // A buyer's leads are keyed by buyerUid; a professional's by their role id.
    //
    // `inspectorId` is still read, even though the role is gone and no new account
    // will ever be issued one. Accounts approved before the removal still carry
    // the field and their leads are still keyed by it, and this is the GDPR/CCPA
    // portability path: dropping the branch would silently fall through to the
    // buyerUid query and hand those users an EMPTY export of their own leads.
    //
    // Keyed off which id the account actually holds rather than off `role`: the
    // ids are mutually exclusive (minted once, by `approveUser`), and a historical
    // account's stored role is exactly the thing that is no longer trustworthy.
    const leadQuery = role === 'vendor' && profile.vendorId
        ? db().collection('leads').where('vendorId', '==', profile.vendorId)
        : profile.realtorId
            ? db().collection('leads').where('realtorId', '==', profile.realtorId)
            : profile.inspectorId
                ? db().collection('leads').where('inspectorId', '==', profile.inspectorId)
                : db().collection('leads').where('buyerUid', '==', uid);
    const [leads, deals, invites] = await Promise.all([
        leadQuery.limit(EXPORT_LIMIT + 1).get(),
        db().collection('deals').where('buyerUid', '==', uid).limit(EXPORT_LIMIT + 1).get(),
        db().collection('invites').where('createdByUid', '==', uid).limit(EXPORT_LIMIT + 1).get(),
    ]);
    const truncated = [
        leads.size > EXPORT_LIMIT ? 'leads' : null,
        deals.size > EXPORT_LIMIT ? 'deals' : null,
        invites.size > EXPORT_LIMIT ? 'invites' : null,
    ].filter(Boolean);
    const profileOut = {};
    Object.entries(profile).forEach(([k, v]) => { profileOut[k] = plain(v); });
    return {
        exportedAt: new Date().toISOString(),
        account: profileOut,
        leads: mapDocs(leads),
        deals: mapDocs(deals),
        invites: mapDocs(invites),
        counts: {
            leads: Math.min(leads.size, EXPORT_LIMIT),
            deals: Math.min(deals.size, EXPORT_LIMIT),
            invites: Math.min(invites.size, EXPORT_LIMIT),
        },
        // Non-empty when a collection hit the cap, so the caller can say so.
        truncated,
        note: 'Leads are shared records: they also belong to the vendor and the ' +
            'professional who referred you, and are retained in anonymised form if ' +
            'you delete your account.',
    };
};
exports.exportMyDataImpl = exportMyDataImpl;
/** Firebase target. Netlify runs exportMyDataImpl through netlifyAdapter. */
exports.exportMyData = functions.https.onCall(exports.exportMyDataImpl);
//# sourceMappingURL=account.js.map