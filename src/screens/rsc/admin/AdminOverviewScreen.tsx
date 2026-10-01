import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients, Radius, Shadow } from '../../../theme/colors';
import { Gradient, Card, StatTile, SectionTitle } from '../../../components/rsc';
import { ScreenHeader } from '../../../components/rsc/Headers';
import AsyncState from '../../../components/rsc/AsyncState';
import { usePlatformStats } from '../../../hooks/useAdminData';

type Props = { navigation: NativeStackNavigationProp<any> };

/**
 * Stats come from a live aggregate read, so a field can arrive missing even
 * though the type says `number`. An em dash tells the operator we don't know;
 * a zero would tell them something false about their own platform.
 */
const count = (n: number): string => (Number.isFinite(n) ? n.toLocaleString() : '—');

/** Hook money is already whole dollars — format only, never divide. */
const money = (n: number): string => (Number.isFinite(n) ? `$${n.toLocaleString()}` : '—');

export default function AdminOverviewScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data, loading, error, reload } = usePlatformStats();

  if (loading || error || !data) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Admin Console 🛡️" subtitle="Ready Set Close · Platform overview" />
        <AsyncState
          loading={loading}
          error={error}
          empty={!data}
          emptyIcon="🛡️"
          emptyText="We couldn't load platform stats."
          onRetry={reload}
        >
          {null}
        </AsyncState>
      </View>
    );
  }

  const tiles = [
    { icon: '👤', label: 'Buyers',         value: count(data.buyers) },
    { icon: '🏡', label: 'Realtors',       value: count(data.realtors) },
    { icon: '🔧', label: 'Vendors',        value: count(data.vendors) },
    { icon: '📊', label: 'Active Leads',   value: count(data.activeLeads) },
    { icon: '⏳', label: 'Pending Review', value: count(data.pendingCount) },
  ];

  // A queue we couldn't read is not an empty queue, so an unknown count shows
  // no row at all rather than borrowing the all-clear below.
  const pending = Number.isFinite(data.pendingCount) ? data.pendingCount : null;
  const fraud   = Number.isFinite(data.openFraud)    ? data.openFraud    : null;
  const allClear = pending === 0 && fraud === 0;

  return (
    <View style={styles.root}>
      <ScreenHeader title="Admin Console 🛡️" subtitle="Ready Set Close · Platform overview" />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Revenue hero */}
        <Gradient colors={Gradients.gold} style={styles.hero} direction="diagonal">
          <View style={styles.heroInner}>
            <Text style={styles.heroLabel}>Monthly Recurring Revenue</Text>
            <Text style={styles.heroValue}>{money(data.mrr)}</Text>
            <Text style={styles.heroSub}>
              + {money(data.feesThisMonth)} in lead fees this month
            </Text>
          </View>
        </Gradient>

        <SectionTitle style={styles.section}>Platform</SectionTitle>

        <View style={styles.statGrid}>
          {tiles.map((t) => (
            <StatTile key={t.label} icon={t.icon} value={t.value} label={t.label} />
          ))}
        </View>

        <SectionTitle style={styles.section}>Needs Attention</SectionTitle>

        {pending !== null && pending > 0 && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => navigation.navigate('AdminApprovals')}
          >
            <Card style={[styles.attnCard, { borderLeftColor: Colors.warning }]}>
              <View style={styles.attnRow}>
                <Text style={styles.attnEmoji}>⏳</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.attnTitle}>
                    {pending} application{pending === 1 ? '' : 's'} awaiting review
                  </Text>
                  <Text style={styles.attnSub}>Approve or reject to unblock these accounts</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </View>
            </Card>
          </TouchableOpacity>
        )}

        {fraud !== null && fraud > 0 && (
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => navigation.navigate('AdminFraud')}
          >
            <Card style={[styles.attnCard, { borderLeftColor: Colors.error }]}>
              <View style={styles.attnRow}>
                <Text style={styles.attnEmoji}>🚩</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.attnTitle}>
                    {fraud} open fraud flag{fraud === 1 ? '' : 's'}
                  </Text>
                  <Text style={styles.attnSub}>Review before the next payout run</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </View>
            </Card>
          </TouchableOpacity>
        )}

        {allClear && (
          <Card>
            <Text style={styles.calmTitle}>✅ All clear</Text>
            <Text style={styles.calmSub}>Nothing needs your attention right now.</Text>
          </Card>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  hero:      { borderRadius: Radius.md, marginBottom: 4, ...Shadow.gold },
  heroInner: { padding: 20, width: '100%' },
  heroLabel: {
    fontSize: 11, fontWeight: '800', color: 'rgba(26,39,68,0.65)',
    letterSpacing: 0.8, textTransform: 'uppercase',
  },
  heroValue: { fontSize: 34, fontWeight: '800', color: Colors.navy, marginTop: 6 },
  heroSub:   { fontSize: 12.5, fontWeight: '700', color: 'rgba(26,39,68,0.7)', marginTop: 4 },

  section:  { paddingHorizontal: 0 },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },

  attnCard:  { borderLeftWidth: 4 },
  attnRow:   { flexDirection: 'row', alignItems: 'center', gap: 14 },
  attnEmoji: { fontSize: 22 },
  attnTitle: { fontSize: 14, fontWeight: '800', color: Colors.navy },
  attnSub:   { fontSize: 11.5, color: Colors.textMuted, marginTop: 2, lineHeight: 16 },
  chevron:   { fontSize: 22, color: Colors.border },

  calmTitle: { fontSize: 14, fontWeight: '800', color: Colors.navy },
  calmSub:   { fontSize: 12.5, color: Colors.textMuted, marginTop: 3, lineHeight: 18 },
});
