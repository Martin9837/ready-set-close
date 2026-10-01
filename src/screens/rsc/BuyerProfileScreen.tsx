import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Switch, TouchableOpacity, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients, Radius } from '../../theme/colors';
import { Card, Avatar, InfoRow, Badge, OutlineButton } from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import { useBuyerProfile, useRealtor } from '../../hooks/useRscData';
import { useAuth } from '../../context/AuthContext';

type Props = { navigation: NativeStackNavigationProp<any> };

const PREFS = [
  { key: 'seasonal', label: 'Seasonal maintenance tips' },
  { key: 'deals',    label: 'New vendor deals' },
  { key: 'closing',  label: 'Closing date reminders' },
  { key: 'realtor',  label: 'Messages from my realtor' },
];

export default function BuyerProfileScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [prefs, setPrefs] = useState<Record<string, boolean>>({
    seasonal: true, deals: true, closing: true, realtor: true,
  });

  const buyer = useBuyerProfile();
  const { data: realtor } = useRealtor();
  const { logOut } = useAuth();

  const toggle = (key: string) => setPrefs((p) => ({ ...p, [key]: !p[key] }));

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'You will need to sign in again to see your deals.', [
      { text: 'Cancel', style: 'cancel' },
      // Signing out clears the auth user, and the root navigator swaps back to
      // the unauthenticated stack on its own — no manual reset needed.
      { text: 'Sign Out', style: 'destructive', onPress: () => { void logOut(); } },
    ]);
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="My Profile 👤"
        subtitle={`${buyer.fullName || 'Your profile'} · Buyer`}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Identity */}
        <Card style={styles.identityCard}>
          <Avatar initials={buyer.initials || '?'} size={72} />
          <Text style={styles.name}>{buyer.fullName}</Text>
          <Text style={styles.email}>{buyer.email}</Text>
          <Badge
            label="ACTIVE BUYER"
            color={Colors.success}
            bg={Colors.successLight}
            style={{ marginTop: 10 }}
          />
        </Card>

        {/* Home info — only rendered once onboarding has captured it. */}
        {!!buyer.address && (
          <Card>
            <Text style={styles.sectionHeading}>Home Info</Text>
            <InfoRow label="Address"      value={buyer.address} />
            <InfoRow label="Walk-Through" value={buyer.walkThrough || '—'} />
            <InfoRow label="Closing Date" value={buyer.closingDate || '—'} />
            <InfoRow
              label="Days to Close"
              value={buyer.daysToClose === null ? '—' : `${buyer.daysToClose} days`}
              last
            />
          </Card>
        )}

        {/* Realtor */}
        {!!realtor?.name && (
          <Card>
            <Text style={styles.sectionHeading}>Your Realtor</Text>
            <View style={styles.realtorRow}>
              <Avatar initials={realtor.initials} size={48} />
              <View style={{ flex: 1 }}>
                <Text style={styles.realtorName}>{realtor.name}</Text>
                {!!realtor.brokerage && <Text style={styles.realtorBrokerage}>{realtor.brokerage}</Text>}
                {!!realtor.phone && <Text style={styles.realtorPhone}>📞 {realtor.phone}</Text>}
              </View>
            </View>
          </Card>
        )}

        {/* Notification preferences */}
        <Card>
          <Text style={styles.sectionHeading}>Notification Preferences</Text>
          {PREFS.map((p, i) => (
            <View
              key={p.key}
              style={[styles.prefRow, i === PREFS.length - 1 && { borderBottomWidth: 0 }]}
            >
              <Text style={styles.prefLabel}>{p.label}</Text>
              <Switch
                value={prefs[p.key]}
                onValueChange={() => toggle(p.key)}
                trackColor={{ false: Colors.border, true: Colors.gold }}
                thumbColor={Colors.white}
                ios_backgroundColor={Colors.border}
                // react-native-web picks its own thumb colour for the "on" state
                // and ignores thumbColor; this web-only prop keeps it white.
                {...({ activeThumbColor: Colors.white } as object)}
              />
            </View>
          ))}
        </Card>

        <OutlineButton label="Plans & Pricing" onPress={() => navigation.navigate('Pricing')} />

        {/*
          Account deletion has to be findable, not buried: App Store review
          checks that a user can reach it without contacting support.
        */}
        <OutlineButton
          label="Account & Data"
          onPress={() => navigation.navigate('Account')}
          style={{ marginTop: 10 }}
        />

        <TouchableOpacity style={styles.signOut} activeOpacity={0.6} onPress={handleSignOut}>
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>

        <Text style={styles.version}>Ready Set Close · v1.0.0</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  identityCard: { alignItems: 'center', paddingVertical: 24 },
  name:  { fontSize: 19, fontWeight: '800', color: Colors.navy, marginTop: 14 },
  email: { fontSize: 12.5, color: Colors.textMuted, marginTop: 3 },

  sectionHeading: { fontSize: 15, fontWeight: '800', color: Colors.navy, marginBottom: 8 },

  realtorRow:       { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 4 },
  realtorName:      { fontSize: 14.5, fontWeight: '800', color: Colors.navy },
  realtorBrokerage: { fontSize: 12, color: Colors.textMuted, marginTop: 1 },
  realtorPhone:     { fontSize: 12.5, color: Colors.gold, fontWeight: '700', marginTop: 3 },

  prefRow: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingVertical: 9, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  prefLabel: { flex: 1, fontSize: 13, color: Colors.text, fontWeight: '500' },

  signOut:     { alignSelf: 'center', marginTop: 18, paddingVertical: 10, paddingHorizontal: 20 },
  signOutText: { fontSize: 14, fontWeight: '700', color: Colors.error },

  version: { fontSize: 11, color: Colors.textMuted, textAlign: 'center', marginTop: 8 },
});
