import * as functions from 'firebase-functions';
import * as admin from 'firebase-admin';
// Imported from the subpath rather than reached through `admin.firestore.*`:
// TypeScript's __importStar namespace copy loses the FieldValue/Timestamp
// properties, so `FieldValue` is undefined at runtime and every
// serverTimestamp() call throws.
import { FieldValue, Timestamp } from 'firebase-admin/firestore';
import type { Firestore } from 'firebase-admin/firestore';
import Stripe from 'stripe';
import type { CallableImpl } from './netlifyAdapter';

// ─────────────────────────────────────────────────────────────────────────────
// Subscription lifecycle
//
// `createPaymentIntent` / `activateSubscription` in index.ts can *start* a
// subscription, and nothing ever changed it afterwards. Renewals, cancellations,
// failed cards and plan changes all happen inside Stripe, so `subscriptionPlan`,
// `subscriptionRate`, `subscriptionStatus`, `subscriptionRenewsAt` and
// `subscriptionStart` on the user doc went stale the moment anything moved —
// and those five fields are what every revenue figure on the dashboards and in
// the admin console is computed from.
//
// This module closes that loop: Checkout starts a subscription, the webhook is
// the single writer that keeps Firestore in step with Stripe, and cancellation
// runs through Stripe rather than being flipped locally.
// ─────────────────────────────────────────────────────────────────────────────

let firestore: Firestore | null = null;

/**
 * Firestore, resolved on first use rather than at module scope.
 *
 * `admin.initializeApp()` lives in index.ts, but ES import hoisting evaluates
 * this module's body *before* index.ts's statements run, so a module-scope
 * `admin.firestore()` here would throw "the default Firebase app does not
 * exist" at cold start. Initialising a second app instead would make index.ts's
 * own initializeApp() throw, so the handle is fetched lazily.
 */
function db(): Firestore {
  if (!firestore) firestore = admin.firestore();
  return firestore;
}

// ─── Config ───────────────────────────────────────────────────────────────────
//
// Read per call, not captured at module load. A Secret Manager value is mounted
// only into containers whose function declared it via `.runWith({ secrets })`,
// and index.js loads in every container — so a module-level capture freezes ''
// for any function that did not declare the secret, permanently. See the
// SECRETS block in index.ts for the full explanation.
const stripeSecret  = () => functions.config().stripe?.secret_key     || process.env.STRIPE_SECRET_KEY     || '';
const webhookSecret = () => functions.config().stripe?.webhook_secret || process.env.STRIPE_WEBHOOK_SECRET || '';
const appUrl        = () => functions.config().app?.url               || process.env.APP_URL               || 'https://readysetclose.app';

/** Secrets every billing function must declare. Price ids are not secrets. */
export const STRIPE_SECRETS = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET'] as const;

/**
 * Free trial granted on every plan, in days.
 *
 * Set from the app's own marketing: all five plan CTAs say "1st Month Free".
 * Zero here means the first payment is taken immediately, which is what the
 * code did before — on a button that promised otherwise.
 */
const TRIAL_DAYS = 30;

const stripeClient = () => new Stripe(stripeSecret(), { apiVersion: '2023-10-16' });

/** Is billing configured at all? Evaluated per call, for the reason above. */
export const isStripeConfigured = (): boolean => stripeSecret().length > 0;

/**
 * Fail fast, and legibly, when Stripe has not been wired up yet.
 *
 * `new Stripe('')` constructs happily and only fails at the first API call,
 * with a raw "You did not provide an API key" that would surface verbatim in
 * the app's checkout alert. Everything else in RSC works without Stripe, so the
 * honest behaviour is to tell the caller billing is not live yet.
 */
function assertStripeConfigured(): void {
  if (isStripeConfigured()) return;
  throw new functions.https.HttpsError(
    'failed-precondition',
    'Payments are not set up yet. Please check back shortly.',
  );
}

// ─── Plan catalogue ───────────────────────────────────────────────────────────

export type PlanKey = 'basic' | 'premium' | 'tier1' | 'page1' | 'page2';

/**
 * Which kind of account a plan is sold to. Realtors buy the two `professional`
 * plans; vendors have their own three tiers.
 */
export type PlanAudience = 'professional' | 'vendor';

export type Plan = {
  label:       string;
  amountCents: number;
  role:        PlanAudience;
  /** Only Tier 1 buys a metro territory lock. */
  exclusive?:  boolean;
};

/**
 * The one place prices live.
 *
 * Rates were previously spelled out at each call site (and `createPaymentIntent`
 * still charges its own numbers), which is how a vendor tier ended up billed at
 * an inspector's price. Everything here — validation, the rate written to the
 * user doc, the audit trail — reads from this table.
 */
export const PLANS: Record<PlanKey, Plan> = {
  basic:   { label: 'Basic',           amountCents: 1999,  role: 'professional' },
  premium: { label: 'Premium',         amountCents: 2999,  role: 'professional' },
  tier1:   { label: 'Tier 1',          amountCents: 14900, role: 'vendor', exclusive: true },
  page1:   { label: 'Page 1 Standard', amountCents: 9900,  role: 'vendor' },
  page2:   { label: 'Page 2 Local',    amountCents: 4900,  role: 'vendor' },
};

const PLAN_KEYS = Object.keys(PLANS) as PlanKey[];

/** Statuses the app treats as paid-up. Everything else loses entitlements. */
export type SubscriptionStatus = 'active' | 'past_due' | 'canceled' | 'trialing';

/**
 * Statuses that keep a vendor's listing and exclusive territory.
 *
 * `past_due` is deliberately included. Stripe retries a failed renewal over
 * roughly two to three weeks (smart retries), and most recover. Treating the
 * first failed charge as "not entitled" **deleted the territory document and
 * unlisted the vendor** — and because `approveUser` short-circuits on
 * `approved === true`, nothing restored either one when the payment then
 * succeeded. The vendor kept being billed $149/month while invisible to every
 * buyer, and their metro was silently freed for a competitor.
 *
 * A subscription that never recovers ends as `canceled`/`unpaid`, which does
 * revoke. This is a dunning grace period, not a free ride.
 */
const ENTITLED_STATUSES: SubscriptionStatus[] = ['active', 'trialing', 'past_due'];

/**
 * Stripe price id for a plan, e.g. `stripe.price_tier1` in functions config or
 * `STRIPE_PRICE_TIER1` in the environment. Read per call rather than captured at
 * module load so a config change lands on the next cold start without edits here.
 */
function priceIdFor(plan: PlanKey): string {
  const configured = functions.config().stripe?.[`price_${plan}`];
  return configured || process.env[`STRIPE_PRICE_${plan.toUpperCase()}`] || '';
}

function asPlanKey(value: unknown): PlanKey | null {
  return typeof value === 'string' && (PLAN_KEYS as string[]).includes(value)
    ? (value as PlanKey)
    : null;
}

function audienceForRole(role: unknown): PlanAudience | null {
  if (role === 'realtor') return 'professional';
  if (role === 'vendor')  return 'vendor';
  return null;
}

/**
 * Stripe's status vocabulary is wider than the app's four states.
 *
 * `incomplete` folds into past_due: the money has not arrived yet, but Stripe is
 * still trying, and `past_due` is inside the dunning grace period.
 *
 * `unpaid` does NOT fold into past_due. It is the terminal state Stripe moves a
 * subscription to once retries are exhausted, so it must revoke — folding it in
 * would have made the grace period permanent.
 *
 * `paused` folds into canceled because a paused subscription is not billing.
 */
function mapStatus(status: Stripe.Subscription.Status): SubscriptionStatus {
  switch (status) {
    case 'active':             return 'active';
    case 'trialing':           return 'trialing';
    case 'past_due':           return 'past_due';
    case 'incomplete':         return 'past_due';
    case 'unpaid':             return 'canceled';
    case 'canceled':           return 'canceled';
    case 'incomplete_expired': return 'canceled';
    case 'paused':             return 'canceled';
    default:                   return 'canceled';
  }
}

/** Stripe expands some references and returns bare ids for others. */
function idOf(ref: string | { id?: string } | null | undefined): string {
  if (!ref) return '';
  return typeof ref === 'string' ? ref : (ref.id ?? '');
}

/** Deterministic key for one service+metro holding — matches index.ts. */
function territoryKey(serviceId: string, metro: string): string {
  return `${serviceId}__${metro.trim().toLowerCase().replace(/\s+/g, '-')}`;
}

// ─── Local copies of index.ts helpers ─────────────────────────────────────────
// Duplicated rather than imported: index.ts imports this module, so importing
// back would be circular, and the orchestrator owns that file.

/**
 * Fixed-window rate limit. Throws `resource-exhausted` once `limit` calls have
 * been made for `key` inside `windowSeconds`.
 */
async function enforceRateLimit(
  key: string,
  limit: number,
  windowSeconds: number,
): Promise<void> {
  const ref = db().collection('rateLimits').doc(key);
  const now = Date.now();

  await db().runTransaction(async (tx) => {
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

/**
 * Append a billing event to the audit log, attributed to Stripe rather than to a
 * human operator.
 *
 * Never throws, for the same reason as the admin `audit()` helper: losing a log
 * line is bad, but aborting a webhook because the log write failed would leave
 * Firestore disagreeing with Stripe, which is worse.
 */
async function auditStripe(entry: {
  action: string;
  targetUid?: string | null;
  targetName?: string | null;
  detail?: string;
}): Promise<void> {
  try {
    await db().collection('auditLog').add({
      action:     entry.action,
      actorUid:   'stripe',
      actorName:  'Stripe',
      targetUid:  entry.targetUid ?? null,
      targetName: entry.targetName ?? null,
      detail:     entry.detail ?? null,
      at:         FieldValue.serverTimestamp(),
    });
  } catch (e: any) {
    functions.logger.error('[auditStripe] failed to record event', {
      action: entry.action, message: e.message,
    });
  }
}

// ─── Checkout ─────────────────────────────────────────────────────────────────

async function getOrCreateStripeCustomer(
  uid: string,
  user: Record<string, any>,
): Promise<string> {
  if (typeof user.stripeCustomerId === 'string' && user.stripeCustomerId) {
    return user.stripeCustomerId;
  }

  const customer = await stripeClient().customers.create({
    email:    user.email ?? undefined,
    name:     user.name ?? undefined,
    metadata: { uid },
  });

  await db().collection('users').doc(uid).set(
    { stripeCustomerId: customer.id, updatedAt: FieldValue.serverTimestamp() },
    { merge: true },
  );
  return customer.id;
}

/**
 * Open a hosted Checkout session for one of the plans in `PLANS`.
 *
 * Subscription mode, not a one-off PaymentIntent: Stripe then owns the billing
 * cycle and tells us about every renewal, dunning attempt and cancellation
 * through `stripeWebhook`, which is the only way the user doc can stay truthful.
 *
 * The plan is validated against the caller's own role here rather than trusted
 * from the client, so a vendor cannot check out on a $19.99 realtor plan.
 */
export const createCheckoutSessionImpl: CallableImpl = async (data, context) => {
  assertStripeConfigured();

  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
  }
  const uid  = context.auth.uid;
  const plan = asPlanKey(data?.plan);

  if (!plan) {
    throw new functions.https.HttpsError('invalid-argument', 'Unknown plan.');
  }

  // Each session creates a Stripe customer record on first use; a loop would
  // pollute the Stripe account and the customer list operators read.
  await enforceRateLimit(`checkout_${uid}`, 10, 60 * 60);

  const userRef  = db().collection('users').doc(uid);
  const userSnap = await userRef.get();
  const me       = userSnap.data();

  if (!me) {
    throw new functions.https.HttpsError('not-found', 'No profile for this account.');
  }

  const audience = audienceForRole(me.role);
  if (!audience) {
    // Buyers never pay — they receive the $50 vendor closing gifts instead.
    throw new functions.https.HttpsError(
      'failed-precondition', 'This account type has no subscription.',
    );
  }
  if (PLANS[plan].role !== audience) {
    throw new functions.https.HttpsError(
      'failed-precondition',
      `The ${PLANS[plan].label} plan is not available to a ${me.role}.`,
    );
  }

  const priceId = priceIdFor(plan);
  if (!priceId) {
    functions.logger.error('[createCheckoutSession] no price id configured', { plan });
    throw new functions.https.HttpsError(
      'failed-precondition', 'That plan is not available for purchase yet.',
    );
  }

  try {
    const customerId = await getOrCreateStripeCustomer(uid, me);

    const session = await stripeClient().checkout.sessions.create({
      mode:                'subscription',
      customer:            customerId,
      line_items:          [{ price: priceId, quantity: 1 }],
      client_reference_id: uid,
      metadata:            { uid, plan },
      // Copied onto the subscription too: `customer.subscription.*` events carry
      // no session, so without this the webhook can only find the owner by
      // reverse-looking-up stripeCustomerId.
      subscription_data:   {
        metadata: { uid, plan },
        // Every CTA in the app reads "1st Month Free" — all five plans, plus
        // the paywall footnote — and nothing here requested a trial, so the
        // card was charged in full the moment someone tapped a button that
        // said free. That is a chargeback and a complaint on day one, and it
        // contradicts the Terms, which contain no trial clause.
        //
        // Honouring the published promise is the side of this that cannot harm
        // a customer, so the code now matches the copy. If the intent was to
        // charge immediately, change this to 0 AND strike "1st Month Free"
        // from the five CTAs in src/data/rscData.ts and the PricingScreen
        // footnote — the two have to move together, whichever way they go.
        trial_period_days: TRIAL_DAYS,
      },
      success_url:         `${appUrl()}/billing/success?session_id={CHECKOUT_SESSION_ID}`,
      cancel_url:          `${appUrl()}/billing/cancelled`,
    });

    functions.logger.info('[createCheckoutSession] created', {
      uid, plan, sessionId: session.id,
    });

    return { url: session.url, sessionId: session.id };
  } catch (e: any) {
    if (e instanceof functions.https.HttpsError) throw e;
    functions.logger.error('[createCheckoutSession] Stripe error', { uid, plan, message: e.message });
    // Provider messages can name internal price ids and account detail.
    throw new functions.https.HttpsError('internal', 'Could not start checkout.');
  }
};

/** Firebase target. Netlify runs createCheckoutSessionImpl through netlifyAdapter. */
export const createCheckoutSession = functions.runWith({ secrets: [...STRIPE_SECRETS] }).https.onCall(createCheckoutSessionImpl);

// ─── Webhook ──────────────────────────────────────────────────────────────────

type AppliedSubscription = {
  status: SubscriptionStatus;
  plan:   PlanKey | null;
  name:   string;
  /** True when an exclusive metro was handed back as a result of this event. */
  released: boolean;
  /** True when a lapsed vendor's listing and metro were re-claimed. */
  restored: boolean;
};

/**
 * Find the RSC account behind a Stripe subscription.
 *
 * Metadata is the fast path, but subscriptions created before this module
 * existed (or by hand in the Stripe dashboard) have none, so fall back to the
 * `stripeCustomerId` already stored on the user doc.
 */
async function resolveUid(sub: Stripe.Subscription): Promise<string | null> {
  const fromMetadata = typeof sub.metadata?.uid === 'string' ? sub.metadata.uid : '';
  if (fromMetadata) return fromMetadata;

  const customerId = idOf(sub.customer);
  if (!customerId) return null;

  const found = await db()
    .collection('users')
    .where('stripeCustomerId', '==', customerId)
    .limit(1)
    .get();

  return found.empty ? null : found.docs[0].id;
}

/**
 * Which plan a subscription represents.
 *
 * Metadata first, then the price id on the line item — a plan change made in the
 * Stripe dashboard swaps the price but leaves the original metadata behind, so
 * the price lookup is what catches upgrades and downgrades.
 */
function planFor(sub: Stripe.Subscription): PlanKey | null {
  const items = sub.items?.data ?? [];
  for (const item of items) {
    const priceId = idOf(item.price);
    if (!priceId) continue;
    const match = PLAN_KEYS.find((key) => priceIdFor(key) === priceId);
    if (match) return match;
  }
  return asPlanKey(sub.metadata?.plan);
}

/**
 * Release the entitlements a vendor was paying for.
 *
 * A Tier 1 vendor's $149 buys an exclusive metro. Once they stop paying they
 * cannot keep it locked, or that service stays unavailable in that city while
 * nobody is billed for it. The territory is only deleted when this vendor still
 * holds it — an admin may have reassigned it already, and deleting then would
 * evict the new holder.
 *
 * The user's `approved` flag is deliberately left alone: they lose the listing,
 * not their vetted status, so paying again does not mean reapplying.
 */
async function revokeVendorEntitlements(
  uid: string,
  user: Record<string, any>,
): Promise<boolean> {
  if (user.role !== 'vendor') return false;

  let released = false;

  const serviceId = typeof user.serviceId === 'string' ? user.serviceId : '';
  const metro     = typeof user.metro === 'string' ? user.metro : '';

  if (serviceId && metro) {
    const ref = db().collection('territories').doc(territoryKey(serviceId, metro));
    await db().runTransaction(async (tx) => {
      const held = await tx.get(ref);
      // Reassigned on every transaction attempt, not just the first.
      released = held.exists && held.data()?.vendorUid === uid;
      if (released) tx.delete(ref);
    });
  }

  const vendorId = typeof user.vendorId === 'string' ? user.vendorId : '';
  if (vendorId) {
    const listingRef = db().collection('vendors').doc(vendorId);
    // Only unlist an existing listing: a merge-set would otherwise create a
    // stub catalogue doc for a vendor who was never published.
    if ((await listingRef.get()).exists) {
      await listingRef.set(
        { approved: false, updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      );
    }
  }

  functions.logger.info('[revokeVendorEntitlements] revoked', { uid, released });
  return released;
}

/**
 * Re-claim the territory and re-list a vendor whose subscription is paid up
 * again.
 *
 * Idempotent: if the vendor already holds the territory and is already listed,
 * this does nothing. If a competitor took the metro while they were lapsed, the
 * claim is *not* stolen back — the listing is restored but exclusivity is not,
 * and the returned flag stays false so the audit entry says so. An operator then
 * resolves it with `reassignTerritory`.
 */
async function restoreVendorEntitlements(
  uid: string,
  user: Record<string, any>,
): Promise<boolean> {
  if (user.role !== 'vendor') return false;

  const serviceId = typeof user.serviceId === 'string' ? user.serviceId : '';
  const metro     = typeof user.metro === 'string' ? user.metro : '';
  const vendorId  = typeof user.vendorId === 'string' ? user.vendorId : '';
  if (!vendorId) return false;

  // Re-list first: a paid-up vendor should be visible even if their exclusive
  // metro was reassigned in the meantime.
  const listingRef = db().collection('vendors').doc(vendorId);
  const listing    = await listingRef.get();
  if (listing.exists && listing.data()?.approved !== true) {
    await listingRef.set(
      { approved: true, updatedAt: FieldValue.serverTimestamp() },
      { merge: true },
    );
  }

  if (!serviceId || !metro) return false;

  let reclaimed = false;
  const ref = db().collection('territories').doc(territoryKey(serviceId, metro));
  await db().runTransaction(async (tx) => {
    const held = await tx.get(ref);
    // Assigned on every attempt, not just the first, so a transaction retry
    // cannot report a stale outcome.
    reclaimed = false;
    if (held.exists) {
      // Somebody else holds it now — leave them alone.
      reclaimed = held.data()?.vendorUid === uid;
      return;
    }
    tx.set(ref, {
      serviceId,
      metro,
      vendorUid:  uid,
      vendorId,
      vendorName: user.name ?? '',
      tier:       user.requestedTier === 'tier1' ? 'tier1' : 'shared',
      claimedAt:  FieldValue.serverTimestamp(),
    });
    reclaimed = true;
  });

  functions.logger.info('[restoreVendorEntitlements] restored', { uid, reclaimed });
  return reclaimed;
}

/**
 * Write a Stripe subscription onto the user doc.
 *
 * This is the only writer of the `subscription*` fields, so every event type
 * routes through it and they cannot drift apart. `subscriptionStart` is written
 * once and then preserved — the dashboard shows it as "member since", which a
 * renewal must not reset.
 *
 * `statusOverride` exists for `customer.subscription.deleted`, whose payload can
 * still report the status of the period that just ended.
 */
async function applySubscription(
  uid: string,
  sub: Stripe.Subscription,
  statusOverride?: SubscriptionStatus,
): Promise<AppliedSubscription | null> {
  const userRef  = db().collection('users').doc(uid);
  const userSnap = await userRef.get();
  const user     = userSnap.data();

  if (!user) {
    functions.logger.warn('[applySubscription] no user doc', { uid, subscriptionId: sub.id });
    return null;
  }

  const plan   = planFor(sub);
  const status = statusOverride ?? mapStatus(sub.status);

  const update: Record<string, unknown> = {
    subscriptionId:     sub.id,
    subscriptionStatus: status,
    // Distinct from `status`: a subscription set to lapse is still active and
    // still entitled until the period it was paid for runs out.
    subscriptionCancelAtPeriodEnd: sub.cancel_at_period_end === true,
    updatedAt:          FieldValue.serverTimestamp(),
  };

  if (plan) {
    update.subscriptionPlan = plan;
    // Dollars, not cents: the dashboards and the admin revenue roll-up read this
    // field straight into a `$` figure.
    update.subscriptionRate = PLANS[plan].amountCents / 100;
  }
  if (typeof sub.current_period_end === 'number') {
    update.subscriptionRenewsAt = Timestamp.fromMillis(sub.current_period_end * 1000);
  }
  if (!user.subscriptionStart && typeof sub.start_date === 'number') {
    update.subscriptionStart = Timestamp.fromMillis(sub.start_date * 1000);
  }

  const customerId = idOf(sub.customer);
  if (customerId && !user.stripeCustomerId) {
    update.stripeCustomerId = customerId;
  }

  await userRef.set(update, { merge: true });

  const entitled = ENTITLED_STATUSES.includes(status);
  const released = entitled ? false : await revokeVendorEntitlements(uid, user);
  // Recovery is not automatic anywhere else: `approveUser` returns early for an
  // already-approved account, so without this a vendor whose subscription
  // lapsed and then recovered stayed unlisted and territory-less forever.
  const restored = entitled ? await restoreVendorEntitlements(uid, user) : false;

  return { status, plan, name: user.name ?? '', released, restored };
}

/** Human-readable tail for the audit entry, so the log reads without Stripe open. */
function describe(applied: AppliedSubscription): string {
  const label = applied.plan ? PLANS[applied.plan].label : 'unknown plan';
  const rate  = applied.plan ? `$${(PLANS[applied.plan].amountCents / 100).toFixed(2)}/mo` : '';
  return [
    `${label}${rate ? ` (${rate})` : ''} → ${applied.status}`,
    applied.released ? 'exclusive territory released' : '',
    applied.restored ? 'listing and territory restored' : '',
  ].filter(Boolean).join(' · ');
}

async function handleCheckoutCompleted(session: Stripe.Checkout.Session): Promise<void> {
  const uid = session.client_reference_id
    || (typeof session.metadata?.uid === 'string' ? session.metadata.uid : '');

  if (!uid) {
    functions.logger.warn('[stripeWebhook] checkout session with no uid', { sessionId: session.id });
    return;
  }

  const subscriptionId = idOf(session.subscription);
  if (!subscriptionId) {
    // A completed session in payment mode, or one still finalising. Nothing to
    // map yet; `customer.subscription.created` will carry the real state.
    functions.logger.info('[stripeWebhook] checkout session has no subscription', {
      sessionId: session.id, uid,
    });
    return;
  }

  // The session only says the sale happened. Status and period live on the
  // subscription, so read it rather than assuming 'active' — a session can
  // complete while the first charge is still processing.
  const sub     = await stripeClient().subscriptions.retrieve(subscriptionId);
  const applied = await applySubscription(uid, sub);
  if (!applied) return;

  await auditStripe({
    action:     'subscription_started',
    targetUid:  uid,
    targetName: applied.name,
    detail:     describe(applied),
  });
}

async function handleSubscriptionEvent(
  type: string,
  sub: Stripe.Subscription,
): Promise<void> {
  const uid = await resolveUid(sub);
  if (!uid) {
    functions.logger.warn('[stripeWebhook] no account for subscription', {
      subscriptionId: sub.id, customer: idOf(sub.customer), type,
    });
    return;
  }

  const deleted = type === 'customer.subscription.deleted';
  const applied = await applySubscription(uid, sub, deleted ? 'canceled' : undefined);
  if (!applied) return;

  const action = deleted
    ? 'subscription_canceled'
    : type === 'customer.subscription.created'
      ? 'subscription_created'
      : 'subscription_updated';

  await auditStripe({
    action, targetUid: uid, targetName: applied.name, detail: describe(applied),
  });
}

async function handleInvoiceEvent(type: string, invoice: Stripe.Invoice): Promise<void> {
  const subscriptionId = idOf(invoice.subscription);
  if (!subscriptionId) {
    // One-off invoices (a $30 lead fee, say) do not move subscription state.
    functions.logger.info('[stripeWebhook] non-subscription invoice', { invoiceId: invoice.id, type });
    return;
  }

  const sub = await stripeClient().subscriptions.retrieve(subscriptionId);
  const uid = await resolveUid(sub);
  if (!uid) {
    functions.logger.warn('[stripeWebhook] no account for invoice', {
      invoiceId: invoice.id, subscriptionId,
    });
    return;
  }

  // Re-reading the subscription is what makes renewals work: the succeeded
  // invoice has already rolled `current_period_end` forward.
  const applied = await applySubscription(uid, sub);
  if (!applied) return;

  const paid   = type === 'invoice.payment_succeeded';
  const amount = ((paid ? invoice.amount_paid : invoice.amount_due) ?? 0) / 100;

  await auditStripe({
    action:     paid ? 'subscription_payment_succeeded' : 'subscription_payment_failed',
    targetUid:  uid,
    targetName: applied.name,
    detail:     `$${amount.toFixed(2)} · ${describe(applied)}`,
  });
}

/**
 * The single point where Stripe's view of billing becomes the app's view.
 *
 * Two guards matter more than anything else in this file:
 *
 *   * The signature is verified before the payload is looked at. An unverified
 *     body is just a POST from the internet — anyone could forge a
 *     "subscription active" event and take a Tier 1 exclusive metro for free.
 *   * Every event id is claimed in `stripeEvents` first. Stripe retries on any
 *     non-2xx and on its own schedule, and replaying a renewal would double it
 *     in the revenue roll-up.
 */
export const stripeWebhook = functions.runWith({ secrets: [...STRIPE_SECRETS] }).https.onRequest(async (req, res) => {
  const signature = req.headers['stripe-signature'];

  if (!webhookSecret()) {
    functions.logger.error('[stripeWebhook] webhook secret not configured');
    res.status(400).send('Webhook not configured.');
    return;
  }
  if (typeof signature !== 'string') {
    functions.logger.error('[stripeWebhook] missing stripe-signature header');
    res.status(400).send('Missing signature.');
    return;
  }

  let event: Stripe.Event;
  try {
    event = stripeClient().webhooks.constructEvent(req.rawBody, signature, webhookSecret());
  } catch (e: any) {
    functions.logger.error('[stripeWebhook] signature verification failed', { message: e.message });
    res.status(400).send('Invalid signature.');
    return;
  }

  const eventRef = db().collection('stripeEvents').doc(event.id);
  try {
    await eventRef.create({
      type:       event.type,
      receivedAt: FieldValue.serverTimestamp(),
    });
  } catch (e: any) {
    // ALREADY_EXISTS -> a retry of something already handled.
    if (e?.code === 6) {
      functions.logger.info('[stripeWebhook] duplicate event ignored', {
        id: event.id, type: event.type,
      });
      res.status(200).send('Already processed.');
      return;
    }
    functions.logger.error('[stripeWebhook] could not claim event', {
      id: event.id, message: e.message,
    });
    res.status(500).send('Could not record event.');
    return;
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed':
        await handleCheckoutCompleted(event.data.object as Stripe.Checkout.Session);
        break;

      case 'customer.subscription.created':
      case 'customer.subscription.updated':
      case 'customer.subscription.deleted':
        await handleSubscriptionEvent(event.type, event.data.object as Stripe.Subscription);
        break;

      case 'invoice.payment_succeeded':
      case 'invoice.payment_failed':
        await handleInvoiceEvent(event.type, event.data.object as Stripe.Invoice);
        break;

      default:
        functions.logger.info('[stripeWebhook] unhandled event type', { type: event.type });
    }
  } catch (e: any) {
    // Handlers already log-and-return on missing payload fields, so reaching
    // here means something failed that a retry could still fix. Give the claim
    // back — otherwise the idempotency check would swallow every retry and the
    // event would be lost for good — and let Stripe deliver it again.
    functions.logger.error('[stripeWebhook] handler failed', {
      id: event.id, type: event.type, message: e.message,
    });
    await eventRef.delete().catch(() => undefined);
    res.status(500).send('Handler failed.');
    return;
  }

  await eventRef.set({ processedAt: FieldValue.serverTimestamp() }, { merge: true })
    .catch(() => undefined);

  res.status(200).send('ok');
});

// ─── Cancellation ─────────────────────────────────────────────────────────────

/**
 * Cancel at the end of the paid period rather than immediately.
 *
 * The customer has already paid for the current month, so they keep the plan —
 * and a Tier 1 vendor keeps their metro — until it runs out. Firestore is not
 * flipped to 'canceled' here for the same reason: Stripe emits
 * `customer.subscription.deleted` when the period actually ends, and the webhook
 * is the only writer of subscription state.
 */
export const cancelSubscriptionImpl: CallableImpl = async (_data, context) => {
  assertStripeConfigured();

  if (!context.auth) {
    throw new functions.https.HttpsError('unauthenticated', 'Must be signed in.');
  }
  const uid = context.auth.uid;

  await enforceRateLimit(`cancel_sub_${uid}`, 10, 60 * 60);

  const userRef  = db().collection('users').doc(uid);
  const userSnap = await userRef.get();
  const me       = userSnap.data();

  const subscriptionId = typeof me?.subscriptionId === 'string' ? me.subscriptionId : '';
  if (!subscriptionId) {
    throw new functions.https.HttpsError(
      'failed-precondition', 'There is no subscription on this account.',
    );
  }

  let sub: Stripe.Subscription;
  try {
    sub = await stripeClient().subscriptions.update(subscriptionId, { cancel_at_period_end: true });
  } catch (e: any) {
    functions.logger.error('[cancelSubscription] Stripe error', {
      uid, subscriptionId, message: e.message,
    });
    throw new functions.https.HttpsError('internal', 'Could not cancel the subscription.');
  }

  const endsAt = typeof sub.current_period_end === 'number'
    ? new Date(sub.current_period_end * 1000)
    : null;

  await userRef.set({
    subscriptionCancelAtPeriodEnd: true,
    ...(endsAt ? { subscriptionRenewsAt: Timestamp.fromDate(endsAt) } : {}),
    updatedAt: FieldValue.serverTimestamp(),
  }, { merge: true });

  await auditStripe({
    action:     'subscription_cancel_requested',
    targetUid:  uid,
    targetName: me?.name ?? '',
    detail:     endsAt
      ? `Cancels at period end, ${endsAt.toISOString().slice(0, 10)}`
      : 'Cancels at period end',
  });

  functions.logger.info('[cancelSubscription] scheduled', { uid, subscriptionId });

  return { ok: true, endsAt: endsAt ? endsAt.toISOString() : null };
};

/** Firebase target. Netlify runs cancelSubscriptionImpl through netlifyAdapter. */
export const cancelSubscription = functions.runWith({ secrets: [...STRIPE_SECRETS] }).https.onCall(cancelSubscriptionImpl);
