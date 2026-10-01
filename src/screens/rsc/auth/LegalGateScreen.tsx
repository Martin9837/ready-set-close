import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, Linking, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Spacing, Gradients } from '../../../theme/colors';
// GhostButton, not OutlineButton: this screen sits on the dark navy gradient,
// and OutlineButton's navy label is unreadable against it.
import { Gradient, Card, GoldButton, GhostButton } from '../../../components/rsc';
import { useAuth } from '../../../context/AuthContext';
import {
  LEGAL_VERSION, LEGAL_SUMMARY, TERMS_URL, PRIVACY_URL,
} from '../../../config/legal';

/**
 * The agreement everyone passes through before using the app.
 *
 * ── Why this is a navigator branch and not a redirect from Splash ───────────
 *
 * The obvious build is to have SplashScreen `replace` to here instead of to
 * Welcome. That does not work, and the way it fails is silent.
 *
 * `RSCNavigator`'s `linking` config maps `invite/:code?`, `signup`, `signin`
 * and `welcome` as first-class signed-out routes. React Navigation resolves a
 * deep link straight to its target, so Splash never mounts and its redirect
 * never runs. The invite link is the primary buyer acquisition funnel — so the
 * single largest group of new users would have walked past the agreement
 * without ever seeing it, and nothing would have looked wrong.
 *
 * The gate therefore lives in the navigator: while acceptance is outstanding
 * this is the ONLY signed-out screen mounted, so there is no route for a deep
 * link to resolve to. The trade-off is below.
 *
 * ── Known limitation: a deep link that arrives at the gate is dropped ───────
 *
 * If someone taps an invite link on a device that has not accepted yet, the
 * target route does not exist, so the code is lost and they land here. After
 * accepting they get Welcome rather than the invite screen, and must tap the
 * link again.
 *
 * This is deliberate rather than overlooked. Deferred deep linking does not
 * work on either platform today — Firebase Dynamic Links shut down in August
 * 2025 — so a cold install from a link already arrives with no code at all,
 * which is why the realtor's share message includes the code as text. Building
 * URL-capture machinery here would protect a path that is broken upstream. If
 * install-time attribution is ever added (Branch, AppsFlyer), revisit this:
 * stash the pending code on acceptance and hand it to InviteScreen.
 *
 * ── Re-acceptance ───────────────────────────────────────────────────────────
 *
 * Bumping `LEGAL_VERSION` puts this back in front of everyone, signed in or
 * not. For signed-in users the navigator keeps `Account` mounted alongside it,
 * so declining to accept new terms cannot trap someone in an app that is still
 * billing them with no way to export their data or close their account.
 */
type Props = { navigation: NativeStackNavigationProp<any> };

export default function LegalGateScreen({ navigation }: Props) {
  const { acceptLegal, legalAccepted, logOut, user } = useAuth();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = (url: string) => { Linking.openURL(url).catch(() => {}); };

  const onAgree = async () => {
    setBusy(true);
    setError(null);
    try {
      await acceptLegal();
    } catch {
      // acceptLegal swallows its own Firestore failure; reaching here means
      // device storage itself failed, which would make the gate reappear on
      // next launch. Say so rather than opening a gate we cannot remember.
      setError('Could not save your response on this device. Please try again.');
      setBusy(false);
    }
  };

  // Shown when an existing user is being asked to accept a NEW version.
  const isReacceptance = !!user && !legalAccepted;

  return (
    <Gradient colors={Gradients.navyDeep} style={s.bg} direction="vertical">
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
          <Text style={s.emoji}>🔑</Text>
          <Text style={s.title}>
            {isReacceptance ? 'We\'ve Updated Our Terms' : 'Before You Start'}
          </Text>
          <Text style={s.sub}>
            {isReacceptance
              ? 'Please review and accept the updated terms to carry on.'
              : 'A short summary of how Ready Set Close works and what we do with your information.'}
          </Text>

          {!!error && (
            <View style={s.errorBanner}>
              <Text style={s.errorText}>{error}</Text>
            </View>
          )}

          <Card style={s.card}>
            {LEGAL_SUMMARY.map((section, i) => (
              <View key={section.heading} style={i > 0 ? s.sectionSpaced : undefined}>
                <Text style={s.cardTitle}>{section.heading}</Text>
                <Text style={s.body}>{section.body}</Text>
              </View>
            ))}

            <Text style={[s.body, s.footnote]}>
              This summary is for readability. The full User Agreement and
              Privacy Policy are the documents that apply.
            </Text>
          </Card>

          <View style={s.links}>
            <Text style={s.linkItem} onPress={() => open(TERMS_URL)}>
              Read the full User Agreement
            </Text>
            <Text style={s.linkItem} onPress={() => open(PRIVACY_URL)}>
              Read the full Privacy Policy
            </Text>
          </View>

          {busy ? (
            <ActivityIndicator color={Colors.gold} style={s.spinner} />
          ) : (
            <GoldButton label="I Agree" onPress={onAgree} />
          )}

          {/* A signed-in user being re-prompted must be able to decline and
              still act on their own account. Without these two the only options
              are agree or force-quit — and for a paying realtor that means an
              app that keeps billing them with no route to cancel or to delete,
              which is exactly what Guideline 5.1.1(v) exists to prevent. */}
          {isReacceptance && !busy && (
            <>
              <GhostButton
                label="Account & Data"
                onPress={() => navigation.navigate('Account')}
                style={s.secondary}
              />
              <GhostButton label="Sign Out" onPress={logOut} style={s.secondary} />
            </>
          )}

          <Text style={s.version}>Version {LEGAL_VERSION}</Text>
        </ScrollView>
      </SafeAreaView>
    </Gradient>
  );
}

const s = StyleSheet.create({
  bg:   { flex: 1, alignItems: 'stretch', justifyContent: 'flex-start' },
  safe: { flex: 1, width: '100%' },
  // flexGrow, not flex: centres when the content fits and scrolls when it does
  // not, so the Agree button stays reachable at large text sizes.
  content: { flexGrow: 1, justifyContent: 'center', padding: Spacing.xl },

  emoji: { fontSize: 48, textAlign: 'center' },
  title: {
    fontSize: 24, fontWeight: '800', color: Colors.white,
    textAlign: 'center', marginTop: 12,
  },
  sub: {
    fontSize: 14, color: 'rgba(255,255,255,0.65)', textAlign: 'center',
    marginTop: 10, marginBottom: 24, lineHeight: 20,
  },

  errorBanner: {
    backgroundColor: 'rgba(214,69,65,0.15)', borderRadius: 10,
    padding: Spacing.md, marginBottom: Spacing.lg,
  },
  errorText: { color: '#FFD9D7', fontSize: 13, lineHeight: 18 },

  card:          { padding: Spacing.xl, marginBottom: Spacing.lg },
  cardTitle:     { fontSize: 16, fontWeight: '800', color: Colors.navy, marginBottom: 6 },
  body:          { fontSize: 14, color: Colors.text, lineHeight: 20 },
  sectionSpaced: { marginTop: Spacing.lg },
  footnote:      { marginTop: Spacing.lg, color: Colors.textMuted, fontSize: 13 },

  links:    { marginBottom: Spacing.xl, gap: 10 },
  linkItem: {
    color: Colors.gold, fontSize: 14, fontWeight: '600', textAlign: 'center',
    textDecorationLine: 'underline',
  },

  spinner:   { marginVertical: Spacing.md },
  secondary: { marginTop: 10 },
  version: {
    fontSize: 11, color: 'rgba(255,255,255,0.4)', textAlign: 'center',
    marginTop: Spacing.lg,
  },
});
