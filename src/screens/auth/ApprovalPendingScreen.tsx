import React from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, TouchableOpacity, Alert,
} from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';

export default function ApprovalPendingScreen() {
  const { appUser, logOut, refreshUser } = useAuth();

  const role  = appUser?.role ?? 'inspector';
  const color = role === 'vendor' ? Colors.vendor : Colors.inspector;

  const roleLabel = role === 'vendor' ? 'Vendor' : 'Inspector';
  const roleIcon  = role === 'vendor' ? '🏦' : '🔍';

  const handleRefresh = async () => {
    try {
      const updated = await refreshUser();
      // If approved, the root navigator will automatically navigate to the correct screen.
      // If still pending, let the user know.
      if (updated && !updated.approved) {
        Alert.alert('Still Pending', "Your account hasn't been approved yet. We'll notify you when it's ready.");
      }
    } catch {
      Alert.alert('Error', 'Could not refresh status. Please try again.');
    }
  };

  const handleLogOut = async () => {
    await logOut();
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Icon */}
        <View style={[styles.iconWrap, { backgroundColor: color + '18' }]}>
          <Text style={styles.icon}>{roleIcon}</Text>
        </View>

        {/* Badge */}
        <View style={[styles.badge, { backgroundColor: '#F59E0B18', borderColor: '#F59E0B' }]}>
          <Text style={styles.badgeText}>⏳  Under Review</Text>
        </View>

        <Text style={styles.title}>Account Pending Approval</Text>
        <Text style={styles.sub}>
          Your <Text style={{ fontWeight: '700', color }}>{roleLabel}</Text> account has been created
          successfully. Our admin team will review and approve your account shortly.
        </Text>

        {/* Info cards */}
        <View style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoIcon}>📧</Text>
            <View style={styles.infoText}>
              <Text style={styles.infoTitle}>Email notification</Text>
              <Text style={styles.infoSub}>You'll receive an email at {appUser?.email} when your account is approved.</Text>
            </View>
          </View>
          <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: Colors.separator, marginTop: 14, paddingTop: 14 }]}>
            <Text style={styles.infoIcon}>🕐</Text>
            <View style={styles.infoText}>
              <Text style={styles.infoTitle}>Typical wait time</Text>
              <Text style={styles.infoSub}>Most accounts are reviewed within 1–2 business days.</Text>
            </View>
          </View>
          <View style={[styles.infoRow, { borderTopWidth: 1, borderTopColor: Colors.separator, marginTop: 14, paddingTop: 14 }]}>
            <Text style={styles.infoIcon}>🛡️</Text>
            <View style={styles.infoText}>
              <Text style={styles.infoTitle}>Why we review accounts</Text>
              <Text style={styles.infoSub}>We verify {roleLabel.toLowerCase()}s to ensure quality and protect our clients.</Text>
            </View>
          </View>
        </View>

        {/* Refresh status button */}
        <TouchableOpacity
          style={[styles.refreshBtn, { borderColor: color }]}
          onPress={handleRefresh}
          activeOpacity={0.8}
        >
          <Text style={[styles.refreshText, { color }]}>🔄  Check Approval Status</Text>
        </TouchableOpacity>

        {/* Log out link */}
        <TouchableOpacity onPress={handleLogOut} style={styles.logoutBtn} activeOpacity={0.7}>
          <Text style={styles.logoutText}>Sign out</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:       { flex: 1, backgroundColor: Colors.background },
  container:  { flex: 1, padding: 28, alignItems: 'center', justifyContent: 'center' },

  iconWrap: {
    width: 80, height: 80, borderRadius: 24,
    alignItems: 'center', justifyContent: 'center', marginBottom: 16,
  },
  icon: { fontSize: 40 },

  badge: {
    borderWidth: 1, borderRadius: 20,
    paddingHorizontal: 14, paddingVertical: 5,
    marginBottom: 18,
  },
  badgeText: { fontSize: 13, fontWeight: '700', color: '#D97706' },

  title: {
    fontSize: 24, fontWeight: '800', color: Colors.label,
    textAlign: 'center', marginBottom: 10,
  },
  sub: {
    fontSize: 14, color: Colors.sublabel, textAlign: 'center',
    lineHeight: 22, marginBottom: 28,
  },

  infoCard: {
    backgroundColor: Colors.card, borderRadius: 20, padding: 18,
    width: '100%', marginBottom: 24,
    shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  infoRow:   { flexDirection: 'row', alignItems: 'flex-start' },
  infoIcon:  { fontSize: 22, marginRight: 12, marginTop: 1 },
  infoText:  { flex: 1 },
  infoTitle: { fontSize: 14, fontWeight: '700', color: Colors.label, marginBottom: 3 },
  infoSub:   { fontSize: 13, color: Colors.sublabel, lineHeight: 18 },

  refreshBtn: {
    width: '100%', borderWidth: 2, borderRadius: 14,
    paddingVertical: 14, alignItems: 'center', marginBottom: 16,
  },
  refreshText: { fontSize: 15, fontWeight: '700' },

  logoutBtn:  { paddingVertical: 10 },
  logoutText: { fontSize: 14, color: Colors.tertiary, fontWeight: '600' },
});
