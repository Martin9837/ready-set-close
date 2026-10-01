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
import { useAuth } from '../../context/AuthContext';
import { Lead } from '../../services/leads';
import { subscribeVendorProfile, Vendor, subscribeLeadsByCategory } from '../../services/vendors';
import { Colors } from '../../theme/colors';
import { Badge, SectionHeader } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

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
  vendor_selected:  'New',
  vendor_contacted: 'Contacted',
  attempted:        'Attempted',
  closed_won:       'Won',
  closed_lost:      'Lost',
  cancelled:        'Cancelled',
};

function formatTime(ts: any): string {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  const diff = Math.floor((Date.now() - d.getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

export default function VendorDashboardScreen({ navigation }: Props) {
  const { appUser } = useAuth();
  const [leads,   setLeads]   = useState<Lead[]>([]);
  const [vendor,  setVendor]  = useState<Vendor | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!appUser) return;
    const unsubVendor = subscribeVendorProfile(appUser.uid, (v) => {
      setVendor(v);
      setLoading(false);
    });
    return unsubVendor;
  }, [appUser]);

  useEffect(() => {
    if (!vendor?.category) return;
    // Vendors see all leads where client selected their category
    const unsub = subscribeLeadsByCategory(vendor.category, setLeads);
    return unsub;
  }, [vendor?.category]);

  const newLeads     = leads.filter((l) => l.status === 'vendor_selected');
  const responseRate = leads.length > 0
    ? Math.round(
        (leads.filter((l) => l.status !== 'pending_client' && l.status !== 'vendor_selected').length /
          leads.length) *
          100
      )
    : 0;

  const revenue = leads.filter(l => l.status === 'closed_won').reduce((acc, l) => acc + (l.leadFee || 0), 0);

  const renderLead = ({ item }: { item: Lead }) => (
    <TouchableOpacity
      style={styles.leadRow}
      onPress={() => navigation.navigate('VLeadDetail', { leadId: item.id })}
      activeOpacity={0.7}
    >
      <View style={styles.leadLeft}>
        <View style={styles.leadAvatar}>
          <Text style={styles.leadAvatarText}>
            {(item.clientName || '?')[0].toUpperCase()}
          </Text>
        </View>
        <View style={styles.leadInfo}>
          <Text style={styles.leadName}>{item.clientName}</Text>
          <Text style={styles.leadAddress} numberOfLines={1}>
            {item.propertyAddress}
          </Text>
          <Text style={styles.leadTime}>{formatTime(item.createdAt)}</Text>
        </View>
      </View>
      <Badge
        label={STATUS_LABELS[item.status] || item.status}
        color={Colors.white}
        bg={STATUS_COLORS[item.status] || Colors.sublabel}
      />
    </TouchableOpacity>
  );

  const ListHeader = () => (
    <>
      {/* GREEN HEADER */}
      <View style={styles.header}>
        <SafeAreaView>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.companyName}>
                {vendor?.companyName || appUser?.name}
              </Text>
              <Text style={styles.headerSub}>Vendor Dashboard</Text>
            </View>
            <View
              style={[
                styles.planBadge,
                vendor?.plan === 'pro' && styles.planBadgePro,
              ]}
            >
              <Text style={styles.planBadgeText}>
                {vendor?.plan === 'pro' ? '⭐ PRO' : 'BASIC'}
              </Text>
            </View>
          </View>

          {/* STAT ROW */}
          <View style={styles.statRow}>
            {[
              { label: 'New Leads',    value: newLeads.length },
              { label: 'Total Leads',  value: leads.length },
              { label: 'Response %',  value: `${responseRate}%` },
              { label: 'Revenue',     value: `$${(revenue / 100).toFixed(0)}` },
            ].map((stat) => (
              <View key={stat.label} style={styles.statCard}>
                <Text style={styles.statValue}>{stat.value}</Text>
                <Text style={styles.statLabel}>{stat.label}</Text>
              </View>
            ))}
          </View>
        </SafeAreaView>
      </View>

      {/* NEW LEAD ALERT */}
      {newLeads.length > 0 && (
        <TouchableOpacity
          style={styles.alertCard}
          onPress={() => navigation.navigate('VLeadDetail', { leadId: newLeads[0].id })}
          activeOpacity={0.8}
        >
          <Text style={styles.alertIcon}>🔔</Text>
          <View style={styles.alertText}>
            <Text style={styles.alertTitle}>
              New Lead Alert!
            </Text>
            <Text style={styles.alertSub}>
              {newLeads.length} new lead{newLeads.length !== 1 ? 's' : ''} waiting for your response
            </Text>
          </View>
          <Text style={styles.alertChevron}>›</Text>
        </TouchableOpacity>
      )}

      <View style={styles.sectionWrap}>
        <SectionHeader title="All Leads" />
      </View>
    </>
  );

  const ListEmpty = () =>
    loading ? (
      <ActivityIndicator color={Colors.vendor} style={{ marginTop: 40 }} />
    ) : (
      <View style={styles.emptyState}>
        <Text style={styles.emptyIcon}>📋</Text>
        <Text style={styles.emptyText}>No leads yet</Text>
        <Text style={styles.emptySubtext}>
          Leads will appear here as clients select your category
        </Text>
      </View>
    );

  return (
    <SafeAreaView style={styles.root}>
      <FlatList
        data={leads}
        keyExtractor={(item, index) => item.id || String(index)}
        renderItem={renderLead}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  list: { paddingBottom: 32 },

  header: {
    backgroundColor: Colors.vendor,
    paddingHorizontal: 20,
    paddingBottom: 24,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: 12,
    marginBottom: 20,
  },
  companyName: { color: Colors.white, fontSize: 20, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 2 },
  planBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  planBadgePro: { backgroundColor: Colors.warning },
  planBadgeText: { color: Colors.white, fontWeight: '800', fontSize: 12 },

  statRow: { flexDirection: 'row', gap: 8 },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
  },
  statValue: { color: Colors.white, fontSize: 18, fontWeight: '800' },
  statLabel: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 10,
    marginTop: 2,
    textAlign: 'center',
  },

  alertCard: {
    flexDirection: 'row',
    alignItems: 'center',
    margin: 16,
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 14,
    borderWidth: 1.5,
    borderColor: Colors.warning,
  },
  alertIcon: { fontSize: 24, marginRight: 10 },
  alertText: { flex: 1 },
  alertTitle: { fontSize: 15, fontWeight: '700', color: Colors.label },
  alertSub:  { fontSize: 12, color: Colors.sublabel, marginTop: 2 },
  alertChevron: { fontSize: 22, color: Colors.sublabel },

  sectionWrap: { paddingHorizontal: 16 },

  leadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.card,
    marginHorizontal: 16,
    marginBottom: 8,
    borderRadius: 12,
    padding: 14,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  leadLeft: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  leadAvatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.vendorLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  leadAvatarText: { color: Colors.vendor, fontSize: 16, fontWeight: '700' },
  leadInfo: { flex: 1 },
  leadName: { color: Colors.label, fontSize: 15, fontWeight: '600' },
  leadAddress: { color: Colors.sublabel, fontSize: 13, marginTop: 1 },
  leadTime: { color: Colors.tertiary, fontSize: 11, marginTop: 2 },

  emptyState: { alignItems: 'center', paddingTop: 48 },
  emptyIcon: { fontSize: 40, marginBottom: 12 },
  emptyText: { color: Colors.label, fontSize: 18, fontWeight: '600', marginBottom: 6 },
  emptySubtext: {
    color: Colors.sublabel,
    fontSize: 14,
    textAlign: 'center',
    paddingHorizontal: 24,
  },
});
