/**
 * The user agreement and privacy policy the app presents before anyone uses it.
 *
 * The text itself is a placeholder. The client is having both documents drafted
 * and reviewed by an attorney; what is built here is the mechanism around them,
 * so swapping the final wording in is a content change rather than a feature.
 *
 * ── How re-acceptance works ─────────────────────────────────────────────────
 *
 * `LEGAL_VERSION` is the whole mechanism. Acceptance is recorded against the
 * version that was shown, so publishing a new one is a one-line change that
 * puts the gate back in front of everybody, including people already signed in.
 * Bump it whenever the *substance* changes — a typo fix does not need it, and
 * re-prompting for one is a good way to train people to tap through.
 *
 * Use a date, not a counter: when a dispute is about what somebody agreed to in
 * March, "2026-10-01" is the answer and "v3" is a lookup.
 */
export const LEGAL_VERSION = '2026-10-01';

/**
 * Hosted canonical copies.
 *
 * The in-app text is a readable summary; these are the documents that actually
 * bind. `AccountScreen` already links to the same two URLs. Neither is live
 * yet — the domain is registered but nothing is served from it — so both will
 * fail to open until the client publishes them. That is also what blocks App
 * Store submission, which requires a reachable privacy-policy URL.
 */
export const TERMS_URL   = 'https://readysetclose.app/terms';
export const PRIVACY_URL = 'https://readysetclose.app/privacy';

/** Where the device-local record of acceptance lives. */
export const LEGAL_STORAGE_KEY = 'rsc.legal.accepted';

/**
 * What the device remembers about an acceptance.
 *
 * Stored locally so the gate can resolve before the first frame, without a
 * network round trip — a gate that waits on Firestore either flashes or blocks
 * the launch. The durable, auditable record is the copy written to the user's
 * Firestore document on sign-in, which carries a server timestamp the device
 * cannot forge.
 */
export interface LegalAcceptance {
  version:    string;
  /** Device clock. Indicative only — see `legalAcceptedAt` on the user doc. */
  acceptedAt: string;
}

/**
 * The summary shown in the gate.
 *
 * Deliberately written as plain statements of what the software actually does,
 * because that is the part engineering can vouch for. The attorney's text
 * replaces it; until then nothing here should claim a protection the code does
 * not implement.
 */
export const LEGAL_SUMMARY: { heading: string; body: string }[] = [
  {
    heading: 'What Ready Set Close is',
    body:
      'A way to get your new home ready between inspection and closing. Your '
      + 'realtor invites you, and you choose which vetted local vendors to ask '
      + 'for a quote. Buyers never pay to use the app.',
  },
  {
    heading: 'What we hold about you',
    body:
      'Your name, email and phone number; your new home\'s address; your '
      + 'walk-through and closing dates; and which vendors you asked for quotes.',
  },
  {
    heading: 'What a vendor sees',
    body:
      'When you request a quote — and only then — that vendor receives your '
      + 'name, phone number and property address. That is how they reach you. '
      + 'Vendors you do not contact see nothing about you.',
  },
  {
    heading: 'What your realtor sees',
    body:
      'The realtor who invited you can see your name, address and closing date, '
      + 'so they can follow your move. They cannot see your quote conversations.',
  },
  {
    heading: 'Your data is yours',
    body:
      'You can export a copy or close your account at any time from Account & '
      + 'Data in the app. Closing your account removes your personal details.',
  },
];
