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
 * Shown when a signed-in account holds a role the platform no longer runs.
 *
 * Today that means `inspector`: Ready Set Close now sells to realtors and
 * vendors only. The role was removed from the app, but accounts carrying it
 * still exist in Firestore, and removing it opened a trap for them:
 *
 *   `ROLES_REQUIRING_APPROVAL` no longer lists the role, so `awaitingApproval`
 *   and `isRejected` are both false. The account therefore skips the pending
 *   and declined screens and falls into the shared professional branch of
 *   RSCNavigator, where no dashboard is registered for it. The first screen in
 *   that branch is Pricing — whose back control is a no-op, because it is the
 *   bottom of the stack, and whose only action navigates to `SignUp`, which is
 *   not registered while signed in. No sign-out, and no reachable route to
 *   Account & Data, which App Store Guideline 5.1.1(v) requires for account
 *   deletion.
 *
 * So this screen exists to give those accounts a destination with two real
 * exits: sign out, or contact support to be moved across. It follows the same
 * shape as ApplicationDeclined / AccountSuspended.
 *
 * The migration itself is server-side (`setUserRole`, which now mints the
 * target role's id — an already-approved account cannot get one from
 * `approveUser`, which short-circuits on `approved === true`). Once no account
 * carries a retired role, this screen becomes unreachable and can go.
 */
export default function RoleRetiredScreen() {
  const { appUser, logOut } = useAuth();

  const contactSupport = () => {
    const subject = encodeURIComponent('Moving my account');
    const body = encodeURIComponent(
      `Account: ${appUser?.email ?? ''}\n`
      + `Role: ${appUser?.role ?? ''}\n\n`
      + 'I would like to move my account across.',
    );
    Linking.openURL(`mailto:${SUPPORT_EMAIL}?subject=${subject}&body=${body}`).catch(() => {});
  };

  return (
    <Gradient colors={Gradients.navyDeep} style={s.bg} direction="vertical">
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={s.center} showsVerticalScrollIndicator={false}>
          <Text style={s.emoji}>🔑</Text>
          <Text style={s.title}>This Account Type Has Ended</Text>
          <Text style={s.sub}>
            Ready Set Close now works with realtors and vendors only.
          </Text>

          <Card style={s.card}>
            <Text style={s.cardTitle}>What this means for you</Text>
            <Text style={s.body}>
              The home inspector programme has closed, so there is no dashboard
              for {appUser?.email ?? 'this account'} any more.
            </Text>
            <Text style={[s.body, s.spaced]}>
              Nothing has been deleted. Your buyers, invites and records are all
              still here. If you also work as a realtor, support can move your
              account across and keep them attached to you.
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
