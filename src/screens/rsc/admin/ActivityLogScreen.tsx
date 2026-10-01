import React, { useMemo, useState } from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Radius } from '../../../theme/colors';
import { Card } from '../../../components/rsc';
import { ScreenHeader } from '../../../components/rsc/Headers';
import AsyncState from '../../../components/rsc/AsyncState';
import { useAuditLog } from '../../../hooks/useAdminData';

type Props = { navigation: NativeStackNavigationProp<any> };

type FilterKey = 'all' | 'approvals' | 'suspensions' | 'territories' | 'fraud';

const DASH = '—';

/*
  Each chip stands for the set of raw action values that belong to one kind of
  admin decision. "All" carries an empty set and is handled as a special case,
  so an action nobody has grouped yet still shows up somewhere rather than
  disappearing from the log entirely.
*/
const FILTERS: { key: FilterKey; label: string; actions: string[] }[] = [
  { key: 'all',         label: 'All',         actions: [] },
  { key: 'approvals',   label: 'Approvals',   actions: ['approve_user', 'approve_vendor', 'reject_user'] },
  { key: 'suspensions', label: 'Suspensions', actions: ['suspend_user', 'reinstate_user'] },
  { key: 'territories', label: 'Territories', actions: ['reassign_territory', 'release_territory'] },
  { key: 'fraud',       label: 'Fraud',       actions: ['resolve_fraud_flag'] },
];

/*
  The log stores snake_case actions because that is what the callables write.
  This is the only place they get a human face — and the map is deliberately
  incomplete: `describe` spells out anything new instead of guessing at it.
*/
const ACTION_META: Record<string, { icon: string; label: string }> = {
  approve_user:       { icon: '✅', label: 'Approved account' },
  approve_vendor:     { icon: '🏆', label: 'Approved vendor' },
  reject_user:        { icon: '⛔', label: 'Declined application' },
  suspend_user:       { icon: '🚫', label: 'Suspended account' },
  reinstate_user:     { icon: '♻️', label: 'Reinstated account' },
  resolve_fraud_flag: { icon: '🚩', label: 'Resolved fraud flag' },
  reassign_territory: { icon: '🗺️', label: 'Reassigned territory' },
  release_territory:  { icon: '🔓', label: 'Released territory' },
};

function describe(action: string): { icon: string; label: string } {
  const known = ACTION_META[action];
  if (known) return known;

  // An unmapped action is worth showing verbatim-ish rather than hiding behind a
  // generic label: underscores become spaces and the first letter is raised.
  const words = action.replace(/_/g, ' ').trim();
  if (!words) return { icon: '•', label: DASH };

  return { icon: '•', label: words.charAt(0).toUpperCase() + words.slice(1) };
}

/**
 * The platform's audit trail — who changed what, and when.
 *
 * Read-only by design. Entries are written server-side by the same callables
 * that perform the actions, so this screen never offers a way to edit or remove
 * one; that is the whole point of an audit trail.
 */
export default function ActivityLogScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data, loading, error, reload } = useAuditLog();

  const [filter, setFilter] = useState<FilterKey>('all');

  const filtered = useMemo(() => {
    const active = FILTERS.find((f) => f.key === filter);
    if (!active || active.actions.length === 0) return data;
    return data.filter((e) => active.actions.includes(e.action));
  }, [data, filter]);

  /*
    A filter that matches nothing is a different fact from an empty log, and the
    empty state should not claim the platform has no history when it does.
  */
  const emptyText = data.length > 0
    ? 'No activity matches that filter.'
    : 'No activity recorded yet.';

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Activity Log 📜"
        subtitle="Every administrative action"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
      >
        {/* Stated before the entries, so the log's authority is not in doubt. */}
        <Card>
          <Text style={styles.note}>
            Entries are written by the server as each action is performed. They
            cannot be edited or deleted from the app.
          </Text>
        </Card>

        {/*
          Filters live outside AsyncState — once a filter empties the list, the
          controls that got you there have to stay on screen.
        */}
        <Text style={styles.filterLabel}>SHOW</Text>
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
          emptyIcon="📜"
          emptyText={emptyText}
          onRetry={reload}
        >
          {filtered.map((e, i) => {
            const meta = describe(e.action);
            const last = i === filtered.length - 1;

            return (
              /*
                Timeline row: the rail carries the dot, and the connecting line is
                absolutely positioned from just under the dot to the bottom of the
                row — which is where the next dot begins. The final entry gets no
                line, so the trail ends at its dot.
              */
              <View key={e.id} style={styles.row}>
                {!last && <View style={styles.line} />}
                <View style={styles.rail}>
                  <View style={styles.dot} />
                </View>

                <Card style={styles.entry}>
                  <View style={styles.entryHead}>
                    <Text style={styles.entryIcon}>{meta.icon}</Text>
                    <Text style={styles.entryLabel}>{meta.label}</Text>
                  </View>

                  <Text style={styles.actor}>
                    {e.actorName || DASH}
                    {!!e.targetName && ` → ${e.targetName}`}
                  </Text>

                  {!!e.detail && <Text style={styles.detail}>{e.detail}</Text>}

                  <Text style={styles.at}>{e.at || DASH}</Text>
                </Card>
              </View>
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

  note: { fontSize: 12.5, color: Colors.textMuted, lineHeight: 18 },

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

  row:  { flexDirection: 'row', position: 'relative' },
  rail: { width: 22, alignItems: 'center' },
  dot:  { width: 10, height: 10, borderRadius: 5, backgroundColor: Colors.gold, marginTop: 2 },
  line: {
    position: 'absolute', left: 10, top: 14, bottom: 0,
    width: 2, backgroundColor: Colors.border,
  },

  entry:      { flex: 1 },
  entryHead:  { flexDirection: 'row', alignItems: 'center', gap: 8 },
  entryIcon:  { fontSize: 15 },
  entryLabel: { flex: 1, fontSize: 13.5, fontWeight: '800', color: Colors.navy },

  actor:  { fontSize: 12.5, fontWeight: '700', color: Colors.text, marginTop: 6 },
  detail: { fontSize: 11.5, color: Colors.textMuted, marginTop: 4, lineHeight: 16 },
  at:     { fontSize: 11, color: Colors.textMuted, marginTop: 8 },
});
