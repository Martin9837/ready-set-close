import React from 'react';
import {
  Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients, Radius } from '../../theme/colors';
import {
  Gradient, Card, StatTile, Badge, Avatar, GoldButton, OutlineButton,
} from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import AsyncState from '../../components/rsc/AsyncState';
import { useRealtorDashboard } from '../../hooks/useRscData';
import { useAuth } from '../../context/AuthContext';
import { useInvite } from '../../hooks/useInvite';

type Props = { navigation: NativeStackNavigationProp<any> };

const STATUS_STYLE: Record<string, { color: string; bg: string }> = {
  Active:  { color: Colors.success, bg: Colors.successLight },
  Closing: { color: Colors.warning, bg: Colors.warningLight },
  Closed:  { color: Colors.textMuted, bg: Colors.border },
};

export default function RealtorDashboardScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data: d, loading, error, reload } = useRealtorDashboard();
  const { logOut } = useAuth();
  const { inviteBuyer, busy: inviting } = useInvite();

  // A signed-in professional's stack holds only this screen, so this footer is
  // their only way out of the app — and the only route to account deletion.
  const confirmSignOut = () => {
    Alert.alert('Sign Out', 'You will need to sign in again to see your dashboard.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => { void logOut(); } },
    ]);
  };

  if (loading || error || !d) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Realtor Dashboard 🏡" />
        <AsyncState
          loading={loading}
          error={error}
          empty={!d}
          emptyIcon="🏡"
          emptyText="We couldn't load your dashboard."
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
        title="Realtor Dashboard 🏡"
        subtitle={[d.name, d.brokerage.replace(' Realty', '')].filter(Boolean).join(' · ')}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Identity + plan */}
        <Card>
          <View style={styles.identityRow}>
            <Avatar initials={d.initials} size={48} />
            <View style={{ flex: 1 }}>
              <Text style={styles.name}>{d.name}</Text>
              <Text style={styles.brokerage}>{d.brokerage}</Text>
            </View>
            {/*
              A star on gold reads as "premium". An account with no subscription
              gets a muted badge instead, so the chrome does not assert a plan the
              professional has not bought.
            */}
            {d.subscription.rate > 0 ? (
              <Badge label={`⭐ ${d.subscription.plan}`} color={Colors.navy} bg={Colors.gold} />
            ) : (
              <Badge label="No plan" color={Colors.textMuted} bg={Colors.border} />
            )}
          </View>
          <Text style={styles.planMeta}>
            {d.subscription.rate <= 0
              ? 'No active plan yet'
              : `$${d.subscription.rate}/month`}
            {d.subscription.rate > 0 && d.subscription.activeSince
              ? ` · Active since ${d.subscription.activeSince}`
              : ''}
          </Text>
        </Card>

        {/* Stats */}
        <View style={styles.statGrid}>
          {d.stats.map((s) => (
            <StatTile key={s.label} icon={s.icon} value={s.value} label={s.label} />
          ))}
        </View>

        {/* Attribution highlight */}
        <Gradient colors={Gradients.gold} style={styles.attribution} direction="horizontal">
          <View style={styles.attributionInner}>
            <Text style={styles.attributionLabel}>⭐ Premium Attribution</Text>
            <Text style={styles.attributionValue}>{d.attribution} new buyers</Text>
            <Text style={styles.attributionSub}>
              have seen your profile this month through RSC organic reach
            </Text>
          </View>
        </Gradient>

        {/* Buyer pipeline */}
        <Card>
          <Text style={styles.cardTitle}>Your Buyers</Text>
          {d.buyers.length === 0 ? (
            <Text style={styles.emptyNote}>
              No buyers yet. Send an invite code and they'll appear here as they join.
            </Text>
          ) : d.buyers.map((b, i) => {
            const st = STATUS_STYLE[b.status ?? 'Active'] ?? { color: Colors.navy, bg: Colors.infoLight };
            return (
              <View
                key={b.uid}
                style={[styles.buyerRow, i === d.buyers.length - 1 && { borderBottomWidth: 0 }]}
              >
                <Avatar initials={b.initials} size={40} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.buyerName}>{b.name}</Text>
                  <Text style={styles.buyerMeta}>🏠 {b.address}</Text>
                  <Text style={styles.buyerClosing}>Closing {b.closing}</Text>
                </View>
                <Badge label={(b.status ?? 'Active').toUpperCase()} color={st.color} bg={st.bg} />
              </View>
            );
          })}
        </Card>

        {/*
          Closing gift marketplace — only shown once a catalogue exists.

          The rows are deliberately not touchable: there is no gift-ordering
          backend yet, and a row with a chevron reads as "tap to send". Ordering
          arrives with the DoorDash integration; until then this is a preview of
          what Premium includes, and it says so.
        */}
        {d.gifts.length > 0 && (
          <Card>
            <Text style={styles.cardTitle}>Closing Gift Marketplace</Text>
            <Text style={styles.cardSub}>
              Included with Premium — ordering opens soon
            </Text>
            {d.gifts.map((g, i) => (
              <View
                key={g.name}
                style={[styles.giftRow, i === d.gifts.length - 1 && { borderBottomWidth: 0 }]}
              >
                <View style={styles.giftIcon}>
                  <Text style={{ fontSize: 20 }}>{g.icon}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.giftName}>{g.name}</Text>
                  <Text style={styles.giftDetail}>{g.detail}</Text>
                </View>
              </View>
            ))}
          </Card>
        )}

        <GoldButton
          label={inviting ? 'Creating invite…' : 'Invite a Buyer'}
          onPress={() => { void inviteBuyer(); }}
          disabled={inviting}
        />
        <OutlineButton
          label="Manage Subscription"
          onPress={() => navigation.navigate('Pricing')}
          style={{ marginTop: 10 }}
        />
        <OutlineButton
          label="Account & Data"
          onPress={() => navigation.navigate('Account')}
          style={{ marginTop: 10 }}
        />
        <TouchableOpacity
          style={styles.signOut}
          activeOpacity={0.6}
          onPress={confirmSignOut}
        >
          <Text style={styles.signOutText}>Sign Out</Text>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  signOut:     { alignItems: 'center', paddingVertical: 16, marginTop: 4 },
  signOutText: { fontSize: 14, fontWeight: '700', color: Colors.error },

  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  identityRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name:        { fontSize: 15, fontWeight: '800', color: Colors.navy },
  brokerage:   { fontSize: 12, color: Colors.textMuted, marginTop: 1 },
  planMeta:    { fontSize: 12, color: Colors.textMuted, marginTop: 12 },

  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },

  attribution:      { borderRadius: Radius.md, marginBottom: 12 },
  attributionInner: { padding: 18, width: '100%' },
  attributionLabel: { fontSize: 11.5, fontWeight: '800', color: 'rgba(26,39,68,0.75)', letterSpacing: 0.3 },
  attributionValue: { fontSize: 24, fontWeight: '800', color: Colors.navy, marginTop: 4 },
  attributionSub:   { fontSize: 12, color: 'rgba(26,39,68,0.75)', marginTop: 3, lineHeight: 17 },

  cardTitle: { fontSize: 15, fontWeight: '800', color: Colors.navy, marginBottom: 4 },
  cardSub:   { fontSize: 12.5, color: Colors.textMuted, marginBottom: 10 },

  buyerRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  emptyNote:    { fontSize: 12.5, color: Colors.textMuted, lineHeight: 18 },

  buyerName:    { fontSize: 13.5, fontWeight: '800', color: Colors.navy },
  buyerMeta:    { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  buyerClosing: { fontSize: 11, color: Colors.gold, fontWeight: '700', marginTop: 2 },

  giftRow: {
    flexDirection: 'row', alignItems: 'center', gap: 12,
    paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: Colors.border,
  },
  giftIcon: {
    width: 40, height: 40, borderRadius: 11,
    backgroundColor: Colors.background,
    alignItems: 'center', justifyContent: 'center',
  },
  giftName:   { fontSize: 13, fontWeight: '800', color: Colors.navy },
  giftDetail: { fontSize: 11, color: Colors.textMuted, marginTop: 2 },
  chevron:    { fontSize: 20, color: Colors.border },
});
