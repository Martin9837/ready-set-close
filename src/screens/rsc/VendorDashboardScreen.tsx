import React, { useState } from 'react';
import {
  ActivityIndicator, Alert, Linking, Platform, ScrollView, StyleSheet, Text,
  TouchableOpacity, View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients, Radius } from '../../theme/colors';
import {
  Gradient, Card, StatTile, Badge, Avatar, GoldButton, OutlineButton, SectionTitle,
} from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import AsyncState from '../../components/rsc/AsyncState';
import { useVendorDashboard } from '../../hooks/useRscData';
import { setLeadStatus } from '../../data/repos/dashboards';
import { useAuth } from '../../context/AuthContext';

type Props = { navigation: NativeStackNavigationProp<any> };

const STATUS_STYLE: Record<string, { color: string; bg: string }> = {
  New:       { color: Colors.info,    bg: Colors.infoLight },
  Contacted: { color: Colors.warning, bg: Colors.warningLight },
  Quoted:    { color: Colors.navy,    bg: Colors.border },
  Won:       { color: Colors.success, bg: Colors.successLight },
};

export default function VendorDashboardScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data: d, loading, error, reload } = useVendorDashboard();
  const { logOut } = useAuth();
  const [quoting, setQuoting] = useState<string | null>(null);

  // A signed-in professional's stack holds only this screen, so this footer is
  // their only way out of the app — and the only route to account deletion.
  const confirmSignOut = () => {
    Alert.alert('Sign Out', 'You will need to sign in again to see your dashboard.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Sign Out', style: 'destructive', onPress: () => { void logOut(); } },
    ]);
  };

  const call = (phone: string) => {
    const digits = phone.replace(/\D/g, '');
    if (!digits) return;
    Linking.openURL(`tel:${digits}`).catch(() => {});
  };

  /**
   * Quoting happens outside RSC — vendors price jobs in their own systems — so
   * this opens the buyer's SMS thread with the discount already stated and
   * advances the lead to Quoted so the pipeline reflects reality.
   */
  const sendQuote = async (lead: { id: string; phone: string; address: string }) => {
    const digits = lead.phone.replace(/\D/g, '');
    if (!digits) {
      Alert.alert('No phone number', 'This lead has no phone number on file.');
      return;
    }

    setQuoting(lead.id);
    try {
      const body = encodeURIComponent(
        `Hi! ${d?.company ?? 'We'} here about ${lead.address}. `
        + 'Your quote is attached below, and your $50 Ready Set Close discount is already applied.',
      );
      // iOS wants `&body=`, Android wants `?body=`.
      const sep = Platform.OS === 'ios' ? '&' : '?';
      await Linking.openURL(`sms:${digits}${sep}body=${body}`);
      await setLeadStatus(lead.id, 'Quoted');
      reload();
    } catch {
      Alert.alert('Could not open messages', 'Try calling the buyer instead.');
    } finally {
      setQuoting(null);
    }
  };

  if (loading || error || !d) {
    return (
      <View style={styles.root}>
        <ScreenHeader title="Vendor Dashboard 🔧" />
        <AsyncState
          loading={loading}
          error={error}
          empty={!d}
          emptyIcon="🔧"
          emptyText="We couldn't load your dashboard. If your listing is still being set up, check back shortly."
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
        title="Vendor Dashboard 🔧"
        subtitle={d.company}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Territory + tier */}
        <Card>
          <View style={styles.topRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.company}>{d.company}</Text>
              <Text style={styles.categoryMeta}>
                {[d.category, d.territory].filter(Boolean).join(' · ')}
              </Text>
            </View>
            <Badge label={d.tier} color={Colors.navy} bg={Colors.gold} />
          </View>
          {/*
            A vendor approved but not yet subscribed has rate 0. Saying
            "$0/month · Up to 0 leads/month" reads like a broken account rather
            than an un-started subscription, so say what it actually is and what
            to do about it.
          */}
          <Text style={styles.planMeta}>
            {d.rate <= 0
              ? 'No active plan yet — choose one below to start receiving leads.'
              : `$${d.rate}/month · ${d.exclusive
                  ? 'Exclusive Territory Active'
                  : `Up to ${d.leadCap} leads/month`}`}
          </Text>
        </Card>

        {/* Stats */}
        <View style={styles.statGrid}>
          {d.stats.map((s) => (
            <StatTile key={s.label} icon={s.icon} value={s.value} label={s.label} />
          ))}
        </View>

        {/*
          Only a Tier 1 plan buys the exclusive metro lock. Lower tiers get an
          upgrade prompt instead of a claim they did not pay for.
        */}
        {!!d.category && !!d.territory && (
          d.exclusive ? (
            <Gradient colors={Gradients.navy} style={styles.territory} direction="horizontal">
              <View style={styles.territoryInner}>
                <Text style={styles.territoryEmoji}>🏆</Text>
                <View style={{ flex: 1 }}>
                  <Text style={styles.territoryTitle}>Territory Locked</Text>
                  <Text style={styles.territorySub}>
                    You are the only {d.category.toLowerCase()} vendor in {d.territory} — no bidding wars.
                  </Text>
                </View>
              </View>
            </Gradient>
          ) : (
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => navigation.navigate('Pricing')}
            >
              <Gradient colors={Gradients.navy} style={styles.territory} direction="horizontal">
                <View style={styles.territoryInner}>
                  <Text style={styles.territoryEmoji}>📈</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.territoryTitle}>Lock Your Territory</Text>
                    <Text style={styles.territorySub}>
                      Tier 1 makes you the only {d.category.toLowerCase()} vendor in{' '}
                      {d.territory}, with unlimited leads. Tap to compare plans.
                    </Text>
                  </View>
                  <Text style={styles.territoryChevron}>›</Text>
                </View>
              </Gradient>
            </TouchableOpacity>
          )
        )}

        <SectionTitle style={{ paddingHorizontal: 0 }}>Lead Inbox</SectionTitle>

        {d.leads.length === 0 && (
          <Card>
            <Text style={styles.emptyNote}>
              No leads yet. Buyers who pick your service will land here, and you'll
              get a text the moment one does.
            </Text>
          </Card>
        )}

        {d.leads.map((lead) => {
          const st = STATUS_STYLE[lead.status] ?? { color: Colors.navy, bg: Colors.border };
          return (
            <Card key={lead.id}>
              <View style={styles.leadRow}>
                <Avatar initials={lead.initials} size={42} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.leadName}>{lead.name}</Text>
                  <Text style={styles.leadMeta}>
                    {[lead.phone && `📞 ${lead.phone}`, `Walk-through ${lead.walkThrough}`]
                      .filter(Boolean).join(' · ')}
                  </Text>
                  <Text style={styles.leadMeta}>🏠 {lead.address}</Text>
                </View>
                <Badge label={lead.status.toUpperCase()} color={st.color} bg={st.bg} />
              </View>

              <View style={styles.leadActions}>
                <TouchableOpacity
                  style={styles.callBtn}
                  activeOpacity={0.8}
                  onPress={() => call(lead.phone)}
                >
                  <Text style={styles.callBtnText}>📞 Call</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.quoteBtn}
                  activeOpacity={0.8}
                  disabled={quoting === lead.id}
                  onPress={() => { void sendQuote(lead); }}
                >
                  {quoting === lead.id
                    ? <ActivityIndicator color={Colors.white} size="small" />
                    : <Text style={styles.quoteBtnText}>Send Quote</Text>}
                </TouchableOpacity>
              </View>
            </Card>
          );
        })}

        {/*
          A vendor cannot reassign their own territory — that is an admin action
          (`reassignTerritory`), because it has to check nobody else holds the
          market. What a vendor *can* do is change plan, and Tier 1 is what buys
          the exclusive lock, so that is where this goes.
        */}
        <GoldButton label="Change Plan" onPress={() => navigation.navigate('Pricing')} />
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

  topRow:       { flexDirection: 'row', alignItems: 'center', gap: 10 },
  company:      { fontSize: 15, fontWeight: '800', color: Colors.navy },
  categoryMeta: { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  planMeta:     { fontSize: 12, color: Colors.textMuted, marginTop: 12 },

  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },

  territory:      { borderRadius: Radius.md, marginBottom: 12 },
  territoryInner: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16, width: '100%' },
  territoryEmoji: { fontSize: 28 },
  territoryTitle: { fontSize: 14.5, fontWeight: '800', color: Colors.gold },
  territorySub:   { fontSize: 12, color: 'rgba(255,255,255,0.75)', marginTop: 3, lineHeight: 17 },
  territoryChevron: { fontSize: 22, color: 'rgba(255,255,255,0.5)' },

  leadRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  leadName: { fontSize: 13.5, fontWeight: '800', color: Colors.navy },
  leadMeta:  { fontSize: 11, color: Colors.textMuted, marginTop: 3, lineHeight: 15 },
  emptyNote: { fontSize: 12.5, color: Colors.textMuted, lineHeight: 18 },

  leadActions: {
    flexDirection: 'row', gap: 10, marginTop: 14, paddingTop: 12,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  callBtn: {
    flex: 1, backgroundColor: Colors.background,
    borderWidth: 1.5, borderColor: Colors.border,
    borderRadius: Radius.sm, paddingVertical: 9, alignItems: 'center',
  },
  callBtnText: { fontSize: 12, fontWeight: '800', color: Colors.navy },
  quoteBtn: {
    flex: 1, backgroundColor: Colors.navy,
    borderRadius: Radius.sm, paddingVertical: 9, alignItems: 'center',
  },
  quoteBtnText: { fontSize: 12, fontWeight: '800', color: Colors.white },
});
