import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Image,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients, Radius, Shadow } from '../../theme/colors';
import { Gradient, GoldButton } from '../../components/rsc';

type Props = { navigation: NativeStackNavigationProp<any> };

// Buyers arrive with an invite code; professionals sign in.
// Either way the dashboards are never reachable as plain routes — the navigator
// mounts one only for a signed-in, approved account.
const OTHER_LOGINS = [
  { key: 'realtor',   icon: '🏡', label: 'Realtor Login',   sub: 'Manage buyers & closing gifts' },
  { key: 'vendor',    icon: '🔧', label: 'Vendor Login',    sub: 'View leads & territory' },
  { key: 'admin',     icon: '🛡️', label: 'Admin Login',     sub: 'Approvals, territories & oversight' },
] as const;

export default function WelcomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  /**
   * A buyer arrives with an invite code from their realtor, so that row opens
   * the code entry. Professionals sign in; their dashboard is only mounted once
   * an admin has approved the account.
   */
  const enterBuyer = () => navigation.navigate('Invite');

  const enterRole = (role: 'realtor' | 'vendor' | 'admin') =>
    navigation.navigate('SignIn', { role });

  return (
    <Gradient colors={Gradients.navyDeep} style={styles.root} direction="vertical">
      <ScrollView
        style={styles.scroll}
        contentContainerStyle={[
          styles.content,
          { paddingTop: insets.top + 36, paddingBottom: insets.bottom + 32 },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.brand}>
          <Image source={require('../../../assets/brand-key.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.title}>Ready Set Close</Text>
          <Text style={styles.sub}>Your move-in ready home, starts here</Text>
        </View>

        {/* Primary buyer path */}
        <View style={styles.buyerCard}>
          <Text style={styles.buyerHeading}>
            Are you buying{'\n'}a new home? 🎉
          </Text>
          <Text style={styles.buyerSub}>
            Get exclusive vendor discounts & move-in tips from your realtor
          </Text>
          <GoldButton
            label="Yes, I'm buying a home  →"
            onPress={enterBuyer}
            style={{ marginTop: 18 }}
          />
        </View>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>Other Login</Text>
          <View style={styles.dividerLine} />
        </View>

        {OTHER_LOGINS.map((r) => (
          <TouchableOpacity
            key={r.key}
            style={styles.roleRow}
            activeOpacity={0.7}
            onPress={() => enterRole(r.key)}
          >
            <View style={styles.roleIcon}>
              <Text style={{ fontSize: 22 }}>{r.icon}</Text>
            </View>
            <View style={styles.roleText}>
              <Text style={styles.roleLabel}>{r.label}</Text>
              <Text style={styles.roleSub}>{r.sub}</Text>
            </View>
            <Text style={styles.chevron}>›</Text>
          </TouchableOpacity>
        ))}

        <TouchableOpacity
          style={styles.pricingLink}
          activeOpacity={0.7}
          onPress={() => navigation.navigate('Pricing')}
        >
          <Text style={styles.pricingLinkText}>View Plans & Pricing</Text>
        </TouchableOpacity>
      </ScrollView>
    </Gradient>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1 },
  scroll:  { width: '100%' },
  content: { paddingHorizontal: 24 },

  brand:  { alignItems: 'center', marginBottom: 32 },
  // See SplashScreen: the brand mark, replacing the placeholder 🏠.
  logo:   { width: 52, height: 84, marginBottom: 12 },
  title:  { fontSize: 27, fontWeight: '800', color: Colors.white },
  sub:    { fontSize: 13, color: 'rgba(255,255,255,0.6)', marginTop: 6, textAlign: 'center' },

  buyerCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.15)',
    borderRadius: Radius.lg,
    padding: 22,
  },
  buyerHeading: { fontSize: 22, fontWeight: '800', color: Colors.white, lineHeight: 30 },
  buyerSub:     { fontSize: 13, color: 'rgba(255,255,255,0.65)', marginTop: 8, lineHeight: 19 },

  dividerRow:  { flexDirection: 'row', alignItems: 'center', gap: 12, marginVertical: 26 },
  dividerLine: { flex: 1, height: 1, backgroundColor: 'rgba(255,255,255,0.15)' },
  dividerText: {
    fontSize: 10, fontWeight: '800', color: 'rgba(255,255,255,0.45)',
    letterSpacing: 1, textTransform: 'uppercase',
  },

  roleRow: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderWidth: 1, borderColor: 'rgba(255,255,255,0.12)',
    borderRadius: Radius.md,
    padding: 14,
    marginBottom: 10,
  },
  roleIcon: {
    width: 44, height: 44, borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center', justifyContent: 'center',
  },
  roleText:  { flex: 1 },
  roleLabel: { fontSize: 14, fontWeight: '700', color: Colors.white },
  roleSub:   { fontSize: 11.5, color: 'rgba(255,255,255,0.55)', marginTop: 2 },
  chevron:   { fontSize: 22, color: 'rgba(255,255,255,0.35)' },

  pricingLink:     { alignSelf: 'center', marginTop: 20, paddingVertical: 8 },
  pricingLinkText: { color: Colors.gold, fontSize: 13, fontWeight: '700' },
});
