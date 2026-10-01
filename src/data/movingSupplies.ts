/**
 * The moving-supplies catalogue — a shortcut to Amazon for the things people
 * forget to buy until the week they move.
 *
 * ── Why searches rather than specific products ──────────────────────────────
 *
 * Each entry opens an Amazon SEARCH, not a product page. A specific ASIN goes
 * out of stock, gets relisted, or quietly becomes a different product under the
 * same id — and a dead link in a buyer's hands is worse than no link. A search
 * also keeps RSC out of the business of endorsing one brand of packing tape,
 * which is not a recommendation anyone here is qualified to make.
 *
 * ── On the affiliate tag ────────────────────────────────────────────────────
 *
 * `AMAZON_ASSOCIATE_TAG` is deliberately empty, and that is not an oversight.
 *
 * Amazon requires SEPARATE prior approval for a mobile application — it is not
 * granted by holding an Associates account, and the Mobile Application Policy
 * says a violation automatically terminates the Operating Agreement. Approval
 * also requires the app to already be live in a store, so the tag cannot be
 * part of a first submission by definition.
 *
 * So the screen ships with plain links, and the tag goes in once RSC is live
 * and Amazon has approved it. Nothing else changes: `amazonSearchUrl` adds the
 * parameter the moment the constant is non-empty, and the required disclosure
 * appears with it — wired to the same constant precisely so it cannot be
 * forgotten, because shipping affiliate links WITHOUT the disclosure is itself
 * a policy violation.
 */

/**
 * Empty until Amazon approves the mobile app. See above before setting it.
 * Setting this turns on the affiliate parameter AND the on-screen disclosure.
 */
export const AMAZON_ASSOCIATE_TAG = '';

/** True once the tag is live — drives the disclosure the policy requires. */
export const isAffiliateActive = AMAZON_ASSOCIATE_TAG.length > 0;

export function amazonSearchUrl(query: string): string {
  const base = `https://www.amazon.com/s?k=${encodeURIComponent(query)}`;
  return isAffiliateActive ? `${base}&tag=${AMAZON_ASSOCIATE_TAG}` : base;
}

export interface SupplyItem {
  id:     string;
  icon:   string;
  name:   string;
  /** One line on why it matters — these are the items people forget. */
  note:   string;
  /** What to search Amazon for. Deliberately generic. */
  query:  string;
}

export interface SupplyGroup {
  id:    string;
  title: string;
  items: SupplyItem[];
}

/**
 * Grouped by when you need them, not by product category.
 *
 * Someone opening this a week before closing is packing; someone opening it the
 * night before is protecting furniture and loading a truck. Sorting by moment
 * makes the list answer "what do I need now" instead of "what exists".
 */
export const SUPPLY_GROUPS: SupplyGroup[] = [
  {
    id:    'packing',
    title: 'Packing up',
    items: [
      {
        id: 'boxes', icon: '📦', name: 'Moving boxes',
        note: 'Small for books, large for linens. Buy more than you think.',
        query: 'moving boxes variety pack',
      },
      {
        id: 'tape', icon: '🧻', name: 'Packing tape',
        note: 'Get a dispenser — it is the difference between an hour and three.',
        query: 'packing tape with dispenser heavy duty',
      },
      {
        id: 'bubble', icon: '🫧', name: 'Bubble wrap',
        note: 'For anything breakable you would be upset to lose.',
        query: 'bubble wrap roll perforated',
      },
      {
        id: 'paper', icon: '📄', name: 'Packing paper',
        note: 'Cleaner than newspaper, which leaves ink on everything.',
        query: 'packing paper newsprint moving',
      },
    ],
  },
  {
    id:    'labelling',
    title: 'Staying organised',
    items: [
      {
        id: 'colour-tape', icon: '🎨', name: 'Colour-coded room tape',
        note: 'One colour per room. Movers can place every box without asking.',
        query: 'color coded moving labels room tape',
      },
      {
        id: 'markers', icon: '🖊️', name: 'Permanent markers',
        note: 'Label the side, not the top — you will stack them.',
        query: 'permanent markers broad tip multipack',
      },
    ],
  },
  {
    id:    'protecting',
    title: 'Protecting your things',
    items: [
      {
        id: 'pads', icon: '🛋️', name: 'Furniture moving pads',
        note: 'Cheaper than refinishing a scratched table.',
        query: 'furniture moving blankets pads',
      },
      {
        id: 'mattress', icon: '🛏️', name: 'Mattress covers and bags',
        note: 'A mattress picks up every bit of dirt on a truck floor.',
        query: 'mattress bag for moving queen king',
      },
      {
        id: 'shrink', icon: '🌀', name: 'Stretch wrap with handles',
        note: 'Keeps drawers shut and cables together. The handle matters.',
        query: 'stretch wrap with handle moving shrink',
      },
    ],
  },
  {
    id:    'moving-day',
    title: 'Moving day',
    items: [
      {
        id: 'straps', icon: '🪢', name: 'Moving straps',
        note: 'Lets two people carry what four people otherwise would.',
        query: 'moving straps lifting shoulder harness',
      },
      {
        id: 'sliders', icon: '🛷', name: 'Furniture sliders',
        note: 'For heavy pieces over carpet and hard floors.',
        query: 'furniture sliders carpet hardwood',
      },
      {
        id: 'dolly', icon: '🛒', name: 'Hand truck / dolly',
        note: 'Worth renting if you are only moving once.',
        query: 'folding hand truck dolly',
      },
      {
        id: 'cutter', icon: '🔪', name: 'Box cutter',
        note: 'You will want one the moment the first box lands.',
        query: 'retractable box cutter utility knife',
      },
    ],
  },
];
