import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  Alert, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { httpsCallable } from 'firebase/functions';
import { functions as firebaseFunctions } from '../../config/firebase';
import { Colors } from '../../theme/colors';

type Plan = 'basic' | 'pro';
type Props = {
  navigation: NativeStackNavigationProp<any>;
  route?: { params?: { plan?: string } };
};

/**
 * Legacy HomeHub subscription screen.
 *
 * Unreachable in the shipping app — `App.tsx` mounts `RSCNavigator` only, and
 * RSC sells its plans from `screens/rsc/PricingScreen`. It is kept so the legacy
 * `VendorNavigator` still resolves every route it declares.
 *
 * It used to drive `@stripe/stripe-react-native`'s payment sheet. That native
 * module was removed: its version did not match Expo SDK 54, it was missing its
 * `react-native-webview` peer, and shipping an unused payment SDK adds native
 * surface and store scrutiny for no benefit. Checkout now runs on Stripe's
 * hosted page, which needs nothing but `Linking`.
 */
const PLANS: Record<Plan, { label: string; emoji: string; planKey: string }> = {
  basic: { label: 'Basic Plan', emoji: '📦', planKey: 'basic' },
  pro:   { label: 'Pro Plan',   emoji: '⭐', planKey: 'premium' },
};

export default function PaymentSetupScreen({ navigation, route }: Props) {
  const { plan: routePlan } = (route?.params || {}) as { plan?: string };
  const [plan, setPlan] = useState<Plan>(routePlan === 'pro' ? 'pro' : 'basic');
  const [loading, setLoading] = useState(false);

  const selected = PLANS[plan];

  const handleSubscribe = async () => {
    setLoading(true);
    try {
      // Only the plan key crosses the wire; the amount is looked up server-side.
      const createCheckoutSession = httpsCallable<{ plan: string }, { url?: string }>(
        firebaseFunctions, 'createCheckoutSession',
      );
      const { data } = await createCheckoutSession({ plan: selected.planKey });
      if (!data?.url) throw new Error('Checkout is unavailable right now.');
      await Linking.openURL(data.url);
    } catch (err) {
      Alert.alert(
        'Could not start checkout',
        err instanceof Error ? err.message : 'Please try again in a moment.',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.content}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.back}>‹  Back</Text>
        </TouchableOpacity>

        <Text style={styles.title}>Choose your plan</Text>

        {(Object.keys(PLANS) as Plan[]).map((key) => {
          const p = PLANS[key];
          const active = key === plan;
          return (
            <TouchableOpacity
              key={key}
              style={[styles.planRow, active && styles.planRowActive]}
              activeOpacity={0.8}
              onPress={() => setPlan(key)}
            >
              <Text style={styles.planEmoji}>{p.emoji}</Text>
              <Text style={styles.planLabel}>{p.label}</Text>
              {active && <Text style={styles.check}>✓</Text>}
            </TouchableOpacity>
          );
        })}

        {loading ? (
          <ActivityIndicator color={Colors.gold} style={styles.spinner} />
        ) : (
          <TouchableOpacity
            style={styles.cta}
            activeOpacity={0.85}
            onPress={() => { void handleSubscribe(); }}
          >
            <Text style={styles.ctaText}>Continue to checkout</Text>
          </TouchableOpacity>
        )}

        <Text style={styles.note}>
          Checkout opens in your browser. You can cancel any time.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 20 },

  back:  { fontSize: 15, color: Colors.textMuted, marginBottom: 16 },
  title: { fontSize: 24, fontWeight: '800', color: Colors.navy, marginBottom: 20 },

  planRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    backgroundColor: Colors.card, borderRadius: 12, padding: 16,
    borderWidth: 2, borderColor: 'transparent', marginBottom: 12,
  },
  planRowActive: { borderColor: Colors.gold },
  planEmoji: { fontSize: 22 },
  planLabel: { flex: 1, fontSize: 15, fontWeight: '700', color: Colors.navy },
  check:     { fontSize: 16, fontWeight: '800', color: Colors.success },

  cta: {
    backgroundColor: Colors.navy, borderRadius: 12,
    paddingVertical: 15, alignItems: 'center', marginTop: 8,
  },
  ctaText: { fontSize: 15, fontWeight: '800', color: Colors.white },
  spinner: { paddingVertical: 20 },

  note: {
    fontSize: 12, color: Colors.textMuted, textAlign: 'center',
    marginTop: 14, lineHeight: 17,
  },
});
