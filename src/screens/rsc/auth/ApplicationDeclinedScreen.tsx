import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Colors, Spacing, Gradients } from '../../../theme/colors';
// GhostButton, not OutlineButton: this screen sits on the dark navy gradient, and
// OutlineButton's navy label is unreadable against it.
import { Gradient, Card, GoldButton, GhostButton } from '../../../components/rsc';
import { useAuth } from '../../../context/AuthContext';

const SUPPORT_EMAIL = 'support@readysetclose.app';

/**
 * Shown when an admin has declined a professional application.
 *
 * Without this screen a declined applicant satisfied `awaitingApproval` and sat
 * on the pending screen indefinitely, reading "your account is being reviewed"
 * and "reviews usually finish within one business day". Both were false: the
 * admin queue filters out rejected applications, so nobody was ever going to
 * look again, and the `rejectionReason` the admin had taken the trouble to write
 * was never shown to the person it was written for.
 */
export default function ApplicationDeclinedScreen() {
  const { appUser, logOut } = useAuth();

  const reason = (appUser as unknown as Record<string, unknown> | null)?.rejectionReason;
  const reasonText = typeof reason === 'string' && reason.trim() ? reason.trim() : null;

  const contactSupport = () => {
    const subject = encodeURIComponent('Application review');
    const body = encodeURIComponent(
      `Account: ${appUser?.email ?? ''}\n`
      + `Role: ${appUser?.role ?? ''}\n\n`
      + 'I would like to ask about my application.',
    );
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`).catch(() => {});
  };

  return (
    <Gradient colors={Gradients.navyDeep} style={s.bg} direction="vertical">
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={s.center} showsVerticalScrollIndicator={false}>
          <Text style={s.emoji}>📋</Text>
          <Text style={s.title}>Application Not Approved</Text>
          <Text style={s.sub}>
            We reviewed the application for {appUser?.email ?? 'this account'} and
            can't approve it at the moment.
          </Text>

          <Card style={s.card}>
            {reasonText ? (
              <>
                <Text style={s.cardTitle}>Reason given</Text>
                <Text style={s.body}>{reasonText}</Text>
              </>
            ) : (
              <>
                <Text style={s.cardTitle}>What happens next</Text>
                <Text style={s.body}>
                  No reason was recorded. Our support team can tell you more and,
                  if something was missing, how to reapply.
                </Text>
              </>
            )}
            <Text style={[s.body, s.spaced]}>
              Nothing has been deleted. If you think this was a mistake, get in
              touch and we'll take another look.
            </Text>
          </Card>

          <GoldButton label="Contact Support" onPress={contactSupport} />
          <GhostButton label="Sign Out" onPress={logOut} style={s.secondary} />
        </ScrollView>
      </SafeAreaView>
    </Gradient>
  );
}

const s = StyleSheet.create({
  bg:   { flex: 1, alignItems: 'stretch', justifyContent: 'flex-start' },
  safe: { flex: 1, width: '100%' },
  // flexGrow, not flex: centres when the content fits, scrolls when it does not,
  // so the exits stay reachable at large text sizes.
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
  spaced:    { marginTop: 12, color: Colors.textMuted },
  secondary: { marginTop: 10 },
});
