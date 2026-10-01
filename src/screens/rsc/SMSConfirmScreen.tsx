import React, { useRef, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Animated, Easing,
  ActivityIndicator, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { Colors, Gradients, Radius, Shadow } from '../../theme/colors';
import { Gradient, Card, GoldButton, OutlineButton } from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import AsyncState from '../../components/rsc/AsyncState';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../config/firebase';
import { useService, useBuyerProfile } from '../../hooks/useRscData';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route:      RouteProp<any>;
};

type Reply = 'none' | 'yes' | 'no';

export default function SMSConfirmScreen({ navigation, route }: Props) {
  const insets    = useSafeAreaInsets();
  const serviceId = (route.params as any)?.serviceId as string | undefined;
  const { data: service, loading, error, reload } = useService(serviceId);
  const buyer = useBuyerProfile();

  const [reply, setReply] = useState<Reply>('none');
  const [sending, setSending] = useState(false);
  const resultFade = useRef(new Animated.Value(0)).current;
  const resultRise = useRef(new Animated.Value(12)).current;

  const revealResult = () => {
    Animated.parallel([
      Animated.timing(resultFade, { toValue: 1, duration: 320, useNativeDriver: true }),
      Animated.timing(resultRise, {
        toValue: 0, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: true,
      }),
    ]).start();
  };

  /**
   * Confirm — or decline — the quote request.
   *
   * "Yes" creates a real lead through `requestQuote`. This used to be an
   * animation and nothing else: it set `reply` and told the buyer "Your info has
   * been sent" while writing nothing, so the vendor's inbox stayed empty and the
   * $30 conversion fee never fired.
   *
   * The success card is only revealed after the callable resolves, so the app
   * never claims a vendor was contacted when it failed.
   */
  const send = async (answer: Exclude<Reply, 'none'>) => {
    if (answer === 'no') {
      setReply('no');
      revealResult();
      return;
    }

    if (!serviceId) return;
    setSending(true);
    try {
      const call = httpsCallable<
        { serviceId: string },
        { ok: boolean; leadId: string; alreadyRequested: boolean }
      >(functions, 'requestQuote');
      const { data } = await call({ serviceId });

      setReply('yes');
      revealResult();

      if (data.alreadyRequested) {
        Alert.alert(
          'Already requested',
          `${service?.vendor || 'This vendor'} already has your request and will be in touch.`,
        );
      }
    } catch (e) {
      Alert.alert(
        'Could not send your request',
        e instanceof Error ? e.message : 'Please check your connection and try again.',
      );
    } finally {
      setSending(false);
    }
  };

  // The whole screen is about one vendor, so there is nothing meaningful to show
  // until it resolves.
  if (loading || error || !service) {
    return (
      <View style={styles.root}>
        <ScreenHeader
          title="Quote Requested!"
          subtitle="We've sent you a confirmation text"
          onBack={() => navigation.goBack()}
        />
        <AsyncState
          loading={loading}
          error={error}
          empty={!service}
          emptyIcon="🔧"
          emptyText="We couldn't find that vendor."
          onRetry={reload}
        >
          {null}
        </AsyncState>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Quote Requested!"
        subtitle="We've sent you a confirmation text"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Check-your-phone prompt */}
        <Card style={styles.promptCard}>
          <Text style={styles.promptEmoji}>📱</Text>
          <Text style={styles.promptTitle}>Check Your Phone!</Text>
          <Text style={styles.promptSub}>
            We sent a confirmation to {buyer.phone || 'your phone'}
          </Text>
        </Card>

        {/* Simulated SMS thread */}
        <Card>
          <View style={styles.smsHeader}>
            <View style={styles.smsAvatar}>
              <Text style={styles.smsAvatarText}>RSC</Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.smsName}>Ready Set Close</Text>
              <Text style={styles.smsNumber}>+1 (800) 555-7272</Text>
            </View>
          </View>

          <Text style={styles.smsTimestamp}>Today · 9:41 AM</Text>

          <View style={styles.bubbleIn}>
            <Text style={styles.bubbleInText}>
              Hi {buyer.firstName || 'there'}! 👋 You've been connected with {service.vendor} through
              Ready Set Close.
            </Text>
          </View>

          <View style={styles.bubbleIn}>
            <Text style={styles.bubbleInText}>
              Reply <Text style={styles.bold}>Y</Text> to confirm your interest and receive your
              ${service.discount} discount, or <Text style={styles.bold}>N</Text> to decline.
            </Text>
          </View>

          {/* The buyer's reply */}
          {reply !== 'none' && (
            <View style={styles.bubbleOut}>
              <Text style={styles.bubbleOutText}>{reply === 'yes' ? 'Y' : 'N'}</Text>
            </View>
          )}

          {/* Reply buttons */}
          {reply === 'none' && (
            sending ? (
              <ActivityIndicator color={Colors.gold} style={styles.sending} />
            ) : (
              <View style={styles.replyRow}>
                <TouchableOpacity
                  style={[styles.replyBtn, styles.replyYes]}
                  activeOpacity={0.8}
                  onPress={() => { void send('yes'); }}
                >
                  <Text style={styles.replyYesText}>Y — Yes!</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.replyBtn, styles.replyNo]}
                  activeOpacity={0.8}
                  onPress={() => { void send('no'); }}
                >
                  <Text style={styles.replyNoText}>N — No thanks</Text>
                </TouchableOpacity>
              </View>
            )
          )}
        </Card>

        {/* Outcome */}
        {reply !== 'none' && (
          <Animated.View style={{ opacity: resultFade, transform: [{ translateY: resultRise }] }}>
            {reply === 'yes' ? (
              <Card style={styles.resultCardYes}>
                <Text style={styles.resultEmoji}>🎉</Text>
                <Text style={styles.resultTitle}>You're Connected!</Text>
                <Text style={styles.resultBody}>
                  Your request has gone to {service.vendor || 'the vendor'}. They'll be in
                  touch to arrange a quote.
                </Text>
                <Gradient colors={Gradients.gold} style={styles.confirmPill} direction="horizontal">
                  <Text style={styles.confirmPillText}>
                    ${service.discount} Discount Confirmed ✓
                  </Text>
                </Gradient>
              </Card>
            ) : (
              <Card style={styles.resultCardNo}>
                <Text style={styles.resultEmoji}>👍</Text>
                <Text style={styles.resultTitle}>No Problem</Text>
                <Text style={styles.resultBody}>
                  We won't share your info with {service.vendor}. Your ${service.discount}
                  {' '}discount stays available if you change your mind.
                </Text>
              </Card>
            )}

            <GoldButton
              label="Back to Services"
              onPress={() => navigation.navigate('BuyerTabs')}
              style={{ marginTop: 4 }}
            />
            {reply === 'yes' && (
              <OutlineButton
                label="View My Deals"
                onPress={() => navigation.navigate('BuyerTabs', { screen: 'Deals' })}
                style={{ marginTop: 10 }}
              />
            )}
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sending: { paddingVertical: 18 },

  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  promptCard:  { alignItems: 'center', paddingVertical: 22 },
  promptEmoji: { fontSize: 40 },
  promptTitle: { fontSize: 18, fontWeight: '800', color: Colors.navy, marginTop: 10 },
  promptSub:   { fontSize: 13, color: Colors.textMuted, marginTop: 5, textAlign: 'center' },

  smsHeader: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    paddingBottom: 12, marginBottom: 12,
    borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  smsAvatar: {
    width: 38, height: 38, borderRadius: 19,
    backgroundColor: Colors.navy,
    alignItems: 'center', justifyContent: 'center',
  },
  smsAvatarText: { color: Colors.gold, fontSize: 11, fontWeight: '800' },
  smsName:       { fontSize: 13.5, fontWeight: '800', color: Colors.navy },
  smsNumber:     { fontSize: 11, color: Colors.textMuted, marginTop: 1 },

  smsTimestamp: {
    fontSize: 10.5, color: Colors.textMuted, textAlign: 'center',
    marginBottom: 12, fontWeight: '600',
  },

  bubbleIn: {
    backgroundColor: Colors.background,
    borderRadius: 16, borderBottomLeftRadius: 4,
    padding: 12, marginBottom: 8,
    maxWidth: '88%', alignSelf: 'flex-start',
  },
  bubbleInText: { fontSize: 13, color: Colors.text, lineHeight: 19 },
  bold:         { fontWeight: '800', color: Colors.navy },

  bubbleOut: {
    backgroundColor: Colors.navy,
    borderRadius: 16, borderBottomRightRadius: 4,
    paddingVertical: 10, paddingHorizontal: 18,
    marginTop: 4, alignSelf: 'flex-end',
  },
  bubbleOutText: { fontSize: 15, color: Colors.white, fontWeight: '800' },

  replyRow: { flexDirection: 'row', gap: 10, marginTop: 14 },
  replyBtn: { flex: 1, borderRadius: Radius.sm, paddingVertical: 12, alignItems: 'center' },
  replyYes: { backgroundColor: Colors.success },
  replyNo:  { backgroundColor: Colors.background, borderWidth: 1.5, borderColor: Colors.border },
  replyYesText: { color: Colors.white, fontSize: 13, fontWeight: '800' },
  replyNoText:  { color: Colors.textMuted, fontSize: 13, fontWeight: '800' },

  resultCardYes: { alignItems: 'center', paddingVertical: 24, borderLeftWidth: 4, borderLeftColor: Colors.success },
  resultCardNo:  { alignItems: 'center', paddingVertical: 24, borderLeftWidth: 4, borderLeftColor: Colors.border },
  resultEmoji:   { fontSize: 40 },
  resultTitle:   { fontSize: 19, fontWeight: '800', color: Colors.navy, marginTop: 10 },
  resultBody:    { fontSize: 13, color: Colors.textMuted, textAlign: 'center', marginTop: 8, lineHeight: 20 },

  confirmPill:     { borderRadius: Radius.pill, marginTop: 16, paddingVertical: 9, paddingHorizontal: 18 },
  confirmPillText: { color: Colors.navy, fontSize: 12.5, fontWeight: '800' },
});
