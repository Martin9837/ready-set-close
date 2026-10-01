import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors } from '../../../theme/colors';
import { Card, Badge, NavyButton, OutlineButton } from '../../../components/rsc';
import { ScreenHeader } from '../../../components/rsc/Headers';
import AsyncState from '../../../components/rsc/AsyncState';
import Field from '../../../components/rsc/Field';
import { useFraudFlags, resolveFraudFlag } from '../../../hooks/useAdminData';
import type { FraudFlag } from '../../../data/types';
import KeyboardAware from '../../../components/rsc/KeyboardAware';
import useAndroidBack from '../../../hooks/useAndroidBack';

type Props = { navigation: NativeStackNavigationProp<any> };

const SEVERITY_STYLE: Record<FraudFlag['severity'], { color: string; bg: string }> = {
  high:   { color: Colors.error,     bg: Colors.errorLight },
  medium: { color: Colors.warning,   bg: Colors.warningLight },
  low:    { color: Colors.textMuted, bg: Colors.border },
};

// The detector writes raw snake_case types. Known ones get wording an operator
// reads at a glance; anything new is tidied rather than guessed at.
const TYPE_LABEL: Record<string, string> = {
  duplicate_address: 'Duplicate address',
  volume_spike:      'Volume spike',
  self_referral:     'Self-referral',
};

const DASH = '—';

/** An unrecognised type is de-underscored, never renamed into something it isn't. */
function typeLabel(type: string): string {
  const known = TYPE_LABEL[type];
  if (known) return known;

  const words = type.replace(/_/g, ' ').trim();
  if (!words) return DASH;
  return words.charAt(0).toUpperCase() + words.slice(1);
}

function messageOf(e: unknown): string {
  const msg = (e as { message?: string } | null)?.message;
  return msg && msg.trim() ? msg : 'Please check your connection and try again.';
}

/**
 * Signals the platform raised on itself — duplicate addresses, referral volume
 * spikes, realtors referring themselves. A flag is a suspicion, not a verdict,
 * so nothing here suspends anyone: the operator reads it, resolves it with a
 * note, and the resolution is attributed to them in the activity log.
 *
 * The hook already sorts unresolved-first, then by severity, so this screen
 * renders the order it was handed rather than imposing its own.
 */
export default function AdminFraudScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data, loading, error, reload } = useFraudFlags();

  // Keyed by flag id so two rows never spin together, and so the note being
  // typed belongs to one flag rather than the whole list.
  const [busyId,   setBusyId]   = useState<string | null>(null);
  const [resolveId, setResolveId] = useState<string | null>(null);
  const [note,     setNote]     = useState('');

  const closeResolve = () => {
    setResolveId(null);
    setNote('');
  };

  // Same as the approval queue: back dismisses the note being typed rather than
  // navigating away from it.
  useAndroidBack(resolveId !== null && busyId === null, closeResolve);

  const openResolve = (id: string) => {
    setResolveId(id);
    setNote('');
  };

  const confirm = async (flag: FraudFlag) => {
    const text = note.trim();

    setBusyId(flag.id);
    try {
      await resolveFraudFlag(flag.id, text || undefined);
      closeResolve();
      reload();
    } catch (e) {
      // A flag can be resolved by another operator between load and tap. The
      // server's wording is the truth here, so it is shown verbatim.
      Alert.alert("Couldn't resolve", messageOf(e));
      // The failure usually means someone else already resolved it, so refetch
      // rather than leaving the row showing an action that no longer applies.
      reload();
    } finally {
      setBusyId(null);
    }
  };

  // Only count once a load has landed — a header reading "0 open" while the
  // fetch is in flight is a number we have not earned.
  const settled = !loading && !error;
  const open    = data.filter((f) => !f.resolved).length;
  const subtitle = settled
    ? `${open} open`
    : 'Duplicate addresses, volume spikes and self-referrals';

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Fraud Monitor 🚩"
        subtitle={subtitle}
        onBack={() => navigation.goBack()}
      />

      <KeyboardAware>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Said once, before the buttons that do it. */}
          <Text style={styles.attribution}>
            Every resolution is recorded in the activity log with your name.
          </Text>

          <AsyncState
            loading={loading}
            error={error}
            empty={data.length === 0}
            emptyIcon="✅"
            emptyText="No fraud flags. Nothing suspicious detected."
            onRetry={reload}
          >
            {data.map((flag) => {
              const sev         = SEVERITY_STYLE[flag.severity];
              const busy        = busyId === flag.id;
              const showResolve = resolveId === flag.id;

              return (
                <Card key={flag.id} style={flag.resolved && styles.resolvedCard}>
                  <View style={styles.topRow}>
                    <Text style={styles.type}>{typeLabel(flag.type)}</Text>
                    <View style={styles.badges}>
                      <Badge label={flag.severity.toUpperCase()} color={sev.color} bg={sev.bg} />
                      {flag.resolved && (
                        <Badge
                          label="RESOLVED"
                          color={Colors.success}
                          bg={Colors.successLight}
                          style={styles.resolvedBadge}
                        />
                      )}
                    </View>
                  </View>

                  <Text style={styles.description}>{flag.description || DASH}</Text>

                  {!!flag.subjectName && (
                    <Text style={styles.subject}>Subject: {flag.subjectName}</Text>
                  )}
                  <Text style={styles.detected}>Detected {flag.detectedAt || DASH}</Text>

                  {/*
                    A resolved flag is history. It stays visible so the record is
                    auditable, but there is nothing left to act on.
                  */}
                  {!flag.resolved && !showResolve && (
                    <View style={styles.actions}>
                      <OutlineButton
                        label="Resolve"
                        onPress={() => openResolve(flag.id)}
                        disabled={busy}
                      />
                    </View>
                  )}

                  {/*
                    Alert.prompt is iOS-only, so the note is collected inline and
                    works the same on Android and web.
                  */}
                  {!flag.resolved && showResolve && (
                    <View style={styles.resolveBox}>
                      <Field
                        label="Resolution note"
                        value={note}
                        onChangeText={setNote}
                        hint="Optional — recorded in the activity log"
                        placeholder="Same building, different unit — verified with the realtor"
                        multiline
                        editable={!busy}
                      />
                      <NavyButton
                        label="Confirm"
                        onPress={() => { void confirm(flag); }}
                        disabled={busy}
                      />
                      <TouchableOpacity
                        onPress={closeResolve}
                        disabled={busy}
                        activeOpacity={0.7}
                        style={styles.cancel}
                      >
                        <Text style={styles.cancelText}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  )}

                  {busy && <ActivityIndicator color={Colors.gold} style={styles.spinner} />}
                </Card>
              );
            })}
          </AsyncState>
        </ScrollView>
      </KeyboardAware>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  attribution: { fontSize: 11.5, color: Colors.textMuted, lineHeight: 17, marginBottom: 14 },

  resolvedCard:  { opacity: 0.6 },
  resolvedBadge: { marginTop: 5 },

  topRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  type:    { flex: 1, fontSize: 15, fontWeight: '800', color: Colors.navy },
  badges:  { alignItems: 'flex-end' },

  description: { fontSize: 12.5, color: Colors.text, lineHeight: 18, marginTop: 10 },
  subject:     { fontSize: 12, fontWeight: '700', color: Colors.text, marginTop: 8 },
  detected:    { fontSize: 11, color: Colors.textMuted, marginTop: 6 },

  actions: {
    marginTop: 14, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  resolveBox: {
    marginTop: 14, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  cancel:     { paddingVertical: 12, alignItems: 'center' },
  cancelText: { fontSize: 13, fontWeight: '700', color: Colors.textMuted },

  spinner: { marginTop: 12 },
});
