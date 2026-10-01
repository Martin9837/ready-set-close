/**
 * NRDS — the National REALTOR® Database System id a realtor gives at signup.
 *
 * ── Read this before wiring anything to an API ──────────────────────────────
 *
 * The brief was "run it through the database automatically so approval is
 * hands-off". That cannot be built today, and the reason is worth recording so
 * nobody spends a sprint rediscovering it:
 *
 *   * NAR is retiring NRDS in favour of REALTORS M1.
 *   * M1 does expose a real REST API (the M1 Gateway External API, HTTP Basic,
 *     ~64 endpoints under /ext/, Swagger published openly on GitHub) — but
 *     there is no self-serve signup on any NAR host. Credentials are issued by
 *     NAR directly to association management system vendors and NAR partners,
 *     and the endpoint answers 401 without them.
 *   * The documented route is an individual association requesting credentials
 *     for ITS OWN member records. Verifying an arbitrary agent in any metro RSC
 *     sells into is a categorically larger ask than that grants.
 *
 * So there is no verifier here that calls anyone. What there is instead:
 * deterministic checks that need no third party, behind an interface shaped so
 * a real source drops in as another implementation rather than a rewrite.
 *
 * ── What the deterministic checks are actually worth ────────────────────────
 *
 * Not nothing. Format plus uniqueness means an impostor has to source a REAL,
 * UNUSED id rather than invent one, which rules out casual fraud. It turns the
 * admin's job from a judgement call into a ten-second glance.
 *
 * But be clear about the ceiling: an NRDS id is NOT proof of identity. These
 * numbers appear on business cards, email signatures and association rosters.
 * Auto-approving on an id match alone would mean anyone who can look one up
 * gets an approved realtor account — and an approved realtor holds a minted
 * `realtorId`, which is precisely the key that authorises reading leads full of
 * buyer names, phone numbers and property addresses. Never auto-approve on the
 * id alone, even once a real API exists.
 */

/**
 * Member ids are nine digits.
 *
 * Checked, because the eight-or-nine figure that circulates is about OFFICE
 * records in NRDS, not member records. Accepting eight here would widen the
 * field for a case that does not apply to an individual agent.
 */
const NRDS_DIGITS = 9;

/** NAR's member help and lookup page, for the "don't know yours?" link. */
export const NAR_LOOKUP_URL = 'https://my.realtor.org/help';

/** Strip the formatting people paste in — spaces, dashes, a stray "NRDS". */
export function normalizeNrdsId(raw: string): string {
  return raw.replace(/\D/g, '');
}

export function isWellFormedNrdsId(raw: string): boolean {
  return new RegExp(`^\\d{${NRDS_DIGITS}}$`).test(normalizeNrdsId(raw));
}

/** Inline guidance while the field is being typed. Null once it is valid. */
export function nrdsFieldError(raw: string): string | null {
  const digits = normalizeNrdsId(raw);
  if (digits.length === 0) return null;            // not yet an error, just empty
  if (digits.length < NRDS_DIGITS) return null;    // still typing; do not nag
  if (digits.length > NRDS_DIGITS) {
    return `That is ${digits.length} digits — an NRDS ID is ${NRDS_DIGITS}.`;
  }
  return null;
}

export type NrdsStatus =
  /** Well-formed and not claimed by anyone else. Still not proof of identity. */
  | 'clear'
  /** Already on another account. The strongest signal available without an API. */
  | 'duplicate'
  /** Not nine digits. */
  | 'malformed'
  /** No id on the application at all. */
  | 'missing';

export interface NrdsVerdict {
  status: NrdsStatus;
  /** One line for the approval card. Written to be read by a human in a hurry. */
  detail: string;
  /** Set when `status` is 'duplicate': the uid already holding this id. */
  heldByUid?: string;
}

/**
 * A source that can say something about an NRDS id.
 *
 * `checkedAgainst` names what was actually consulted, and it goes on the audit
 * entry. That matters more than it looks: when approvals are later reviewed,
 * "clear" from a format check and "clear" from NAR are very different claims,
 * and a verdict that does not say which is indistinguishable from the other.
 */
export interface NrdsVerifier {
  readonly checkedAgainst: string;
  verify(nrdsId: string, others: { uid: string; nrdsId?: string }[]): NrdsVerdict;
}

/**
 * The verifier that ships: format, plus uniqueness across accounts we already
 * hold.
 *
 * Deliberately synchronous and dependency-free. It runs against the user list
 * the approval queue has already fetched, so it needs no extra read, no Cloud
 * Function, and works on the Spark plan — which matters, because every callable
 * is currently undeployed.
 *
 * Uniqueness here is advisory, not enforced: Firestore rules cannot query other
 * documents, so "this id is not already claimed" cannot be a rule. The binding
 * version is the `nrdsRegistry` claim inside `approveUser`, which needs Blaze.
 * This gives the admin the same answer in the meantime.
 */
export const deterministicVerifier: NrdsVerifier = {
  checkedAgainst: 'format + RSC accounts',

  verify(nrdsId, others) {
    const id = normalizeNrdsId(nrdsId ?? '');

    if (!id) {
      return { status: 'missing', detail: 'No NRDS ID was given.' };
    }
    if (!isWellFormedNrdsId(id)) {
      return {
        status: 'malformed',
        detail: `${id.length} digits — an NRDS ID is ${NRDS_DIGITS}.`,
      };
    }

    const clash = others.find(
      (u) => u.nrdsId && normalizeNrdsId(u.nrdsId) === id,
    );
    if (clash) {
      return {
        status:    'duplicate',
        detail:    'Already claimed by another account — check before approving.',
        heldByUid: clash.uid,
      };
    }

    return {
      status: 'clear',
      detail: 'Well-formed and unclaimed. Not identity-verified.',
    };
  },
};
