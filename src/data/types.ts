/**
 * Ready Set Close — shared domain types.
 *
 * Kept separate from `rscData.ts` so the Firestore repositories can depend on
 * the shapes without pulling in the screen layer.
 */

import type { NrdsVerdict } from '../config/nrds';

export type ServiceTier = 'premium' | 'local';

export interface Service {
  id:        string;
  name:      string;
  icon:      string;
  vendor:    string;
  rating:    number;
  reviews:   number;
  tier:      ServiceTier;
  discount:  number;
  tagline:   string;
  about:     string;
  offerings: string[];
  phone:     string;
  serving:   string;
  since:     string;
  verified:  boolean;
}

export interface Deal {
  id:       string;
  service:  string;
  vendor:   string;
  icon:     string;
  amount:   number;
  daysLeft: number;
}

export interface Tip {
  id:       string;
  author:   string;
  initials: string;
  title:    string;
  date:     string;
  category: string;
  body:     string;
}

export interface Realtor {
  name:      string;
  brokerage: string;
  phone:     string;
  initials:  string;
  /**
   * Optional welcome video the professional recorded for their buyers. Absent
   * for most, so the buyer welcome screen hides the whole card rather than
   * showing a play button that does nothing.
   */
  welcomeVideoUrl?: string;
}

export interface BuyerProfile {
  firstName:   string;
  lastName:    string;
  email:       string;
  phone:       string;
  address:     string;
  walkThrough: string;
  closingDate: string;
}

// ─── Dashboards ──────────────────────────────────────────────────────────────

/** One tile in a dashboard's stat grid. */
export interface Stat {
  icon:  string;
  value: string;
  label: string;
}

export interface Subscription {
  plan:         string;
  rate:         number;
  /** "Renews Aug 31" — absent when the plan is set to cancel at period end. */
  renews?:      string;
  /** "Active since Jan 2026" — absent until Stripe records a start date. */
  activeSince?: string;
}

/** A buyer as their realtor sees them. */
export interface BuyerSummary {
  uid:       string;
  name:      string;
  initials:  string;
  address:   string;
  /**
   * Walk-through date. Nothing renders it now that the inspector referral list
   * is gone — the realtor pipeline shows `closing` — but `toBuyerSummary`
   * already derives it from the same profile, so it costs nothing to keep.
   */
  date?:     string;
  /** Closing date, for the realtor's pipeline. */
  closing?:  string;
  status?:   'Active' | 'Closing' | 'Closed';
}

export interface RealtorDashboard {
  name:         string;
  brokerage:    string;
  initials:     string;
  subscription: Subscription;
  stats:        Stat[];
  /** Buyers who saw this realtor's profile through RSC organic reach. */
  attribution:  number;
  buyers:       BuyerSummary[];
  gifts:        { icon: string; name: string; detail: string }[];
}

/** A lead as the vendor sees it in their inbox. */
export interface VendorLead {
  id:          string;
  name:        string;
  initials:    string;
  phone:       string;
  address:     string;
  walkThrough: string;
  status:      'New' | 'Contacted' | 'Quoted' | 'Won' | 'Lost';
}

export interface VendorDashboard {
  company:   string;
  category:  string;
  territory: string;
  tier:      string;
  rate:      number;
  /**
   * Whether this plan actually includes the exclusive metro territory lock.
   *
   * Only Tier 1 does. Page 1 Standard buys "territory priority" and Page 2 Local
   * buys "neighborhood targeting" — telling those vendors they hold an exclusive
   * lock would be claiming something they did not pay for.
   */
  exclusive: boolean;
  /** Monthly lead allowance, or null when the plan is unlimited. */
  leadCap:   number | null;
  stats:     Stat[];
  leads:     VendorLead[];
}

// ─── Admin console ───────────────────────────────────────────────────────────

/** Platform-wide counts for the admin overview. */
export interface PlatformStats {
  buyers:        number;
  realtors:      number;
  vendors:       number;
  pendingCount:  number;
  activeLeads:   number;
  openFraud:     number;
  /** Recurring subscription revenue per month, in whole dollars. */
  mrr:           number;
  /** Lead conversion fees earned this calendar month, in whole dollars. */
  feesThisMonth: number;
}

/** An account waiting on admin review. */
export interface PendingApplication {
  uid:       string;
  name:      string;
  email:     string;
  phone?:    string;
  role:      'realtor' | 'vendor';
  company?:  string;
  /** Set on vendors: the service and metro they are asking to hold. */
  serviceId?: string;
  /** Human-readable service label, resolved from the catalogue. */
  serviceName?: string;
  metro?:    string;
  tier?:     string;
  appliedAt: string;
  /**
   * Populated when a vendor applies for a service+metro that is already held.
   * Approving anyway would break the exclusivity promise, so the UI must warn.
   */
  collision?: { holderName: string; holderVendorId: string };

  /** Set on realtors: the NAR membership id given at signup. */
  nrdsId?: string;
  /**
   * What the deterministic check made of that id — format, and whether any
   * other account already claims it.
   *
   * Deliberately not a boolean. "Clear" here means well-formed and unclaimed,
   * which is NOT the same as identity-verified, and a true/false would invite
   * exactly the auto-approval this cannot support. See `src/config/nrds.ts`.
   */
  nrdsVerdict?: NrdsVerdict;
}

/** One exclusive service+metro holding. */
export interface TerritoryHolding {
  id:          string;
  serviceId:   string;
  serviceName: string;
  metro:       string;
  vendorUid:   string;
  vendorId:    string;
  vendorName:  string;
  tier:        string;
  claimedAt:   string;
}

/** A row in admin user management. */
export interface AdminUserRow {
  uid:       string;
  name:      string;
  email:     string;
  role:      UserRole;
  initials:  string;
  approved:  boolean;
  suspended: boolean;
  joined:    string;
  /** Buyer only: who referred them. */
  referrer?: string;
}

/** A lead as the admin sees it, across every vendor. */
export interface AdminLeadRow {
  id:         string;
  buyerName:  string;
  vendorName: string;
  category:   string;
  status:     string;
  /** Whole dollars; 0 until a lead converts. */
  fee:        number;
  createdAt:  string;
}

export interface RevenueLine {
  label: string;
  count: number;
  /** Whole dollars per month. */
  amount: number;
}

export interface RevenueSummary {
  mrr:            number;
  feesThisMonth:  number;
  subscriptions:  RevenueLine[];
  /** Conversion fees, split by vendor. */
  topVendors:     RevenueLine[];
}

export interface FraudFlag {
  id:          string;
  type:        string;
  severity:    'low' | 'medium' | 'high';
  description: string;
  subjectName?: string;
  detectedAt:  string;
  resolved:    boolean;
}

/**
 * One entry in the platform activity log.
 *
 * Written by Cloud Functions for anything consequential — approvals, rejections,
 * suspensions, territory claims, fraud resolutions — so "who changed this, and
 * when" is answerable. Never written from a client.
 */
export interface AuditEvent {
  id:          string;
  action:      string;
  actorName:   string;
  actorUid:    string;
  targetName?: string;
  targetUid?:  string;
  detail?:     string;
  at:          string;
}

// ─── Auth ────────────────────────────────────────────────────────────────────

/**
 * `buyer` replaces HomeHub's `client`. Buyers reach the app through an invite
 * from a realtor rather than signing up cold.
 *
 * `inspector` was removed on 2026-10-01: the platform sells to realtors and
 * vendors only. It was narrowed out last, after every usage had gone, so the
 * compiler could point at any straggler rather than letting it fail silently.
 *
 * Note the type is now narrower than the data: Firestore documents written
 * before that date still carry `role: 'inspector'`, and nothing rewrites them.
 * Code that switches on a role must therefore tolerate a value outside this
 * union at runtime — use `Partial<Record<UserRole, …>>` with a fallback rather
 * than an exhaustive map, as the admin screens do. `RSCNavigator` routes any
 * such account to `RoleRetiredScreen` so it is not left without an exit.
 */
export type UserRole = 'buyer' | 'realtor' | 'vendor' | 'admin';

/** Roles that must be vetted by an admin before they get a dashboard. */
export const ROLES_REQUIRING_APPROVAL: UserRole[] = ['realtor', 'vendor'];

export interface AppUser {
  uid:       string;
  email:     string;
  role:      UserRole;
  name:      string;
  phone?:    string;
  approved:  boolean;
  /** Set by an admin via `setUserSuspended`; blocks access to every role stack. */
  suspended?: boolean;
  createdAt: unknown;

  /**
   * A realtor's NAR membership id, given at signup.
   *
   * Unlike `realtorId` below this is NOT minted by us — it is a claim the
   * applicant makes about themselves, which is exactly why the rules let it be
   * written once at creation and never edited. Present on realtor accounts
   * created after the field shipped; absent on earlier ones and on vendors.
   */
  nrdsId?:      string;

  // Role-scoped identifiers, minted server-side at signup.
  realtorId?:   string;
  vendorId?:    string;
  /** Historical records only — never minted any more, still read as a fallback. */
  inspectorId?: string;

  // Buyer-only: who invited them, and their move details.
  invitedByUid?:  string;
  invitedByRole?: 'realtor';
  profile?:       Partial<BuyerProfile>;
  onboarded?:     boolean;

  /**
   * Which version of the user agreement this account accepted, and when.
   *
   * The durable counterpart to the device-local record the gate reads at launch
   * — a device record proves nothing once the app is reinstalled, and proves
   * nothing to anyone else at all. `legalAcceptedAt` is pinned to
   * `request.time` by the rules, so it is a server stamp even though a client
   * writes it; a date the device chose would be worthless in the dispute the
   * record exists for.
   *
   * Absent on accounts created before the gate shipped.
   */
  legalAcceptedVersion?: string;
  legalAcceptedAt?:      unknown;
}

/**
 * An invite is how a buyer joins: a realtor generates a short code, the buyer
 * redeems it, and the resulting account is linked back to the professional who
 * referred them.
 */
export interface Invite {
  code:          string;
  createdByUid:  string;
  createdByName: string;
  createdByRole: 'realtor';
  brokerage?:    string;
  phone?:        string;
  buyerName?:    string;
  redeemedByUid?: string;
  redeemedAt?:   unknown;
  expiresAt:     unknown;
  createdAt:     unknown;
}
