import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { useAuth } from '../../context/AuthContext';
import { verifyProperty, PropertyResult } from '../../services/attom';
import { createLead } from '../../services/leads';
import { sendSMS, getClientInviteMessage } from '../../services/twilio';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<any>;
};

export default function PropertyVerifyScreen({ navigation, route }: Props) {
  const { address, zip, clientName, clientPhone, clientEmail } = route.params as {
    address: string;
    zip: string;
    clientName: string;
    clientPhone: string;
    clientEmail?: string;
  };

  const { appUser } = useAuth();
  const [property, setProperty] = useState<PropertyResult | null>(null);
  const [verifying, setVerifying] = useState(true);
  const [verifyError, setVerifyError] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    (async () => {
      const result = await verifyProperty(address, zip);
      if (result) {
        setProperty(result);
      } else {
        setVerifyError(true);
      }
      setVerifying(false);
    })();
  }, [address, zip]);

  const handleSendSMS = async () => {
    setSending(true);
    try {
      const leadId = await createLead({
        inspectorId:     appUser!.inspectorId!,
        inspectorName:   appUser!.name,
        clientName,
        clientPhone,
        clientEmail,
        propertyAddress: address,
        propertyZip:     zip,
        propertyData:    property,
      });

      const link = `https://homehub.app/client/${leadId}`;
      const message = getClientInviteMessage(clientName, appUser!.name, link);
      await sendSMS(clientPhone, message);

      navigation.navigate('AwaitingClient', { leadId });
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to send SMS.');
    } finally {
      setSending(false);
    }
  };

  const formatCurrency = (cents: number) =>
    '$' + (cents / 100).toLocaleString('en-US', { minimumFractionDigits: 0 });

  const DetailRow = ({ label, value }: { label: string; value: string | number }) => (
    <View style={styles.detailRow}>
      <Text style={styles.detailLabel}>{label}</Text>
      <Text style={styles.detailValue}>{value || '—'}</Text>
    </View>
  );

  if (verifying) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.loadingCenter}>
          <ActivityIndicator size="large" color={Colors.inspector} />
          <Text style={styles.loadingText}>Verifying property with ATTOM...</Text>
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
        <Text style={styles.navTitle}>Property Details</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* ATTOM VERIFIED BANNER */}
        {!verifyError ? (
          <View style={styles.verifiedBanner}>
            <Text style={styles.verifiedIcon}>✓</Text>
            <Text style={styles.verifiedText}>ATTOM Verified</Text>
          </View>
        ) : (
          <View style={styles.unverifiedBanner}>
            <Text style={styles.unverifiedText}>
              ⚠ Property data unavailable — proceeding with entered info
            </Text>
          </View>
        )}

        {/* PROPERTY DETAILS */}
        <Text style={styles.sectionLabel}>Property Information</Text>
        <Card style={styles.card}>
          <DetailRow label="Address" value={property?.address || address} />
          <View style={styles.divider} />
          <DetailRow label="City / State" value={property ? `${property.city}, ${property.state}` : '—'} />
          <View style={styles.divider} />
          <DetailRow label="ZIP Code" value={property?.zip || zip} />
          <View style={styles.divider} />
          <View style={styles.detailGrid}>
            <View style={styles.detailGridItem}>
              <Text style={styles.detailLabel}>Beds</Text>
              <Text style={styles.detailBig}>{property?.bedrooms ?? '—'}</Text>
            </View>
            <View style={styles.detailGridItem}>
              <Text style={styles.detailLabel}>Baths</Text>
              <Text style={styles.detailBig}>{property?.bathrooms ?? '—'}</Text>
            </View>
            <View style={styles.detailGridItem}>
              <Text style={styles.detailLabel}>Sq Ft</Text>
              <Text style={styles.detailBig}>
                {property?.sqft ? property.sqft.toLocaleString() : '—'}
              </Text>
            </View>
            <View style={styles.detailGridItem}>
              <Text style={styles.detailLabel}>Built</Text>
              <Text style={styles.detailBig}>{property?.yearBuilt ?? '—'}</Text>
            </View>
          </View>
          {property?.lastSaleDate ? (
            <>
              <View style={styles.divider} />
              <DetailRow label="Last Sale Date" value={property.lastSaleDate} />
              <View style={styles.divider} />
              <DetailRow
                label="Last Sale Price"
                value={formatCurrency(property.lastSaleAmt * 100)}
              />
            </>
          ) : null}
        </Card>

        {/* CLIENT SUMMARY */}
        <Text style={styles.sectionLabel}>Client Summary</Text>
        <Card style={styles.card}>
          <DetailRow label="Name" value={clientName} />
          <View style={styles.divider} />
          <DetailRow label="Phone" value={clientPhone} />
          {clientEmail ? (
            <>
              <View style={styles.divider} />
              <DetailRow label="Email" value={clientEmail} />
            </>
          ) : null}
        </Card>

        {/* SMS INFO */}
        <View style={styles.smsNote}>
          <Text style={styles.smsNoteText}>
            📲  An SMS invite link will be sent to {clientPhone}
          </Text>
        </View>

        {/* BUTTONS */}
        <View style={styles.buttonRow}>
          <Button
            label="Edit Info"
            onPress={() => navigation.goBack()}
            color={Colors.inspector}
            variant="outline"
            size="md"
            style={styles.editBtn}
          />
          <Button
            label="Send SMS to Client →"
            onPress={handleSendSMS}
            color={Colors.inspector}
            variant="solid"
            size="md"
            loading={sending}
            disabled={sending}
            style={styles.sendBtn}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  loadingCenter: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  loadingText: { color: Colors.sublabel, marginTop: 16, fontSize: 15 },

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

  verifiedBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F0FFF4',
    borderWidth: 1.5,
    borderColor: Colors.success,
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
    gap: 10,
  },
  verifiedIcon: {
    fontSize: 18,
    color: Colors.success,
    fontWeight: '800',
  },
  verifiedText: {
    color: Colors.success,
    fontSize: 16,
    fontWeight: '700',
  },
  unverifiedBanner: {
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: Colors.warning,
    borderRadius: 12,
    padding: 14,
    marginBottom: 20,
  },
  unverifiedText: { color: '#92400E', fontSize: 13 },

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
  divider: {
    height: 1,
    backgroundColor: Colors.separator,
    marginVertical: 10,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  detailLabel: { color: Colors.sublabel, fontSize: 13 },
  detailValue: { color: Colors.label, fontSize: 14, fontWeight: '500' },

  detailGrid: {
    flexDirection: 'row',
    marginTop: 4,
    gap: 8,
  },
  detailGridItem: {
    flex: 1,
    backgroundColor: Colors.background,
    borderRadius: 10,
    padding: 10,
    alignItems: 'center',
  },
  detailBig: {
    color: Colors.label,
    fontSize: 20,
    fontWeight: '700',
    marginTop: 2,
  },

  smsNote: {
    backgroundColor: Colors.clientLight,
    borderRadius: 10,
    padding: 12,
    marginBottom: 20,
  },
  smsNoteText: { color: Colors.client, fontSize: 13 },

  buttonRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editBtn: { flex: 1 },
  sendBtn: { flex: 2 },
});
