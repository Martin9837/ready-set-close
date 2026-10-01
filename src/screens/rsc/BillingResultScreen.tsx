import React, { useEffect, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { Colors, Spacing, Gradients } from '../../theme/colors';
import { Gradient, Card, GoldButton, GhostButton } from '../../components/rsc';
import { useAuth } from '../../context/AuthContext';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route:      RouteProp<any>;
};

/**
 * Where Stripe's hosted checkout comes back to.
 *
 * `createCheckoutSession` sends the customer to
 * `${APP_URL}/billing/success?session_id=…` or `${APP_URL}/billing/cancelled`.
 * Neither path was in the linking config, so the paid flow simply ended: the
 * customer finished paying and landed on a 404 in their browser with no route
 * back into the app, and no confirmation that anything had happened.
 *
 * The subscription itself is applied by the `stripeWebhook`, not here — this
 * screen never decides entitlement. It refreshes the profile so the dashboard
 * reflects whatever the webhook has already written, and is honest about the
 * short delay when the webhook has not landed yet.
 */
export default function BillingResultScreen({ navigation, route }: Props) {
  const outcome = (route.params as { outcome?: string } | undefined)?.outcome;
  const succeeded = outcome !== 'cancelled';

  const { refreshUser } = useAuth();
  const [checking, setChecking] = useState(succeeded);

  useEffect(() => {
    if (!succeeded) return;
    let cancelled = false;

    /**
     * Poll briefly for the webhook.
     *
     * Stripe delivers `checkout.session.completed` out of band, so the plan is
     * usually written within a second or two of the redirect — but not always
     * before it. Polling a few times is the difference between "your plan is
     * active" and a dashboard that still says "No active plan".
     */
    (async () => {
      for (let i = 0; i < 6; i++) {
        const user = await refreshUser();
        const rate = (user as unknown as Record<string, unknown> | null)?.subscriptionRate;
        if (cancelled) return;
        if (typeof rate === 'number' && rate > 0) break;
        await new Promise((r) => setTimeout(r, 1500));
      }
      if (!cancelled) setChecking(false);
    })();

    return () => { cancelled = true; };
  }, [succeeded, refreshUser]);

  return (
    <Gradient colors={Gradients.navyDeep} style={s.bg} direction="vertical">
      <SafeAreaView style={s.safe} edges={['top', 'bottom']}>
        <ScrollView contentContainerStyle={s.center} showsVerticalScrollIndicator={false}>
          <Text style={s.emoji}>{succeeded ? '🎉' : '👋'}</Text>
          <Text style={s.title}>
            {succeeded ? 'Payment received' : 'Checkout cancelled'}
          </Text>
          <Text style={s.sub}>
            {succeeded
              ? 'Thanks — your subscription is being activated.'
              : 'Nothing was charged. You can pick a plan whenever you are ready.'}
          </Text>

          {succeeded && (
            <Card style={s.card}>
              {checking ? (
                <>
                  <ActivityIndicator color={Colors.gold} />
                  <Text style={[s.body, s.centred]}>
                    Confirming with our payment provider…
                  </Text>
                </>
              ) : (
                <Text style={s.body}>
                  Your plan is active. If your dashboard still shows the old plan,
                  pull to refresh in a moment — confirmations can take up to a
                  minute to arrive.
                </Text>
              )}
            </Card>
          )}

          <GoldButton
            label="Back to my dashboard"
            onPress={() => navigation.popToTop()}
          />
          {!succeeded && (
            <GhostButton
              label="See plans again"
              onPress={() => navigation.navigate('Pricing')}
              style={s.secondary}
            />
          )}
        </ScrollView>
      </SafeAreaView>
    </Gradient>
  );
}

const s = StyleSheet.create({
  bg:   { flex: 1, alignItems: 'stretch', justifyContent: 'flex-start' },
  safe: { flex: 1, width: '100%' },
  // flexGrow, not flex: centres when it fits, scrolls when it does not.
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
  card:      { padding: Spacing.xl, marginBottom: Spacing.xl, alignItems: 'center' },
  body:      { fontSize: 14, color: Colors.text, lineHeight: 20 },
  centred:   { textAlign: 'center', marginTop: 12 },
  secondary: { marginTop: 10 },
});
