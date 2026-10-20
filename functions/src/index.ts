import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
// Imported from the subpath rather than reached through `admin.firestore.*`:
// TypeScript's __importStar namespace copy loses the FieldValue/Timestamp
// properties, so `FieldValue` is undefined at runtime and every
// serverTimestamp() call throws.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import { randomBytes } from 'crypto';
import twilio from 'twilio';
import Stripe from 'stripe';

// Initialised in adminApp.ts, not here: Netlify has no default credentials,
// so the app needs an explicit service-account credential there and the
// ambient one everywhere else. Importing for the side effect, before any
// `admin.*` call in this module.
import './adminApp';
import type { CallableImpl, CallableContext } from './netlifyAdapter';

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
export const SECRETS = {
  twilio: ['TWILIO_ACCOUNT_SID', 'TWILIO_AUTH_TOKEN', 'TWILIO_VERIFY_SID'],
  attom:  ['ATTOM_API_KEY'],
  admin:  ['ADMIN_BOOTSTRAP_TOKEN'],
  stripe: ['STRIPE_SECRET_KEY'],
} as const;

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

const twilioSid    = () => cfg().twilio?.account_sid  || process.env.TWILIO_ACCOUNT_SID  || '';
const twilioToken  = () => cfg().twilio?.auth_token   || process.env.TWILIO_AUTH_TOKEN   || '';
const twilioVerify = () => cfg().twilio?.verify_sid   || process.env.TWILIO_VERIFY_SID   || '';
const twilioFrom   = () => cfg().twilio?.phone_number || process.env.TWILIO_PHONE_NUMBER || '';
const stripeSecret = () => cfg().stripe?.secret_key   || process.env.STRIPE_SECRET_KEY   || '';

/** Built per invocation. Cheap, and avoids binding a client to an empty key. */
const twilioClient = () => twilio(twilioSid(), twilioToken());
const stripeClient = () => new Stripe(stripeSecret(), { apiVersion: '2023-10-16' });

// ─── Abuse controls ───────────────────────────────────────────────────────────
//
// Every Twilio message costs money and every SMS goes to a real person's phone,
// so these callables need throttling. Without it an unauthenticated caller can
// loop `sendSMS` and run up the Twilio bill (toll fraud) or use the app as an
// SMS spam relay. Counters live in Firestore so they hold across instances.

/** E.164, loosely: a leading + and 8–15 digits. */
const E164 = /^\+[1-9]\d{7,14}$/;

function assertValidPhone(phone: unknown): string {
  if (typeof phone !== 'string' || !E164.test(phone)) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'phoneNumber must be in E.164 format, e.g. +13035550142',
    );
  }
  return phone;
}

/**
 * Fixed-window rate limit. Throws `resource-exhausted` once `limit` calls have
 * been made for `key` inside `windowSeconds`.
 */
async function enforceRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const ref = db.collection('rateLimits').doc(key);
  const now = Date.now();

  await db.runTransaction(async (tx) => {
    const snap  = await tx.get(ref);
    const data  = snap.data();
    const start = (data?.windowStart as number | undefined) ?? 0;
    const count = (data?.count as number | undefined) ?? 0;

    if (now - start > windowSeconds * 1000) {
      tx.set(ref, { windowStart: now, count: 1 });
      return;
    }
    if (count >= limit) {
      throw new functions.https.HttpsError(
        'resource-exhausted',
        'Too many requests. Please wait and try again.',
      );
    }
    tx.set(ref, { windowStart: start, count: count + 1 }, { merge: true });
  });
}

// ─── Send OTP via Twilio Verify ───────────────────────────────────────────────
// Intentionally callable while unauthenticated: phone verification happens
// during signup, before an account exists. Protected by per-number and
// per-caller rate limits instead of an auth check.
export const sendOTPImpl: CallableImpl = async (data, context) => {
  const phoneNumber = assertValidPhone(data?.phoneNumber);
  const caller      = context.auth?.uid ?? context.rawRequest?.ip ?? 'unknown';

  await enforceRateLimit(`otp_send_num_${phoneNumber}`, 5, 60 * 60);
  await enforceRateLimit(`otp_send_ip_${caller}`,      15, 60 * 60);

  try {
    await twilioClient().verify.v2.services(twilioVerify()).verifications.create({
      to: phoneNumber, channel: 'sms',
    });
    return { success: true };
  } catch (e: any) {
    functions.logger.error('[sendOTP] Twilio error', { code: e.code, message: e.message });
    // Don't echo the provider message back to the client — it can leak account detail.
    throw new functions.https.HttpsError('internal', 'Could not send verification code.');
  }
};

/** Firebase target. Netlify runs sendOTPImpl through netlifyAdapter. */
export const sendOTP = functions.runWith({ secrets: [...SECRETS.twilio] }).https.onCall(sendOTPImpl);

// ─── Verify OTP ───────────────────────────────────────────────────────────────
// Rate-limited per number so a 6-digit code cannot be brute-forced (10^6 space,
// but 10 tries/hour makes that hopeless).
export const verifyOTPImpl: CallableImpl = async (data) => {
  const phoneNumber = assertValidPhone(data?.phoneNumber);
  const code        = typeof data?.code === 'string' ? data.code : '';

  if (!/^\d{4,10}$/.test(code)) {
    throw new functions.https.HttpsError('invalid-argument', 'code must be numeric.');
  }

  await enforceRateLimit(`otp_check_${phoneNumber}`, 10, 60 * 60);

  try {
    const check = await twilioClient().verify.v2.services(twilioVerify()).verificationChecks.create({
      to: phoneNumber, code,
    });
    return { valid: check.status === 'approved' };
  } catch (e: any) {
    functions.logger.error('[verifyOTP] Twilio error', { code: e.code, message: e.message });
    // A rejected code is an expected outcome, not a server fault.
    return { valid: false, reason: 'invalid_or_expired' };
  }
};

/** Firebase target. Netlify runs verifyOTPImpl through netlifyAdapter. */
export const verifyOTP = functions.runWith({ secrets: [...SECRETS.twilio] }).https.onCall(verifyOTPImpl);

// ─── Send plain SMS ───────────────────────────────────────────────────────────
// Requires auth: this one is only ever used by a signed-in realtor contacting
// their own buyer. Previously it had no guard, so anyone who knew the project ID
// could send arbitrary texts to arbitrary numbers on our Twilio bill.
export const sendSMSImpl: CallableImpl = async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
  }

  const to      = assertValidPhone(data?.to);
  const message = typeof data?.message === 'string' ? data.message.trim() : '';

  if (!message || message.length > 480) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'message must be 1–480 characters.',
    );
  }

  // Only *approved, unsuspended* realtors and admins send outbound SMS.
  // Checking the role alone was an open relay: creating a `users` doc with
  // `role: 'realtor'` needs no approval, so anyone could sign up and send 50
  // messages a day to arbitrary numbers on our Twilio account — SMS spam and a
  // toll-fraud bill, repeatable per free signup.
  const senderSnap = await db.collection('users').doc(context.auth.uid).get();
  const sender     = senderSnap.data();
  const role       = sender?.role;
  if (!['realtor', 'admin'].includes(role)) {
    throw new functions.https.HttpsError('permission-denied', 'Not permitted to send SMS.');
  }
  if (role !== 'admin' && (sender?.approved !== true || sender?.suspended === true)) {
    throw new functions.https.HttpsError(
      'permission-denied', 'Your account is not approved to send messages.',
    );
  }

  await enforceRateLimit(`sms_${context.auth.uid}`, 50, 24 * 60 * 60);

  try {
    await twilioClient().messages.create({ body: message, from: twilioFrom(), to });
    functions.logger.info('[sendSMS] sent', { uid: context.auth.uid });
    return { success: true };
  } catch (e: any) {
    functions.logger.error('[sendSMS] Twilio error', { code: e.code, message: e.message });
    throw new functions.https.HttpsError('internal', 'Could not send message.');
  }
};

/** Firebase target. Netlify runs sendSMSImpl through netlifyAdapter. */
export const sendSMS = functions.runWith({ secrets: [...SECRETS.twilio] }).https.onCall(sendSMSImpl);

// ─── Property verification (ATTOM) ────────────────────────────────────────────
// Moved server-side so the billable ATTOM key stops shipping in the app bundle.
export const verifyPropertyImpl: CallableImpl = async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
  }

  const address = typeof data?.address === 'string' ? data.address.trim() : '';
  const zip     = typeof data?.zip === 'string' ? data.zip.trim() : '';
  if (!address || !zip) {
    throw new functions.https.HttpsError('invalid-argument', 'address and zip are required.');
  }

  await enforceRateLimit(`attom_${context.auth.uid}`, 100, 24 * 60 * 60);

  const apiKey = cfg().attom?.api_key || process.env.ATTOM_API_KEY || '';
  if (!apiKey) {
    functions.logger.error('[verifyProperty] ATTOM key not configured');
    return null;
  }

  try {
    const params = new URLSearchParams({ address1: address, address2: zip });
    const res    = await fetch(
      `https://api.gateway.attomdata.com/propertyapi/v1.0.0/property/basicprofile?${params}`,
      { headers: { apikey: apiKey, Accept: 'application/json' } },
    );
    if (!res.ok) return null;

    const json = (await res.json()) as any;
    const prop = json?.property?.[0];
    if (!prop) return null;

    return {
      address:      prop.address?.oneLine ?? address,
      city:         prop.address?.locality ?? '',
      state:        prop.address?.countrySubd ?? '',
      zip:          prop.address?.postal1 ?? zip,
      bedrooms:     prop.building?.rooms?.beds ?? 0,
      bathrooms:    prop.building?.rooms?.bathsTotal ?? 0,
      sqft:         prop.building?.size?.livingSize ?? 0,
      yearBuilt:    prop.summary?.yearBuilt ?? 0,
      lastSaleDate: prop.sale?.saleAmountDate ?? '',
      lastSaleAmt:  prop.sale?.saleamt ?? 0,
      verified:     true,
    };
  } catch (e: any) {
    functions.logger.error('[verifyProperty] ATTOM error', { message: e.message });
    return null;
  }
};

/** Firebase target. Netlify runs verifyPropertyImpl through netlifyAdapter. */
export const verifyProperty = functions.runWith({ secrets: [...SECRETS.attom] }).https.onCall(verifyPropertyImpl);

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
export const requestQuoteImpl: CallableImpl = async (data, context) => {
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
  const serviceId = typeof data?.serviceId === 'string' ? data.serviceId.trim() : '';
  if (!serviceId) {
    throw new functions.https.HttpsError('invalid-argument', 'A vendor is required.');
  }

  const buyerSnap = await db.collection('users').doc(uid).get();
  const buyer     = buyerSnap.data();
  if (!buyer || buyer.role !== 'buyer') {
    throw new functions.https.HttpsError('permission-denied', 'Only buyers can request quotes.');
  }

  // Generous, but enough to stop a loop spamming a vendor's inbox and their
  // lead-fee bill.
  await enforceRateLimit(`quote_${uid}`, 20, 24 * 60 * 60);

  const vendorSnap = await db.collection('vendors').doc(serviceId).get();
  const vendor     = vendorSnap.data();
  if (!vendorSnap.exists || vendor?.approved !== true) {
    throw new functions.https.HttpsError(
      'not-found', 'That vendor is not currently accepting requests.',
    );
  }

  const profile = (buyer.profile ?? {}) as Record<string, unknown>;
  const buyerName = [profile.firstName, profile.lastName]
    .filter((s) => typeof s === 'string' && s)
    .join(' ') || (buyer.name as string) || '';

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
      const id           = referrerSnap.data()?.realtorId;
      if (typeof id === 'string' && id) {
        referrerRealtorId = id;
      } else {
        // No id yet (the referrer is still pending approval) or a historical
        // inspector account. Attribution is degraded, not fatal — the buyer is
        // not at fault for their realtor's account state, so the quote still
        // goes through and the gap is logged for follow-up.
        functions.logger.warn('[requestQuote] referrer has no realtorId', { uid, referrerUid });
      }
    } catch (e: any) {
      // Same reasoning: a failed attribution lookup must not cost the vendor a
      // lead or the buyer their quote.
      functions.logger.error('[requestQuote] could not resolve referrer', {
        uid, referrerUid, message: e?.message,
      });
    }
  }

  const ref = await db.collection('leads').add({
    buyerUid:        uid,
    buyerName,
    buyerPhone:      (profile.phone as string) ?? (buyer.phone as string) ?? '',
    buyerEmail:      (profile.email as string) ?? (buyer.email as string) ?? '',
    propertyAddress: (profile.address as string) ?? '',
    walkThrough:     (profile.walkThrough as string) ?? '',
    closingDate:     (profile.closingDate as string) ?? '',
    vendorId:        serviceId,
    vendorUid:       (vendor.uid as string) ?? '',
    // Attribution comes from the server's record of who invited this buyer, not
    // from the device — it decides who receives the referral share.
    ...(referrerUid       ? { referrerUid } : {}),
    // …and `realtorId` is what actually authorises the realtor to see the lead.
    ...(referrerRealtorId ? { realtorId: referrerRealtorId } : {}),
    status:          'vendor_selected',
    source:          'buyer_app',
    createdAt:       FieldValue.serverTimestamp(),
    updatedAt:       FieldValue.serverTimestamp(),
  });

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

/** Firebase target. Netlify runs requestQuoteImpl through netlifyAdapter. */
export const requestQuote = functions.https.onCall(requestQuoteImpl);

// ─── Stamp lead fees server-side ──────────────────────────────────────────────
// The client no longer writes leadFee/inspectorEarning (and the Firestore rules
// reject it), because a device that sets its own fee can bill itself $0.
const LEAD_FEE_CENTS      = 3000;  // $30 per converted lead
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
export async function stampLeadFees(
  ref: FirebaseFirestore.DocumentReference,
  existing?: FirebaseFirestore.DocumentData,
): Promise<void> {
  if (existing && existing.leadFee !== undefined) return;

  const fee = LEAD_FEE_CENTS;
  await ref.update({
    leadFee:          fee,
    inspectorEarning: Math.round(fee * INSPECTOR_SHARE_PCT),
    updatedAt:        FieldValue.serverTimestamp(),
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
export const onLeadCreated = functions.firestore
  .document('leads/{leadId}')
  .onCreate(async (snap) => {
    await stampLeadFees(snap.ref, snap.data());
  });

// ─── Create or get Stripe customer ────────────────────────────────────────────
async function getOrCreateStripeCustomer(uid: string, email: string, name: string): Promise<string> {
  const userRef  = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  const userData = userSnap.data() || {};

  if (userData.stripeCustomerId) {
    return userData.stripeCustomerId as string;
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

function generateInviteCode(): string {
  let body = '';
  for (let i = 0; i < 5; i++) {
    body += CODE_ALPHABET[Math.floor(Math.random() * CODE_ALPHABET.length)];
  }
  return `RSC-${body}`;
}

export const createInviteImpl: CallableImpl = async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
  }

  const snap = await db.collection('users').doc(context.auth.uid).get();
  const me   = snap.data();

  if (!me || me.role !== 'realtor') {
    throw new functions.https.HttpsError(
      'permission-denied', 'Only realtors can invite buyers.',
    );
  }
  if (me.approved !== true) {
    throw new functions.https.HttpsError(
      'failed-precondition', 'Your account is still pending approval.',
    );
  }
  // Suspension has to block this too, or a suspended professional keeps minting
  // buyer invites and attributing new buyers to themselves.
  if (me.suspended === true) {
    throw new functions.https.HttpsError(
      'permission-denied', 'Your account is suspended.',
    );
  }

  await enforceRateLimit(`invite_${context.auth.uid}`, 40, 24 * 60 * 60);

  const buyerName = typeof data?.buyerName === 'string'
    ? data.buyerName.trim().slice(0, 80)
    : '';

  // Retry on the astronomically unlikely code collision.
  for (let attempt = 0; attempt < 5; attempt++) {
    const code = generateInviteCode();
    const ref  = db.collection('invites').doc(code);

    try {
      const expiresAt = new Date(Date.now() + INVITE_TTL_DAYS * 86_400_000);
      await ref.create({
        code,
        createdByUid:  context.auth.uid,
        createdByName: me.name ?? '',
        createdByRole: me.role,
        brokerage:     me.brokerage ?? me.company ?? '',
        phone:         me.phone ?? '',
        ...(buyerName ? { buyerName } : {}),
        expiresAt:     Timestamp.fromDate(expiresAt),
        createdAt:     FieldValue.serverTimestamp(),
      });

      functions.logger.info('[createInvite] issued', { uid: context.auth.uid, code });
      return { code, expiresAt: expiresAt.toISOString() };
    } catch (e: any) {
      // ALREADY_EXISTS -> collision; anything else is a real failure.
      if (e?.code !== 6) throw e;
    }
  }

  throw new functions.https.HttpsError('internal', 'Could not allocate an invite code.');
};

/** Firebase target. Netlify runs createInviteImpl through netlifyAdapter. */
export const createInvite = functions.https.onCall(createInviteImpl);

/** Look up an invite without consuming it, so the UI can fail fast. */
export const validateInviteImpl: CallableImpl = async (data) => {
  const code = typeof data?.code === 'string' ? data.code.trim().toUpperCase() : '';
  if (!code) {
    throw new functions.https.HttpsError('invalid-argument', 'A code is required.');
  }

  await enforceRateLimit(`invite_check_${code}`, 20, 60 * 60);

  const snap = await db.collection('invites').doc(code).get();
  if (!snap.exists) {
    throw new functions.https.HttpsError('not-found', 'That invite code was not recognised.');
  }

  const invite = snap.data()!;
  if (invite.redeemedByUid) {
    throw new functions.https.HttpsError('failed-precondition', 'That code has already been used.');
  }
  if (invite.expiresAt?.toDate?.() && invite.expiresAt.toDate() < new Date()) {
    throw new functions.https.HttpsError('failed-precondition', 'That code has expired.');
  }

  // Only non-sensitive detail, so the buyer can confirm who invited them.
  return {
    valid:         true,
    invitedByName: invite.createdByName ?? '',
    invitedByRole: invite.createdByRole ?? '',
    brokerage:     invite.brokerage ?? '',
  };
};

/** Firebase target. Netlify runs validateInviteImpl through netlifyAdapter. */
export const validateInvite = functions.https.onCall(validateInviteImpl);

/**
 * Consume an invite and create the buyer's profile.
 *
 * The caller must already be authenticated: the client creates the Firebase Auth
 * user first, then calls this to claim the code. The transaction is what
 * guarantees a code onboards exactly one buyer.
 */
export const redeemInviteImpl: CallableImpl = async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
  }

  const code = typeof data?.code === 'string' ? data.code.trim().toUpperCase() : '';
  const name = typeof data?.name === 'string' ? data.name.trim().slice(0, 120) : '';

  if (!code || !name) {
    throw new functions.https.HttpsError('invalid-argument', 'code and name are required.');
  }

  const uid       = context.auth.uid;
  const inviteRef = db.collection('invites').doc(code);
  const userRef   = db.collection('users').doc(uid);

  // Codes are one-time, but before this limit *accounts* were not one-code:
  // nothing stopped a caller walking a list of codes to find a live one.
  await enforceRateLimit(`redeem_${uid}`, 5, 60 * 60);

  const user = await db.runTransaction(async (tx) => {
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
    if (existing?.role) {
      throw new functions.https.HttpsError(
        'failed-precondition',
        existing.role === 'buyer'
          ? 'This account has already joined with an invite code.'
          : 'This account is registered as a professional and cannot join as a buyer.',
      );
    }

    if (!inviteSnap.exists) {
      throw new functions.https.HttpsError('not-found', 'That invite code was not recognised.');
    }

    const invite = inviteSnap.data()!;
    if (invite.redeemedByUid) {
      throw new functions.https.HttpsError(
        'failed-precondition', 'That code has already been used.',
      );
    }
    if (invite.expiresAt?.toDate?.() && invite.expiresAt.toDate() < new Date()) {
      throw new functions.https.HttpsError('failed-precondition', 'That code has expired.');
    }

    const newUser = {
      uid,
      email:         context.auth!.token.email ?? '',
      role:          'buyer' as const,
      name,
      // Buyers need no vetting: the role carries no privileges beyond their own
      // record. Set here rather than client-side so the rules stay strict.
      approved:      true,
      onboarded:     false,
      invitedByUid:  invite.createdByUid,
      invitedByRole: invite.createdByRole,
      createdAt:     FieldValue.serverTimestamp(),
    };

    tx.set(userRef, newUser, { merge: true });
    tx.update(inviteRef, {
      redeemedByUid: uid,
      redeemedAt:    FieldValue.serverTimestamp(),
    });

    return newUser;
  });

  functions.logger.info('[redeemInvite] redeemed', { uid, code });
  // createdAt is a server sentinel in the transaction; null it for the wire.
  return { user: { ...user, createdAt: null } };
};

/** Firebase target. Netlify runs redeemInviteImpl through netlifyAdapter. */
export const redeemInvite = functions.https.onCall(redeemInviteImpl);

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

function initialsOf(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0] ?? '')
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
export async function writePublicProfile(
  uid: string,
  after: FirebaseFirestore.DocumentData | null,
): Promise<void> {
  const ref = db.collection('publicProfiles').doc(uid);

  // Deleted, or not a role anyone else needs to look up — drop the projection.
  if (!after || !PUBLIC_ROLES.includes(after.role)) {
    await ref.delete().catch(() => undefined);
    return;
  }

  const name = (after.name as string) ?? '';

  await ref.set({
    uid,
    role:      after.role,
    name,
    initials:  initialsOf(name),
    brokerage: after.brokerage ?? after.company ?? '',
    phone:     after.phone ?? '',
    // Buyers see their own professional's intro video, so it belongs in the
    // safe projection rather than requiring a read of the users document.
    welcomeVideoUrl: after.welcomeVideoUrl ?? '',
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });
}

/** Re-read a user and refresh their projection. For callers holding only a uid. */
export async function syncPublicProfileFor(uid: string): Promise<void> {
  const snap = await db.collection('users').doc(uid).get();
  await writePublicProfile(uid, snap.exists ? snap.data()! : null);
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
export const syncPublicProfile = functions.firestore
  .document('users/{uid}')
  .onWrite(async (change, context) => {
    const { uid } = context.params as { uid: string };
    const after   = change.after.exists ? change.after.data()! : null;

    if (after && change.before.exists) {
      const prev = change.before.data()!;
      const unchanged =
        prev.name === after.name &&
        prev.phone === after.phone &&
        (prev.brokerage ?? prev.company) === (after.brokerage ?? after.company) &&
        prev.welcomeVideoUrl === after.welcomeVideoUrl &&
        prev.role === after.role;
      if (unchanged) return;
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
export const syncMyPublicProfileImpl: CallableImpl = async (_data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
  }
  await syncPublicProfileFor(context.auth.uid);
  return { ok: true };
};

export const syncMyPublicProfile = functions.https.onCall(syncMyPublicProfileImpl);

// ─────────────────────────────────────────────────────────────────────────────
// Admin console
//
// Every consequential action is a callable rather than a direct Firestore write,
// for two reasons: the Firestore rules make `approved`, `suspended`,
// `territories` and `fraudFlags` server-only, and each action has to land in the
// audit log. A client that could write these directly could also approve itself,
// or clear a fraud flag with no record of who cleared it.
// ─────────────────────────────────────────────────────────────────────────────

type AdminActor = { uid: string; name: string };

/** Assert the caller is an approved admin, and return who they are. */
async function assertAdmin(context: CallableContext): Promise<AdminActor> {
  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
  }
  const snap = await db.collection('users').doc(context.auth.uid).get();
  const me   = snap.data();
  if (!me || me.role !== 'admin') {
    throw new functions.https.HttpsError('permission-denied', 'Admin only.');
  }
  return { uid: context.auth.uid, name: me.name ?? 'Admin' };
}

/**
 * Append to the audit log.
 *
 * Deliberately never throws: losing an audit entry is bad, but failing the action
 * the operator just took because the log write failed is worse and more confusing.
 * A failure is logged for follow-up instead.
 */
async function audit(entry: {
  action: string;
  actor: AdminActor;
  targetUid?: string;
  targetName?: string;
  detail?: string;
}): Promise<void> {
  try {
    await db.collection('auditLog').add({
      action:     entry.action,
      actorUid:   entry.actor.uid,
      actorName:  entry.actor.name,
      targetUid:  entry.targetUid ?? null,
      targetName: entry.targetName ?? null,
      detail:     entry.detail ?? null,
      at:         FieldValue.serverTimestamp(),
    });
  } catch (e: any) {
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
export const claimFirstAdminImpl: CallableImpl = async (data, context) => {
  if (!context.auth) {
    throw new functions.https.HttpsError(
      'unauthenticated', 'Create an account and sign in first.',
    );
  }

  const expected = cfg().admin?.bootstrap_token
    || process.env.ADMIN_BOOTSTRAP_TOKEN
    || '';
  if (!expected) {
    throw new functions.https.HttpsError(
      'failed-precondition', 'Admin bootstrap is not enabled.',
    );
  }

  const provided = typeof data?.token === 'string' ? data.token : '';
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
    throw new functions.https.HttpsError(
      'already-exists',
      'An admin already exists. Ask them to grant you access.',
    );
  }

  const ref  = db.collection('users').doc(context.auth.uid);
  const snap = await ref.get();
  if (!snap.exists) {
    throw new functions.https.HttpsError(
      'failed-precondition', 'Finish creating your account first.',
    );
  }

  const me = snap.data()!;
  await ref.update({
    role:      'admin',
    approved:  true,
    suspended: false,
    updatedAt: FieldValue.serverTimestamp(),
  });

  const actor = { uid: context.auth.uid, name: me.name ?? 'Admin' };
  await audit({
    action:     'admin.bootstrap',
    actor,
    targetUid:  context.auth.uid,
    targetName: me.name ?? '',
    detail:     'First admin claimed via bootstrap token',
  });

  functions.logger.info('[claimFirstAdmin] promoted', { uid: context.auth.uid });
  return { ok: true };
};

/** Firebase target. The Netlify target wraps the same impl in netlify/api.ts. */
export const claimFirstAdmin = functions
  .runWith({ secrets: [...SECRETS.admin] })
  .https.onCall(claimFirstAdminImpl);

/**
 * Grant or revoke admin on another account.
 *
 * Kept separate from `claimFirstAdmin`: once one admin exists, adding more is a
 * normal audited admin action rather than a bootstrap.
 */
export const setUserRoleImpl: CallableImpl = async (data, context) => {
  const actor = await assertAdmin(context);

  const uid  = typeof data?.uid === 'string' ? data.uid : '';
  const role = typeof data?.role === 'string' ? data.role : '';
  if (!uid || !['admin', 'realtor', 'vendor', 'buyer'].includes(role)) {
    throw new functions.https.HttpsError('invalid-argument', 'uid and a valid role are required.');
  }

  // Losing the last admin would lock the platform out of its own approvals
  // queue, exactly the deadlock claimFirstAdmin exists to escape.
  const snap = await db.collection('users').doc(uid).get();
  if (!snap.exists) {
    throw new functions.https.HttpsError('not-found', 'No such user.');
  }
  const target = snap.data()!;
  if (target.role === 'admin' && role !== 'admin') {
    const admins = await db.collection('users').where('role', '==', 'admin').get();
    if (admins.size <= 1) {
      throw new functions.https.HttpsError(
        'failed-precondition', 'This is the only admin — promote someone else first.',
      );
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

  await db.collection('users').doc(uid).update({
    role,
    // A new admin is usable immediately; other roles keep their existing gate.
    ...(role === 'admin' ? { approved: true, suspended: false } : {}),
    ...(needsId ? { [idField!]: mintRoleId(role === 'vendor' ? 'VN' : 'RA') } : {}),
    updatedAt: FieldValue.serverTimestamp(),
  });

  // `role` is projected, so the public record is wrong until this runs — and
  // on Netlify nothing else will ever run it.
  await syncPublicProfileFor(uid);

  await audit({
    action:     'user.role_changed',
    actor,
    targetUid:  uid,
    targetName: target.name ?? '',
    detail:     `${target.role ?? 'unknown'} -> ${role}`,
  });

  return { ok: true };
};

/** Firebase target. Netlify runs setUserRoleImpl through netlifyAdapter. */
export const setUserRole = functions.https.onCall(setUserRoleImpl);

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
function mintRoleId(prefix: string): string {
  return `${prefix}${randomBytes(6).toString('hex').toUpperCase()}`;
}

/** The `users` field that carries a role's id. */
function roleIdField(role: string): 'realtorId' | 'vendorId' | null {
  if (role === 'realtor') return 'realtorId';
  if (role === 'vendor')  return 'vendorId';
  return null;
}

/** Deterministic key for one service+metro holding. */
function territoryKey(serviceId: string, metro: string): string {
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
export const approveUserImpl: CallableImpl = async (data, context) => {
  const actor = await assertAdmin(context);

  const uid = typeof data?.uid === 'string' ? data.uid : '';
  if (!uid) {
    throw new functions.https.HttpsError('invalid-argument', 'uid is required.');
  }

  const userRef  = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'No such account.');
  }

  const user = userSnap.data()!;
  if (!['realtor', 'vendor'].includes(user.role)) {
    throw new functions.https.HttpsError(
      'failed-precondition', 'Only realtors and vendors need approval.',
    );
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
        updatedAt:       FieldValue.serverTimestamp(),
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
    const field  = roleIdField(user.role);
    const nrdsId = typeof user.nrdsId === 'string' ? user.nrdsId.replace(/\D/g, '') : '';

    await db.runTransaction(async (tx) => {
      // Applications filed before the field existed have no id. Approving them
      // is still allowed — refusing would strand accounts that did nothing
      // wrong — but nothing is claimed, so nothing protects them either. The
      // queue shows the admin that the id is missing.
      if (nrdsId) {
        const claimRef = db.collection('nrdsRegistry').doc(nrdsId);
        const held     = await tx.get(claimRef);

        if (held.exists && held.data()!.uid !== uid) {
          throw new functions.https.HttpsError(
            'already-exists',
            `NRDS ID ${nrdsId} is already registered to another account. `
            + 'Confirm the applicant\'s identity before approving.',
          );
        }
        // Idempotent: re-approving the same account rewrites its own claim
        // rather than colliding with it.
        tx.set(claimRef, {
          nrdsId,
          uid,
          name:       user.name ?? '',
          claimedAt:  FieldValue.serverTimestamp(),
          claimedBy:  actor.uid,
        });
      }

      tx.update(userRef, {
        approved:   true,
        approvedAt: FieldValue.serverTimestamp(),
        approvedBy: actor.uid,
        // Issued here, not at signup: a self-chosen id is a readable-leads hole.
        ...(field && !user[field] ? { [field]: mintRoleId('RA') } : {}),
        // What was actually checked, recorded alongside the decision. A bare
        // "approved" cannot distinguish an id confirmed against NAR from one
        // that merely looked well-formed, and those are very different claims
        // to be making about a realtor six months from now.
        nrdsVerification: nrdsId
          ? { status: 'claimed', checkedAgainst: 'format + RSC registry', at: FieldValue.serverTimestamp() }
          : { status: 'absent',  checkedAgainst: 'none',                  at: FieldValue.serverTimestamp() },
        updatedAt:  FieldValue.serverTimestamp(),
      });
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
  const vendorId  = user.vendorId || mintRoleId('VN');
  const serviceId = typeof data?.serviceId === 'string' ? data.serviceId : (user.serviceId ?? '');
  const metro     = typeof data?.metro === 'string' ? data.metro : (user.metro ?? '');
  const tier      = typeof data?.tier === 'string' ? data.tier : (user.requestedTier ?? 'tier1');

  // serviceId and metro come from the vendor's application at signup; an admin
  // may override them on the approve call. Both are required because together
  // they are the exclusive-territory key.
  if (!serviceId || !metro) {
    throw new functions.https.HttpsError(
      'invalid-argument',
      'This vendor has no service category or market on file. Ask them to '
      + 'reapply with both, or supply them when approving.',
    );
  }

  // Only Tier 1 buys exclusivity; the lower tiers may share a metro.
  const wantsExclusive = tier === 'tier1';
  const key            = territoryKey(serviceId, metro);
  const territoryRef   = db.collection('territories').doc(key);

  await db.runTransaction(async (tx) => {
    if (wantsExclusive) {
      const held = await tx.get(territoryRef);
      if (held.exists && held.data()!.vendorUid !== uid) {
        throw new functions.https.HttpsError(
          'already-exists',
          `${held.data()!.vendorName} already holds ${serviceId} in ${metro}.`,
        );
      }
      tx.set(territoryRef, {
        serviceId,
        metro,
        vendorUid:  uid,
        vendorId,
        vendorName: user.name ?? '',
        tier,
        claimedAt:  FieldValue.serverTimestamp(),
      });
    }

    tx.update(userRef, {
      approved:   true,
      approvedAt: FieldValue.serverTimestamp(),
      approvedBy: actor.uid,
      serviceId,
      metro,
      vendorId,
      updatedAt:  FieldValue.serverTimestamp(),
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
      name: user.name ?? '',
      updatedAt: FieldValue.serverTimestamp(),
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

/** Firebase target. Netlify runs approveUserImpl through netlifyAdapter. */
export const approveUser = functions.https.onCall(approveUserImpl);

/** Decline an application, with a reason the applicant can be told. */
export const rejectUserImpl: CallableImpl = async (data, context) => {
  const actor  = await assertAdmin(context);
  const uid    = typeof data?.uid === 'string' ? data.uid : '';
  const reason = typeof data?.reason === 'string' ? data.reason.trim().slice(0, 300) : '';

  if (!uid) throw new functions.https.HttpsError('invalid-argument', 'uid is required.');

  const userRef  = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'No such account.');
  }

  await userRef.update({
    approved:        false,
    rejected:        true,
    rejectionReason: reason || null,
    rejectedAt:      FieldValue.serverTimestamp(),
    rejectedBy:      actor.uid,
    updatedAt:       FieldValue.serverTimestamp(),
  });

  await audit({
    action: 'reject_user', actor, targetUid: uid,
    targetName: userSnap.data()!.name,
    detail: reason || 'No reason given',
  });

  return { ok: true };
};

/** Firebase target. Netlify runs rejectUserImpl through netlifyAdapter. */
export const rejectUser = functions.https.onCall(rejectUserImpl);

/**
 * Suspend or reinstate an account.
 *
 * A suspended vendor also releases its territory, so a metro is not left locked
 * by an account that can no longer serve it.
 */
export const setUserSuspendedImpl: CallableImpl = async (data, context) => {
  const actor     = await assertAdmin(context);
  const uid       = typeof data?.uid === 'string' ? data.uid : '';
  const suspended = data?.suspended === true;
  const reason    = typeof data?.reason === 'string' ? data.reason.trim().slice(0, 300) : '';

  if (!uid) throw new functions.https.HttpsError('invalid-argument', 'uid is required.');
  if (uid === actor.uid) {
    throw new functions.https.HttpsError(
      'failed-precondition', 'You cannot suspend your own account.',
    );
  }

  const userRef  = db.collection('users').doc(uid);
  const userSnap = await userRef.get();
  if (!userSnap.exists) {
    throw new functions.https.HttpsError('not-found', 'No such account.');
  }
  const user = userSnap.data()!;

  await userRef.update({
    suspended,
    suspendedReason: suspended ? (reason || null) : null,
    suspendedAt: suspended ? FieldValue.serverTimestamp() : null,
    updatedAt:   FieldValue.serverTimestamp(),
  });

  // Unlist the vendor, and release or restore their market.
  //
  // Suspension frees the metro so another vendor can serve those buyers. That is
  // the right call, but it means reinstating has to try to take the territory
  // back — otherwise a reinstated Tier 1 vendor keeps paying $149 for an
  // exclusivity they no longer hold, and nothing tells anyone.
  let territoryRestored = false;
  let territoryTakenBy: string | null = null;

  if (user.role === 'vendor' && user.vendorId) {
    await db.collection('vendors').doc(user.vendorId).set(
      { approved: !suspended, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );

    if (user.serviceId && user.metro) {
      const ref = db.collection('territories').doc(territoryKey(user.serviceId, user.metro));

      if (suspended) {
        const held = await ref.get();
        if (held.exists && held.data()!.vendorUid === uid) await ref.delete();
      } else {
        // Reinstating: reclaim the market only if it is still free. Doing this in
        // a transaction means a concurrent approval cannot be overwritten.
        await db.runTransaction(async (tx) => {
          const held = await tx.get(ref);
          if (held.exists && held.data()!.vendorUid !== uid) {
            territoryTakenBy = held.data()!.vendorName ?? 'another vendor';
            return;
          }
          tx.set(ref, {
            serviceId:  user.serviceId,
            metro:      user.metro,
            vendorUid:  uid,
            vendorId:   user.vendorId,
            vendorName: user.name ?? '',
            tier:       'tier1',
            claimedAt:  FieldValue.serverTimestamp(),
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

/** Firebase target. Netlify runs setUserSuspendedImpl through netlifyAdapter. */
export const setUserSuspended = functions.https.onCall(setUserSuspendedImpl);

/** Mark a fraud flag handled. Routed through here so the log records who did it. */
export const resolveFraudFlagImpl: CallableImpl = async (data, context) => {
  const actor = await assertAdmin(context);
  const id    = typeof data?.id === 'string' ? data.id : '';
  const note  = typeof data?.note === 'string' ? data.note.trim().slice(0, 300) : '';

  if (!id) throw new functions.https.HttpsError('invalid-argument', 'id is required.');

  const ref = db.collection('fraudFlags').doc(id);
  if (!(await ref.get()).exists) {
    throw new functions.https.HttpsError('not-found', 'No such flag.');
  }

  await ref.update({
    resolved:     true,
    resolvedAt:   FieldValue.serverTimestamp(),
    resolvedBy:   actor.uid,
    resolutionNote: note || null,
  });

  await audit({ action: 'resolve_fraud_flag', actor, detail: `${id}${note ? `: ${note}` : ''}` });
  return { ok: true };
};

/** Firebase target. Netlify runs resolveFraudFlagImpl through netlifyAdapter. */
export const resolveFraudFlag = functions.https.onCall(resolveFraudFlagImpl);

/** Hand a held territory to a different vendor, or free it. */
export const reassignTerritoryImpl: CallableImpl = async (data, context) => {
  const actor     = await assertAdmin(context);
  const serviceId = typeof data?.serviceId === 'string' ? data.serviceId : '';
  const metro     = typeof data?.metro === 'string' ? data.metro : '';
  const toUid     = typeof data?.toUid === 'string' ? data.toUid : '';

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
  const user     = userSnap.data();
  if (!user || user.role !== 'vendor') {
    throw new functions.https.HttpsError('failed-precondition', 'Target is not a vendor.');
  }

  await ref.set({
    serviceId, metro,
    vendorUid:  toUid,
    vendorId:   user.vendorId ?? '',
    vendorName: user.name ?? '',
    tier:       'tier1',
    claimedAt:  FieldValue.serverTimestamp(),
  });

  await audit({
    action: 'reassign_territory', actor, targetUid: toUid, targetName: user.name,
    detail: `${serviceId} in ${metro}`,
  });
  return { ok: true };
};

/** Firebase target. Netlify runs reassignTerritoryImpl through netlifyAdapter. */
export const reassignTerritory = functions.https.onCall(reassignTerritoryImpl);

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

export {
  // Subscription lifecycle. The webhook is the important one: without it a
  // subscription is created and then never updated again, so renewals,
  // cancellations and failed payments would silently never reach Firestore and
  // every revenue figure would drift from reality.
  createCheckoutSession,
  stripeWebhook,
  cancelSubscription,
} from './stripe';

export {
  // App Store Guideline 5.1.1(v) requires in-app account deletion for any app
  // with account creation, and Google Play requires an equivalent path.
  requestAccountDeletion,
  exportMyData,
} from './account';
