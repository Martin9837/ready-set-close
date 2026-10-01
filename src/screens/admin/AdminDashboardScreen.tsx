import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { collection, onSnapshot, query, where } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { subscribeAllLeads, Lead } from '../../services/leads';
import { Colors } from '../../theme/colors';
import { Card, SectionHeader, ListRow } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

interface KPI {
  label: string;
  value: string | number;
  icon: string;
  color: string;
  bg: string;
}

export default function AdminDashboardScreen({ navigation }: Props) {
  const [leads,      setLeads]      = useState<Lead[]>([]);
  const [userCount,  setUserCount]  = useState(0);
  const [vendorCount,setVendorCount]= useState(0);
  const [fraudCount, setFraudCount] = useState(0);
  const [loading,    setLoading]    = useState(true);

  useEffect(() => {
    const unsubLeads = subscribeAllLeads((data) => {
      setLeads(data);
      setLoading(false);
    });

    const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
      setUserCount(snap.size);
    }, () => {});

    const unsubVendors = onSnapshot(collection(db, 'vendors'), (snap) => {
      setVendorCount(snap.size);
    }, () => {});

    const unsubFraud = onSnapshot(
      query(collection(db, 'fraudFlags'), where('resolved', '==', false)),
      (snap) => setFraudCount(snap.size),
      () => {}
    );

    return () => {
      unsubLeads();
      unsubUsers();
      unsubVendors();
      unsubFraud();
    };
  }, []);

  const totalRevenue = leads.filter((l) => l.status === 'closed_won').reduce((acc, l) => acc + (l.leadFee || 0), 0);
  const displayLeadCount = leads.length;

  const kpis: KPI[] = [
    { label: 'Inspectors',  value: userCount,        icon: '🏠', color: Colors.inspector, bg: Colors.inspectorLight },
    { label: 'Vendors',     value: vendorCount,      icon: '🏢', color: Colors.vendor, bg: Colors.vendorLight },
    { label: 'Total Leads', value: displayLeadCount, icon: '📋', color: Colors.client, bg: Colors.clientLight },
    { label: 'Revenue',     value: `$${(totalRevenue / 100).toFixed(0)}`, icon: '💰', color: Colors.admin, bg: Colors.adminLight },
  ];

  const recentLeads = leads.slice(0, 5);

  const formatTime = (ts: any): string => {
    if (!ts) return '';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    const diff = Math.floor((Date.now() - d.getTime()) / 1000);
    if (diff < 60) return 'Just now';
    if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
    if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
    return `${Math.floor(diff / 86400)}d ago`;
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* PURPLE HEADER */}
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.headerTitle}>Admin Control Center</Text>
            <Text style={styles.headerSub}>HomeHub Management</Text>
          </View>
          <View style={styles.adminBadge}>
            <Text style={styles.adminBadgeText}>👑 ADMIN</Text>
          </View>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {loading && (
          <ActivityIndicator color={Colors.admin} style={{ marginVertical: 20 }} />
        )}

        {/* FRAUD ALERT BANNER */}
        {fraudCount > 0 && (
          <TouchableOpacity
            style={styles.fraudBanner}
            onPress={() => navigation.navigate('AFraud')}
            activeOpacity={0.8}
          >
            <Text style={styles.fraudBannerIcon}>🚨</Text>
            <View style={styles.fraudBannerText}>
              <Text style={styles.fraudBannerTitle}>
                {fraudCount} Active Fraud Alert{fraudCount !== 1 ? 's' : ''}
              </Text>
              <Text style={styles.fraudBannerSub}>Tap to review and take action</Text>
            </View>
            <Text style={styles.fraudChevron}>›</Text>
          </TouchableOpacity>
        )}

        {/* KPI GRID */}
        <View style={styles.kpiGrid}>
          {kpis.map((kpi) => (
            <Card key={kpi.label} style={StyleSheet.flatten([styles.kpiCard, { borderTopColor: kpi.color }])}>
              <View style={[styles.kpiIconWrap, { backgroundColor: kpi.bg }]}>
                <Text style={styles.kpiIcon}>{kpi.icon}</Text>
              </View>
              <Text style={[styles.kpiValue, { color: kpi.color }]}>{kpi.value}</Text>
              <Text style={styles.kpiLabel}>{kpi.label}</Text>
            </Card>
          ))}
        </View>

        {/* QUICK ACCESS */}
        <SectionHeader title="Quick Access" />
        <Card style={styles.quickCard}>
          {[
            { icon: '👥', iconBg: Colors.inspectorLight, title: 'User Management',  sub: 'Manage inspectors & vendors', route: 'AUsers' },
            { icon: '📋', iconBg: Colors.clientLight,    title: 'Lead Tracker',      sub: 'View all leads in real-time', route: 'ALeads' },
            { icon: '💳', iconBg: Colors.vendorLight,    title: 'Payment Reports',   sub: 'Revenue & payout analytics',  route: 'APayment' },
            { icon: '🛡️', iconBg: Colors.adminLight,     title: 'Fraud Monitor',    sub: `${fraudCount} unresolved flags`, route: 'AFraud' },
          ].map((item) => (
            <ListRow
              key={item.title}
              icon={item.icon}
              iconBg={item.iconBg}
              title={item.title}
              subtitle={item.sub}
              onPress={() => navigation.navigate(item.route)}
              showChevron
            />
          ))}
        </Card>

        {/* RECENT ACTIVITY */}
        <SectionHeader title="Recent Activity" />
        {recentLeads.length === 0 ? (
          <View style={styles.emptyState}>
            <Text style={styles.emptyText}>No recent activity</Text>
          </View>
        ) : (
          <Card style={styles.activityCard}>
            {recentLeads.map((lead, i) => (
              <View key={lead.id || i}>
                <View style={styles.activityRow}>
                  <View style={styles.activityDot} />
                  <View style={styles.activityText}>
                    <Text style={styles.activityTitle}>
                      {lead.inspectorName} → {lead.clientName}
                    </Text>
                    <Text style={styles.activitySub}>
                      {lead.propertyAddress} · {formatTime(lead.createdAt)}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.activityBadge,
                      {
                        backgroundColor:
                          lead.status === 'closed_won' ? '#E8F5E9' : Colors.background,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.activityBadgeText,
                        {
                          color:
                            lead.status === 'closed_won' ? Colors.success : Colors.sublabel,
                        },
                      ]}
                    >
                      {lead.status.replace(/_/g, ' ')}
                    </Text>
                  </View>
                </View>
                {i < recentLeads.length - 1 && <View style={styles.divider} />}
              </View>
            ))}
          </Card>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  header: {
    backgroundColor: Colors.admin,
    paddingHorizontal: 20,
    paddingTop: 16,
    paddingBottom: 20,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: { color: Colors.white, fontSize: 22, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },
  adminBadge: {
    backgroundColor: Colors.adminDark,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  adminBadgeText: { color: Colors.white, fontWeight: '800', fontSize: 12 },

  content: { padding: 16, paddingBottom: 40 },

  fraudBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFF5F5',
    borderWidth: 1.5,
    borderColor: Colors.error,
    borderRadius: 12,
    padding: 14,
    marginBottom: 16,
    gap: 10,
  },
  fraudBannerIcon: { fontSize: 22 },
  fraudBannerText: { flex: 1 },
  fraudBannerTitle: { fontSize: 15, fontWeight: '700', color: Colors.error },
  fraudBannerSub: { fontSize: 12, color: Colors.sublabel, marginTop: 2 },
  fraudChevron: { fontSize: 24, color: Colors.sublabel },

  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  kpiCard: {
    width: '47%',
    padding: 14,
    alignItems: 'center',
    borderTopWidth: 3,
  },
  kpiIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 8,
  },
  kpiIcon: { fontSize: 20 },
  kpiValue: { fontSize: 26, fontWeight: '800', marginBottom: 2 },
  kpiLabel: { fontSize: 12, color: Colors.sublabel },

  quickCard: { marginBottom: 20 },

  activityCard: { marginBottom: 20, padding: 16 },
  activityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 8,
    gap: 10,
  },
  activityDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: Colors.admin,
    flexShrink: 0,
  },
  activityText: { flex: 1 },
  activityTitle: { fontSize: 13, fontWeight: '600', color: Colors.label },
  activitySub: { fontSize: 11, color: Colors.sublabel, marginTop: 1 },
  activityBadge: {
    borderRadius: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
  },
  activityBadgeText: { fontSize: 10, fontWeight: '600' },

  divider: { height: 1, backgroundColor: Colors.separator },
  emptyState: { alignItems: 'center', paddingVertical: 24 },
  emptyText: { color: Colors.sublabel, fontSize: 14 },
});
