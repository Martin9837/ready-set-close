import React from 'react';
import {
  View, Text, StyleSheet, TouchableOpacity, ViewStyle, StyleProp, TextStyle,
} from 'react-native';
import { Colors, Radius, Shadow, Gradients } from '../../theme/colors';
import Gradient from './Gradient';

export { Gradient };

// ─── Card ────────────────────────────────────────────────────────────────────

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[s.card, style]}>{children}</View>;
}

// ─── Buttons ─────────────────────────────────────────────────────────────────

type BtnProps = {
  label:     string;
  onPress:   () => void;
  disabled?: boolean;
  style?:    StyleProp<ViewStyle>;
};

/** Gold gradient — the primary buyer-facing action. */
export function GoldButton({ label, onPress, disabled, style }: BtnProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      style={[s.btnWrap, Shadow.gold, disabled && s.btnDisabled, style]}
    >
      <Gradient colors={Gradients.gold} style={s.btnGradient} direction="horizontal">
        <Text style={s.btnGoldLabel}>{label}</Text>
      </Gradient>
    </TouchableOpacity>
  );
}

/** Solid navy — secondary emphasis. */
export function NavyButton({ label, onPress, disabled, style }: BtnProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.85}
      style={[s.btnWrap, s.btnNavy, disabled && s.btnDisabled, style]}
    >
      <Text style={s.btnNavyLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Outlined — tertiary. */
export function OutlineButton({ label, onPress, disabled, style }: BtnProps) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      style={[s.btnWrap, s.btnOutline, disabled && s.btnDisabled, style]}
    >
      <Text style={s.btnOutlineLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

/** Translucent — for use on top of a navy surface. */
export function GhostButton({ label, onPress, style }: BtnProps) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.7} style={[s.btnWrap, s.btnGhost, style]}>
      <Text style={s.btnGhostLabel}>{label}</Text>
    </TouchableOpacity>
  );
}

// ─── Badges ──────────────────────────────────────────────────────────────────

/** The gold "$50 Gift Discount" pill. */
export function DiscountBadge({ amount = 50, style }: { amount?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <Gradient colors={Gradients.gold} style={[s.discountBadge, style]} direction="horizontal">
      <Text style={s.discountText}>${amount} Gift Discount</Text>
    </Gradient>
  );
}

export function Badge({
  label, color = Colors.navy, bg = Colors.border, style,
}: { label: string; color?: string; bg?: string; style?: StyleProp<ViewStyle> }) {
  return (
    <View style={[s.badge, { backgroundColor: bg }, style]}>
      <Text style={[s.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

/** Gold-on-navy avatar circle with initials. */
export function Avatar({ initials, size = 46 }: { initials: string; size?: number }) {
  return (
    <Gradient
      colors={Gradients.gold}
      style={[s.avatar, { width: size, height: size, borderRadius: size / 2 }]}
      direction="diagonal"
    >
      <Text style={[s.avatarText, { fontSize: size * 0.38 }]}>{initials}</Text>
    </Gradient>
  );
}

// ─── Section label ───────────────────────────────────────────────────────────

export function SectionTitle({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[s.sectionTitle, style]}>{children}</Text>;
}

// ─── Stat tile (2×2 dashboard grids) ─────────────────────────────────────────

export function StatTile({ icon, value, label }: { icon: string; value: string; label: string }) {
  return (
    <View style={s.statTile}>
      <Text style={s.statIcon}>{icon}</Text>
      <Text style={s.statValue}>{value}</Text>
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

// ─── Progress bar ────────────────────────────────────────────────────────────

export function ProgressBar({ current, total }: { current: number; total: number }) {
  const pct = total > 0 ? Math.min(100, (current / total) * 100) : 0;
  return (
    <View style={s.progressTrack}>
      <Gradient colors={Gradients.gold} style={[s.progressFill, { width: `${pct}%` }]} direction="horizontal" />
    </View>
  );
}

// ─── Star rating row ─────────────────────────────────────────────────────────

export function Stars({ rating, reviews }: { rating: number; reviews?: number }) {
  return (
    <View style={s.starsRow}>
      <Text style={s.starsGlyphs}>{'★'.repeat(Math.round(rating))}</Text>
      <Text style={s.starsValue}>{rating.toFixed(1)}</Text>
      {reviews !== undefined && <Text style={s.starsReviews}>({reviews} reviews)</Text>}
    </View>
  );
}

// ─── Key/value row ───────────────────────────────────────────────────────────

export function InfoRow({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[s.infoRow, last && { borderBottomWidth: 0 }]}>
      <Text style={s.infoLabel}>{label}</Text>
      <Text style={s.infoValue}>{value}</Text>
    </View>
  );
}

// ─── Styles ──────────────────────────────────────────────────────────────────

const s = StyleSheet.create({
  card: {
    backgroundColor: Colors.card,
    borderRadius:    Radius.md,
    padding:         16,
    marginBottom:    12,
    ...Shadow.card,
  },

  btnWrap:      { borderRadius: Radius.md, overflow: 'hidden', width: '100%' },
  btnDisabled:  { opacity: 0.45 },
  btnGradient:  { paddingVertical: 15, alignItems: 'center', justifyContent: 'center' },
  btnGoldLabel: { color: Colors.navy, fontSize: 15, fontWeight: '800', letterSpacing: 0.2 },

  btnNavy:      { backgroundColor: Colors.navy, paddingVertical: 15, alignItems: 'center' },
  btnNavyLabel: { color: Colors.white, fontSize: 15, fontWeight: '700' },

  btnOutline:      { borderWidth: 2, borderColor: Colors.border, paddingVertical: 13, alignItems: 'center' },
  btnOutlineLabel: { color: Colors.navy, fontSize: 14, fontWeight: '700' },

  btnGhost: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.25)',
    paddingVertical: 13, alignItems: 'center',
  },
  btnGhostLabel: { color: Colors.white, fontSize: 14, fontWeight: '700' },

  discountBadge: { borderRadius: Radius.pill, paddingVertical: 4, paddingHorizontal: 9, alignSelf: 'center' },
  discountText:  { color: Colors.navy, fontSize: 9.5, fontWeight: '800', letterSpacing: 0.2 },

  badge:     { borderRadius: Radius.pill, paddingVertical: 3, paddingHorizontal: 10, alignSelf: 'flex-start' },
  badgeText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.3 },

  avatar: {
    alignItems: 'center', justifyContent: 'center',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)',
  },
  avatarText: { color: Colors.navy, fontWeight: '800' },

  sectionTitle: {
    fontSize: 11, fontWeight: '800', color: Colors.textMuted,
    letterSpacing: 0.8, textTransform: 'uppercase',
    marginTop: 4, marginBottom: 10, paddingHorizontal: 16,
  },

  statTile: {
    width: '48%', backgroundColor: Colors.card, borderRadius: Radius.md,
    padding: 14, marginBottom: 12, ...Shadow.card,
  },
  statIcon:  { fontSize: 20, marginBottom: 6 },
  statValue: { fontSize: 24, fontWeight: '800', color: Colors.navy },
  statLabel: { fontSize: 10, fontWeight: '600', color: Colors.textMuted, marginTop: 3, lineHeight: 14 },

  progressTrack: { height: 8, backgroundColor: Colors.border, borderRadius: 4, overflow: 'hidden' },
  progressFill:  { height: 8, borderRadius: 4 },

  starsRow:     { flexDirection: 'row', alignItems: 'center', gap: 6 },
  starsGlyphs:  { color: Colors.gold, fontSize: 13, letterSpacing: 1 },
  starsValue:   { color: Colors.white, fontSize: 13, fontWeight: '800' },
  starsReviews: { color: 'rgba(255,255,255,0.6)', fontSize: 12 },

  infoRow: {
    flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center',
    paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  // `flexShrink` on the label and `flex` on the value: without them a long
  // value (a full street address, a brokerage name) overflows the card and
  // pushes the label off the left edge instead of wrapping.
  infoLabel: {
    fontSize: 13, color: Colors.textMuted, fontWeight: '500',
    flexShrink: 0, marginRight: 12,
  },
  infoValue: {
    fontSize: 13, color: Colors.navy, fontWeight: '700',
    flex: 1, textAlign: 'right',
  },
});
