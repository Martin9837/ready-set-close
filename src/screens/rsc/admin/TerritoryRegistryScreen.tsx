import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, ActivityIndicator, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors } from '../../../theme/colors';
import {
  Card, Badge, OutlineButton, SectionTitle,
} from '../../../components/rsc';
import { ScreenHeader } from '../../../components/rsc/Headers';
import AsyncState from '../../../components/rsc/AsyncState';
import { useTerritories, releaseTerritory } from '../../../hooks/useAdminData';
import type { TerritoryHolding } from '../../../data/types';

type Props = { navigation: NativeStackNavigationProp<any> };

/** One holding per metro, grouped for display. */
type MetroGroup = { metro: string; holdings: TerritoryHolding[] };

/*
  Exclusivity is the one thing only Tier 1 buys. Every other tier shares its
  service and metro with whoever else is listed there, so a holding is badged
  by what it actually grants rather than by the fact that a row exists.
*/
const EXCLUSIVE_TIER = 'tier1';

const DASH = '—';

function messageOf(e: unknown): string {
  const msg = (e as { message?: string } | null)?.message;
  return msg && msg.trim() ? msg : 'Please check your connection and try again.';
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/**
 * The registry behind the exclusive-territory promise that justifies the $149
 * tier. Holdings are grouped by market because that is the unit exclusivity is
 * sold in: one vendor per service, per metro.
 *
 * Releasing is destructive in a way a suspension is not — the service+metro is
 * free for the next vendor the moment the call returns — so it asks first, and
 * every mutation is followed by a `reload()` rather than an optimistic removal.
 */
export default function TerritoryRegistryScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data, loading, error, reload } = useTerritories();

  // Keyed by holding id so two rows never spin together.
  const [busyId, setBusyId] = useState<string | null>(null);

  // Metros come from the data — the platform's markets are whatever has been
  // claimed, not a list this screen decides on.
  const groups = useMemo<MetroGroup[]>(() => {
    const byMetro = data.reduce<Record<string, TerritoryHolding[]>>((acc, t) => {
      const metro = t.metro || DASH;
      const list  = acc[metro] ?? [];
      list.push(t);
      acc[metro] = list;
      return acc;
    }, {});

    return Object.keys(byMetro)
      .sort((a, b) => a.localeCompare(b))
      .map((metro) => ({ metro, holdings: byMetro[metro] ?? [] }));
  }, [data]);

  const exclusiveCount = data.filter((t) => t.tier === EXCLUSIVE_TIER).length;
  const sharedCount    = data.length - exclusiveCount;

  // Only exclusive holdings are counted as exclusive; shared listings are named
  // separately so the line never reads as more exclusivity than was sold.
  const summary = [
    `${plural(exclusiveCount, 'exclusive holding')} across ${plural(groups.length, 'market')}`,
    sharedCount > 0 ? plural(sharedCount, 'shared listing') : null,
  ].filter(Boolean).join(' · ');

  const release = async (t: TerritoryHolding) => {
    setBusyId(t.id);
    try {
      await releaseTerritory(t.serviceId, t.metro);
      reload();
    } catch (e) {
      // A holding can be released or reassigned between load and tap. The
      // server's wording is the truth, so it is shown verbatim and the registry
      // is refetched either way.
      Alert.alert("Couldn't release", messageOf(e));
      reload();
    } finally {
      setBusyId(null);
    }
  };

  const confirmRelease = (t: TerritoryHolding, service: string, vendor: string) => {
    Alert.alert(
      'Release territory',
      `${vendor} loses ${service} in ${t.metro || DASH}. The market opens for another vendor immediately.`,
      [
        { text: 'Cancel',  style: 'cancel' },
        { text: 'Release', style: 'destructive', onPress: () => { void release(t); } },
      ],
    );
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title="Territories 🗺️" subtitle="One vendor per service, per market" />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* What a release actually costs, stated before the buttons that do it. */}
        <Card>
          <Text style={styles.introTitle}>Exclusivity is what Tier 1 buys</Text>
          <Text style={styles.introBody}>
            A Tier 1 vendor is the only one listed for their service in their metro.
            Releasing a holding frees that service and metro for another vendor
            immediately, and the vendor who held it loses the exclusivity they pay for.
          </Text>
        </Card>

        <AsyncState
          loading={loading}
          error={error}
          empty={data.length === 0}
          emptyIcon="🗺️"
          emptyText="No territories claimed yet. They are created when you approve a vendor onto Tier 1."
          onRetry={reload}
        >
          <Text style={styles.summary}>{summary}</Text>

          {groups.map((g) => (
            <View key={g.metro}>
              <SectionTitle style={styles.groupTitle}>
                {g.metro} · {plural(g.holdings.length, 'holding')}
              </SectionTitle>

              {g.holdings.map((t) => {
                const busy      = busyId === t.id;
                const exclusive = t.tier === EXCLUSIVE_TIER;
                const service   = t.serviceName || t.serviceId || DASH;
                const vendor    = t.vendorName || t.vendorId || DASH;

                return (
                  <Card key={t.id}>
                    <View style={styles.topRow}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.service}>{service}</Text>
                        <Text style={styles.vendor}>{vendor}</Text>
                      </View>
                      <Badge
                        label={exclusive ? 'EXCLUSIVE' : 'SHARED'}
                        color={exclusive ? Colors.navy : Colors.textMuted}
                        bg={exclusive ? Colors.gold : Colors.border}
                      />
                    </View>

                    <Text style={styles.claimed}>Held since {t.claimedAt || DASH}</Text>

                    <View style={styles.actions}>
                      <OutlineButton
                        label="Release"
                        onPress={() => confirmRelease(t, service, vendor)}
                        disabled={busy}
                      />
                    </View>

                    {busy && <ActivityIndicator color={Colors.gold} style={styles.spinner} />}
                  </Card>
                );
              })}
            </View>
          ))}
        </AsyncState>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  introTitle: { fontSize: 15, fontWeight: '800', color: Colors.navy, marginBottom: 6 },
  introBody:  { fontSize: 12.5, color: Colors.textMuted, lineHeight: 18 },

  summary: { fontSize: 12.5, fontWeight: '700', color: Colors.navy, marginBottom: 14 },

  groupTitle: { paddingHorizontal: 0 },

  topRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  service: { fontSize: 15, fontWeight: '800', color: Colors.navy },
  vendor:  { fontSize: 12.5, fontWeight: '700', color: Colors.text, marginTop: 3 },
  claimed: { fontSize: 11, color: Colors.textMuted, marginTop: 8 },

  actions: {
    marginTop: 14, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  spinner: { marginTop: 12 },
});
