import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients, Radius, Shadow } from '../../../theme/colors';
import { Gradient, Card } from '../../../components/rsc';
import { ScreenHeader } from '../../../components/rsc/Headers';
import AsyncState from '../../../components/rsc/AsyncState';
import { useRevenue } from '../../../hooks/useAdminData';
import type { RevenueLine } from '../../../data/types';

type Props = { navigation: NativeStackNavigationProp<any> };

/**
 * Every figure here comes from a live aggregate read, so a field can arrive
 * missing even though the type says `number`. An em dash tells the operator we
 * don't know; a zero would tell them something false about their own books.
 */
const count = (n: number): string => (Number.isFinite(n) ? n.toLocaleString() : '—');

/** Hook money is already whole dollars — format only, never divide. */
const money = (n: number): string => (Number.isFinite(n) ? `$${n.toLocaleString()}` : '—');

/** Same, for the recurring column, where the /mo suffix is part of the claim. */
const perMonth = (n: number): string => (Number.isFinite(n) ? `$${n.toLocaleString()}/mo` : '—');

/**
 * Totals a column only when every line in it is a real number. One missing
 * amount makes the sum unknowable, and a short total presented as the whole
 * would understate what the platform actually bills.
 */
const totalOf = (lines: RevenueLine[], pick: (line: RevenueLine) => number): number =>
  lines.every((line) => Number.isFinite(pick(line)))
    ? lines.reduce((sum, line) => sum + pick(line), 0)
    : NaN;

export default function AdminRevenueScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data, loading, error, reload } = useRevenue();

  if (loading || error || !data) {
    return (
      <View style={styles.root}>
        <ScreenHeader
          title="Revenue 💰"
          subtitle="Subscriptions and lead fees"
          onBack={() => navigation.goBack()}
        />
        <AsyncState
          loading={loading}
          error={error}
          empty={!data}
          emptyIcon="💰"
          emptyText="We couldn't load revenue figures."
          onRetry={reload}
        >
          {null}
        </AsyncState>
      </View>
    );
  }

  const subsTotal    = totalOf(data.subscriptions, (line) => line.amount);
  const subsAccounts = totalOf(data.subscriptions, (line) => line.count);

  // The fee bars rank vendors against the biggest earner of the month, so with
  // nothing to scale against every bar stays empty rather than filling.
  const topFee = data.topVendors.reduce(
    (max, line) => (Number.isFinite(line.amount) && line.amount > max ? line.amount : max),
    0,
  );

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Revenue 💰"
        subtitle="Subscriptions and lead fees"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Headline number */}
        <Gradient colors={Gradients.gold} style={styles.hero} direction="diagonal">
          <View style={styles.heroInner}>
            <Text style={styles.heroLabel}>Monthly Recurring Revenue</Text>
            <Text style={styles.heroValue}>{money(data.mrr)}</Text>
            <Text style={styles.heroSub}>
              + {money(data.feesThisMonth)} in lead fees this month
            </Text>
          </View>
        </Gradient>

        {/*
          Three columns per row, so these are hand-rolled rather than InfoRow —
          the padding, hairline and type weights below match it on purpose.
        */}
        <Card>
          <Text style={styles.cardTitle}>Subscription Revenue</Text>

          {data.subscriptions.length === 0 ? (
            <Text style={styles.emptyNote}>No active subscriptions yet.</Text>
          ) : (
            <>
              {data.subscriptions.map((line, i) => (
                <View
                  key={line.label}
                  style={[
                    styles.line,
                    i === data.subscriptions.length - 1 && { borderBottomWidth: 0 },
                  ]}
                >
                  <View style={{ flex: 1 }}>
                    <Text style={styles.lineLabel}>{line.label}</Text>
                    <Text style={styles.lineMeta}>{count(line.count)} accounts</Text>
                  </View>
                  <Text style={styles.lineAmount}>{perMonth(line.amount)}</Text>
                </View>
              ))}

              <View style={styles.totalRow}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.totalLabel}>Total Recurring</Text>
                  <Text style={styles.lineMeta}>{count(subsAccounts)} accounts</Text>
                </View>
                <Text style={styles.totalAmount}>{perMonth(subsTotal)}</Text>
              </View>
            </>
          )}
        </Card>

        <Card>
          <Text style={styles.cardTitle}>Lead Conversion Fees — This Month</Text>

          {data.topVendors.length === 0 ? (
            <Text style={styles.emptyNote}>No conversions yet this month.</Text>
          ) : data.topVendors.map((line, i) => {
            const pct = topFee > 0 && Number.isFinite(line.amount)
              ? Math.round(Math.max(0, Math.min(100, (line.amount / topFee) * 100)))
              : 0;

            return (
              <View
                key={line.label}
                style={[
                  styles.line,
                  i === data.topVendors.length - 1 && { borderBottomWidth: 0 },
                ]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={styles.lineLabel}>{line.label}</Text>
                  <Text style={styles.lineMeta}>{count(line.count)} converted</Text>
                  <View style={[styles.bar, { width: `${pct}%` }]} />
                </View>
                <Text style={styles.lineAmount}>{money(line.amount)}</Text>
              </View>
            );
          })}
        </Card>

        <Text style={styles.note}>
          Recurring revenue counts approved, unsuspended accounts only. Lead fees are
          billed at $30 per converted lead.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  hero:      { borderRadius: Radius.md, marginBottom: 12, ...Shadow.gold },
  heroInner: { padding: 20, width: '100%' },
  heroLabel: {
    fontSize: 11, fontWeight: '800', color: 'rgba(26,39,68,0.65)',
    letterSpacing: 0.8, textTransform: 'uppercase',
  },
  heroValue: { fontSize: 34, fontWeight: '800', color: Colors.navy, marginTop: 6 },
  heroSub:   { fontSize: 12.5, fontWeight: '700', color: 'rgba(26,39,68,0.7)', marginTop: 4 },

  cardTitle: { fontSize: 15, fontWeight: '800', color: Colors.navy, marginBottom: 4 },
  emptyNote: { fontSize: 12.5, color: Colors.textMuted, lineHeight: 18, marginTop: 6 },

  line: {
    flexDirection: 'row', alignItems: 'flex-start', gap: 12,
    paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  lineLabel:  { fontSize: 13, fontWeight: '700', color: Colors.navy },
  lineMeta:   { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  lineAmount: { fontSize: 13.5, fontWeight: '800', color: Colors.navy, textAlign: 'right' },

  // Proportional ranking bar — width is set inline as a share of the top fee.
  bar: { height: 4, borderRadius: 2, backgroundColor: Colors.gold, marginTop: 6 },

  totalRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    marginTop: 4, paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border,
  },
  totalLabel: {
    fontSize: 11, fontWeight: '800', color: Colors.textMuted,
    letterSpacing: 0.8, textTransform: 'uppercase',
  },
  totalAmount: { fontSize: 16, fontWeight: '800', color: Colors.navy },

  note: { fontSize: 11.5, color: Colors.textMuted, lineHeight: 17, marginTop: 4 },
});
