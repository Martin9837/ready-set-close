import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Radius } from '../../../theme/colors';
import { Card, Avatar, OutlineButton } from '../../../components/rsc';
import { ScreenHeader } from '../../../components/rsc/Headers';
import { useAuth } from '../../../context/AuthContext';

type Props = { navigation: NativeStackNavigationProp<any> };

/**
 * The console has more sections than fit in a tab bar, so the four an operator
 * touches daily get tabs and the rest live here.
 */
const SECTIONS: { route: string; icon: string; label: string; sub: string }[] = [
  { route: 'AdminLeads',   icon: '📊', label: 'Leads',        sub: 'Every lead across the platform' },
  { route: 'AdminRevenue', icon: '💰', label: 'Revenue',      sub: 'Subscriptions and lead fees' },
  { route: 'AdminFraud',   icon: '🚩', label: 'Fraud Monitor', sub: 'Flags awaiting review' },
  { route: 'AdminActivity', icon: '📜', label: 'Activity Log', sub: 'Who changed what, and when' },
  // App Store Guideline 5.1.1(v): an account created in the app must be
  // deletable from the app — admins included.
  { route: 'Account',      icon: '⚙️', label: 'Account & Data', sub: 'Export or delete your account' },
];

export default function AdminMoreScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { appUser, logOut } = useAuth();

  const confirmSignOut = () => {
    Alert.alert('Sign out', 'Sign out of the admin console?', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => { void logOut(); } },
    ]);
  };

  const initials = (appUser?.name ?? 'A')
    .split(' ').map((w) => w[0] ?? '').join('').toUpperCase().slice(0, 2);

  return (
    <View style={styles.root}>
      <ScreenHeader title="More ⋯" subtitle="Reports, oversight and account" />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        <Card>
          <View style={styles.identity}>
            <Avatar initials={initials} size={46} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{appUser?.name ?? 'Administrator'}</Text>
              <Text style={styles.email}>{appUser?.email ?? ''}</Text>
            </View>
          </View>
        </Card>

        {SECTIONS.map((s) => (
          <TouchableOpacity
            key={s.route}
            activeOpacity={0.7}
            onPress={() => navigation.navigate(s.route)}
          >
            <Card>
              <View style={styles.row}>
                <View style={styles.icon}>
                  <Text style={{ fontSize: 20 }}>{s.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.label}>{s.label}</Text>
                  <Text style={styles.sub}>{s.sub}</Text>
                </View>
                <Text style={styles.chevron}>›</Text>
              </View>
            </Card>
          </TouchableOpacity>
        ))}

        <OutlineButton label="Sign Out" onPress={confirmSignOut} style={styles.signOut} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  identity: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name:     { fontSize: 15, fontWeight: '800', color: Colors.navy },
  email:    { fontSize: 12, color: Colors.textMuted, marginTop: 2 },

  row:  { flexDirection: 'row', alignItems: 'center', gap: 14 },
  icon: {
    width: 42, height: 42, borderRadius: Radius.sm,
    backgroundColor: Colors.background,
    alignItems: 'center', justifyContent: 'center',
  },
  label:   { fontSize: 14, fontWeight: '800', color: Colors.navy },
  sub:     { fontSize: 11.5, color: Colors.textMuted, marginTop: 2 },
  chevron: { fontSize: 22, color: Colors.border },

  signOut: { marginTop: 12 },
});
