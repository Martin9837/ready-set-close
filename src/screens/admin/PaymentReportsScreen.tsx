import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { subscribeAllLeads, Lead } from '../../services/leads';
import { Colors } from '../../theme/colors';
import { Card, SectionHeader } from '../../components/ui/Card';

interface MonthData {
  label: string;
  key: string;
  total: number;
  inspectorPay: number;
  platformPay: number;
  leads: number;
}

function getMonthKey(ts: any): string {
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthLabel(key: string): string {
  const [y, m] = key.split('-');
  return new Date(parseInt(y), parseInt(m) - 1, 1).toLocaleDateString('en-US', {
    month: 'short', year: 'numeric',
  });
}

export default function PaymentReportsScreen() {
  const [leads,   setLeads]   = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribeAllLeads((data) => {
      setLeads(data);
      setLoading(false);
    });
    return unsub;
  }, []);

  const wonLeads = leads.filter((l) => l.status === 'closed_won');
  const totalRevenue       = wonLeads.reduce((acc, l) => acc + (l.leadFee || 0), 0);
  const totalInspectorPay  = wonLeads.reduce((acc, l) => acc + (l.inspectorEarning || 0), 0);
  const totalPlatformRevenue = totalRevenue - totalInspectorPay;

  // Group by month
  const monthMap = new Map<string, MonthData>();
  for (const lead of wonLeads) {
    if (!lead.createdAt) continue;
    const key = getMonthKey(lead.createdAt);
    const existing = monthMap.get(key) || {
      label: getMonthLabel(key),
      key,
      total: 0,
      inspectorPay: 0,
      platformPay: 0,
      leads: 0,
    };
    existing.total        += lead.leadFee || 0;
    existing.inspectorPay += lead.inspectorEarning || 0;
    existing.platformPay  += (lead.leadFee || 0) - (lead.inspectorEarning || 0);
    existing.leads        += 1;
    monthMap.set(key, existing);
  }

  const months = Array.from(monthMap.values())
    .sort((a, b) => b.key.localeCompare(a.key))
    .slice(0, 6);

  const maxRevenue = months.reduce((m, mo) => Math.max(m, mo.total), 1);

  const RECENT_TRANSACTIONS = wonLeads.slice(0, 8);

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.admin} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Payment Reports</Text>
        <Text style={styles.headerSub}>Revenue & payout analytics</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* OVERVIEW CARDS */}
        <View style={styles.overviewRow}>
          {[
            { label: 'Total Revenue',   value: `$${(totalRevenue / 100).toFixed(2)}`,        color: Colors.admin },
            { label: 'Inspector Pays',  value: `$${(totalInspectorPay / 100).toFixed(2)}`,   color: Colors.inspector },
            { label: 'Platform Rev.',   value: `$${(totalPlatformRevenue / 100).toFixed(2)}`,color: Colors.vendor },
          ].map((card) => (
            <Card key={card.label} style={styles.overviewCard}>
              <Text style={[styles.overviewValue, { color: card.color }]}>
                {card.value}
              </Text>
              <Text style={styles.overviewLabel}>{card.label}</Text>
            </Card>
          ))}
        </View>

        {/* BAR CHART */}
        <SectionHeader title="Monthly Revenue" />
        <Card style={styles.chartCard}>
          {months.length === 0 ? (
            <View style={styles.emptyChart}>
              <Text style={styles.emptyChartText}>No revenue data yet</Text>
            </View>
          ) : (
            <View style={styles.chart}>
              {months.map((month) => {
                const pct = (month.total / maxRevenue) * 100;
                return (
                  <View key={month.key} style={styles.barGroup}>
                    <Text style={styles.barAmount}>
                      ${(month.total / 100).toFixed(0)}
                    </Text>
                    <View style={styles.barTrack}>
                      <View style={[styles.barFill, { height: `${pct}%` }]} />
                    </View>
                    <Text style={styles.barLabel}>{month.label}</Text>
                    <Text style={styles.barLeads}>{month.leads}L</Text>
                  </View>
                );
              })}
            </View>
          )}
        </Card>

        {/* SPLIT INFO */}
        <SectionHeader title="Revenue Split" />
        <Card style={styles.splitCard}>
          <Text style={styles.splitTitle}>Current Payout Split</Text>
          <View style={styles.splitBar}>
            <View style={[styles.splitFill, { flex: 80 }]}>
              <Text style={styles.splitFillText}>Inspector 80%</Text>
            </View>
            <View style={[styles.splitFill, styles.splitFillPlatform, { flex: 20 }]}>
              <Text style={styles.splitFillText}>Platform 20%</Text>
            </View>
          </View>
          <View style={styles.splitDetails}>
            <View style={styles.splitDetail}>
              <View style={[styles.splitDot, { backgroundColor: Colors.inspector }]} />
              <Text style={styles.splitDetailText}>Inspector receives 80% per closed lead</Text>
            </View>
            <View style={styles.splitDetail}>
              <View style={[styles.splitDot, { backgroundColor: Colors.admin }]} />
              <Text style={styles.splitDetailText}>Platform retains 20% per closed lead</Text>
            </View>
          </View>
        </Card>

        {/* RECENT TRANSACTIONS */}
        <SectionHeader title="Recent Transactions" />
        <Card style={styles.transCard}>
          {RECENT_TRANSACTIONS.length === 0 ? (
            <Text style={styles.emptyTrans}>No transactions yet</Text>
          ) : (
            RECENT_TRANSACTIONS.map((lead, i) => (
              <View key={lead.id || i}>
                <View style={styles.transRow}>
                  <View style={styles.transLeft}>
                    <Text style={styles.transInspector}>{lead.inspectorName}</Text>
                    <Text style={styles.transClient}>
                      {lead.clientName} · {lead.propertyAddress?.split(',')[0]}
                    </Text>
                  </View>
                  <View style={styles.transRight}>
                    <Text style={styles.transTotal}>
                      ${((lead.leadFee || 0) / 100).toFixed(2)}
                    </Text>
                    <Text style={styles.transInspectorPay}>
                      Insp: ${((lead.inspectorEarning || 0) / 100).toFixed(2)}
                    </Text>
                  </View>
                </View>
                {i < RECENT_TRANSACTIONS.length - 1 && (
                  <View style={styles.divider} />
                )}
              </View>
            ))
          )}
        </Card>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  header: {
    backgroundColor: Colors.admin,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerTitle: { color: Colors.white, fontSize: 20, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },

  content: { padding: 16, paddingBottom: 40 },

  overviewRow: { flexDirection: 'row', gap: 8, marginBottom: 20 },
  overviewCard: { flex: 1, padding: 12, alignItems: 'center' },
  overviewValue: { fontSize: 16, fontWeight: '800', marginBottom: 4 },
  overviewLabel: { fontSize: 10, color: Colors.sublabel, textAlign: 'center' },

  chartCard: { padding: 16, marginBottom: 20 },
  emptyChart: { alignItems: 'center', paddingVertical: 32 },
  emptyChartText: { color: Colors.sublabel, fontSize: 14 },
  chart: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    height: 140,
    gap: 8,
    justifyContent: 'space-around',
  },
  barGroup: { flex: 1, alignItems: 'center', height: '100%', justifyContent: 'flex-end' },
  barAmount: { fontSize: 9, color: Colors.sublabel, marginBottom: 4, textAlign: 'center' },
  barTrack: {
    width: '80%',
    height: 100,
    backgroundColor: Colors.separator,
    borderRadius: 4,
    overflow: 'hidden',
    justifyContent: 'flex-end',
  },
  barFill: {
    width: '100%',
    backgroundColor: Colors.admin,
    borderRadius: 4,
    minHeight: 4,
  },
  barLabel: { fontSize: 9, color: Colors.sublabel, marginTop: 4, textAlign: 'center' },
  barLeads: { fontSize: 9, color: Colors.tertiary, textAlign: 'center' },

  splitCard: { padding: 16, marginBottom: 20 },
  splitTitle: { fontSize: 14, fontWeight: '700', color: Colors.label, marginBottom: 12 },
  splitBar: {
    flexDirection: 'row',
    height: 36,
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 12,
  },
  splitFill: {
    backgroundColor: Colors.inspector,
    justifyContent: 'center',
    alignItems: 'center',
  },
  splitFillPlatform: { backgroundColor: Colors.admin },
  splitFillText: { color: Colors.white, fontSize: 11, fontWeight: '700' },
  splitDetails: { gap: 6 },
  splitDetail: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  splitDot: { width: 10, height: 10, borderRadius: 5 },
  splitDetailText: { fontSize: 13, color: Colors.sublabel },

  transCard: { padding: 16 },
  emptyTrans: { color: Colors.sublabel, fontSize: 14, textAlign: 'center', paddingVertical: 20 },
  transRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 10,
  },
  transLeft: { flex: 1 },
  transInspector: { fontSize: 14, fontWeight: '600', color: Colors.label },
  transClient: { fontSize: 12, color: Colors.sublabel, marginTop: 2 },
  transRight: { alignItems: 'flex-end' },
  transTotal: { fontSize: 15, fontWeight: '800', color: Colors.admin },
  transInspectorPay: { fontSize: 11, color: Colors.inspector, marginTop: 2 },
  divider: { height: 1, backgroundColor: Colors.separator },
});
