/**
 * Ready Set Close — Design Tokens
 * Deep navy + gold system, matched to the RSC web demo.
 */

export const Colors = {
  // ─── Brand ──────────────────────────────────────────────
  navy:        '#1a2744',
  navyDeep:    '#0f1b35',
  navyLight:   '#2d3f6e',
  gold:        '#C9A84C',
  goldLight:   '#e8c96b',

  // ─── Surfaces ───────────────────────────────────────────
  background:  '#f5f5f5',
  card:        '#ffffff',
  white:       '#ffffff',
  black:       '#000000',

  // ─── Text ───────────────────────────────────────────────
  text:        '#1a2744',
  textMuted:   '#6b7280',
  textOnNavy:  'rgba(255,255,255,0.72)',
  border:      '#e5e7eb',

  // ─── Role accents ───────────────────────────────────────
  inspector:   '#C9A84C',
  realtor:     '#2d3f6e',
  vendor:      '#1a2744',
  buyer:       '#C9A84C',

  // ─── Semantic ───────────────────────────────────────────
  success:      '#16a34a',
  successLight: '#dcfce7',
  error:        '#dc2626',
  errorLight:   '#fee2e2',
  warning:      '#ea580c',
  warningLight: '#ffedd5',
  info:         '#2563eb',
  infoLight:    '#dbeafe',

  // ─── Legacy HomeHub tokens ──────────────────────────────
  // The earlier HomeHub screens under src/screens/{admin,auth,client,inspector,
  // vendor} are no longer reachable from RSCNavigator, but they still compile
  // against these names. Kept so the project typechecks; safe to drop along
  // with those screens.
  inspectorLight: '#FFF5F5',
  inspectorDark:  '#C62828',
  client:         '#2979FF',
  clientLight:    '#EEF4FF',
  clientDark:     '#1565C0',
  vendorLight:    '#F1F8F2',
  vendorDark:     '#1B5E20',
  admin:          '#7B1FA2',
  adminLight:     '#FAF0FF',
  adminDark:      '#4A148C',
  label:          '#1C1C1E',
  sublabel:       '#8E8E93',
  tertiary:       '#C7C7CC',
  separator:      '#E5E5EA',
};

/** Gradient stop pairs, for use with a gradient lib or layered views. */
export const Gradients = {
  gold:      ['#C9A84C', '#e8c96b'],
  navy:      ['#1a2744', '#2d3f6e'],
  navyDeep:  ['#0f1b35', '#1a2744', '#2d3f6e'],
};

export const Radius = {
  sm:   8,
  md:   12,
  lg:   16,
  xl:   20,
  pill: 999,
};

export const Spacing = {
  xs:  4,
  sm:  8,
  md:  12,
  lg:  16,
  xl:  20,
  xxl: 24,
};

/** Elevation presets — iOS shadow + Android elevation together. */
/**
 * Elevation tokens.
 *
 * `boxShadow` rather than the `shadow*` family: those props are deprecated as of
 * React Native 0.81, and on Android they never rendered at all — Android fell
 * back to `elevation`, which draws a system grey shadow. That is why the gold
 * glow under primary buttons was invisible on Android while looking right on
 * iOS. `boxShadow` is honoured on both platforms, so one value now describes the
 * shadow everywhere.
 *
 * `elevation` is kept alongside it so Android still lifts the surface in the
 * z-order (it affects sibling draw order, not just the shadow).
 */
export const Shadow = {
  card: {
    boxShadow: '0px 4px 10px rgba(26, 39, 68, 0.10)',
    elevation: 3,
  },
  lg: {
    boxShadow: '0px 8px 20px rgba(26, 39, 68, 0.18)',
    elevation: 8,
  },
  gold: {
    boxShadow: '0px 4px 12px rgba(201, 168, 76, 0.35)',
    elevation: 6,
  },
} as const;
