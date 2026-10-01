/**
 * Screen-facing data hooks.
 *
 * Each one resolves the right identifier off the signed-in user and delegates to
 * the repositories, so screens never touch Firestore directly.
 */

import { useAuth } from '../context/AuthContext';
import { useAsync } from './useAsync';
import {
  fetchServices, fetchServiceById, fetchDeals, fetchTips, fetchRealtor,
} from '../data/repos';
import {
  fetchRealtorDashboard, fetchVendorDashboard,
} from '../data/repos/dashboards';
import { daysUntilDate } from '../data/dates';
import type {
  Service, Deal, Tip, Realtor,
  RealtorDashboard, VendorDashboard,
} from '../data/types';

const NO_SERVICES: Service[] = [];
const NO_DEALS:    Deal[]    = [];
const NO_TIPS:     Tip[]     = [];

export function useServices(tier?: 'premium' | 'local') {
  return useAsync<Service[]>(() => fetchServices(tier), [tier], NO_SERVICES);
}

export function useService(id: string | undefined) {
  return useAsync<Service | null>(
    () => (id ? fetchServiceById(id) : Promise.resolve(null)),
    [id],
    null,
  );
}

export function useDeals() {
  const { appUser } = useAuth();
  const uid = appUser?.uid ?? null;
  return useAsync<Deal[]>(() => fetchDeals(uid), [uid], NO_DEALS);
}

export function useTips() {
  const { appUser } = useAuth();
  // Tips come from whoever referred this buyer.
  const authorUid = appUser?.invitedByUid ?? null;
  return useAsync<Tip[]>(() => fetchTips(authorUid), [authorUid], NO_TIPS);
}

export function useRealtor() {
  const { appUser } = useAuth();
  const uid = appUser?.invitedByUid ?? null;
  return useAsync<Realtor | null>(() => fetchRealtor(uid), [uid], null);
}

/**
 * The signed-in buyer's move details.
 *
 * Read straight off the auth user rather than through `useAsync` — it is already
 * in memory, and a spinner on the buyer's own name would be silly. `daysToClose`
 * is derived here so no screen has to parse the date itself.
 */
export function useBuyerProfile() {
  const { appUser } = useAuth();
  const p = appUser?.profile;

  const firstName = p?.firstName ?? appUser?.name?.split(' ')[0] ?? '';
  const lastName  = p?.lastName  ?? appUser?.name?.split(' ').slice(1).join(' ') ?? '';

  // `Date.parse` is not enough here: Hermes rejects the "September 16, 2026"
  // form the app itself writes, which made this null on device while working in
  // Node and on web.
  const daysToClose = daysUntilDate(p?.closingDate);

  return {
    firstName,
    lastName,
    fullName:    [firstName, lastName].filter(Boolean).join(' '),
    initials:    `${firstName[0] ?? ''}${lastName[0] ?? ''}`.toUpperCase(),
    email:       p?.email ?? appUser?.email ?? '',
    phone:       p?.phone ?? appUser?.phone ?? '',
    address:     p?.address ?? '',
    walkThrough: p?.walkThrough ?? '',
    closingDate: p?.closingDate ?? '',
    daysToClose,
  };
}

// ─── Dashboards ──────────────────────────────────────────────────────────────
// Each one keys on the signed-in user, so switching accounts refetches.

export function useRealtorDashboard() {
  const { appUser } = useAuth();
  return useAsync<RealtorDashboard | null>(
    () => fetchRealtorDashboard(appUser),
    [appUser?.uid],
    null,
  );
}

export function useVendorDashboard() {
  const { appUser } = useAuth();
  return useAsync<VendorDashboard | null>(
    () => fetchVendorDashboard(appUser),
    [appUser?.uid],
    null,
  );
}
