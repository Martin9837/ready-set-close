import React from 'react';
import {
  View, Text, StyleSheet, ScrollView,
  TouchableOpacity, SafeAreaView,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AuthStackParams } from '../../navigation/AuthNavigator';
import { Colors } from '../../theme/colors';

type Props = { navigation: NativeStackNavigationProp<AuthStackParams, 'RoleSelect'> };

const ROLES = [
  { key: 'inspector', icon: '🔍', label: 'Inspector',  sub: 'Generate leads from property inspections', color: Colors.inspector, bg: Colors.inspectorLight },
  { key: 'vendor',    icon: '🏦', label: 'Vendor',     sub: 'Receive qualified leads from inspectors',  color: Colors.vendor,    bg: Colors.vendorLight },
  { key: 'client',    icon: '👤', label: 'Client',     sub: 'Connect with trusted local services',       color: Colors.client,    bg: Colors.clientLight },
  { key: 'admin',     icon: '🛡️', label: 'Admin',      sub: 'Manage platform users and reports',         color: Colors.admin,     bg: Colors.adminLight },
];

export default function RoleSelectScreen({ navigation }: Props) {
  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.heading}>Welcome to HomeHub</Text>
        <Text style={styles.sub}>Choose how you'll use the platform</Text>

        {ROLES.map((r) => (
          <TouchableOpacity
            key={r.key}
            style={[styles.roleCard, { borderColor: r.color + '30' }]}
            activeOpacity={0.85}
            onPress={() => navigation.navigate('SignIn', { role: r.key })}
          >
            <View style={[styles.roleIcon, { backgroundColor: r.bg }]}>
              <Text style={{ fontSize: 28 }}>{r.icon}</Text>
            </View>
            <View style={styles.roleText}>
              <Text style={[styles.roleLabel, { color: r.color }]}>{r.label}</Text>
              <Text style={styles.roleSub}>{r.sub}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:      { flex: 1, backgroundColor: Colors.background },
  container: { padding: 24, paddingTop: 48, paddingBottom: 40 },
  heading:   { fontSize: 28, fontWeight: '800', color: Colors.label, marginBottom: 6 },
  sub:       { fontSize: 15, color: Colors.sublabel, marginBottom: 32 },

  roleCard: {
    flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.card,
    borderRadius: 20, padding: 18, marginBottom: 14, borderWidth: 1.5,
    shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },
  roleIcon:  { width: 56, height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', marginRight: 16 },
  roleText:  { flex: 1 },
  roleLabel: { fontSize: 18, fontWeight: '700', marginBottom: 3 },
  roleSub:   { fontSize: 13, color: Colors.sublabel, lineHeight: 18 },
  chevron:   { fontSize: 24, color: Colors.tertiary },
});
