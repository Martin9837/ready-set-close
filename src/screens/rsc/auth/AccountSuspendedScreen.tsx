import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ActivityIndicator, Linking, ScrollView,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Gradients } from '../../../theme/colors';
// GhostButton, not OutlineButton: this screen sits on the dark navy gradient, and
// OutlineButton's navy label is unreadable against it.
import { Gradient, Card, GoldButton, GhostButton } from '../../../components/rsc';
import { useAuth } from '../../../context/AuthContext';

const SUPPORT_EMAIL = 'support@readysetclose.app';

/**
 * Shown when an admin has suspended the account.
 *
 * The navigator checks suspension *before* approval and before any role stack, so
 * a suspended professional cannot reach their dashboard. Without this gate the
 * `suspended` flag would only unlist a vendor from the catalogue — they would keep
 * their dashboard and their lead inbox until they happened to sign out.
 */
export default function AccountSuspendedScreen() {
  const { appUser, refreshUser, logOut } = useAuth();
  const [checking, setChecking] = useState(false);

  const check = async () => {
    setChecking(true);
    try {
      await refreshUser();
    } finally {
      setChecking(false);
    }
  };

  const contactSupport = () => {
    Linking.openURL(
      `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Suspended account')}`,
    ).catch(() => {});
  };

  return (
    <Gradient colors={Gradients.navyDeep} style={s.bg} direction="vertical">
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={s.center}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.emoji}>🚫</Text>
          <Text style={s.title}>Account Suspended</Text>
          <Text style={s.sub}>
            Access for {appUser?.email ?? 'this account'} is paused while our team
            reviews it.
          </Text>

          <Card style={s.card}>
            <Text style={s.cardTitle}>What this means</Text>
            <Text style={s.body}>
              Your dashboard is unavailable and, if you are a vendor, your listing
              is hidden from buyers and your market has been released.
            </Text>
            <Text style={[s.body, s.bodySpaced]}>
              Nothing has been deleted. If the suspension is lifted, everything
              returns exactly as it was.
            </Text>
          </Card>

          {checking
            ? <ActivityIndicator color={Colors.gold} style={s.spinner} />
            : <GoldButton label="Check Again" onPress={check} />}

          <GhostButton
            label="Contact Support"
            onPress={contactSupport}
            style={s.secondary}
          />
          <GhostButton label="Sign Out" onPress={logOut} style={s.secondary} />
        </ScrollView>
      </SafeAreaView>
    </Gradient>
  );
}

const s = StyleSheet.create({
  bg:     { flex: 1, alignItems: 'stretch', justifyContent: 'flex-start' },
  safe:   { flex: 1, width: '100%' },
  center: { flexGrow: 1, justifyContent: 'center', padding: Spacing.xl },
  emoji: { fontSize: 48, textAlign: 'center' },
  title: {
    fontSize: 26, fontWeight: '800', color: Colors.white,
    textAlign: 'center', marginTop: 12,
  },
  sub: {
    fontSize: 14, color: 'rgba(255,255,255,0.65)', textAlign: 'center',
    marginTop: 10, marginBottom: 24, lineHeight: 20,
  },
  card:       { padding: Spacing.xl, marginBottom: Spacing.xl },
  cardTitle:  { fontSize: 16, fontWeight: '800', color: Colors.navy, marginBottom: 10 },
  body:       { fontSize: 14, color: Colors.text, lineHeight: 20 },
  bodySpaced: { marginTop: 10, color: Colors.textMuted },
  spinner:    { paddingVertical: 16 },
  secondary:  { marginTop: 10 },
});
