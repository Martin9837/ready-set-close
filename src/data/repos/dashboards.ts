/**
 * Dashboard data for the professional roles.
 *
 * Stats are *derived* from the underlying collections rather than stored as
 * counters. A stored counter is one more thing to keep in sync, and at this scale
 * (tens of buyers per professional) counting client-side is cheaper than the
 * bookkeeping. If a professional ever has thousands of buyers, move these to
 * Cloud Function aggregates — the screens read through hooks, so nothing above
 * this file changes.
 */

import {
  collection, doc, getDoc, getDocs, query, where, serverTimestamp, updateDoc,
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import type {
  AppUser, BuyerSummary, RealtorDashboard,
  Stat, Subscription, VendorDashboard, VendorLead,
} from '../types';
import { parseAppDate } from '../dates';

// ─── Helpers ─────────────────────────────────────────────────────────────────

function initialsOf(name: string): string {
  return name.split(' ').map((w) => w[0] ?? '').join('').toUpperCase().slice(0, 2);
}

/** "Aug 31" — the compact form the dashboards use. */
function dayMonth(value: unknown): string {
  const d = toDate(value);
  return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
}

/** "Jan 2026" */
function monthYear(value: unknown): string {
  const d = toDate(value);
  return d ? d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }) : '—';
}

/** Accepts a Firestore Timestamp, a Date, or a parseable string. */
function toDate(value: unknown): Date | null {
  if (!value) return null;
  const ts = value as { toDate?: () => Date };
  if (typeof ts.toDate === 'function') return ts.toDate();
  if (value instanceof Date) return value;
  // Delegates to the shared parser so a "September 16, 2026" profile string
  // resolves on Hermes too, not just ISO timestamps.
  return parseAppDate(value);
}

function isThisMonth(value: unknown): boolean {
  const d = toDate(value);
  if (!d) return false;
  const now = new Date();
  return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
}

/** 1.2k rather than 1200, matching the demo's stat tiles. */
function compact(n: number): string {
  return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n);
}

/** Subscription statuses that mean the account is actually paid up. */
const ENTITLED = ['active', 'trialing', 'past_due'];

/**
 * The subscription as it really is, including "there isn't one".
 *
 * Both fallbacks here used to invent a paid plan: an absent `subscriptionPlan`
 * fell into the `Premium` branch and an absent `subscriptionRate` became
 * $29.99, so a freshly approved realtor who had never paid anything was shown
 * "⭐ Premium · $29.99/month". `subscriptionStatus` was ignored entirely, so a
 * cancelled subscription still rendered "Renews <date>".
 */
function subscriptionOf(u: Record<string, any>): Subscription {
  const hasPlan = typeof u.subscriptionRate === 'number'
    || u.subscriptionPlan === 'basic'
    || u.subscriptionPlan === 'premium';
  const entitled = hasPlan && ENTITLED.includes(u.subscriptionStatus ?? 'active');

  if (!entitled) {
    return { plan: 'No plan', rate: 0, renews: undefined, activeSince: undefined };
  }

  return {
    plan: u.subscriptionPlan === 'basic' ? 'Basic' : 'Premium',
    rate: typeof u.subscriptionRate === 'number'
      ? u.subscriptionRate
      : (u.subscriptionPlan === 'basic' ? 19.99 : 29.99),
    // A subscription set to cancel at period end does not "renew".
    renews: u.subscriptionCancelAtPeriodEnd === true
      ? undefined
      : (u.subscriptionRenewsAt ? dayMonth(u.subscriptionRenewsAt) : undefined),
    activeSince: u.subscriptionStart ? monthYear(u.subscriptionStart) : undefined,
  };
}

/** Buyers referred by `uid`, newest first. */
async function fetchReferredBuyers(uid: string): Promise<Record<string, any>[]> {
  const snap = await getDocs(query(
    collection(db, 'users'),
    where('invitedByUid', '==', uid),
  ));
  const rows: Record<string, any>[] = snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
  return rows.sort(
    (a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0),
  );
}

function toBuyerSummary(b: Record<string, any>): BuyerSummary {
  const name    = b.name ?? '';
  const profile = b.profile ?? {};
  const closing = toDate(profile.closingDate);
  const daysOut = closing
    ? Math.ceil((closing.getTime() - Date.now()) / 86_400_000)
    : null;

  return {
    uid:      b.uid,
    name,
    initials: initialsOf(name),
    address:  profile.address ?? 'Address not set',
    date:     profile.walkThrough ? dayMonth(profile.walkThrough) : '—',
    closing:  profile.closingDate ? dayMonth(profile.closingDate) : '—',
    // "Closing" once they are inside two weeks — that is when a realtor needs to
    // act on gifts and final walk-through prep.
    status:   daysOut === null ? 'Active' : daysOut < 0 ? 'Closed' : daysOut <= 14 ? 'Closing' : 'Active',
  };
}

// ─── Realtor ─────────────────────────────────────────────────────────────────

export async function fetchRealtorDashboard(
  me: AppUser | null,
): Promise<RealtorDashboard | null> {
  if (!me) return null;

  const realtorId = (me as unknown as Record<string, any>).realtorId ?? '';

  const [buyers, leadsSnap] = await Promise.all([
    fetchReferredBuyers(me.uid),
    realtorId
      ? getDocs(query(collection(db, 'leads'), where('realtorId', '==', realtorId)))
      : Promise.resolve({ size: 0, docs: [] as unknown[] }),
  ]);

  const raw = me as unknown as Record<string, any>;
  const sub = subscriptionOf(raw);

  const newThisMonth = buyers.filter((b) => isThisMonth(b.createdAt)).length;
  // Impressions come from an analytics counter maintained server-side; absent
  // until that exists, so show a dash rather than a fabricated number.
  const impressions  = typeof raw.monthlyImpressions === 'number' ? raw.monthlyImpressions : null;
  const attribution  = typeof raw.monthlyAttribution === 'number' ? raw.monthlyAttribution : newThisMonth;

  const stats: Stat[] = [
    { icon: '👤', value: String(buyers.length),    label: 'Active Buyers' },
    { icon: '📊', value: String(leadsSnap.size),   label: 'Leads Generated' },
    { icon: '👁', value: String(newThisMonth),     label: 'New Buyers This Month' },
    { icon: '📱', value: impressions === null ? '—' : compact(impressions), label: 'Monthly Impressions' },
  ];

  return {
    name:         me.name,
    brokerage:    raw.brokerage ?? raw.company ?? '',
    initials:     initialsOf(me.name),
    subscription: sub,
    stats,
    attribution,
    buyers:       buyers.map(toBuyerSummary),
    // Closing-gift catalogue is not modelled yet; keep the section honest by
    // returning nothing rather than inventing send counts.
    gifts:        [],
  };
}

// ─── Vendor ──────────────────────────────────────────────────────────────────

const LEAD_STATUS: Record<string, VendorLead['status']> = {
  vendor_selected:  'New',
  vendor_contacted: 'Contacted',
  quoted:           'Quoted',
  closed_won:       'Won',
  closed_lost:      'Lost',
};

/** Domain status → the `leads.status` value stored in Firestore. */
const LEAD_STATUS_WRITE: Record<VendorLead['status'], string> = {
  New:       'vendor_selected',
  Contacted: 'vendor_contacted',
  Quoted:    'quoted',
  Won:       'closed_won',
  Lost:      'closed_lost',
};

/**
 * Advance a lead through the vendor's pipeline.
 *
 * Only the assigned vendor may move `status`, and the billing fields
 * (`leadFee`, `inspectorEarning`, `stripePaymentId`) stay server-only — so a
 * vendor cannot mark a lead won and write its own fee at the same time, and no
 * other party can mark it won at all. Conversion is what every revenue figure
 * counts, so it belongs to the party that pays for it.
 *
 * `inspectorEarning` is not an inspector field despite the name: `onLeadCreated`
 * stamps it on every lead, whatever the source. It stays on existing documents
 * and stays in the leads deny-list.
 */
export async function setLeadStatus(
  leadId: string,
  status: VendorLead['status'],
): Promise<void> {
  await updateDoc(doc(db, 'leads', leadId), {
    status:    LEAD_STATUS_WRITE[status],
    updatedAt: serverTimestamp(),
  });
}

export async function fetchVendorDashboard(
  me: AppUser | null,
): Promise<VendorDashboard | null> {
  if (!me) return null;

  const vendorId = (me as unknown as Record<string, any>).vendorId ?? '';
  if (!vendorId) return null;

  // The vendor's own catalogue listing carries category, territory and tier.
  const [listingSnap, leadsSnap] = await Promise.all([
    getDoc(doc(db, 'vendors', vendorId)),
    getDocs(query(collection(db, 'leads'), where('vendorId', '==', vendorId))),
  ]);

  const listing: Record<string, any> = listingSnap.exists() ? listingSnap.data() : {};
  const allLeads: Record<string, any>[] = leadsSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const leads: VendorLead[] = allLeads
    .map((l) => {
      const name = l.buyerName ?? l.clientName ?? '';
      return {
        id:          l.id,
        name,
        initials:    initialsOf(name),
        phone:       l.buyerPhone ?? l.clientPhone ?? '',
        address:     l.propertyAddress ?? '',
        walkThrough: l.walkThrough ? dayMonth(l.walkThrough) : '—',
        status:      LEAD_STATUS[l.status as string] ?? 'New',
      };
    })
    .sort((a, b) => (a.status === 'New' ? -1 : b.status === 'New' ? 1 : 0));

  const thisMonth = allLeads.filter((l) => isThisMonth(l.createdAt));
  const decided   = allLeads.filter((l) => l.status === 'closed_won' || l.status === 'closed_lost');
  const won       = allLeads.filter((l) => l.status === 'closed_won');

  // Only bill for leads that actually converted — matches the $30/lead
  // conversion fee on the pricing page.
  const feesThisMonth = thisMonth
    .filter((l) => l.status === 'closed_won')
    .reduce((sum, l) => sum + (typeof l.leadFee === 'number' ? l.leadFee : 0), 0);

  const conversion = decided.length > 0
    ? `${Math.round((won.length / decided.length) * 100)}%`
    : '—';

  const stats: Stat[] = [
    { icon: '📥', value: String(thisMonth.length),        label: 'New Leads This Month' },
    { icon: '✅', value: conversion,                      label: 'Conversion Rate' },
    { icon: '💵', value: `$${Math.round(feesThisMonth / 100)}`, label: 'Lead Fees This Month' },
    { icon: '⭐', value: typeof listing.rating === 'number' ? listing.rating.toFixed(1) : '—', label: 'Avg Rating' },
  ];

  // Billing comes from the vendor's own subscription, not the listing. The
  // listing's `tier` is the buyer-facing page grouping (premium vs local), which
  // is a different axis from what the vendor pays — reading the rate off the
  // listing showed every vendor $149 regardless of their plan.
  const raw = me as unknown as Record<string, any>;
  /**
   * Zero when there is no live subscription.
   *
   * This used to fall back to `listing.tier === 'local' ? 49 : 149`. A vendor
   * approved but not yet subscribed has no `subscriptionRate` and an undefined
   * `listing.tier`, so they were shown a gold "Tier 1" badge and
   * "$149/month · Exclusive Territory Active" — an entitlement and a price they
   * had never bought.
   */
  const entitled = typeof raw.subscriptionRate === 'number'
    && ENTITLED.includes(raw.subscriptionStatus ?? 'active');
  const rate = entitled ? raw.subscriptionRate : 0;

  return {
    company:   listing.vendor ?? me.name,
    category:  listing.name ?? '',
    territory: listing.serving ?? '',
    tier:      tierLabel(rate, listing.tier),
    rate,
    exclusive: rate >= 149,
    // null means "unlimited" to the screen, so an unsubscribed vendor must not
    // get null — but nor should they be told they have an allowance. 0 renders
    // as "Up to 0 leads/month", which is the truth until they subscribe.
    leadCap:   rate >= 149 ? null : rate >= 99 ? 25 : rate > 0 ? 10 : 0,
    stats,
    leads,
  };
}

/**
 * The vendor's plan name, from the three tiers on the pricing page.
 *
 * Keyed off what they actually pay, so the badge and the rate beneath it can
 * never disagree. Falls back to the listing's page grouping when a vendor has no
 * subscription recorded yet.
 */
/**
 * The plan a vendor is actually on.
 *
 * The old fallback returned 'Tier 1' for any rate below 49, so a vendor with no
 * subscription at all was shown a gold "Tier 1" badge beside "$0/month" — a
 * paid tier they had never bought, contradicting the price next to it.
 */
function tierLabel(rate: number, listingTier?: string): string {
  if (rate >= 149) return 'Tier 1';
  if (rate >= 99)  return 'Page 1 Standard';
  if (rate >= 49)  return 'Page 2 Local';
  if (rate > 0)    return listingTier === 'local' ? 'Page 2 Local' : 'Tier 1';
  return 'No plan';
}
