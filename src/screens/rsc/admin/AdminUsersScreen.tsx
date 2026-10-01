import React, { useMemo, useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Radius } from '../../../theme/colors';
import { Card, Badge, Avatar, GoldButton, OutlineButton } from '../../../components/rsc';
import { ScreenHeader } from '../../../components/rsc/Headers';
import AsyncState from '../../../components/rsc/AsyncState';
import Field from '../../../components/rsc/Field';
import { useAllUsers, setSuspended } from '../../../hooks/useAdminData';
import type { AdminUserRow, UserRole } from '../../../data/types';

type Props = { navigation: NativeStackNavigationProp<any> };

type RoleFilter = 'all' | UserRole;

const FILTERS: { key: RoleFilter; icon: string; label: string }[] = [
  { key: 'all',     icon: '👥', label: 'All' },
  { key: 'buyer',   icon: '🏠', label: 'Buyers' },
  { key: 'realtor', icon: '🏡', label: 'Realtors' },
  { key: 'vendor',  icon: '🔧', label: 'Vendors' },
  { key: 'admin',   icon: '🛡️', label: 'Admins' },
];

/*
  Role badges deliberately avoid the success/warning/error palette — that trio
  carries account status one badge over, and reusing it here would make a role
  look like a state.

  Partial rather than exhaustive: `fetchAllUsers` returns every user document,
  unfiltered, so an account created under a retired role still appears here —
  this list is where an operator finds them. A row for one has to render, so
  `roleStyle` falls back instead of indexing to undefined.
*/
const ROLE_STYLE: Partial<Record<UserRole, { label: string; color: string; bg: string }>> = {
  buyer:   { label: 'BUYER',   color: Colors.info, bg: Colors.infoLight },
  realtor: { label: 'REALTOR', color: Colors.navy, bg: Colors.border },
  vendor:  { label: 'VENDOR',  color: Colors.navy, bg: Colors.border },
  admin:   { label: 'ADMIN',   color: Colors.navy, bg: Colors.gold },
};

/** A role with no style of its own is labelled from the data, never hidden. */
const roleStyle = (role: UserRole) =>
  ROLE_STYLE[role] ?? { label: role.toUpperCase(), color: Colors.navy, bg: Colors.border };

/*
  Only the vetted roles can be suspended from here. A buyer has nothing to gate,
  and an admin locking out another admin belongs behind a stronger door than a
  list row.
*/
const SUSPENDABLE: UserRole[] = ['realtor', 'vendor'];

export default function AdminUsersScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data, loading, error, reload } = useAllUsers();

  const [filter,  setFilter]  = useState<RoleFilter>('all');
  const [query,   setQuery]   = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  const needle = query.trim().toLowerCase();

  const filtered = useMemo(
    () => data.filter((u) => (
      (filter === 'all' || u.role === filter) &&
      (needle.length === 0 ||
        u.name.toLowerCase().includes(needle) ||
        u.email.toLowerCase().includes(needle))
    )),
    [data, filter, needle],
  );

  // Until the load lands, the count is unknown rather than zero.
  const subtitle = loading || error
    ? undefined
    : `${data.length} account${data.length === 1 ? '' : 's'}`;

  // Runs the mutation, then reloads so the row shows what the server decided
  // rather than what we hoped it would do.
  const apply = async (u: AdminUserRow, suspended: boolean) => {
    setBusyUid(u.uid);
    try {
      const result = await setSuspended(u.uid, suspended);
      reload();

      // Reinstating a vendor tries to reclaim the market that suspension
      // released, and can lose the race. Saying so matters: otherwise the vendor
      // is back on a $149 plan with no exclusivity and nobody knows.
      if (!suspended && result.territoryTakenBy) {
        Alert.alert(
          'Reinstated without their market',
          `${u.name} is active again, but ${result.territoryTakenBy} now holds ` +
          'their exclusive service and metro. Reassign it from Territories, or ' +
          'move them to a shared tier.',
        );
      }
    } catch (e) {
      Alert.alert(
        suspended ? "Couldn't suspend" : "Couldn't reinstate",
        e instanceof Error ? e.message : 'Please try again.',
      );
    } finally {
      setBusyUid(null);
    }
  };

  // Suspension cuts off a paying pro's dashboard, so it asks first. Reinstating
  // only restores access, and goes straight through.
  const confirmSuspend = (u: AdminUserRow) => {
    // For a vendor this also frees their exclusive market immediately, and
    // reinstating only gets it back if nobody else has claimed it. That is a
    // consequence the operator has to see before tapping, not discover after.
    const body = u.role === 'vendor'
      ? `${u.name} will lose access to their dashboard and be unlisted from the ` +
        'buyer catalogue.\n\nTheir exclusive service and metro is released ' +
        'straight away. If another vendor claims it before you reinstate them, ' +
        'they will not get it back automatically.'
      : `${u.name} will lose access to their dashboard until you reinstate them.`;

    Alert.alert('Suspend account', body, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Suspend', style: 'destructive', onPress: () => { void apply(u, true); } },
    ]);
  };

  return (
    <View style={styles.root}>
      <ScreenHeader title="Users 👥" subtitle={subtitle} />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        {/*
          Filters live outside AsyncState — once a filter empties the list, the
          controls that got you there have to stay on screen.
        */}
        <Text style={styles.filterLabel}>ROLE</Text>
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
                <Text style={styles.chipIcon}>{f.icon}</Text>
                <Text style={[styles.chipText, active && styles.chipTextActive]}>{f.label}</Text>
              </TouchableOpacity>
            );
          })}
        </View>

        <Field
          label="Search"
          value={query}
          onChangeText={setQuery}
          placeholder="Name or email"
          autoCapitalize="none"
          autoCorrect={false}
          clearButtonMode="while-editing"
        />

        {!loading && !error && (
          <Text style={styles.count}>Showing {filtered.length} of {data.length}</Text>
        )}

        <AsyncState
          loading={loading}
          error={error}
          empty={filtered.length === 0}
          emptyIcon="🔍"
          emptyText="No accounts match that filter."
          onRetry={reload}
        >
          {filtered.map((u) => {
            const role   = roleStyle(u.role);
            const busy   = busyUid === u.uid;
            const status = !u.approved
              ? { label: 'PENDING',   color: Colors.warning, bg: Colors.warningLight }
              : u.suspended
                ? { label: 'SUSPENDED', color: Colors.error,   bg: Colors.errorLight }
                : { label: 'ACTIVE',    color: Colors.success, bg: Colors.successLight };

            return (
              <Card key={u.uid}>
                <View style={styles.row}>
                  <Avatar initials={u.initials} size={44} />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.name}>{u.name}</Text>
                    <Text style={styles.email}>{u.email}</Text>
                    <Text style={styles.meta}>Joined {u.joined || '—'}</Text>
                    {!!u.referrer && <Text style={styles.meta}>Referred by {u.referrer}</Text>}
                  </View>
                  <View style={styles.badges}>
                    <Badge label={role.label} color={role.color} bg={role.bg} />
                    <Badge label={status.label} color={status.color} bg={status.bg} />
                  </View>
                </View>

                {SUSPENDABLE.includes(u.role) && (
                  <View style={styles.actions}>
                    {busy ? (
                      <ActivityIndicator color={Colors.gold} style={styles.spinner} />
                    ) : u.suspended ? (
                      <GoldButton
                        label="Reinstate"
                        onPress={() => { void apply(u, false); }}
                        disabled={busyUid !== null}
                      />
                    ) : (
                      <OutlineButton
                        label="Suspend"
                        onPress={() => confirmSuspend(u)}
                        disabled={busyUid !== null}
                      />
                    )}
                  </View>
                )}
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

  filterLabel: {
    fontSize: 11, fontWeight: '700', color: Colors.textMuted,
    letterSpacing: 0.6, marginBottom: 8,
  },
  filterRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  // Chips here sit on the page background rather than inside a Card, so they
  // take the white fill to stay legible.
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6,
    paddingHorizontal: 13, paddingVertical: 9,
    borderRadius: Radius.sm, borderWidth: 1.5, borderColor: Colors.border,
    backgroundColor: Colors.card,
  },
  chipActive:     { borderColor: Colors.gold, backgroundColor: '#fdf8ea' },
  chipIcon:       { fontSize: 13 },
  chipText:       { fontSize: 12, fontWeight: '700', color: Colors.textMuted },
  chipTextActive: { color: Colors.navy },

  count: {
    fontSize: 11, fontWeight: '700', color: Colors.textMuted,
    letterSpacing: 0.6, marginBottom: 10,
  },

  row:    { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  name:   { fontSize: 13.5, fontWeight: '800', color: Colors.navy },
  email:  { fontSize: 12, color: Colors.textMuted, marginTop: 2 },
  meta:   { fontSize: 11, color: Colors.textMuted, marginTop: 3, lineHeight: 15 },
  badges: { alignItems: 'flex-end', gap: 6 },

  actions: {
    marginTop: 14, paddingTop: 12,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  spinner: { paddingVertical: 12 },
});
