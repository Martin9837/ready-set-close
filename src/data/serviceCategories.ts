/**
 * The service taxonomy RSC sells against.
 *
 * This is real product content, not seed data: a vendor picks one of these at
 * signup, exclusive territories are keyed by `${categoryId}__${metro}`, and the
 * tier decides which page a vendor can appear on (see `VENDOR_PLANS` in
 * `rscData.ts` — the "Best for" lines there are these categories).
 *
 * Individual vendors are *not* listed here; they live in the `vendors`
 * collection in Firestore. This file only names the categories they compete in.
 */

export type CategoryTier = 'premium' | 'local';

export type ServiceCategory = {
  id:   string;
  name: string;
  icon: string;
  /**
   * `premium` categories are the high-ticket installs that support a Tier 1
   * exclusive territory; `local` categories are the recurring-service trades
   * sold on the Page 2 plan.
   */
  tier: CategoryTier;
};

export const SERVICE_CATEGORIES: ServiceCategory[] = [
  { id: 'security',  name: 'Home Security',     icon: '🛡️', tier: 'premium' },
  { id: 'painting',  name: 'Interior Painting', icon: '🖌️', tier: 'premium' },
  { id: 'solar',     name: 'Solar Installation', icon: '☀️', tier: 'premium' },
  { id: 'shelter',   name: 'Tornado Shelter',   icon: '🌪️', tier: 'premium' },
  { id: 'ev',        name: 'EV Charging',       icon: '🔌', tier: 'premium' },
  { id: 'smart',     name: 'Smart Home',        icon: '📱', tier: 'premium' },
  { id: 'cleaning',  name: 'Home Cleaning',     icon: '🧹', tier: 'local' },
  { id: 'lawn',      name: 'Lawn Care',         icon: '🌿', tier: 'local' },
  { id: 'pest',      name: 'Pest Control',      icon: '🪲', tier: 'local' },
  { id: 'hvac',      name: 'HVAC Service',      icon: '❄️', tier: 'local' },
  { id: 'plumbing',  name: 'Plumbing',          icon: '🚰', tier: 'local' },
  { id: 'handyman',  name: 'Handyman',          icon: '🔨', tier: 'local' },
];

const BY_ID: Record<string, ServiceCategory> = Object.fromEntries(
  SERVICE_CATEGORIES.map((c) => [c.id, c]),
);

export function serviceCategory(id: string): ServiceCategory | undefined {
  return BY_ID[id];
}

/**
 * Human-readable label for a category id.
 *
 * Falls back to the raw id rather than an empty string: an admin looking at a
 * territory row needs to see *something*, and an unrecognised id is a data
 * problem worth noticing rather than hiding.
 */
export function serviceCategoryName(id: string): string {
  return BY_ID[id]?.name ?? id;
}
