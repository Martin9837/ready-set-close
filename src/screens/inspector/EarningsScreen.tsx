import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { subscribeInspectorLeads, Lead } from '../../services/leads';
import { Colors } from '../../theme/colors';
import { Card, SectionHeader } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

interface MonthSummary {
  label: string;
  key: string;
  leads: number;
  earned: number;
}

function getMonthKey(ts: any): string {
  const d = ts?.toDate ? ts.toDate() : new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function getMonthLabel(key: string): string {
  const [year, month] = key.split('-');
  const d = new Date(parseInt(year), parseInt(month) - 1, 1);
  return d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
}

export default function EarningsScreen({ navigation }: Props) {
  const { appUser } = useAuth();
  const [leads, setLeads]   = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!appUser?.inspectorId) return;
    const unsub = subscribeInspectorLeads(appUser.inspectorId, (data) => {
      setLeads(data);
      setLoading(false);
    });
    return unsub;
  }, [appUser?.inspectorId]);

  const wonLeads = leads.filter((l) => l.status === 'closed_won');
  const totalEarned = wonLeads.reduce((acc, l) => acc + (l.inspectorEarning || 0), 0);
  const pendingLeads = leads.filter(
    (l) => l.status !== 'closed_won' && l.status !== 'cancelled' && l.status !== 'closed_lost'
  );
  const pendingAmount = pendingLeads.reduce((acc, l) => acc + (l.inspectorEarning || 0), 0);

  // Group by month
  const monthMap = new Map<string, MonthSummary>();
  for (const lead of wonLeads) {
    if (!lead.createdAt) continue;
    const key = getMonthKey(lead.createdAt);
    const existing = monthMap.get(key) || {
      label: getMonthLabel(key),
      key,
      leads: 0,
      earned: 0,
    };
    existing.leads  += 1;
    existing.earned += lead.inspectorEarning || 0;
    monthMap.set(key, existing);
  }
  const months = Array.from(monthMap.values()).sort((a, b) =>
    b.key.localeCompare(a.key)
  );

  const maxEarned = months.reduce((m, mo) => Math.max(m, mo.earned), 1);

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.loadingCenter}>
          <ActivityIndicator size="large" color={Colors.inspector} />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      {/* RED HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Earnings</Text>
        <Text style={styles.headerTotal}>
          ${(totalEarned / 100).toLocaleString('en-US', { minimumFractionDigits: 2 })}
        </Text>
        <Text style={styles.headerSub}>Total earned to date</Text>

        <View style={styles.headerStats}>
          <View style={styles.headerStat}>
            <Text style={styles.headerStatValue}>{wonLeads.length}</Text>
            <Text style={styles.headerStatLabel}>Closed Leads</Text>
          </View>
          <View style={styles.headerStatDivider} />
          <View style={styles.headerStat}>
            <Text style={styles.headerStatValue}>
              ${(pendingAmount / 100).toFixed(2)}
            </Text>
            <Text style={styles.headerStatLabel}>Pending</Text>
          </View>
          <View style={styles.headerStatDivider} />
          <View style={styles.headerStat}>
            <Text style={styles.headerStatValue}>
              ${wonLeads.length > 0 ? (totalEarned / wonLeads.length / 100).toFixed(2) : '0.00'}
            </Text>
            <Text style={styles.headerStatLabel}>Avg / Lead</Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* MONTHLY BREAKDOWN */}
        <SectionHeader title="Monthly Breakdown" />
        {months.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyIcon}>💰</Text>
            <Text style={styles.emptyText}>No earnings yet</Text>
            <Text style={styles.emptySubtext}>
              Earnings appear when leads are marked as Closed Won
            </Text>
          </View>
        ) : (
          months.map((month) => (
            <Card key={month.key} style={styles.monthCard}>
              <View style={styles.monthHeader}>
                <Text style={styles.monthLabel}>{month.label}</Text>
                <Text style={styles.monthEarned}>
                  ${(month.earned / 100).toFixed(2)}
                </Text>
              </View>
              {/* Bar */}
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    { width: `${(month.earned / maxEarned) * 100}%` },
                  ]}
                />
              </View>
              <Text style={styles.monthLeads}>
                {month.leads} closed lead{month.leads !== 1 ? 's' : ''}
              </Text>
            </Card>
          ))
        )}

        {/* PAYOUT INFO */}
        <SectionHeader title="Payout Information" />
        <Card style={styles.payoutCard}>
          <View style={styles.payoutRow}>
            <Text style={styles.payoutLabel}>Payout Schedule</Text>
            <Text style={styles.payoutValue}>Monthly (1st)</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.payoutRow}>
            <Text style={styles.payoutLabel}>Method</Text>
            <Text style={styles.payoutValue}>ACH / Direct Deposit</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.payoutRow}>
            <Text style={styles.payoutLabel}>Your Share</Text>
            <Text style={[styles.payoutValue, { color: Colors.success }]}>80%</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.payoutRow}>
            <Text style={styles.payoutLabel}>Platform Fee</Text>
            <Text style={styles.payoutValue}>20%</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.payoutRow}>
            <Text style={styles.payoutLabel}>Next Payout</Text>
            <Text style={styles.payoutValue}>
              {new Date(new Date().getFullYear(), new Date().getMonth() + 1, 1)
                .toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })}
            </Text>
          </View>
        </Card>

        <View style={styles.payoutNote}>
          <Text style={styles.payoutNoteText}>
            💳  To set up or change your payment method, contact support at
            support@homehub.app
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  loadingCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },

  header: {
    backgroundColor: Colors.inspector,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 24,
    alignItems: 'center',
  },
  headerTitle: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 14,
    fontWeight: '600',
    marginBottom: 8,
  },
  headerTotal: {
    color: Colors.white,
    fontSize: 42,
    fontWeight: '800',
    letterSpacing: -1,
  },
  headerSub: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 13,
    marginBottom: 20,
    marginTop: 4,
  },
  headerStats: {
    flexDirection: 'row',
    backgroundColor: 'rgba(0,0,0,0.15)',
    borderRadius: 12,
    padding: 14,
    width: '100%',
  },
  headerStat: { flex: 1, alignItems: 'center' },
  headerStatValue: { color: Colors.white, fontSize: 18, fontWeight: '700' },
  headerStatLabel: {
    color: 'rgba(255,255,255,0.7)',
    fontSize: 11,
    marginTop: 2,
    textAlign: 'center',
  },
  headerStatDivider: {
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.2)',
    marginHorizontal: 8,
  },

  content: { padding: 20, paddingBottom: 40 },

  emptyState: { alignItems: 'center', paddingVertical: 40 },
  emptyIcon: { fontSize: 40, marginBottom: 12 },
  emptyText: { fontSize: 18, fontWeight: '600', color: Colors.label, marginBottom: 6 },
  emptySubtext: { fontSize: 14, color: Colors.sublabel, textAlign: 'center' },

  monthCard: { marginBottom: 12, padding: 16 },
  monthHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  monthLabel: { fontSize: 15, fontWeight: '600', color: Colors.label },
  monthEarned: { fontSize: 17, fontWeight: '800', color: Colors.inspector },
  barTrack: {
    height: 8,
    backgroundColor: Colors.separator,
    borderRadius: 4,
    overflow: 'hidden',
    marginBottom: 6,
  },
  barFill: {
    height: '100%',
    backgroundColor: Colors.inspector,
    borderRadius: 4,
  },
  monthLeads: { color: Colors.sublabel, fontSize: 12 },

  payoutCard: { marginBottom: 16, padding: 16 },
  payoutRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  payoutLabel: { color: Colors.sublabel, fontSize: 14 },
  payoutValue: { color: Colors.label, fontSize: 14, fontWeight: '600' },
  divider: { height: 1, backgroundColor: Colors.separator, marginVertical: 10 },

  payoutNote: {
    backgroundColor: Colors.clientLight,
    borderRadius: 10,
    padding: 12,
  },
  payoutNoteText: { color: Colors.client, fontSize: 13 },
});
