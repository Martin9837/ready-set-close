import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { Colors, Gradients, Radius, Shadow } from '../../theme/colors';
import { Gradient, Card, GoldButton, Stars, Badge, InfoRow } from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import AsyncState from '../../components/rsc/AsyncState';
import { useService } from '../../hooks/useRscData';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route:      RouteProp<any>;
};

export default function VendorDetailScreen({ navigation, route }: Props) {
  const insets    = useSafeAreaInsets();
  const serviceId = (route.params as any)?.serviceId as string | undefined;
  const { data: service, loading, error, reload } = useService(serviceId);

  // This screen is one vendor's profile — with no vendor there is nothing to
  // show, so surface the state instead of falling back to an unrelated one.
  if (loading || error || !service) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Vendor" onBack={() => navigation.goBack()} />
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
      <ScreenHeader title={service.vendor} onBack={() => navigation.goBack()}>
        <Text style={styles.tagline}>{service.tagline}</Text>
        <View style={styles.ratingRow}>
          <Stars rating={service.rating} reviews={service.reviews} />
          {service.verified && (
            <Badge label="VERIFIED" color={Colors.navy} bg={Colors.gold} />
          )}
        </View>
      </ScreenHeader>

      {/* Closing-gift banner */}
      <Gradient colors={Gradients.gold} style={styles.giftBanner} direction="horizontal">
        <View style={styles.giftInner}>
          <Text style={styles.giftEmoji}>🎁</Text>
          <View style={{ flex: 1 }}>
            <Text style={styles.giftAmount}>${service.discount} OFF</Text>
            <Text style={styles.giftLabel}>
              Closing Gift — Exclusive{'\n'}for RSC Buyers
            </Text>
          </View>
          <Text style={styles.giftEmoji}>🏆</Text>
        </View>
      </Gradient>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Big service icon */}
        <Gradient colors={Gradients.navy} style={styles.heroIcon} direction="diagonal">
          <Text style={{ fontSize: 44 }}>{service.icon}</Text>
        </Gradient>

        <Card>
          <Text style={styles.cardTitle}>About {service.vendor.split(' ')[0]}</Text>
          <Text style={styles.cardBody}>{service.about}</Text>
        </Card>

        <Card>
          <Text style={styles.cardTitle}>What They Offer</Text>
          {service.offerings.map((o) => (
            <View key={o} style={styles.offerRow}>
              <Text style={styles.check}>✓</Text>
              <Text style={styles.offerText}>{o}</Text>
            </View>
          ))}
        </Card>

        <Card>
          <Text style={styles.cardTitle}>Details</Text>
          <InfoRow label="Phone"        value={service.phone} />
          <InfoRow label="Service Area" value={service.serving} />
          <InfoRow label="In Business"  value={`Since ${service.since}`} />
          <InfoRow label="Rating"       value={`${service.rating} / 5.0 (${service.reviews})`} last />
        </Card>

        <GoldButton
          label={`Get Quote — Save $${service.discount}`}
          onPress={() => navigation.navigate('SMSConfirm', { serviceId: service.id })}
        />

        <Text style={styles.disclaimer}>
          Requesting a quote shares your name, phone, and address with {service.vendor}.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  tagline:    { color: 'rgba(255,255,255,0.7)', fontSize: 13, marginTop: 4 },
  ratingRow:  { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 10 },

  // Full-bleed, flush under the navy header — matches the demo's gift bar.
  giftBanner: { borderRadius: 0 },
  giftInner:  { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, width: '100%' },
  giftEmoji:  { fontSize: 26 },
  giftAmount: { fontSize: 20, fontWeight: '800', color: Colors.navy },
  giftLabel:  { fontSize: 11, fontWeight: '700', color: 'rgba(26,39,68,0.75)', lineHeight: 15, marginTop: 2 },

  content: { padding: 16 },

  heroIcon: {
    width: 88, height: 88, borderRadius: 22,
    alignSelf: 'center', marginBottom: 18,
    ...Shadow.lg,
  },

  cardTitle: { fontSize: 15, fontWeight: '800', color: Colors.navy, marginBottom: 10 },
  cardBody:  { fontSize: 13, color: Colors.textMuted, lineHeight: 20 },

  offerRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 5 },
  check:     { color: Colors.success, fontSize: 14, fontWeight: '800' },
  offerText: { flex: 1, fontSize: 13, color: Colors.text, lineHeight: 19 },

  disclaimer: {
    fontSize: 11, color: Colors.textMuted, textAlign: 'center',
    marginTop: 14, lineHeight: 16,
  },
});
