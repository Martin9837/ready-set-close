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
import { subscribeInspectorLeads, Lead } from '../../services/leads';
import { Colors } from '../../theme/colors';
import { Badge, SectionHeader } from '../../components/ui/Card';
import Button from '../../components/ui/Button';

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
  vendor_selected:  'Selected',
  vendor_contacted: 'Contacted',
  attempted:        'Attempted',
  closed_won:       'Won',
  closed_lost:      'Lost',
  cancelled:        'Cancelled',
};

function formatTime(ts: any): string {
  if (!ts) return '';
  const d = ts.toDate ? ts.toDate() : new Date(ts);
  const now = new Date();
  const diff = Math.floor((now.getTime() - d.getTime()) / 1000);
  if (diff < 60) return 'Just now';
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
}

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function DashboardScreen({ navigation }: Props) {
  const { appUser } = useAuth();
  const [leads, setLeads] = useState<Lead[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!appUser?.inspectorId) return;
    const unsub = subscribeInspectorLeads(appUser.inspectorId, (data) => {
      setLeads(data);
      setLoading(false);
    });
    return unsub;
  }, [appUser?.inspectorId]);

  const thisWeekLeads = leads.filter((l) => {
    if (!l.createdAt) return false;
    const d = l.createdAt.toDate ? l.createdAt.toDate() : new Date(l.createdAt);
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 7);
    return d >= cutoff;
  });

  const totalEarned = leads
    .filter((l) => l.status === 'closed_won')
    .reduce((acc, l) => acc + (l.inspectorEarning || 0), 0);

  const greeting = () => {
    const h = new Date().getHours();
    if (h < 12) return 'Good morning';
    if (h < 17) return 'Good afternoon';
    return 'Good evening';
  };

  const renderLead = ({ item }: { item: Lead }) => (
    <TouchableOpacity
      style={styles.leadRow}
      onPress={() => navigation.navigate('LeadDetail', { leadId: item.id })}
      activeOpacity={0.7}
    >
      <View style={styles.leadLeft}>
        <View style={styles.leadAvatar}>
          <Text style={styles.leadAvatarText}>
            {getInitials(item.clientName || '?')}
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
      {/* RED HEADER */}
      <View style={styles.header}>
        <SafeAreaView>
          <View style={styles.headerTop}>
            <View>
              <Text style={styles.greeting}>
                {greeting()},
              </Text>
              <Text style={styles.greetingName}>{appUser?.name || 'Inspector'}</Text>
            </View>
            <View style={styles.avatar}>
              <Text style={styles.avatarText}>
                {getInitials(appUser?.name || 'IN')}
              </Text>
            </View>
          </View>

          {/* STAT CARDS */}
          <View style={styles.statRow}>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>{leads.length}</Text>
              <Text style={styles.statLabel}>Total Leads</Text>
            </View>
            <View style={[styles.statCard, styles.statCardMid]}>
              <Text style={styles.statValue}>{thisWeekLeads.length}</Text>
              <Text style={styles.statLabel}>This Week</Text>
            </View>
            <View style={styles.statCard}>
              <Text style={styles.statValue}>
                ${(totalEarned / 100).toFixed(0)}
              </Text>
              <Text style={styles.statLabel}>Earned</Text>
            </View>
          </View>
        </SafeAreaView>
      </View>

      {/* NEW INSPECTION BUTTON */}
      <View style={styles.newButtonWrap}>
        <Button
          label="New Inspection +"
          onPress={() => navigation.navigate('ClientEntry')}
          color={Colors.inspector}
          variant="solid"
          size="lg"
          fullWidth
        />
      </View>

      {/* RECENT LEADS HEADER */}
      <View style={styles.sectionWrap}>
        <SectionHeader title="Recent Leads" />
      </View>
    </>
  );

  const ListEmpty = () =>
    loading ? (
      <ActivityIndicator color={Colors.inspector} style={{ marginTop: 40 }} />
    ) : (
      <View style={styles.emptyState}>
        <Text style={styles.emptyIcon}>📋</Text>
        <Text style={styles.emptyText}>No leads yet</Text>
        <Text style={styles.emptySubtext}>
          Tap "New Inspection +" to get started
        </Text>
      </View>
    );

  const ListFooter = () => (
    <View style={styles.inspectorCard}>
      <Text style={styles.inspectorCardLabel}>Your Inspector ID</Text>
      <Text style={styles.inspectorCardId}>
        {appUser?.inspectorId || '—'}
      </Text>
      <Text style={styles.inspectorCardHint}>
        Share this ID with clients and HomeHub support
      </Text>
    </View>
  );

  return (
    <View style={styles.root}>
      <FlatList
        data={leads}
        keyExtractor={(item) => item.id || Math.random().toString()}
        renderItem={renderLead}
        ListHeaderComponent={ListHeader}
        ListEmptyComponent={ListEmpty}
        ListFooterComponent={ListFooter}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  list: { paddingBottom: 32 },

  // Header
  header: {
    backgroundColor: Colors.inspector,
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
  greeting: { color: 'rgba(255,255,255,0.8)', fontSize: 14 },
  greetingName: {
    color: Colors.white,
    fontSize: 22,
    fontWeight: '700',
    marginTop: 2,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: Colors.inspectorDark,
    justifyContent: 'center',
    alignItems: 'center',
  },
  avatarText: { color: Colors.white, fontSize: 18, fontWeight: '700' },

  // Stats
  statRow: { flexDirection: 'row', gap: 10 },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.15)',
    borderRadius: 12,
    padding: 14,
    alignItems: 'center',
  },
  statCardMid: {
    backgroundColor: 'rgba(255,255,255,0.22)',
  },
  statValue: {
    color: Colors.white,
    fontSize: 24,
    fontWeight: '800',
  },
  statLabel: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 11,
    marginTop: 2,
    textAlign: 'center',
  },

  // Button
  newButtonWrap: { paddingHorizontal: 20, paddingTop: 20 },

  // Section
  sectionWrap: { paddingHorizontal: 20, paddingTop: 16 },

  // Lead rows
  leadRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.card,
    marginHorizontal: 20,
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
    backgroundColor: Colors.inspectorLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  leadAvatarText: {
    color: Colors.inspector,
    fontSize: 14,
    fontWeight: '700',
  },
  leadInfo: { flex: 1 },
  leadName: { color: Colors.label, fontSize: 15, fontWeight: '600' },
  leadAddress: { color: Colors.sublabel, fontSize: 13, marginTop: 1 },
  leadTime: { color: Colors.tertiary, fontSize: 11, marginTop: 2 },

  // Empty
  emptyState: { alignItems: 'center', paddingTop: 48, paddingBottom: 24 },
  emptyIcon: { fontSize: 40, marginBottom: 12 },
  emptyText: {
    color: Colors.label,
    fontSize: 18,
    fontWeight: '600',
    marginBottom: 6,
  },
  emptySubtext: { color: Colors.sublabel, fontSize: 14, textAlign: 'center' },

  // Inspector ID card
  inspectorCard: {
    margin: 20,
    marginTop: 24,
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  inspectorCardLabel: {
    color: Colors.sublabel,
    fontSize: 12,
    fontWeight: '600',
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 8,
  },
  inspectorCardId: {
    color: Colors.inspector,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: 3,
    marginBottom: 6,
  },
  inspectorCardHint: {
    color: Colors.sublabel,
    fontSize: 12,
    textAlign: 'center',
  },
});
