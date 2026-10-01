/**
 * Admin console data access.
 *
 * Reads are plain Firestore queries — the rules give an admin unfiltered `list`
 * on the collections that matter. Writes are *never* direct: every consequential
 * action goes through a callable so that `approved` / `suspended` / `territories`
 * / `fraudFlags` stay server-only and every change lands in the audit log.
 *
 * Aggregates are computed here rather than stored, for the same reason as the
 * role dashboards: a counter is a second source of truth that drifts. These
 * queries read whole collections, which is fine at launch scale (hundreds of
 * documents) and is the first thing to replace with Cloud Function aggregates if
 * the platform grows past a few thousand.
 */

import {
  collection, getDocs, query, where, orderBy, limit as fbLimit,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../config/firebase';
import { deterministicVerifier } from '../../config/nrds';
import type {
  AdminLeadRow, AdminUserRow, AuditEvent, FraudFlag, PendingApplication,
  PlatformStats, RevenueSummary, RevenueLine, TerritoryHolding, UserRole,
} from '../types';
import { serviceCategoryName } from '../serviceCategories';
import { parseAppDate } from '../dates';

// ─── Shared helpers ──────────────────────────────────────────────────────────

function initialsOf(name: string): string {
  return name.split(' ').map((w) => w[0] ?? '').join('').toUpperCase().slice(0, 2);
}

function toDate(value: unknown): Date | null {
  if (!value) return null;
  const ts = value as { toDate?: () => Date };
  if (typeof ts.toDate === 'function') return ts.toDate();
  if (value instanceof Date) return value;
  // Delegates to the shared parser so a "September 16, 2026" profile string
  // resolves on Hermes too, not just ISO timestamps.
  return parseAppDate(value);
}

/** "12 Aug" style short date, or an em dash when absent. */
function shortDate(value: unknown): string {
  const d = toDate(value);
  return d ? d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '—';
}

/** "12 Aug, 14:05" — used in the activity log where time matters. */
function dateTime(value: unknown): string {
  const d = toDate(value);
  if (!d) return '—';
  return `${d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}, ` +
         `${d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' })}`;
}

function isThisMonth(value: unknown): boolean {
  const d = toDate(value);
  if (!d) return false;
  const now = new Date();
  return d.getMonth() === now.getMonth() && d.getFullYear() === now.getFullYear();
}

/** Every user document, as plain records. */
async function allUsers(): Promise<Record<string, any>[]> {
  const snap = await getDocs(collection(db, 'users'));
  return snap.docs.map((d) => ({ uid: d.id, ...d.data() }));
}

async function allLeads(): Promise<Record<string, any>[]> {
  const snap = await getDocs(collection(db, 'leads'));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

/**
 * Monthly rate actually being collected — 0 when there is no live subscription.
 *
 * The role-based fallbacks this replaces (`vendor -> 149`, otherwise
 * `19.99/29.99`) fabricated revenue: on launch day every approved professional
 * with no Stripe subscription was counted at full rate, so the Overview hero
 * reported money that was not being collected.
 */
function rateOf(u: Record<string, any>): number {
  return typeof u.subscriptionRate === 'number' ? u.subscriptionRate : 0;
}

/** Subscription statuses that mean money is really arriving. */
const ENTITLED_STATUSES = ['active', 'trialing', 'past_due'];

/**
 * Is this account actually being billed right now?
 *
 * `subscriptionStatus` is the point of this check. Without it, a vendor whose
 * subscription lapsed kept contributing $149/month to MRR forever — the lapse
 * path deliberately leaves `approved` alone and never clears `subscriptionRate`.
 */
function isBilling(u: Record<string, any>): boolean {
  return ['realtor', 'vendor'].includes(u.role)
    && u.approved === true
    && u.suspended !== true
    && typeof u.subscriptionRate === 'number'
    && ENTITLED_STATUSES.includes(u.subscriptionStatus ?? 'active');
}

// ─── Overview ────────────────────────────────────────────────────────────────

export async function fetchPlatformStats(): Promise<PlatformStats> {

  const [users, leads, fraudSnap] = await Promise.all([
    allUsers(),
    allLeads(),
    getDocs(query(collection(db, 'fraudFlags'), where('resolved', '==', false))),
  ]);

  const byRole = (role: UserRole) => users.filter((u) => u.role === role).length;

  const mrr = users
    .filter(isBilling)
    .reduce((sum, u) => sum + rateOf(u), 0);

  // Only converted leads bill, matching the $30/lead conversion fee.
  const feesThisMonth = leads
    .filter((l) => l.status === 'closed_won' && isThisMonth(l.createdAt))
    .reduce((sum, l) => sum + (typeof l.leadFee === 'number' ? l.leadFee : 0), 0);

  return {
    buyers:       byRole('buyer'),
    realtors:     byRole('realtor'),
    vendors:      byRole('vendor'),
    pendingCount: users.filter(
      (u) => ['realtor', 'vendor'].includes(u.role)
             && u.approved !== true && u.rejected !== true,
    ).length,
    activeLeads: leads.filter(
      (l) => !['closed_won', 'closed_lost', 'cancelled'].includes(l.status),
    ).length,
    openFraud:     fraudSnap.size,
    mrr:           Math.round(mrr),
    feesThisMonth: Math.round(feesThisMonth / 100),
  };
}

// ─── Approval queue ──────────────────────────────────────────────────────────

export async function fetchPendingApplications(): Promise<PendingApplication[]> {

  const [users, territorySnap] = await Promise.all([
    allUsers(),
    getDocs(collection(db, 'territories')),
  ]);

  // Held service+metro pairs, so a vendor application can be flagged before an
  // admin approves it into a collision.
  const held = new Map<string, { holderName: string; holderVendorId: string }>();
  territorySnap.docs.forEach((d) => {
    const t = d.data();
    held.set(`${t.serviceId}__${String(t.metro).toLowerCase()}`, {
      holderName:     t.vendorName ?? 'another vendor',
      holderVendorId: t.vendorId ?? '',
    });
  });

  const serviceName = serviceCategoryName;

  return users
    .filter((u) => ['realtor', 'vendor'].includes(u.role)
                   && u.approved !== true && u.rejected !== true)
    .sort((a, b) => (toDate(a.createdAt)?.getTime() ?? 0) - (toDate(b.createdAt)?.getTime() ?? 0))
    .map((u) => {
      const key = u.serviceId && u.metro
        ? `${u.serviceId}__${String(u.metro).toLowerCase()}`
        : '';
      const wantsExclusive = (u.requestedTier ?? 'tier1') === 'tier1';

      return {
        uid:       u.uid,
        name:      u.name ?? '',
        email:     u.email ?? '',
        phone:     u.phone,
        role:      u.role,
        company:   u.company ?? u.brokerage,
        serviceId: u.serviceId,
        metro:     u.metro,
        tier:      u.requestedTier ?? (u.role === 'vendor' ? 'tier1' : undefined),
        appliedAt: shortDate(u.createdAt),
        // Only an exclusive request can actually collide.
        collision: wantsExclusive && key ? held.get(key) : undefined,
        serviceName: u.serviceId ? serviceName(u.serviceId) : undefined,
        nrdsId: u.nrdsId,
        // Computed from the user list already fetched above — no extra read, no
        // callable, so it works on the Spark plan where every callable is
        // undeployed. `others` is every OTHER account: comparing an application
        // against itself would report every realtor as a duplicate of
        // themselves.
        //
        // Advisory only. Firestore rules cannot query other documents, so
        // "this id is not already claimed" cannot be enforced as a rule; the
        // binding version is the `nrdsRegistry` claim inside `approveUser`.
        // This gives the admin the same answer in the meantime.
        nrdsVerdict: u.role === 'realtor'
          ? deterministicVerifier.verify(
              u.nrdsId ?? '',
              users.filter((o) => o.uid !== u.uid).map((o) => ({ uid: o.uid, nrdsId: o.nrdsId })),
            )
          : undefined,
      } as PendingApplication;
    });
}

export async function approveApplication(args: {
  uid: string;
  serviceId?: string;
  metro?: string;
  tier?: string;
}): Promise<void> {
  const call = httpsCallable<typeof args, { ok: boolean }>(functions, 'approveUser');
  await call(args);
}

export async function rejectApplication(uid: string, reason: string): Promise<void> {
  const call = httpsCallable<{ uid: string; reason: string }, { ok: boolean }>(
    functions, 'rejectUser',
  );
  await call({ uid, reason });
}

// ─── User management ─────────────────────────────────────────────────────────

export async function fetchAllUsers(): Promise<AdminUserRow[]> {

  const users = await allUsers();
  const nameByUid = new Map(users.map((u) => [u.uid, u.name ?? '']));

  return users
    .sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0))
    .map((u) => ({
      uid:       u.uid,
      name:      u.name ?? '',
      email:     u.email ?? '',
      role:      u.role,
      initials:  initialsOf(u.name ?? ''),
      approved:  u.approved === true,
      suspended: u.suspended === true,
      joined:    shortDate(u.createdAt),
      referrer:  u.invitedByUid ? nameByUid.get(u.invitedByUid) : undefined,
    }));
}

/**
 * Result of a suspend/reinstate.
 *
 * Reinstating a vendor tries to reclaim the market that suspension released. It
 * can fail — another vendor may have been approved into it meanwhile — so the
 * caller has to be told which happened rather than assuming the vendor got their
 * exclusivity back.
 */
export type SuspendResult = {
  ok: boolean;
  territoryRestored?: boolean;
  territoryTakenBy?: string | null;
};

export async function setSuspended(
  uid: string, suspended: boolean, reason = '',
): Promise<SuspendResult> {
  const call = httpsCallable<
    { uid: string; suspended: boolean; reason: string }, SuspendResult
  >(functions, 'setUserSuspended');
  const { data } = await call({ uid, suspended, reason });
  return data;
}

// ─── Territory registry ──────────────────────────────────────────────────────

export async function fetchTerritories(): Promise<TerritoryHolding[]> {

  const snap = await getDocs(collection(db, 'territories'));
  const serviceName = serviceCategoryName;

  return snap.docs
    .map((d) => {
      const t = d.data();
      return {
        id:          d.id,
        serviceId:   t.serviceId ?? '',
        serviceName: serviceName(t.serviceId ?? ''),
        metro:       t.metro ?? '',
        vendorUid:   t.vendorUid ?? '',
        vendorId:    t.vendorId ?? '',
        vendorName:  t.vendorName ?? '',
        tier:        t.tier ?? 'tier1',
        claimedAt:   shortDate(t.claimedAt),
      };
    })
    .sort((a, b) => a.serviceName.localeCompare(b.serviceName));
}

export async function releaseTerritory(serviceId: string, metro: string): Promise<void> {
  const call = httpsCallable<
    { serviceId: string; metro: string; toUid?: string }, { ok: boolean }
  >(functions, 'reassignTerritory');
  await call({ serviceId, metro });
}

// ─── Lead tracker ────────────────────────────────────────────────────────────

export async function fetchAllLeads(): Promise<AdminLeadRow[]> {

  const [leads, users] = await Promise.all([allLeads(), allUsers()]);
  const vendorNameById = new Map(
    users.filter((u) => u.role === 'vendor' && u.vendorId).map((u) => [u.vendorId, u.name ?? '']),
  );

  return leads
    .sort((a, b) => (toDate(b.createdAt)?.getTime() ?? 0) - (toDate(a.createdAt)?.getTime() ?? 0))
    .map((l) => ({
      id:         l.id,
      buyerName:  l.buyerName ?? l.clientName ?? '',
      vendorName: vendorNameById.get(l.vendorId) ?? l.vendorName ?? l.vendorId ?? '—',
      category:   l.vendorCategory ?? '',
      status:     l.status ?? '',
      // Fees only count once a lead converts.
      fee:        l.status === 'closed_won' && typeof l.leadFee === 'number'
        ? Math.round(l.leadFee / 100)
        : 0,
      createdAt:  shortDate(l.createdAt),
    }));
}

// ─── Revenue ─────────────────────────────────────────────────────────────────

export async function fetchRevenue(): Promise<RevenueSummary> {

  const [users, leads] = await Promise.all([allUsers(), allLeads()]);
  const billing = users.filter(isBilling);

  const line = (label: string, rows: Record<string, any>[]): RevenueLine => ({
    label,
    count:  rows.length,
    amount: Math.round(rows.reduce((sum, u) => sum + rateOf(u), 0)),
  });

  const subscriptions: RevenueLine[] = [
    line('Realtors', billing.filter((u) => u.role === 'realtor')),
    line('Vendors',  billing.filter((u) => u.role === 'vendor')),
  ];

  const mrr = subscriptions.reduce((sum, l) => sum + l.amount, 0);

  // Conversion fees this month, grouped by vendor.
  const wonThisMonth = leads.filter(
    (l) => l.status === 'closed_won' && isThisMonth(l.createdAt),
  );
  const vendorNameById = new Map(
    users.filter((u) => u.role === 'vendor' && u.vendorId).map((u) => [u.vendorId, u.name ?? '']),
  );

  const byVendor = new Map<string, { count: number; cents: number }>();
  wonThisMonth.forEach((l) => {
    const key = vendorNameById.get(l.vendorId) ?? l.vendorId ?? '—';
    const cur = byVendor.get(key) ?? { count: 0, cents: 0 };
    cur.count += 1;
    cur.cents += typeof l.leadFee === 'number' ? l.leadFee : 0;
    byVendor.set(key, cur);
  });

  const allVendorLines = [...byVendor.entries()]
    .map(([label, v]) => ({ label, count: v.count, amount: Math.round(v.cents / 100) }))
    .sort((a, b) => b.amount - a.amount);

  // Only the leaderboard is truncated; the total is not.
  const topVendors: RevenueLine[] = allVendorLines.slice(0, 8);

  return {
    mrr,
    /**
     * Summed over every vendor, not just the eight shown.
     *
     * This previously summed `topVendors`, while `fetchPlatformStats` summed all
     * won leads for the same figure — and both are labelled "in lead fees this
     * month", on the Overview and Revenue screens respectively. With nine
     * converting vendors the two admin pages disagreed about money.
     */
    feesThisMonth: allVendorLines.reduce((sum, l) => sum + l.amount, 0),
    subscriptions,
    topVendors,
  };
}

// ─── Fraud ───────────────────────────────────────────────────────────────────

export async function fetchFraudFlags(): Promise<FraudFlag[]> {

  const snap = await getDocs(collection(db, 'fraudFlags'));
  return snap.docs
    .map((d) => {
      const f = d.data();
      return {
        id:          d.id,
        type:        f.type ?? 'unknown',
        severity:    (f.severity ?? 'low') as FraudFlag['severity'],
        description: f.description ?? '',
        // Flags raised before `subjectName` existed identify their subject by
        // `inspectorId` only. Reading it keeps those rows from rendering a
        // blank subject; nothing writes the field any more.
        subjectName: f.subjectName ?? f.inspectorId,
        detectedAt:  shortDate(f.detectedAt),
        resolved:    f.resolved === true,
      };
    })
    // Unresolved first, then most severe.
    .sort((a, b) => {
      if (a.resolved !== b.resolved) return a.resolved ? 1 : -1;
      const rank = { high: 0, medium: 1, low: 2 } as const;
      return rank[a.severity] - rank[b.severity];
    });
}

export async function resolveFraudFlag(id: string, note = ''): Promise<void> {
  const call = httpsCallable<{ id: string; note: string }, { ok: boolean }>(
    functions, 'resolveFraudFlag',
  );
  await call({ id, note });
}

// ─── Activity log ────────────────────────────────────────────────────────────

export async function fetchAuditLog(): Promise<AuditEvent[]> {

  const snap = await getDocs(query(
    collection(db, 'auditLog'), orderBy('at', 'desc'), fbLimit(100),
  ));

  return snap.docs.map((d) => {
    const e = d.data();
    return {
      id:         d.id,
      action:     e.action ?? '',
      actorName:  e.actorName ?? 'Unknown',
      actorUid:   e.actorUid ?? '',
      targetName: e.targetName ?? undefined,
      targetUid:  e.targetUid ?? undefined,
      detail:     e.detail ?? undefined,
      at:         dateTime(e.at),
    };
  });
}
