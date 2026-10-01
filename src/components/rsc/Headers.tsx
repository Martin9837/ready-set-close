import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors, Radius } from '../../theme/colors';
import { Avatar } from './index';
import { formatShort } from '../../data/rscData';
import { parseAppDate } from '../../data/dates';
import { useRealtor } from '../../hooks/useRscData';
import { useAuth } from '../../context/AuthContext';

/**
 * The realtor attribution bar. Present on every buyer tab so the realtor's
 * branding travels with the buyer through the whole experience.
 *
 * Renders nothing until the realtor resolves — a half-populated attribution bar
 * reads worse than none, and this is the realtor's branding.
 */
export function RealtorHeader() {
  const insets = useSafeAreaInsets();
  const { data: realtor } = useRealtor();
  const { appUser } = useAuth();

  if (!realtor?.name) return <View style={[styles.realtorBar, { paddingTop: insets.top + 12 }]} />;

  // `profile.closingDate` is whatever the buyer typed at profile setup, so it
  // can be a free-text date as well as a Firestore value, and Hermes cannot
  // parse most free-text forms — feeding it to `new Date()` rendered a literal
  // "Invalid Date" beside "CLOSING".
  const closingDate  = parseAppDate(appUser?.profile?.closingDate);
  const closingLabel = closingDate ? formatShort(closingDate) : null;

  return (
    <View style={[styles.realtorBar, { paddingTop: insets.top + 12 }]}>
      <Avatar initials={realtor.initials} size={46} />
      <View style={styles.realtorInfo}>
        <Text style={styles.realtorName}>{realtor.name}</Text>
        {!!realtor.brokerage && <Text style={styles.realtorBrokerage}>{realtor.brokerage}</Text>}
        {!!realtor.phone && <Text style={styles.realtorPhone}>📞 {realtor.phone}</Text>}
      </View>
      {!!closingLabel && (
        <View style={styles.closingBox}>
          <Text style={styles.closingLabel}>Closing</Text>
          <Text style={styles.closingDate}>{closingLabel}</Text>
        </View>
      )}
    </View>
  );
}

/**
 * Navy title header, optionally with a back affordance.
 */
export function ScreenHeader({
  title, subtitle, onBack, children,
}: {
  title:     string;
  subtitle?: string;
  onBack?:   () => void;
  children?: React.ReactNode;
}) {
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
      {onBack && (
        <TouchableOpacity onPress={onBack} style={styles.backBtn} activeOpacity={0.6} hitSlop={8}>
          <Text style={styles.backText}>‹  Back</Text>
        </TouchableOpacity>
      )}
      <Text style={styles.headerTitle}>{title}</Text>
      {subtitle && <Text style={styles.headerSubtitle}>{subtitle}</Text>}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  realtorBar: {
    backgroundColor: Colors.navy,
    paddingHorizontal: 20,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  realtorInfo:      { flex: 1 },
  realtorName:      { color: Colors.white, fontSize: 14, fontWeight: '800' },
  realtorBrokerage: { color: 'rgba(255,255,255,0.65)', fontSize: 11, marginTop: 1 },
  realtorPhone:     { color: Colors.gold, fontSize: 12, fontWeight: '700', marginTop: 3 },

  closingBox:   { alignItems: 'flex-end' },
  closingLabel: { color: 'rgba(255,255,255,0.55)', fontSize: 9, fontWeight: '700', letterSpacing: 0.5, textTransform: 'uppercase' },
  closingDate:  { color: Colors.white, fontSize: 12, fontWeight: '800', marginTop: 2 },

  header: {
    backgroundColor: Colors.navy,
    paddingHorizontal: 20,
    paddingBottom: 16,
  },
  backBtn:  { alignSelf: 'flex-start', marginBottom: 6, paddingVertical: 2 },
  backText: { color: 'rgba(255,255,255,0.8)', fontSize: 15, fontWeight: '600' },

  headerTitle:    { color: Colors.white, fontSize: 21, fontWeight: '800' },
  headerSubtitle: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 3 },
});
