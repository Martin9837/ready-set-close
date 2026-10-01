import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ActivityIndicator, ScrollView, TouchableOpacity,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Gradients } from '../../../theme/colors';
// GhostButton, not OutlineButton: this screen sits on the dark navy gradient, and
// OutlineButton's navy label is unreadable against it.
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../../config/firebase';
import { Gradient, Card, GoldButton, GhostButton } from '../../../components/rsc';
import Field from '../../../components/rsc/Field';
import { useAuth, getFriendlyError } from '../../../context/AuthContext';

const ROLE_LABEL: Record<string, string> = {
  realtor: 'Realtor',
  vendor:  'Vendor',
};

/**
 * Shown to realtors and vendors between signup and admin approval.
 *
 * Vendors in particular cannot be auto-approved: the exclusive-territory model
 * means an admin has to confirm nobody already holds that service in that metro.
 */
export default function ApprovalPendingScreen() {
  const { appUser, refreshUser, logOut } = useAuth();
  const [checking, setChecking] = useState(false);
  const [showBootstrap, setShowBootstrap] = useState(false);
  const [token,         setToken]         = useState('');
  const [bootstrapError, setBootstrapError] = useState<string | null>(null);

  const check = async () => {
    setChecking(true);
    try {
      await refreshUser();
    } finally {
      setChecking(false);
    }
  };

  /**
   * One-time first-admin setup.
   *
   * This screen is the only place the bootstrap can live. A fresh project has no
   * admin, so `approveUser` can never run and every professional signup queues
   * here forever. `claimFirstAdmin` breaks that deadlock, but it requires a
   * signed-in user who already has a `users/{uid}` document — which is exactly
   * this state, and *not* the sign-in screen (that screen is only mounted while
   * signed out, so a bootstrap button there unmounted the instant it became
   * usable).
   *
   * Safe to ship: the callable refuses unless the server has a bootstrap token
   * configured AND no admin exists, so after the first admin it is inert.
   */
  const claimAdmin = async () => {
    const value = token.trim();
    if (!value) {
      setBootstrapError('Paste the bootstrap token from your Firebase config.');
      return;
    }

    setChecking(true);
    setBootstrapError(null);
    try {
      const call = httpsCallable<{ token: string }, { ok: boolean }>(
        functions, 'claimFirstAdmin',
      );
      await call({ token: value });
      setToken('');
      setShowBootstrap(false);
      // Promotes this account to admin; the navigator then swaps to AdminTabs.
      await refreshUser();
    } catch (e) {
      setBootstrapError(getFriendlyError(e));
    } finally {
      setChecking(false);
    }
  };

  const role = appUser?.role ? ROLE_LABEL[appUser.role] ?? 'Account' : 'Account';

  return (
    <Gradient colors={Gradients.navyDeep} style={s.bg} direction="vertical">
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={s.center}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={s.emoji}>⏳</Text>
          <Text style={s.title}>Application Received</Text>
          <Text style={s.sub}>
            Your {role.toLowerCase()} account is being reviewed. We'll email{' '}
            {appUser?.email ?? 'you'} as soon as it's approved.
          </Text>

          <Card style={s.card}>
            <Text style={s.cardTitle}>What happens next</Text>

            <Step n={1} text="We verify your licence and business details." />
            <Step
              n={2}
              text={
                appUser?.role === 'vendor'
                  ? 'We confirm your service territory is still open — one vendor per service, per market.'
                  : 'We confirm your brokerage.'
              }
            />
            <Step n={3} text="You get an email, and your dashboard unlocks." last />

            <Text style={s.eta}>Reviews usually finish within one business day.</Text>
          </Card>

          {checking
            ? <ActivityIndicator color={Colors.gold} style={s.spinner} />
            : <GoldButton label="Check Status" onPress={check} />}

          <GhostButton label="Sign Out" onPress={logOut} style={s.signOut} />

          {/* Platform setup. Only ever works once, on a platform with no admin. */}
          {!showBootstrap ? (
            <TouchableOpacity onPress={() => setShowBootstrap(true)} style={s.bootstrapLink}>
              <Text style={s.bootstrapLinkText}>Platform setup</Text>
            </TouchableOpacity>
          ) : (
            <Card style={s.bootstrapCard}>
              <Text style={s.bootstrapTitle}>First-time platform setup</Text>
              <Text style={s.bootstrapBody}>
                Paste your admin bootstrap token to make this account the platform
                admin. This only works while no admin exists yet.
              </Text>
              <Field
                label="Bootstrap token"
                value={token}
                onChangeText={(v) => { setToken(v); setBootstrapError(null); }}
                autoCapitalize="none"
                autoCorrect={false}
                placeholder="paste token"
                editable={!checking}
                error={bootstrapError}
              />
              <GoldButton
                label="Claim admin"
                onPress={() => { void claimAdmin(); }}
                disabled={checking || token.trim().length === 0}
              />
              <TouchableOpacity
                onPress={() => { setShowBootstrap(false); setToken(''); setBootstrapError(null); }}
              >
                <Text style={s.bootstrapCancel}>Cancel</Text>
              </TouchableOpacity>
            </Card>
          )}
        </ScrollView>
      </SafeAreaView>
    </Gradient>
  );
}

function Step({ n, text, last }: { n: number; text: string; last?: boolean }) {
  return (
    <View style={[s.step, last && s.stepLast]}>
      <View style={s.stepNum}><Text style={s.stepNumText}>{n}</Text></View>
      <Text style={s.stepText}>{text}</Text>
    </View>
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
  card:      { padding: Spacing.xl, marginBottom: Spacing.xl },
  cardTitle: { fontSize: 16, fontWeight: '800', color: Colors.navy, marginBottom: 16 },
  step:     { flexDirection: 'row', gap: 12, marginBottom: 14, alignItems: 'flex-start' },
  stepLast: { marginBottom: 4 },
  stepNum: {
    width: 26, height: 26, borderRadius: 13, backgroundColor: Colors.gold,
    alignItems: 'center', justifyContent: 'center', marginTop: 1,
  },
  stepNumText: { fontSize: 13, fontWeight: '800', color: Colors.navy },
  stepText:    { flex: 1, fontSize: 14, color: Colors.text, lineHeight: 20 },
  eta: {
    fontSize: 12, color: Colors.textMuted, marginTop: 12,
    paddingTop: 12, borderTopWidth: 1, borderTopColor: Colors.border,
  },
  spinner: { paddingVertical: 16 },
  signOut: { marginTop: 12 },

  bootstrapLink:     { alignItems: 'center', paddingVertical: 20 },
  bootstrapLinkText: { fontSize: 12.5, color: 'rgba(255,255,255,0.4)', fontWeight: '600' },
  bootstrapCard:     { marginTop: 20, padding: Spacing.xl },
  bootstrapTitle:    { fontSize: 15, fontWeight: '800', color: Colors.navy, marginBottom: 6 },
  bootstrapBody:     { fontSize: 12.5, color: Colors.textMuted, lineHeight: 18, marginBottom: 14 },
  bootstrapCancel: {
    fontSize: 12.5, color: Colors.textMuted, fontWeight: '600',
    textAlign: 'center', paddingTop: 14,
  },
});
