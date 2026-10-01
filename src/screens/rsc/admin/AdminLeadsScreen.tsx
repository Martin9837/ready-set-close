import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Radius } from '../../../theme/colors';
import { Card, Badge, StatTile } from '../../../components/rsc';
import { ScreenHeader } from '../../../components/rsc/Headers';
import AsyncState from '../../../components/rsc/AsyncState';
import { useAllLeads } from '../../../hooks/useAdminData';

type Props = { navigation: NativeStackNavigationProp<any> };

type StatusFilter =
  | 'all' | 'vendor_selected' | 'vendor_contacted' | 'quoted' | 'closed_won' | 'closed_lost';

/*
  The chip row deliberately covers only the statuses an admin scans for. The
  earlier lifecycle states (pending_client, client_verified) and cancellations
  still appear under "All" — they are just not worth their own chip.
*/
const FILTERS: { key: StatusFilter; label: string }[] = [
  { key: 'all',              label: 'All' },
  { key: 'vendor_selected',  label: 'New' },
  { key: 'vendor_contacted', label: 'Contacted' },
  { key: 'quoted',           label: 'Quoted' },
  { key: 'closed_won',       label: 'Won' },
  { key: 'closed_lost',      label: 'Lost' },
];

/*
  Raw lifecycle values are what the documents actually store; this is the only
  place they get a human label. Anything unmapped falls through to the raw
  string in the neutral style below — a status we have not seen yet is worth
  showing verbatim, not hiding.
*/
const STATUS_STYLE: Record<string, { label: string; color: string; bg: string }> = {
  pending_client:   { label: 'Pending',   color: Colors.textMuted, bg: Colors.border },
  client_verified:  { label: 'Verified',  color: Colors.info,      bg: Colors.infoLight },
  vendor_selected:  { label: 'New',       color: Colors.info,      bg: Colors.infoLight },
  vendor_contacted: { label: 'Contacted', color: Colors.warning,   bg: Colors.warningLight },
  quoted:           { label: 'Quoted',    color: Colors.navy,      bg: Colors.border },
  closed_won:       { label: 'Won',       color: Colors.success,   bg: Colors.successLight },
  closed_lost:      { label: 'Lost',      color: Colors.textMuted, bg: Colors.border },
  cancelled:        { label: 'Cancelled', color: Colors.error,     bg: Colors.errorLight },
};

export default function AdminLeadsScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data, loading, error, reload } = useAllLeads();

  const [filter, setFilter] = useState<StatusFilter>('all');

  const filtered = useMemo(
    () => data.filter((l) => filter === 'all' || l.status === filter),
    [data, filter],
  );

  /*
    Totals count the whole platform, not the filtered view — the tiles are a
    summary of the business, and would otherwise change meaning every time a
    chip was tapped. Fees are already whole dollars from the hook.
  */
  const totals = useMemo(() => ({
    count: data.length,
    won:   data.filter((l) => l.status === 'closed_won').length,
    fees:  data.reduce((sum, l) => sum + l.fee, 0),
  }), [data]);

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Leads 📊"
        subtitle="Every lead across the platform"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/*
          Tiles sit outside AsyncState's children but are only meaningful once a
          load has landed, so they wait for real data rather than showing zeroes.
        */}
        {!loading && !error && (
          <View style={styles.statGrid}>
            <StatTile icon="📊" value={String(totals.count)} label="Total Leads" />
            <StatTile icon="✅" value={String(totals.won)}   label="Won" />
            <StatTile icon="💵" value={`$${totals.fees}`}    label="Fees Earned" />
          </View>
        )}

        {/*
          Filters live outside AsyncState — once a filter empties the list, the
          controls that got you there have to stay on screen.
        */}
        <Text style={styles.filterLabel}>STATUS</Text>
        <View style={styles.filterRow}>
          {FILTERS.map((f) => {
            const active = f.key === filter;
            return (
              <TouchableOpacity
                key={f.key}
                style={[styles.chip, active && styles.chipActive]}
                onPress={() => setFilter(f.key)}
                activeOpacity={0.8}
              >
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {!loading && !error && filter !== 'all' && (
          <Text style={styles.count}>Showing {filtered.length} of {data.length}</Text>
        )}

        <AsyncState
          loading={loading}
          error={error}
          empty={filtered.length === 0}
          emptyIcon="📊"
          emptyText="No leads match that filter."
          onRetry={reload}
        >
          {filtered.map((l) => {
            const st = STATUS_STYLE[l.status]
              ?? { label: l.status, color: Colors.textMuted, bg: Colors.border };

            return (
              <Card key={l.id}>
                <View style={styles.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.buyer}>{l.buyerName}</Text>
                    <Text style={styles.vendor}>→ {l.vendorName}</Text>
                    <Text style={styles.category}>{l.category}</Text>
                  </View>
                  <Badge label={st.label} color={st.color} bg={st.bg} />
                </View>

                <View style={styles.footer}>
                  <Text style={styles.date}>{l.createdAt || '—'}</Text>
                  {/*
                    A lead only earns a fee once it converts. Below that, the row
                    stays blank rather than printing "$0" next to work that is
                    still open.
                  */}
                  {l.fee > 0 && <Text style={styles.fee}>${l.fee}</Text>}
                </View>
              </Card>
            );
          })}
        </AsyncState>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  statGrid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between' },

  filterLabel: {
    fontSize: 11, fontWeight: '700', color: Colors.textMuted,
    letterSpacing: 0.6, marginBottom: 8,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  // Chips here sit on the page background rather than inside a Card, so they
  // take the white fill to stay legible.
  chip: {
    paddingHorizontal: 13, paddingVertical: 9,
    borderRadius: Radius.sm, borderWidth: 1.5, borderColor: Colors.border,
    backgroundColor: Colors.card,
  },
  chipActive:     { borderColor: Colors.gold, backgroundColor: '#fdf8ea' },
  chipText:       { fontSize: 12, fontWeight: '700', color: Colors.textMuted },
  chipTextActive: { color: Colors.navy },

  count: {
    fontSize: 11, fontWeight: '700', color: Colors.textMuted,
    letterSpacing: 0.6, marginBottom: 10,
  },

  row:      { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  buyer:    { fontSize: 13.5, fontWeight: '800', color: Colors.navy },
  vendor:   { fontSize: 12, fontWeight: '600', color: Colors.text, marginTop: 3 },
  category: { fontSize: 11, color: Colors.textMuted, marginTop: 3, lineHeight: 15 },

  footer: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    gap: 10, marginTop: 12, paddingTop: 10,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  date: { fontSize: 11, color: Colors.textMuted },
  fee:  { fontSize: 13, fontWeight: '800', color: Colors.gold },
});
