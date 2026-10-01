import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Linking,
  Alert,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { Lead } from '../../services/leads';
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
  vendor_selected:  Colors.vendor,
  vendor_contacted: Colors.vendor,
  attempted:        Colors.client,
  closed_won:       Colors.success,
  closed_lost:      Colors.sublabel,
};

const STATUS_LABELS: Record<string, string> = {
  pending_client:   'Pending Client',
  client_verified:  'Client Verified',
  vendor_selected:  'New Lead',
  vendor_contacted: 'Contacted',
  attempted:        'Attempted',
  closed_won:       'Closed Won',
  closed_lost:      'Closed Lost',
};

function InfoRow({ label, value, action, onAction }: {
  label: string;
  value?: string | number;
  action?: string;
  onAction?: () => void;
}) {
  return (
    <View style={styles.infoRow}>
      <View>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value || '—'}</Text>
      </View>
      {action && onAction && (
        <TouchableOpacity style={styles.actionBtn} onPress={onAction}>
          <Text style={styles.actionBtnText}>{action}</Text>
        </TouchableOpacity>
      )}
    </View>
  );
}

export default function VendorLeadDetailScreen({ navigation, route }: Props) {
  const { leadId } = route.params as { leadId: string };
  const [lead,    setLead]    = useState<Lead | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onSnapshot(
      doc(db, 'leads', leadId),
      (snap) => {
        setLead(snap.exists() ? ({ id: snap.id, ...snap.data() } as Lead) : null);
        setLoading(false);
      },
      () => setLoading(false)
    );
    return unsub;
  }, [leadId]);

  const handleCall = () => {
    if (!lead?.clientPhone) return;
    Linking.openURL(`tel:${lead.clientPhone}`).catch(() =>
      Alert.alert('Error', 'Unable to make call.')
    );
  };

  const handleEmail = () => {
    if (!lead?.clientEmail) return;
    Linking.openURL(`mailto:${lead.clientEmail}`).catch(() =>
      Alert.alert('Error', 'Unable to open email.')
    );
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={Colors.vendor} />
        </View>
      </SafeAreaView>
    );
  }

  if (!lead) {
    return (
      <SafeAreaView style={styles.root}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{ padding: 16 }}>
          <Text style={{ color: Colors.vendor, fontSize: 16, fontWeight: '600' }}>‹ Back</Text>
        </TouchableOpacity>
        <View style={styles.center}>
          <Text style={styles.notFound}>Lead not found</Text>
          <Text style={{ color: Colors.sublabel, marginTop: 8, textAlign: 'center' }}>This lead may have been removed.</Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.root}>
      {/* GREEN HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backArrow}>‹</Text>
        </TouchableOpacity>
        <View style={styles.headerCenter}>
          <Text style={styles.headerTitle}>Lead Detail</Text>
          <Badge
            label={STATUS_LABELS[lead.status] || lead.status}
            color={Colors.white}
            bg={STATUS_COLORS[lead.status] || Colors.sublabel}
          />
        </View>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* CLIENT INFO */}
        <Text style={styles.sectionLabel}>Client Information</Text>
        <Card style={styles.card}>
          <InfoRow label="Client Name" value={lead.clientName} />
          <View style={styles.divider} />
          <InfoRow
            label="Phone"
            value={lead.clientPhone}
            action="📞 Call"
            onAction={handleCall}
          />
          {lead.clientEmail ? (
            <>
              <View style={styles.divider} />
              <InfoRow
                label="Email"
                value={lead.clientEmail}
                action="✉ Email"
                onAction={handleEmail}
              />
            </>
          ) : null}
        </Card>

        {/* PROPERTY */}
        <Text style={styles.sectionLabel}>Property Address</Text>
        <Card style={styles.card}>
          <InfoRow label="Address" value={lead.propertyAddress} />
          <View style={styles.divider} />
          <InfoRow label="ZIP Code" value={lead.propertyZip} />
          {lead.propertyData?.bedrooms !== undefined && (
            <>
              <View style={styles.divider} />
              <View style={styles.propGrid}>
                <View style={styles.propGridItem}>
                  <Text style={styles.propGridLabel}>Beds</Text>
                  <Text style={styles.propGridValue}>{lead.propertyData.bedrooms}</Text>
                </View>
                <View style={styles.propGridItem}>
                  <Text style={styles.propGridLabel}>Baths</Text>
                  <Text style={styles.propGridValue}>{lead.propertyData.bathrooms}</Text>
                </View>
                <View style={styles.propGridItem}>
                  <Text style={styles.propGridLabel}>Sq Ft</Text>
                  <Text style={styles.propGridValue}>
                    {lead.propertyData.sqft?.toLocaleString() || '—'}
                  </Text>
                </View>
              </View>
            </>
          )}
        </Card>

        {/* INSPECTOR ATTRIBUTION */}
        <Text style={styles.sectionLabel}>Inspector Attribution</Text>
        <Card style={styles.card}>
          <View style={styles.inspectorRow}>
            <View style={styles.inspectorAvatar}>
              <Text style={styles.inspectorAvatarText}>
                {(lead.inspectorName || 'I')[0].toUpperCase()}
              </Text>
            </View>
            <View>
              <Text style={styles.inspectorName}>{lead.inspectorName}</Text>
              <Text style={styles.inspectorId}>ID: {lead.inspectorId}</Text>
            </View>
          </View>
        </Card>

        {/* SERVICE CATEGORY */}
        {lead.vendorCategory && (
          <>
            <Text style={styles.sectionLabel}>Service Category</Text>
            <Card style={styles.card}>
              <InfoRow label="Category" value={lead.vendorCategory} />
            </Card>
          </>
        )}

        {/* UPDATE STATUS */}
        <Button
          label="Update Status →"
          onPress={() => navigation.navigate('VUpdateStatus', { leadId })}
          color={Colors.vendor}
          variant="solid"
          size="lg"
          fullWidth
          style={styles.updateBtn}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  notFound: { color: Colors.sublabel, fontSize: 16 },

  header: {
    backgroundColor: Colors.vendor,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 14,
  },
  backBtn: { padding: 8, width: 40 },
  backArrow: { fontSize: 28, color: Colors.white, lineHeight: 30 },
  headerCenter: { alignItems: 'center', gap: 6 },
  headerTitle: { color: Colors.white, fontSize: 17, fontWeight: '700' },

  content: { padding: 20, paddingBottom: 40 },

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
  infoLabel: { color: Colors.sublabel, fontSize: 12, marginBottom: 2 },
  infoValue: { color: Colors.label, fontSize: 14, fontWeight: '500' },
  actionBtn: {
    backgroundColor: Colors.vendorLight,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  actionBtnText: { color: Colors.vendor, fontWeight: '700', fontSize: 13 },

  propGrid: { flexDirection: 'row', gap: 8, marginTop: 4 },
  propGridItem: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
  },
  propGridLabel: { color: Colors.sublabel, fontSize: 11 },
  propGridValue: { color: Colors.label, fontSize: 18, fontWeight: '700', marginTop: 2 },

  inspectorRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  inspectorAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.inspectorLight,
    justifyContent: 'center',
    alignItems: 'center',
  },
  inspectorAvatarText: { color: Colors.inspector, fontSize: 18, fontWeight: '700' },
  inspectorName: { color: Colors.label, fontSize: 15, fontWeight: '600' },
  inspectorId: { color: Colors.sublabel, fontSize: 12 },

  updateBtn: {},
});
