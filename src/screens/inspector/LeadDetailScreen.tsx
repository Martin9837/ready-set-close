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
import { RouteProp } from '@react-navigation/native';
import { getLeadById, Lead, updateLeadStatus } from '../../services/leads';
import { onSnapshot, doc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card, Badge } from '../../components/ui/Card';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<any>;
};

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
  pending_client:   'Pending Client',
  client_verified:  'Client Verified',
  vendor_selected:  'Vendor Selected',
  vendor_contacted: 'Vendor Contacted',
  attempted:        'Attempted',
  closed_won:       'Closed Won',
  closed_lost:      'Closed Lost',
  cancelled:        'Cancelled',
};

const CATEGORY_LABELS: Record<string, string> = {
  home_lending:  '🏦 Home Lending',
  insurance:     '🛡️ Insurance',
  home_warranty: '🔧 Home Warranty',
  moving:        '📦 Moving',
  pest_control:  '🪲 Pest Control',
  landscaping:   '🌿 Landscaping',
};

const TIMELINE_STATUSES = [
  'pending_client',
  'client_verified',
  'vendor_selected',
  'vendor_contacted',
  'attempted',
  'closed_won',
];

function InfoRow({ label, value }: { label: string; value?: string | number }) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue}>{value || '—'}</Text>
    </View>
  );
}

export default function LeadDetailScreen({ navigation, route }: Props) {
  const { leadId } = route.params as { leadId: string };
  const [lead, setLead] = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);

  // Real-time listener so inspector sees client updates instantly
  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'leads', leadId),
      (snap) => {
        if (snap.exists()) {
          setLead({ id: snap.id, ...snap.data() } as Lead);
        } else {
          setNotFound(true);
        }
        setLoading(false);
      },
      () => { setNotFound(true); setLoading(false); }
    );
    return unsub;
  }, [leadId]);

  const formatDate = (ts: any): string => {
    if (!ts) return '—';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const currentStatusIndex = TIMELINE_STATUSES.indexOf(lead?.status || '');

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.inspector} />
        </View>
      </SafeAreaView>
    );
  }

  if (notFound || !lead) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.center}>
          <Text style={styles.notFoundEmoji}>🔍</Text>
          <Text style={styles.notFoundText}>Lead not found</Text>
          <Button
            label="Back to Dashboard"
            onPress={() => navigation.popToTop()}
            color={Colors.inspector}
            variant="solid"
            size="md"
          />
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>Lead Detail</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* STATUS BADGE HEADER */}
        <View style={styles.statusHeader}>
          <Text style={styles.clientNameLarge}>{lead.clientName}</Text>
          <Badge
            label={STATUS_LABELS[lead.status] || lead.status}
            color={Colors.white}
            bg={STATUS_COLORS[lead.status] || Colors.sublabel}
          />
        </View>

        {/* CLIENT INFO */}
        <Text style={styles.sectionLabel}>Client Information</Text>
        <Card style={styles.card}>
          <InfoRow label="Name"  value={lead.clientName} />
          <View style={styles.divider} />
          <InfoRow label="Phone" value={lead.clientPhone} />
          {lead.clientEmail ? (
            <>
              <View style={styles.divider} />
              <InfoRow label="Email" value={lead.clientEmail} />
            </>
          ) : null}
        </Card>

        {/* PROPERTY */}
        <Text style={styles.sectionLabel}>Property</Text>
        <Card style={styles.card}>
          <InfoRow label="Address" value={lead.propertyAddress} />
          <View style={styles.divider} />
          <InfoRow label="ZIP"     value={lead.propertyZip} />
        </Card>

        {/* SELECTED SERVICES (set by client) */}
        {(lead as any).selectedCategories?.length > 0 && (
          <>
            <Text style={styles.sectionLabel}>Services Client Selected</Text>
            <Card style={styles.card}>
              {((lead as any).selectedCategories as string[]).map((cat: string, i: number) => (
                <View key={cat}>
                  {i > 0 && <View style={styles.divider} />}
                  <View style={styles.infoRow}>
                    <Text style={styles.infoValue}>{CATEGORY_LABELS[cat] ?? cat}</Text>
                    <View style={styles.activeBadge}>
                      <Text style={styles.activeBadgeText}>Selected</Text>
                    </View>
                  </View>
                </View>
              ))}
            </Card>
          </>
        )}

        {/* VENDOR */}
        {lead.vendorId ? (
          <>
            <Text style={styles.sectionLabel}>Vendor</Text>
            <Card style={styles.card}>
              <InfoRow label="Vendor"   value={lead.vendorName} />
              <View style={styles.divider} />
              <InfoRow label="Category" value={lead.vendorCategory} />
            </Card>
          </>
        ) : null}

        {/* EARNINGS */}
        <Text style={styles.sectionLabel}>Financials</Text>
        <Card style={styles.card}>
          <InfoRow
            label="Lead Fee"
            value={`$${((lead.leadFee || 0) / 100).toFixed(2)}`}
          />
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Your Earning</Text>
            <Text style={[styles.infoValue, styles.earningValue]}>
              ${((lead.inspectorEarning || 0) / 100).toFixed(2)}
            </Text>
          </View>
        </Card>

        {/* STATUS TIMELINE */}
        <Text style={styles.sectionLabel}>Status History</Text>
        <Card style={styles.card}>
          {TIMELINE_STATUSES.map((status, i) => {
            const isCompleted = i <= currentStatusIndex;
            const isCurrent   = i === currentStatusIndex;
            return (
              <View key={status} style={styles.timelineRow}>
                <View style={styles.timelineLeft}>
                  <View
                    style={[
                      styles.timelineDot,
                      isCompleted && styles.timelineDotDone,
                      isCurrent && styles.timelineDotCurrent,
                    ]}
                  />
                  {i < TIMELINE_STATUSES.length - 1 && (
                    <View
                      style={[
                        styles.timelineConnector,
                        isCompleted && styles.timelineConnectorDone,
                      ]}
                    />
                  )}
                </View>
                <Text
                  style={[
                    styles.timelineText,
                    isCompleted && styles.timelineTextDone,
                    isCurrent && styles.timelineTextCurrent,
                  ]}
                >
                  {STATUS_LABELS[status] || status}
                </Text>
              </View>
            );
          })}
          {(lead.status === 'cancelled' || lead.status === 'closed_lost') && (
            <View style={styles.cancelledBadge}>
              <Text style={styles.cancelledText}>
                {STATUS_LABELS[lead.status]}
              </Text>
            </View>
          )}
        </Card>

        <Text style={styles.metaText}>Created: {formatDate(lead.createdAt)}</Text>
        <Text style={styles.metaText}>Updated: {formatDate(lead.updatedAt)}</Text>

        <Button
          label="Back to Dashboard"
          onPress={() => navigation.popToTop()}
          color={Colors.inspector}
          variant="solid"
          size="lg"
          fullWidth
          style={styles.backDashBtn}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 16 },
  notFoundEmoji: { fontSize: 48, marginBottom: 8 },
  notFoundText: { fontSize: 18, color: Colors.label, fontWeight: '600', marginBottom: 16 },

  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.card,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  backBtn: { padding: 8, width: 40 },
  backArrow: { fontSize: 28, color: Colors.inspector, lineHeight: 30 },
  navTitle: { fontSize: 17, fontWeight: '700', color: Colors.label },

  content: { padding: 20, paddingBottom: 40 },

  statusHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 20,
  },
  clientNameLarge: { fontSize: 22, fontWeight: '800', color: Colors.label },

  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.sublabel,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 4,
  },
  card: { marginBottom: 20, padding: 16 },
  divider: { height: 1, backgroundColor: Colors.separator, marginVertical: 10 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoLabel: { color: Colors.sublabel, fontSize: 13 },
  infoValue: { color: Colors.label, fontSize: 14, fontWeight: '500' },
  earningValue: { color: Colors.success, fontWeight: '700', fontSize: 16 },

  // Timeline
  timelineRow: { flexDirection: 'row', alignItems: 'flex-start', minHeight: 36 },
  timelineLeft: { alignItems: 'center', width: 28, marginRight: 12 },
  timelineDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: Colors.tertiary,
    marginTop: 3,
  },
  timelineDotDone: { backgroundColor: Colors.success },
  timelineDotCurrent: {
    backgroundColor: Colors.inspector,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 3,
    borderColor: Colors.inspectorLight,
  },
  timelineConnector: {
    width: 2,
    flex: 1,
    backgroundColor: Colors.tertiary,
    marginTop: 2,
  },
  timelineConnectorDone: { backgroundColor: Colors.success },
  timelineText: { color: Colors.sublabel, fontSize: 14, paddingBottom: 20 },
  timelineTextDone: { color: Colors.label },
  timelineTextCurrent: {
    color: Colors.inspector,
    fontWeight: '700',
  },
  cancelledBadge: {
    backgroundColor: '#FFF5F5',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 4,
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  cancelledText: { color: Colors.error, fontWeight: '600', fontSize: 13 },

  activeBadge: {
    backgroundColor: Colors.clientLight,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  activeBadgeText: { color: Colors.client, fontSize: 12, fontWeight: '700' },

  metaText: { color: Colors.tertiary, fontSize: 12, marginBottom: 4 },
  backDashBtn: { marginTop: 20 },
});
