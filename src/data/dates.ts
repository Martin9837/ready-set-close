/**
 * Date parsing that survives Hermes.
 *
 * React Native runs on Hermes, whose `Date.parse` only reliably handles ISO 8601.
 * Node and JSC happily parse `"September 16, 2026"`, so this class of bug is
 * invisible in unit tests and on web, and only shows up on device.
 *
 * It bit the buyer experience in two places at once: the realtor header rendered
 * a literal **"Invalid Date"** next to "CLOSING", and `useBuyerProfile`'s
 * `daysToClose` came back `null`, so the countdown quietly disappeared. Both were
 * feeding `BuyerProfile.closingDate` — a *display* string produced by
 * `formatLong` — back into a date parser.
 *
 * The real lesson is not to round-trip display strings, but the profile type is
 * shared with the edit form (where these fields genuinely are free text), so the
 * parse has to be tolerant instead.
 */

const MONTHS = [
  'january', 'february', 'march', 'april', 'may', 'june',
  'july', 'august', 'september', 'october', 'november', 'december',
];

/**
 * Parse anything the app might hold for a date, or return null.
 *
 * Accepts a `Date`, epoch milliseconds, a Firestore `Timestamp`, an ISO 8601
 * string, or the app's own `"September 16, 2026"` / `"Sep 16, 2026"` output.
 *
 * Returns null rather than an Invalid Date so callers are forced to decide what
 * to show when there is no date — the previous code rendered the string
 * "Invalid Date" straight into the UI.
 */
export function parseAppDate(value: unknown): Date | null {
  if (value == null || value === '') return null;

  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

  if (typeof value === 'number') {
    return Number.isNaN(value) ? null : new Date(value);
  }

  // Firestore Timestamp.
  const ts = value as { toDate?: () => Date };
  if (typeof ts?.toDate === 'function') {
    const d = ts.toDate();
    return Number.isNaN(d.getTime()) ? null : d;
  }

  if (typeof value !== 'string') return null;
  const text = value.trim();
  if (!text) return null;

  // ISO 8601 (and anything else Hermes handles natively) first.
  const native = Date.parse(text);
  if (!Number.isNaN(native)) return new Date(native);

  // "September 16, 2026", "Sep 16 2026", "16 September 2026".
  const match = text
    .toLowerCase()
    .replace(/,/g, ' ')
    .match(/^(?:([a-z]{3,})\s+(\d{1,2})|(\d{1,2})\s+([a-z]{3,}))\s+(\d{4})$/);
  if (!match) return null;

  const monthName = (match[1] ?? match[4]) as string;
  const day       = Number(match[2] ?? match[3]);
  const year      = Number(match[5]);

  const monthIndex = MONTHS.findIndex((m) => m.startsWith(monthName.slice(0, 3)));
  if (monthIndex < 0 || !day || day > 31) return null;

  const d = new Date(year, monthIndex, day);
  // Rejects "February 31" rather than silently rolling into March.
  return d.getMonth() === monthIndex && d.getDate() === day ? d : null;
}

/** Whole days from now until `value`, floored at 0; null if unparseable. */
export function daysUntilDate(value: unknown): number | null {
  const d = parseAppDate(value);
  if (!d) return null;
  return Math.max(0, Math.ceil((d.getTime() - Date.now()) / 86_400_000));
}
