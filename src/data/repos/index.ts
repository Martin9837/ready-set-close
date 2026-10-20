/**
 * Data access for Ready Set Close.
 *
 * Every screen reads through these functions rather than touching Firestore
 * directly, so query shape and rule requirements stay in one place.
 *
 * Firestore documents are mapped into the domain types in `data/types.ts`; a
 * missing field yields a harmless default rather than rendering "undefined".
 */

import {
  collection, doc, getDoc, getDocs, query, where, orderBy, limit as fbLimit,
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import type { Service, Deal, Tip, Realtor } from '../types';
import { serviceCategory } from '../serviceCategories';
import { daysUntilDate } from '../dates';

// ─── Mappers ─────────────────────────────────────────────────────────────────
// Defensive by design: a missing field yields a harmless default rather than
// rendering "undefined" into the UI.

function toService(id: string, d: Record<string, any>): Service {
  // Fall back to the vendor's own SERVICE CATEGORY, not a house.
  //
  // Nothing writes `vendors.icon` — there is no vendor profile editor, and
  // `approveUser` publishes the listing with only uid/approved/tier/serviceId.
  // So the previous `?? '🏠'` was not an edge case: EVERY real vendor in the
  // catalogue rendered the same generic house, on the home grid, the local
  // list, the vendor detail page and the deals tab. The client noticed before
  // a single vendor had been approved.
  //
  // The category is already chosen at signup and already carries an icon, so
  // a security vendor gets a shield and a solar vendor gets a sun with no
  // action from anybody. The house remains only for a listing whose category
  // is missing entirely, which should not happen.
  const category = typeof d.serviceId === 'string' ? serviceCategory(d.serviceId) : undefined;

  return {
    id,
    name:      d.name      ?? category?.name ?? '',
    icon:      d.icon      ?? category?.icon ?? '🏠',
    vendor:    d.vendor    ?? d.companyName ?? '',
    rating:    typeof d.rating  === 'number' ? d.rating  : 0,
    reviews:   typeof d.reviews === 'number' ? d.reviews : 0,
    tier:      d.tier === 'local' ? 'local' : 'premium',
    discount:  typeof d.discount === 'number' ? d.discount : 50,
    tagline:   d.tagline   ?? '',
    about:     d.about     ?? '',
    offerings: Array.isArray(d.offerings) ? d.offerings : [],
    phone:     d.phone     ?? '',
    serving:   d.serving   ?? '',
    since:     d.since     ?? '',
    verified:  d.verified === true,
  };
}

function toDeal(id: string, d: Record<string, any>): Deal {
  return {
    id,
    service:  d.service ?? '',
    vendor:   d.vendor  ?? '',
    icon:     d.icon    ?? '🏷️',
    amount:   typeof d.amount === 'number' ? d.amount : 0,
    daysLeft: typeof d.daysLeft === 'number' ? d.daysLeft : daysUntil(d.expiresAt),
  };
}

function toTip(id: string, d: Record<string, any>): Tip {
  return {
    id,
    author:   d.author   ?? '',
    initials: d.initials ?? '',
    title:    d.title    ?? '',
    date:     d.date     ?? '',
    category: d.category ?? 'SEASONAL',
    body:     d.body     ?? '',
  };
}

/** Whole days from now until a Firestore timestamp; 0 if absent or past. */
function daysUntil(ts: unknown): number {
  // `parseAppDate`, not `Date.parse`: Hermes only reliably parses ISO 8601, and
  // `fetchDeals` drops anything with `daysLeft <= 0`, so a free-text date made
  // the deal disappear from the buyer's list rather than merely display wrong.
  return daysUntilDate(ts) ?? 0;
}

// ─── Services ────────────────────────────────────────────────────────────────

export async function fetchServices(tier?: 'premium' | 'local'): Promise<Service[]> {
  // Only approved vendors are ever shown to a buyer — the whole pitch is a
  // realtor-vetted network.
  const clauses = [where('approved', '==', true)];
  if (tier) clauses.push(where('tier', '==', tier));

  const snap = await getDocs(query(collection(db, 'vendors'), ...clauses));
  return snap.docs
    .map((s) => toService(s.id, s.data()))
    .sort((a, b) => b.rating - a.rating);
}

export async function fetchServiceById(id: string): Promise<Service | null> {
  const snap = await getDoc(doc(db, 'vendors', id));
  if (!snap.exists()) return null;

  // `fetchServices` filters on `approved`; this did not, and `VendorDetail` is
  // a deep-linked route (`vendor/:serviceId`) — so an unapproved listing was
  // reachable full-screen by anyone holding its id, badge and all.
  if (snap.data().approved !== true) return null;

  return toService(snap.id, snap.data());
}

// ─── Deals ───────────────────────────────────────────────────────────────────

export async function fetchDeals(buyerUid: string | null): Promise<Deal[]> {
  if (!buyerUid) return [];

  const snap = await getDocs(
    query(collection(db, 'deals'), where('buyerUid', '==', buyerUid)),
  );
  return snap.docs
    .map((s) => toDeal(s.id, s.data()))
    .filter((d) => d.daysLeft > 0)
    .sort((a, b) => a.daysLeft - b.daysLeft);
}

// ─── Tips ────────────────────────────────────────────────────────────────────

export async function fetchTips(authorUid: string | null): Promise<Tip[]> {
  if (!authorUid) return [];

  // Tips are authored by the buyer's own realtor.
  const snap = await getDocs(
    query(
      collection(db, 'tips'),
      where('authorUid', '==', authorUid),
      orderBy('publishedAt', 'desc'),
      fbLimit(30),
    ),
  );
  return snap.docs.map((s) => toTip(s.id, s.data()));
}

// ─── The buyer's realtor ─────────────────────────────────────────────────────

/**
 * Reads `publicProfiles`, not `users`.
 *
 * The buyer needs their realtor's name, brokerage and phone, but the `users`
 * document also holds email, Stripe customer ids and subscription state, which a
 * buyer has no business seeing. The `syncPublicProfile` Cloud Function maintains
 * the safe projection this reads.
 */
export async function fetchRealtor(uid: string | null): Promise<Realtor | null> {
  if (!uid) return null;

  const snap = await getDoc(doc(db, 'publicProfiles', uid));
  if (!snap.exists()) return null;

  const d = snap.data();
  const name: string = d.name ?? '';
  return {
    name,
    brokerage: d.brokerage ?? '',
    phone:     d.phone ?? '',
    initials:  d.initials
      ?? name.split(' ').map((w: string) => w[0] ?? '').join('').toUpperCase().slice(0, 2),
    welcomeVideoUrl: typeof d.welcomeVideoUrl === 'string' && d.welcomeVideoUrl
      ? d.welcomeVideoUrl
      : undefined,
  };
}
