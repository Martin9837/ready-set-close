// ─────────────────────────────────────────────────────────────────────────────
// Client-side configuration.
//
// SECURITY: this file is compiled into the app bundle and is therefore public.
// Anyone can extract every value here from a shipped .ipa/.apk. Only put
// publishable, non-secret values in this file.
//
// Secrets (Twilio auth token, Stripe secret key, SendGrid key, ATTOM key) must
// live in Cloud Functions config and never be imported by client code:
//
//   firebase functions:config:set twilio.auth_token="..." stripe.secret_key="..."
//
// This file previously hard-coded a live Twilio Account SID + Auth Token, which
// `services/twilio.ts` used to call the Twilio REST API directly from the
// device. Those credentials must be treated as compromised and rotated.
// ─────────────────────────────────────────────────────────────────────────────

import Constants from 'expo-constants';

/** Read a public value from app.json → expo.extra, with an optional fallback. */
function extra(key: string, fallback = ''): string {
  const value = (Constants.expoConfig?.extra as Record<string, unknown> | undefined)?.[key];
  return typeof value === 'string' && value.length > 0 ? value : fallback;
}

// ─── Publishable keys (safe to ship) ─────────────────────────────────────────

/** Stripe *publishable* key — safe client-side by design. */
export const STRIPE_PUBLISHABLE_KEY = extra('stripePublishableKey');

// ─── Business logic (not secret) ─────────────────────────────────────────────

/** Per-lead conversion fee charged to vendors, in cents. */
export const LEAD_FEE_CENTS = 3000;

/** The buyer-facing closing-gift discount, in whole dollars. */
export const CLOSING_GIFT_DISCOUNT = 50;

/** Realtor subscription tiers. */
export const SUBSCRIBER_PLANS = {
  basic:   { amount: 1999, label: 'Basic' },
  premium: { amount: 2999, label: 'Premium' },
} as const;

/** Vendor territory tiers. */
export const VENDOR_PLANS = {
  tier1:    { amount: 14900, label: 'Tier 1 — Premium' },
  page1:    { amount: 9900,  label: 'Page 1 Standard' },
  page2:    { amount: 4900,  label: 'Page 2 Local' },
} as const;

// ─── Server-side only ────────────────────────────────────────────────────────
// Intentionally NOT exported here. Cloud Functions read these from
// functions.config() / process.env:
//   TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, TWILIO_PHONE_NUMBER, TWILIO_VERIFY_SID
//   STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET
//   SENDGRID_API_KEY
//   ATTOM_API_KEY
