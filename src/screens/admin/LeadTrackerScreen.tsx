import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { subscribeAllLeads, Lead } from '../../services/leads';
import { Colors } from '../../theme/colors';
import { Badge } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

type FilterKey = 'all' | 'new' | 'contacted' | 'closed';

const FILTERS: { key: FilterKey; label: string }[] = [
  { key: 'all',       label: 'All' },
  { key: 'new',       label: 'New' },
  { key: 'contacted', label: 'Contacted' },
  { key: 'closed',    label: 'Closed' },
];

const STATUS_COLORS: Record<string, string> = {
  pending_client:   Colors.warning,
  client_verified:  Colors.client,
  vendor_selected:  Colors.vendor,
  vendor_contacted: Colors.vendor,
  attempted:        Colors.admin,
  closed_won:       Colors.success,
  closed_lost:      Colors.sublabel,
  cancelled:        Colors.error,
};

const STATUS_LABELS: Record<string, string> = {
  pending_client:   'Pending',
  client_verified:  'Verified',
  vendor_selected:  'New Lead',
  vendor_contacted: 'Contacted',
  attempted:        'Attempted',
  closed_won:       'Won',
  closed_lost:      'Lost',
  cancelled:        'Cancelled',
};

function matchesFilter(lead: Lead, filter: FilterKey): boolean {
  if (filter === 'all') return true;
  if (filter === 'new') return ['pending_client', 'client_verified', 'vendor_selected'].includes(lead.status);
  if (filter === 'contacted') return ['vendor_contacted', 'attempted'].includes(lead.status);
  if (filter === 'closed') return ['closed_won', 'closed_lost', 'cancelled'].includes(lead.status);
  return true;
}

function formatDate(ts: any): string {
  if (!ts) return '—';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function LeadTrackerScreen({ navigation }: Props) {
  const [leads,   setLeads]   = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter,  setFilter]  = useState<FilterKey>('all');

  useEffect(() => {
    const unsub = subscribeAllLeads((data) => {
      setLeads(data);
      setLoading(false);
    });
    return unsub;
  }, []);

  const filtered = leads.filter((l) => matchesFilter(l, filter));

  // Summary stats
  const newCount       = leads.filter((l) => matchesFilter(l, 'new')).length;
  const contactedCount = leads.filter((l) => matchesFilter(l, 'contacted')).length;
  const closedCount    = leads.filter((l) => l.status === 'closed_won').length;
  const revenue        = leads
    .filter((l) => l.status === 'closed_won')
    .reduce((acc, l) => acc + (l.leadFee || 0), 0);

  const renderLead = ({ item }: { item: Lead }) => (
    <TouchableOpacity onPress={() => navigation.navigate('ALeadDetail', { leadId: item.id })} activeOpacity={0.7}>
    <View style={styles.leadCard}>
      <View style={styles.leadTop}>
        <Text style={styles.leadClient}>{item.clientName}</Text>
        <Badge
          label={STATUS_LABELS[item.status] || item.status}
          color={Colors.white}
          bg={STATUS_COLORS[item.status] || Colors.sublabel}
        />
      </View>
      <Text style={styles.leadAddress} numberOfLines={1}>
        📍 {item.propertyAddress}
      </Text>
      <View style={styles.leadMeta}>
        <Text style={styles.leadMetaItem}>🏠 {item.inspectorName}</Text>
        {item.vendorName && (
          <Text style={styles.leadMetaItem}>🏢 {item.vendorName}</Text>
        )}
        <Text style={styles.leadMetaItem}>📅 {formatDate(item.createdAt)}</Text>
        {item.status === 'closed_won' && (
          <Text style={[styles.leadMetaItem, { color: Colors.success, fontWeight: '700' }]}>
            💰 ${((item.leadFee || 0) / 100).toFixed(0)}
          </Text>
        )}
      </View>
    </View>
    </TouchableOpacity>
  );

  return (
    <SafeAreaView style={styles.root}>
      {/* PURPLE HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Lead Tracker</Text>
        <Text style={styles.headerSub}>{leads.length} total leads (real-time)</Text>
      </View>

      {/* FILTER CHIPS */}
      <View style={styles.filterRow}>
        {FILTERS.map((f) => {
          const count = leads.filter((l) => matchesFilter(l, f.key)).length;
          return (
            <TouchableOpacity
              key={f.key}
              style={[styles.filterChip, filter === f.key && styles.filterChipActive]}
              onPress={() => setFilter(f.key)}
            >
              <Text
                style={[styles.filterChipText, filter === f.key && styles.filterChipTextActive]}
              >
                {f.label} ({count})
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      {/* SUMMARY STATS STRIP */}
      <View style={styles.statsStrip}>
        {[
          { label: 'New',       value: newCount,       color: Colors.client },
          { label: 'Active',    value: contactedCount, color: Colors.vendor },
          { label: 'Closed',    value: closedCount,    color: Colors.success },
          { label: 'Revenue',   value: `$${(revenue / 100).toFixed(0)}`, color: Colors.admin },
        ].map((s) => (
          <View key={s.label} style={styles.statItem}>
            <Text style={[styles.statValue, { color: s.color }]}>{s.value}</Text>
            <Text style={styles.statLabel}>{s.label}</Text>
          </View>
        ))}
      </View>

      {loading ? (
        <ActivityIndicator color={Colors.admin} style={{ marginTop: 40 }} />
      ) : (
        <FlatList
          data={filtered}
          keyExtractor={(item, index) => item.id || String(index)}
          renderItem={renderLead}
          contentContainerStyle={styles.list}
          showsVerticalScrollIndicator={false}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>📋</Text>
              <Text style={styles.emptyText}>No leads in this category</Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  header: {
    backgroundColor: Colors.admin,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerTitle: { color: Colors.white, fontSize: 20, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },

  filterRow: {
    flexDirection: 'row',
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
    gap: 8,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    backgroundColor: Colors.background,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.admin,
    borderColor: Colors.admin,
  },
  filterChipText: { fontSize: 13, color: Colors.sublabel, fontWeight: '500' },
  filterChipTextActive: { color: Colors.white, fontWeight: '700' },

  statsStrip: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  statItem: { flex: 1, alignItems: 'center' },
  statValue: { fontSize: 18, fontWeight: '800' },
  statLabel: { fontSize: 11, color: Colors.sublabel, marginTop: 2 },

  list: { padding: 12, paddingBottom: 32 },
  leadCard: {
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  leadTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  leadClient: { fontSize: 16, fontWeight: '700', color: Colors.label },
  leadAddress: { fontSize: 13, color: Colors.sublabel, marginBottom: 8 },
  leadMeta: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  leadMetaItem: {
    fontSize: 12,
    color: Colors.sublabel,
    backgroundColor: Colors.background,
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },

  emptyState: { alignItems: 'center', paddingTop: 60 },
  emptyIcon: { fontSize: 40, marginBottom: 12 },
  emptyText: { color: Colors.sublabel, fontSize: 15 },
});
