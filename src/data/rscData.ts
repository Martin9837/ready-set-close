/**
 * Static product content.
 *
 * This file used to double as the demo fixture store; those seed vendors,
 * buyers, leads and dashboards are gone, along with `DEMO_MODE`. Everything
 * here is real content that ships: the published price list and the buyer
 * welcome copy. All *user* data comes from Firestore through `data/repos/`.
 */

import type { Service, ServiceTier, Deal, Tip, Realtor, BuyerProfile } from './types';

export type { Service, ServiceTier, Deal, Tip, Realtor, BuyerProfile };

/** e.g. "Aug 1, 2026" — the compact form used in the realtor header. */
export function formatShort(d: Date): string {
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// ─── Published pricing ───────────────────────────────────────────────────────

export interface Plan {
  /**
   * Matches a key of `PLANS` in `functions/src/stripe.ts`. The CTA passes this
   * to `createCheckoutSession`, which looks up the price server-side — the
   * client never sends an amount.
   */
  key:       'basic' | 'premium' | 'tier1' | 'page1' | 'page2';
  name:      string;
  price:     number;
  unit:      string;
  bestFor?:  string;
  features:  string[];
  cta:       string;
  featured?: boolean;
}

/**
 * The two professional subscription tiers.
 *
 * Both were always sold to inspectors and realtors alike — neither is
 * inspector-only — so dropping the inspector role removes no plan and changes
 * no price. Only the constant's name needed to stop implying two audiences.
 */
export const REALTOR_PLANS: Plan[] = [
  {
    key: 'basic',
    name: 'Basic', price: 19.99, unit: '/month',
    features: [
      'Buyer referral links (up to 10/month)',
      'Basic analytics dashboard',
      'RSC listing profile',
      'Email support',
      'Mobile app access',
    ],
    cta: 'Get Basic — 1st Month Free',
  },
  {
    key: 'premium',
    name: 'Premium', price: 29.99, unit: '/month', featured: true,
    features: [
      'Unlimited buyer referral links',
      'Full analytics + lead tracking',
      'Priority RSC listing placement',
      'Organic attribution stats',
      'Closing gift marketplace access',
      'DoorDash integration',
      'Priority support',
    ],
    cta: 'Get Premium — 1st Month Free',
  },
];

export const VENDOR_PLANS: Plan[] = [
  {
    key: 'tier1',
    name: 'Tier 1 — Premium', price: 149, unit: '/month', featured: true,
    bestFor: 'Security, Tornado Shelter, Solar, EV Charging',
    features: [
      'Exclusive metro territory lock',
      'Page 1 premium placement',
      'Unlimited leads',
      'RSC verified badge',
      'Realtor co-branding',
      '$30/lead conversion fee',
    ],
    cta: 'Claim Territory — 1st Month Free',
  },
  {
    key: 'page1',
    name: 'Page 1 Standard', price: 99, unit: '/month',
    bestFor: 'Painting, Smart Home, Window Treatments',
    features: [
      'Page 1 standard placement',
      'Territory priority',
      'Up to 25 leads/month',
      'RSC verified badge',
      '$30/lead conversion fee',
    ],
    cta: 'Get Started — 1st Month Free',
  },
  {
    key: 'page2',
    name: 'Page 2 Local', price: 49, unit: '/month',
    bestFor: 'Cleaning, Lawn Care, Pest Control, Handyman',
    features: [
      'Page 2 local listing',
      'Neighborhood targeting',
      'Up to 10 leads/month',
      'Standard support',
      '$30/lead conversion fee',
    ],
    cta: 'Get Started — 1st Month Free',
  },
];

// ─── How RSC works (buyer welcome) ───────────────────────────────────────────

export const HOW_IT_WORKS = [
  { step: 1, text: 'Browse trusted local vendors hand-picked by your realtor' },
  { step: 2, text: 'Request quotes and claim your $50 closing-gift discount' },
  { step: 3, text: 'Schedule the work for the window before you get the keys' },
  { step: 4, text: 'Move into a home that is already ready' },
];
