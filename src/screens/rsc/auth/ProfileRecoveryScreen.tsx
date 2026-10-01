import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ActivityIndicator, ScrollView, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Gradients } from '../../../theme/colors';
// GhostButton, not OutlineButton: this screen sits on the dark navy gradient,
// and OutlineButton's navy label is unreadable against it.
import { Gradient, Card, GoldButton, GhostButton } from '../../../components/rsc';
import { useAuth } from '../../../context/AuthContext';

const SUPPORT_EMAIL = 'support@readysetclose.app';

const COPY: Record<string, { title: string; body: string; cta: string }> = {
  unavailable: {
    title: "Can't reach your account",
    body:  "You're signed in, but we couldn't load your account details. This is "
         + 'almost always a connection problem.',
    cta:   'Try again',
  },
  denied: {
    title: 'Account not available',
    body:  "You're signed in, but this account doesn't have access. If you just "
         + 'created it, try again in a moment.',
    cta:   'Try again',
  },
  missing: {
    title: 'Finish setting up',
    body:  "You're signed in, but your account setup didn't complete. Signing out "
         + 'and creating your account again will fix it — your email is not taken.',
    cta:   'Try again',
  },
};

/**
 * Shown when Firebase Auth has a session but the Firestore profile could not be
 * loaded.
 *
 * This state used to be invisible and inescapable. The navigator treated
 * "no profile" as "signed out", so the user was shown the Welcome screen; when
 * they tapped Sign In it succeeded at the auth layer, the profile still failed
 * to load, and the navigator did not move. The button simply re-enabled with no
 * error — indistinguishable from a broken app, and unrecoverable by reinstalling
 * or resetting the password.
 *
 * Every branch here has a way out: retry, or sign out and start over.
 */
export default function ProfileRecoveryScreen() {
  const { profileError, retryProfile, logOut } = useAuth();
  const [busy, setBusy] = useState(false);

  const copy = COPY[profileError ?? 'unavailable'] ?? COPY.unavailable;

  const retry = async () => {
    setBusy(true);
    try {
      await retryProfile();
    } finally {
      setBusy(false);
    }
  };

  const contactSupport = () => {
    Linking.openURL(
      `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent('Cannot load my account')}`,
    ).catch(() => {});
  };

  return (
    <Gradient colors={Gradients.navyDeep} style={s.bg} direction="vertical">
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <ScrollView
          contentContainerStyle={s.center}
          showsVerticalScrollIndicator={false}
        >
          <Text style={s.emoji}>🔌</Text>
          <Text style={s.title}>{copy.title}</Text>
          <Text style={s.sub}>{copy.body}</Text>

          <Card style={s.card}>
            <Text style={s.cardTitle}>What to try</Text>
            <Text style={s.body}>1. Check your internet connection.</Text>
            <Text style={[s.body, s.spaced]}>
              2. Tap {copy.cta}.
            </Text>
            <Text style={[s.body, s.spaced]}>
              3. Still stuck? Sign out and sign in again, or contact support.
            </Text>
          </Card>

          {busy
            ? <ActivityIndicator color={Colors.gold} style={s.spinner} />
            : <GoldButton label={copy.cta} onPress={() => { void retry(); }} />}

          <GhostButton label="Contact Support" onPress={contactSupport} style={s.secondary} />
          <GhostButton label="Sign Out" onPress={logOut} style={s.secondary} />
        </ScrollView>
      </SafeAreaView>
    </Gradient>
  );
}

const s = StyleSheet.create({
  bg:   { flex: 1, alignItems: 'stretch', justifyContent: 'flex-start' },
  safe: { flex: 1, width: '100%' },
  // flexGrow, not flex: centres when the content fits and scrolls when it does
  // not, so the exits stay reachable at large text sizes.
  center: { flexGrow: 1, justifyContent: 'center', padding: Spacing.xl },

  emoji: { fontSize: 48, textAlign: 'center' },
  title: {
    fontSize: 24, fontWeight: '800', color: Colors.white,
    textAlign: 'center', marginTop: 12,
  },
  sub: {
    fontSize: 14, color: 'rgba(255,255,255,0.65)', textAlign: 'center',
    marginTop: 10, marginBottom: 24, lineHeight: 20,
  },
  card:      { padding: Spacing.xl, marginBottom: Spacing.xl },
  cardTitle: { fontSize: 16, fontWeight: '800', color: Colors.navy, marginBottom: 10 },
  body:      { fontSize: 14, color: Colors.text, lineHeight: 20 },
  spaced:    { marginTop: 8 },
  spinner:   { paddingVertical: 16 },
  secondary: { marginTop: 10 },
});
