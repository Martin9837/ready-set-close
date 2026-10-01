import React, { useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients, Radius, Shadow } from '../../theme/colors';
import { Gradient, Card } from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import AsyncState from '../../components/rsc/AsyncState';
import { useDeals } from '../../hooks/useRscData';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function DealsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data: deals, loading, error, reload } = useDeals();
  const [claimed, setClaimed] = useState<Set<string>>(new Set());

  const toggleClaim = (id: string) =>
    setClaimed((prev) => {
      const next = new Set(prev);
      next.add(id);
      return next;
    });

  const remaining = deals
    .filter((d) => !claimed.has(d.id))
    .reduce((sum, d) => sum + d.amount, 0);

  return (
    <View style={styles.root}>
      <ScreenHeader title="Your Deals 🏷️" subtitle="Exclusive discounts for RSC buyers" />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Savings summary */}
        <Gradient colors={Gradients.gold} style={styles.summary} direction="horizontal">
          <View style={styles.summaryInner}>
            <Text style={styles.summaryLabel}>Your Active Savings</Text>
            <Text style={styles.summaryAmount}>${remaining}</Text>
            <Text style={styles.summarySub}>
              Available across {deals.length - claimed.size} services
              {claimed.size > 0 && ` · ${claimed.size} claimed`}
            </Text>
          </View>
        </Gradient>

        <AsyncState
          loading={loading}
          error={error}
          empty={deals.length === 0}
          emptyIcon="🏷️"
          emptyText="Your closing-gift discounts will appear here once your realtor sets them up."
          onRetry={reload}
        >
          {deals.map((deal) => {
            const isClaimed = claimed.has(deal.id);
            return (
              <Card key={deal.id} style={isClaimed ? styles.dealClaimed : undefined}>
                <View style={styles.dealRow}>
                  <View style={styles.dealIcon}>
                    <Text style={{ fontSize: 22 }}>{deal.icon}</Text>
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.dealService}>{deal.service}</Text>
                    <Text style={styles.dealVendor}>{deal.vendor}</Text>
                  </View>
                  <View style={styles.dealAmountBox}>
                    <Text style={styles.dealAmount}>${deal.amount}</Text>
                    <Text style={styles.dealOff}>off</Text>
                  </View>
                </View>

                <View style={styles.dealFooter}>
                  <Text style={styles.dealExpiry}>⏱ {deal.daysLeft}d left</Text>
                  <TouchableOpacity
                    style={[styles.claimBtn, isClaimed && styles.claimBtnDone]}
                    activeOpacity={0.8}
                    disabled={isClaimed}
                    onPress={() => toggleClaim(deal.id)}
                  >
                    <Text style={[styles.claimText, isClaimed && styles.claimTextDone]}>
                      {isClaimed ? 'Claimed ✓' : 'Claim Deal'}
                    </Text>
                  </TouchableOpacity>
                </View>
              </Card>
            );
          })}

          <Text style={styles.footnote}>
            Discounts apply at time of service. Present your RSC profile to the vendor.
          </Text>
        </AsyncState>

        {/*
          Outside the AsyncState on purpose. The deals list can be empty, slow
          or failed, and none of that has any bearing on whether someone needs
          boxes — burying this behind the empty state would hide it from exactly
          the buyer whose realtor has not set any discounts up yet.
        */}
        <TouchableOpacity
          style={styles.suppliesCard}
          activeOpacity={0.8}
          onPress={() => navigation.navigate('MovingSupplies')}
          accessibilityRole="button"
          accessibilityLabel="Moving supplies. Order boxes, tape and packing materials."
        >
          <Text style={styles.suppliesIcon}>📦</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.suppliesTitle}>Moving Supplies</Text>
            <Text style={styles.suppliesSub}>
              Boxes, tape, furniture pads — the things people forget
            </Text>
          </View>
          <Text style={styles.suppliesChevron}>›</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  summary:       { borderRadius: Radius.md, marginBottom: 16, ...Shadow.gold },
  summaryInner:  { padding: 20, width: '100%', alignItems: 'center' },
  summaryLabel:  { fontSize: 12, fontWeight: '700', color: 'rgba(26,39,68,0.7)', letterSpacing: 0.3 },
  summaryAmount: { fontSize: 40, fontWeight: '800', color: Colors.navy, marginVertical: 2 },
  summarySub:    { fontSize: 12, color: 'rgba(26,39,68,0.7)' },

  dealClaimed: { opacity: 0.6 },

  suppliesCard: {
    flexDirection: 'row', alignItems: 'center',
    backgroundColor: Colors.card, borderRadius: Radius.md,
    padding: 16, marginTop: 8, ...Shadow.card,
  },
  suppliesIcon:    { fontSize: 24, marginRight: 14 },
  suppliesTitle:   { fontSize: 15, fontWeight: '800', color: Colors.navy },
  suppliesSub:     { fontSize: 12.5, color: Colors.textMuted, marginTop: 3, lineHeight: 17 },
  suppliesChevron: { fontSize: 22, color: Colors.textMuted, marginLeft: 8 },

  dealRow:  { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dealIcon: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: Colors.background,
    alignItems: 'center', justifyContent: 'center',
  },
  dealService: { fontSize: 13.5, fontWeight: '800', color: Colors.navy },
  dealVendor:  { fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },

  dealAmountBox: { alignItems: 'center' },
  dealAmount:    { fontSize: 20, fontWeight: '800', color: Colors.gold },
  dealOff:       { fontSize: 10, color: Colors.textMuted, fontWeight: '700' },

  dealFooter: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    marginTop: 14, paddingTop: 12,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  dealExpiry: { fontSize: 11.5, color: Colors.textMuted, fontWeight: '600' },

  claimBtn: {
    backgroundColor: Colors.navy,
    borderRadius: Radius.sm,
    paddingVertical: 8, paddingHorizontal: 16,
  },
  claimBtnDone:  { backgroundColor: Colors.successLight },
  claimText:     { color: Colors.white, fontSize: 12, fontWeight: '800' },
  claimTextDone: { color: Colors.success },

  footnote: {
    fontSize: 11, color: Colors.textMuted, textAlign: 'center',
    marginTop: 6, lineHeight: 16,
  },
});
