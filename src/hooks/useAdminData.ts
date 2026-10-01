/**
 * Admin console hooks.
 *
 * Each wraps a repository read with loading/error/retry state. Mutations are
 * plain async functions rather than hooks — the caller awaits them and then calls
 * the relevant `reload()`, so a screen always redisplays server truth rather than
 * optimistically guessing what the server did.
 */

import { useAsync } from './useAsync';
import {
  fetchPlatformStats, fetchPendingApplications, fetchAllUsers, fetchTerritories,
  fetchAllLeads, fetchRevenue, fetchFraudFlags, fetchAuditLog,
} from '../data/repos/admin';
import type {
  AdminLeadRow, AdminUserRow, AuditEvent, FraudFlag, PendingApplication,
  PlatformStats, RevenueSummary, TerritoryHolding,
} from '../data/types';

const NO_PENDING:     PendingApplication[] = [];
const NO_USERS:       AdminUserRow[]       = [];
const NO_TERRITORIES: TerritoryHolding[]   = [];
const NO_LEADS:       AdminLeadRow[]       = [];
const NO_FLAGS:       FraudFlag[]          = [];
const NO_EVENTS:      AuditEvent[]         = [];

export function usePlatformStats() {
  return useAsync<PlatformStats | null>(fetchPlatformStats, [], null);
}

export function usePendingApplications() {
  return useAsync<PendingApplication[]>(fetchPendingApplications, [], NO_PENDING);
}

export function useAllUsers() {
  return useAsync<AdminUserRow[]>(fetchAllUsers, [], NO_USERS);
}

export function useTerritories() {
  return useAsync<TerritoryHolding[]>(fetchTerritories, [], NO_TERRITORIES);
}

export function useAllLeads() {
  return useAsync<AdminLeadRow[]>(fetchAllLeads, [], NO_LEADS);
}

export function useRevenue() {
  return useAsync<RevenueSummary | null>(fetchRevenue, [], null);
}

export function useFraudFlags() {
  return useAsync<FraudFlag[]>(fetchFraudFlags, [], NO_FLAGS);
}

export function useAuditLog() {
  return useAsync<AuditEvent[]>(fetchAuditLog, [], NO_EVENTS);
}

// Re-exported so screens import their mutations from the same place as their data.
export {
  approveApplication, rejectApplication, setSuspended,
  releaseTerritory, resolveFraudFlag,
} from '../data/repos/admin';
