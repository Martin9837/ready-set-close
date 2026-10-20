import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
import Stripe from 'stripe';
import { FieldValue } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import type { CallableImpl } from './netlifyAdapter';

// Read per call. A Secret Manager value only reaches containers whose function
// declared it, so a module-level capture freezes '' everywhere else — see the
// SECRETS block in index.ts.
const stripeSecret = () => functions.config().stripe?.secret_key
  || process.env.STRIPE_SECRET_KEY
  || '';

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
async function cancelSubscriptionForDeletion(
  uid: string,
  user: Record<string, unknown>,
): Promise<string> {
  const subscriptionId = typeof user.subscriptionId === 'string' ? user.subscriptionId : '';
  if (!subscriptionId) return 'no subscription on file';

  if (!stripeSecret()) {
    // Stripe is not configured yet, so there is nothing live to cancel.
    functions.logger.warn('[requestAccountDeletion] Stripe unconfigured; not cancelling', { uid });
    return 'Stripe not configured';
  }

  try {
    const stripe = new Stripe(stripeSecret(), { apiVersion: '2023-10-16' });
    await stripe.subscriptions.cancel(subscriptionId);
    functions.logger.info('[requestAccountDeletion] subscription cancelled', { uid, subscriptionId });
    return 'subscription cancelled';
  } catch (e: any) {
    // `resource_missing` just means it was already gone — not a failure.
    if (e?.code === 'resource_missing') return 'subscription already gone';
    functions.logger.error(
      '[requestAccountDeletion] SUBSCRIPTION NOT CANCELLED — cancel it manually',
      { uid, subscriptionId, message: e?.message },
    );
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
let firestore: Firestore | undefined;
function db(): Firestore {
  if (!firestore) firestore = admin.firestore();
  return firestore;
}

/** Matches the convention in index.ts, so territory ids line up exactly. */
function territoryKey(serviceId: string, metro: string): string {
  return `${serviceId}__${metro.trim().toLowerCase().replace(/\s+/g, '-')}`;
}

/**
 * Append to the audit log.
 *
 * Deliberately never throws: losing a log line is bad, but failing the deletion
 * the user just asked for because the log write failed is worse.
 */
async function audit(entry: {
  action: string;
  actorUid: string;
  actorName: string;
  targetUid?: string;
  targetName?: string;
  detail?: string;
}): Promise<void> {
  try {
    await db().collection('auditLog').add({
      action:     entry.action,
      actorUid:   entry.actorUid,
      actorName:  entry.actorName,
      targetUid:  entry.targetUid ?? null,
      targetName: entry.targetName ?? null,
      detail:     entry.detail ?? null,
      at:         FieldValue.serverTimestamp(),
    });
  } catch (e: any) {
    functions.logger.error('[audit] failed to record event', {
      action: entry.action, message: e?.message,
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
export const requestAccountDeletionImpl: CallableImpl = async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
  }

  // A typed confirmation, so a mis-tap cannot destroy an account.
  const confirmText = typeof data?.confirmText === 'string' ? data.confirmText.trim() : '';
  if (confirmText.toUpperCase() !== 'DELETE') {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'Type DELETE to confirm account deletion.',
    );
  }

  const uid      = context.auth.uid;
  const userRef  = db().collection('users').doc(uid);
  const userSnap = await userRef.get();

  if (!userSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'No account to delete.');
  }

  const user = userSnap.data()!;
  const role = user.role as string | undefined;
  const name = (user.name as string | undefined) ?? '';

  // Never leave the platform without an operator.
  if (role === 'admin') {
    const admins = await db().collection('users').where('role', '==', 'admin').get();
    const others = admins.docs.filter((d) => d.id !== uid).length;
    if (others === 0) {
      throw new functions.https.HttpsError(
        'failed-precondition',
        'You are the only administrator. Promote another admin before deleting ' +
        'this account, or no further applications could ever be approved.',
      );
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
        ? doc.data().propertyAddress as string
        : '';
      const postcode = address.match(/\b\d{5}(?:-\d{4})?\b/)?.[0] ?? '';

      batch.update(doc.ref, {
        buyerUid:    null,
        buyerName:   'Deleted user',
        buyerPhone:  null,
        buyerEmail:  null,
        propertyAddress: postcode,
        walkThrough: null,
        closingDate: null,
        // Legacy HomeHub field names. Retained in the clear-list because
        // documents written before the RSC rename still carry them.
        clientName:  'Deleted user',
        clientPhone: null,
        clientEmail: null,
        anonymisedAt: FieldValue.serverTimestamp(),
        updatedAt:    FieldValue.serverTimestamp(),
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
      const ref  = db().collection('territories').doc(
        territoryKey(user.serviceId as string, user.metro as string),
      );
      const held = await ref.get();
      // Only if it is actually theirs — never release someone else's holding.
      if (held.exists && held.data()!.vendorUid === uid) await ref.delete();
    }
    if (user.vendorId) {
      // Unlist them from the buyer-facing catalogue.
      await db().collection('vendors').doc(user.vendorId as string)
        .set({ approved: false, updatedAt: FieldValue.serverTimestamp() }, { merge: true })
        .catch(() => { /* listing may not exist for a never-approved vendor */ });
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
    const ref  = db().collection('nrdsRegistry').doc(user.nrdsId.replace(/\D/g, ''));
    const held = await ref.get();
    if (held.exists && held.data()!.uid === uid) await ref.delete();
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
    action:     'delete_account',
    actorUid:   uid,
    actorName:  name || 'Deleted user',
    targetUid:  uid,
    targetName: name,
    detail:
      `Self-deleted ${role ?? 'account'}; ${anonymisedLeads} lead(s) anonymised` +
      (role === 'vendor' ? '; territory released' : '') +
      `; ${billingOutcome}`,
  });

  await db().collection('publicProfiles').doc(uid).delete().catch(() => { /* may not exist */ });
  await userRef.delete();

  // Auth last: without it the account could still sign in and find no profile.
  try {
    await admin.auth().deleteUser(uid);
  } catch (e: any) {
    functions.logger.error('[requestAccountDeletion] auth delete failed', {
      uid, code: e?.code, message: e?.message,
    });
    // The Firestore data is already gone, so report success rather than leaving
    // the user believing nothing happened — but log loudly for follow-up.
  }

  functions.logger.info('[requestAccountDeletion] completed', { uid, role, anonymisedLeads });
  return { ok: true, anonymisedLeads };
};

/** Firebase target. Netlify runs requestAccountDeletionImpl through netlifyAdapter. */
export const requestAccountDeletion = functions
  .runWith({ secrets: ['STRIPE_SECRET_KEY'] }).https.onCall(requestAccountDeletionImpl);

/**
 * Return everything RSC holds about the caller.
 *
 * Covers the GDPR/CCPA portability right, and is cheap to provide because the
 * data is small and already scoped by uid. Each collection is capped and the
 * response says so, rather than silently truncating.
 */
export const exportMyDataImpl: CallableImpl = async (_data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
  }

  const uid = context.auth.uid;

  const userSnap = await db().collection('users').doc(uid).get();
  if (!userSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'No account found.');
  }

  const profile = userSnap.data()!;
  const role    = profile.role as string | undefined;

  /** Serialise Firestore Timestamps so the payload is plain JSON. */
  const plain = (v: unknown): unknown => {
    const ts = v as { toDate?: () => Date };
    if (v && typeof ts?.toDate === 'function') return ts.toDate().toISOString();
    return v ?? null;
  };

  const mapDocs = (snap: admin.firestore.QuerySnapshot) =>
    snap.docs.slice(0, EXPORT_LIMIT).map((d) => {
      const row: Record<string, unknown> = { id: d.id };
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
  const leadQuery =
    role === 'vendor' && profile.vendorId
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
    leads.size   > EXPORT_LIMIT ? 'leads'   : null,
    deals.size   > EXPORT_LIMIT ? 'deals'   : null,
    invites.size > EXPORT_LIMIT ? 'invites' : null,
  ].filter(Boolean);

  const profileOut: Record<string, unknown> = {};
  Object.entries(profile).forEach(([k, v]) => { profileOut[k] = plain(v); });

  return {
    exportedAt: new Date().toISOString(),
    account:    profileOut,
    leads:      mapDocs(leads),
    deals:      mapDocs(deals),
    invites:    mapDocs(invites),
    counts: {
      leads:   Math.min(leads.size, EXPORT_LIMIT),
      deals:   Math.min(deals.size, EXPORT_LIMIT),
      invites: Math.min(invites.size, EXPORT_LIMIT),
    },
    // Non-empty when a collection hit the cap, so the caller can say so.
    truncated,
    note:
      'Leads are shared records: they also belong to the vendor and the ' +
      'professional who referred you, and are retained in anonymised form if ' +
      'you delete your account.',
  };
};

/** Firebase target. Netlify runs exportMyDataImpl through netlifyAdapter. */
export const exportMyData = functions.https.onCall(exportMyDataImpl);
