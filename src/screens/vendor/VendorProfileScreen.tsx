import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { subscribeVendorProfile, subscribeLeadsByCategory, Vendor } from '../../services/vendors';
import { Lead } from '../../services/leads';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card, Badge, SectionHeader } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function VendorProfileScreen({ navigation }: Props) {
  const { appUser, logOut } = useAuth();
  const [vendor,  setVendor]  = useState<Vendor | null>(null);
  const [leads,   setLeads]   = useState<Lead[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!appUser) return;
    const unsub = subscribeVendorProfile(appUser.uid, setVendor);
    return unsub;
  }, [appUser]);

  useEffect(() => {
    if (!vendor?.category) return;
    const unsub = subscribeLeadsByCategory(vendor.category, setLeads);
    return unsub;
  }, [vendor?.category]);

  const wonLeads     = leads.filter((l) => l.status === 'closed_won');
  const contactedLeads = leads.filter((l) =>
    ['vendor_contacted', 'attempted', 'closed_won'].includes(l.status)
  );
  const responseRate = leads.length > 0
    ? Math.round((contactedLeads.length / leads.length) * 100)
    : 0;

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          setLoading(true);
          try { await logOut(); }
          catch { Alert.alert('Error', 'Failed to sign out.'); }
          finally { setLoading(false); }
        },
      },
    ]);
  };

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* VENDOR PROFILE HEADER */}
        <View style={styles.profileCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {(vendor?.companyName || appUser?.name || 'V')[0].toUpperCase()}
            </Text>
          </View>
          <Text style={styles.companyName}>
            {vendor?.companyName || appUser?.name}
          </Text>
          <Text style={styles.contactName}>{vendor?.contactName || appUser?.email}</Text>
          <View style={styles.badgeRow}>
            <Badge
              label={vendor?.plan === 'pro' ? '⭐ Pro Plan' : 'Basic Plan'}
              color={Colors.white}
              bg={vendor?.plan === 'pro' ? Colors.vendor : Colors.sublabel}
            />
            <Badge
              label={vendor?.approved ? 'Active' : 'Pending Approval'}
              color={Colors.white}
              bg={vendor?.approved ? Colors.success : Colors.warning}
            />
          </View>
          <View style={styles.btnRow}>
            <Button
              label="Edit Profile"
              onPress={() => navigation.navigate('EditProfile')}
              color={Colors.vendor}
              variant="outline"
              size="sm"
            />
            <Button
              label="Upgrade Plan →"
              onPress={() => navigation.navigate('VPayment')}
              color={Colors.vendor}
              variant="solid"
              size="sm"
            />
          </View>
        </View>

        {/* STATS */}
        <SectionHeader title="Performance" />
        <View style={styles.statsGrid}>
          {[
            { label: 'Total Leads',    value: leads.length },
            { label: 'Closed Won',     value: wonLeads.length },
            { label: 'Response Rate',  value: `${responseRate}%` },
            { label: 'This Month',     value: vendor?.leadsThisMonth || 0 },
          ].map((s) => (
            <Card key={s.label} style={styles.statCard}>
              <Text style={styles.statValue}>{s.value}</Text>
              <Text style={styles.statLabel}>{s.label}</Text>
            </Card>
          ))}
        </View>

        {!vendor && (
          <TouchableOpacity
            style={styles.setupCard}
            onPress={() => navigation.navigate('VOnboarding')}
            activeOpacity={0.85}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Text style={{ fontSize: 28 }}>📋</Text>
              <View style={{ flex: 1 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: Colors.vendor, marginBottom: 2 }}>Complete Your Setup</Text>
                <Text style={{ fontSize: 12, color: Colors.sublabel, lineHeight: 16 }}>Add your company info to start receiving leads</Text>
              </View>
              <Text style={{ fontSize: 22, color: Colors.vendor }}>›</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* ACCOUNT DETAILS */}
        <SectionHeader title="Account Details" />
        <Card style={styles.infoCard}>
          {[
            { label: 'Vendor ID',  value: appUser?.vendorId },
            { label: 'Category',   value: vendor?.category },
            { label: 'Email',      value: vendor?.email || appUser?.email },
            { label: 'Phone',      value: vendor?.phone },
            { label: 'License',    value: vendor?.license },
          ].map((row, i) => (
            <View key={row.label}>
              <View style={styles.infoRow}>
                <Text style={styles.infoLabel}>{row.label}</Text>
                <Text style={styles.infoValue} numberOfLines={1}>
                  {row.value || '—'}
                </Text>
              </View>
              {i < 4 && <View style={styles.divider} />}
            </View>
          ))}
        </Card>

        {/* SIGN OUT */}
        <Button
          label={loading ? 'Signing out...' : 'Sign Out'}
          onPress={handleSignOut}
          color={Colors.error}
          variant="outline"
          size="lg"
          fullWidth
          loading={loading}
          style={styles.signOutBtn}
        />
        <Text style={styles.version}>HomeHub Vendor v1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 20, paddingBottom: 40 },

  profileCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 24,
    alignItems: 'center',
    marginBottom: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.vendor,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarText: { color: Colors.white, fontSize: 36, fontWeight: '800' },
  companyName: { fontSize: 22, fontWeight: '800', color: Colors.label, marginBottom: 4 },
  contactName: { fontSize: 14, color: Colors.sublabel, marginBottom: 12 },
  badgeRow: { flexDirection: 'row', gap: 8, marginBottom: 14 },
  btnRow: { flexDirection: 'row', gap: 10 },

  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  statCard: { width: '47%', padding: 16, alignItems: 'center' },
  statValue: { fontSize: 26, fontWeight: '800', color: Colors.vendor, marginBottom: 4 },
  statLabel: { fontSize: 12, color: Colors.sublabel },

  infoCard: { marginBottom: 24, padding: 16 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoLabel: { color: Colors.sublabel, fontSize: 13 },
  infoValue: { color: Colors.label, fontSize: 13, fontWeight: '500', maxWidth: '60%' },
  divider: { height: 1, backgroundColor: Colors.separator, marginVertical: 10 },

  signOutBtn: { marginBottom: 16 },
  version: { color: Colors.tertiary, fontSize: 12, textAlign: 'center' },

  setupCard: { backgroundColor: Colors.vendorLight, borderRadius: 16, padding: 16, marginBottom: 20, borderWidth: 1.5, borderColor: Colors.vendor + '40' },
});
