import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, Linking,
  ActivityIndicator,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../config/firebase';
import { Colors, Gradients, Radius, Shadow } from '../../theme/colors';
import { Gradient, GoldButton, NavyButton } from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import { REALTOR_PLANS, VENDOR_PLANS, Plan } from '../../data/rscData';
import { useAuth } from '../../context/AuthContext';

/**
 * Where the hosted legal documents live. `legal/PRIVACY_POLICY.md` and
 * `legal/TERMS_OF_SERVICE.md` in this repo are the source; they must be
 * published at these URLs before submission.
 */
const LEGAL_BASE = 'https://readysetclose.app';

type Props = { navigation: NativeStackNavigationProp<any> };
type Tab   = 'realtor' | 'vendor';

const TABS: { key: Tab; label: string }[] = [
  { key: 'realtor', label: 'Realtor' },
  { key: 'vendor',  label: 'Vendor' },
];

export default function PricingScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('realtor');
  const { appUser } = useAuth();
  const [busyPlan, setBusyPlan] = useState<string | null>(null);

  const plans: Plan[] = tab === 'vendor' ? VENDOR_PLANS : REALTOR_PLANS;

  const openLegal = (which: 'terms' | 'privacy') => {
    Linking.openURL(`${LEGAL_BASE}/${which}`).catch(() => {
      Alert.alert('Could not open', `Visit ${LEGAL_BASE}/${which} in your browser.`);
    });
  };

  /**
   * Checkout runs on Stripe's hosted page rather than in-app.
   *
   * The client sends only the plan key — `createCheckoutSession` looks up the
   * price server-side, so a tampered client cannot buy Tier 1 at the Page 2
   * price. These are business services delivered outside the app (lead
   * generation and territory placement sold to realtors and vendors), which is
   * why external payment applies rather than IAP.
   */
  const subscribe = async (plan: Plan) => {
    if (!appUser) {
      // A prospect can read pricing before signing up, so send them to create
      // the account first rather than failing an unauthenticated callable.
      navigation.navigate('SignUp', { role: tab });
      return;
    }

    setBusyPlan(plan.key);
    try {
      const call = httpsCallable<{ plan: string }, { url?: string }>(
        functions, 'createCheckoutSession',
      );
      const { data } = await call({ plan: plan.key });
      if (!data?.url) throw new Error('Checkout is unavailable right now.');
      await Linking.openURL(data.url);
    } catch (e) {
      Alert.alert(
        'Could not start checkout',
        e instanceof Error ? e.message : 'Please try again in a moment.',
      );
    } finally {
      setBusyPlan(null);
    }
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Plans & Pricing"
        subtitle="Flexible options for every role"
        onBack={() => navigation.goBack()}
      />

      {/* Segmented control */}
      <View style={styles.tabBar}>
        {TABS.map((t) => {
          const active = t.key === tab;
          return (
            <TouchableOpacity
              key={t.key}
              style={[styles.tab, active && styles.tabActive]}
              activeOpacity={0.8}
              onPress={() => setTab(t.key)}
            >
              <Text style={[styles.tabLabel, active && styles.tabLabelActive]}>{t.label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Vendor-only explainer */}
        {tab === 'vendor' && (
          <Gradient colors={Gradients.navy} style={styles.explainer} direction="horizontal">
            <View style={styles.explainerInner}>
              <Text style={styles.explainerEmoji}>🏆</Text>
              <Text style={styles.explainerTitle}>Exclusive Territory Model</Text>
              <Text style={styles.explainerSub}>
                One vendor per service per market — no bidding wars
              </Text>
            </View>
          </Gradient>
        )}

        {plans.map((plan) => (
          <View
            key={plan.name}
            style={[styles.planCard, plan.featured && styles.planCardFeatured]}
          >
            {plan.featured && (
              <Gradient colors={Gradients.gold} style={styles.ribbon} direction="horizontal">
                <Text style={styles.ribbonText}>MOST POPULAR</Text>
              </Gradient>
            )}

            <Text style={styles.planName}>{plan.name}</Text>

            <View style={styles.priceRow}>
              <Text style={styles.priceAmount}>${plan.price}</Text>
              <Text style={styles.priceUnit}>{plan.unit}</Text>
            </View>

            {plan.bestFor && (
              <Text style={styles.bestFor}>
                <Text style={styles.bestForLabel}>Best for: </Text>{plan.bestFor}
              </Text>
            )}

            <View style={styles.features}>
              {plan.features.map((f) => (
                <View key={f} style={styles.featureRow}>
                  <Text style={styles.check}>✓</Text>
                  <Text style={styles.featureText}>{f}</Text>
                </View>
              ))}
            </View>

            {busyPlan === plan.key ? (
              <ActivityIndicator color={Colors.gold} style={styles.ctaSpinner} />
            ) : plan.featured ? (
              <GoldButton
                label={plan.cta}
                onPress={() => { void subscribe(plan); }}
                disabled={busyPlan !== null}
              />
            ) : (
              <NavyButton
                label={plan.cta}
                onPress={() => { void subscribe(plan); }}
                disabled={busyPlan !== null}
              />
            )}
          </View>
        ))}

        {/*
          Guideline 3.1.2: the binary must state the subscription length and
          price per period, and carry working Terms of Use and Privacy Policy
          links. The previous copy was only "Cancel anytime".
        */}
        <Text style={styles.footnote}>
          All plans are billed monthly and renew automatically until cancelled.
          Your first month is free — cancel before it ends and you are not
          charged. Manage or cancel any time from Account & Data.
        </Text>
        <View style={styles.legalRow}>
          <TouchableOpacity onPress={() => openLegal('terms')}>
            <Text style={styles.legalLink}>Terms of Use</Text>
          </TouchableOpacity>
          <Text style={styles.legalDot}>·</Text>
          <TouchableOpacity onPress={() => openLegal('privacy')}>
            <Text style={styles.legalLink}>Privacy Policy</Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  tabBar: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  tab:            { flex: 1, paddingVertical: 14, alignItems: 'center', borderBottomWidth: 3, borderBottomColor: 'transparent' },
  tabActive:      { borderBottomColor: Colors.gold },
  tabLabel:       { fontSize: 13.5, fontWeight: '700', color: Colors.textMuted },
  tabLabelActive: { color: Colors.navy, fontWeight: '800' },

  content: { padding: 16 },

  explainer:      { borderRadius: Radius.md, marginBottom: 16 },
  explainerInner: { padding: 18, width: '100%', alignItems: 'center' },
  explainerEmoji: { fontSize: 28, marginBottom: 6 },
  explainerTitle: { fontSize: 15.5, fontWeight: '800', color: Colors.gold },
  explainerSub:   { fontSize: 12.5, color: 'rgba(255,255,255,0.75)', marginTop: 4, textAlign: 'center', lineHeight: 18 },

  planCard: {
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    padding: 20,
    marginBottom: 14,
    borderWidth: 2, borderColor: 'transparent',
    ...Shadow.card,
  },
  planCardFeatured: { borderColor: Colors.gold, ...Shadow.lg },

  ribbon: {
    alignSelf: 'flex-start',
    borderRadius: Radius.pill,
    paddingVertical: 4, paddingHorizontal: 12,
    marginBottom: 12,
  },
  ribbonText: { fontSize: 9.5, fontWeight: '800', color: Colors.navy, letterSpacing: 0.6 },

  planName: { fontSize: 17, fontWeight: '800', color: Colors.navy },

  priceRow:    { flexDirection: 'row', alignItems: 'flex-end', gap: 4, marginTop: 6, marginBottom: 4 },
  priceAmount: { fontSize: 34, fontWeight: '800', color: Colors.navy, letterSpacing: -1 },
  priceUnit:   { fontSize: 13, color: Colors.textMuted, fontWeight: '600', paddingBottom: 5 },

  bestFor:      { fontSize: 12, color: Colors.textMuted, lineHeight: 18, marginTop: 4 },
  bestForLabel: { fontWeight: '800', color: Colors.navy },

  features:    { marginVertical: 16, gap: 3 },
  featureRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 4 },
  check:       { color: Colors.success, fontSize: 13.5, fontWeight: '800' },
  featureText: { flex: 1, fontSize: 13, color: Colors.text, lineHeight: 19 },

  ctaSpinner: { paddingVertical: 13 },

  legalRow: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 8, paddingTop: 6,
  },
  legalLink: {
    fontSize: 12.5, color: Colors.navy, fontWeight: '700',
    textDecorationLine: 'underline',
    // Vertical padding gives a ~44pt target without moving the text.
    paddingVertical: 12,
  },
  legalDot: { fontSize: 12.5, color: Colors.textMuted },

  footnote: {
    fontSize: 11.5, color: Colors.textMuted, textAlign: 'center',
    marginTop: 6, lineHeight: 17,
  },
});
