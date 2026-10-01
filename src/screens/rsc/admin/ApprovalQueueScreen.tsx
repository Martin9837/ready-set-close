import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Radius } from '../../../theme/colors';
import {
  Card, Badge, Avatar, InfoRow, GoldButton, NavyButton, OutlineButton,
} from '../../../components/rsc';
import { ScreenHeader } from '../../../components/rsc/Headers';
import AsyncState from '../../../components/rsc/AsyncState';
import Field from '../../../components/rsc/Field';
import {
  usePendingApplications, approveApplication, rejectApplication,
} from '../../../hooks/useAdminData';
import type { PendingApplication } from '../../../data/types';
import KeyboardAware from '../../../components/rsc/KeyboardAware';
import useAndroidBack from '../../../hooks/useAndroidBack';

type Props = { navigation: NativeStackNavigationProp<any> };

/*
  Partial, with the default below. `fetchPendingApplications` only ever hands
  back realtors and vendors, but this is the one screen the console cannot lose
  — an application carrying any other role has to render so it can be declined,
  not crash the queue on a missing style. The badge takes its text from the
  application itself, so only the colours need a default.
*/
const ROLE_STYLE: Partial<Record<PendingApplication['role'], { color: string; bg: string }>> = {
  realtor: { color: Colors.info, bg: Colors.infoLight },
  vendor:  { color: Colors.navy, bg: Colors.border },
};

const DEFAULT_ROLE_STYLE = { color: Colors.navy, bg: Colors.border };

// Only tier1 buys the exclusive metro lock; the page tiers are shared listings.
const TIER_LABEL: Record<string, string> = {
  tier1: 'Tier 1 — Premium ($149)',
  page1: 'Page 1 Standard ($99)',
  page2: 'Page 2 Local ($49)',
};

const DASH = '—';

function initialsOf(name: string): string {
  return name.split(' ').map((w) => w[0] ?? '').join('').toUpperCase().slice(0, 2);
}

/** An unrecognised tier is shown raw rather than guessed at a price. */
function tierLabel(tier?: string): string {
  if (!tier) return DASH;
  return TIER_LABEL[tier] ?? tier;
}

function messageOf(e: unknown): string {
  const msg = (e as { message?: string } | null)?.message;
  return msg && msg.trim() ? msg : 'Please check your connection and try again.';
}

/**
 * The gate every professional passes through. Nothing else in the console
 * matters until an operator can approve or decline from here, so this screen
 * always shows server truth: every mutation is followed by a `reload()` rather
 * than an optimistic row removal.
 */
export default function ApprovalQueueScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data, loading, error, reload } = usePendingApplications();

  // Keyed by uid so two rows never spin together, and so the decline form
  // belongs to one application rather than the whole list.
  const [busyUid,    setBusyUid]    = useState<string | null>(null);
  const [declineUid, setDeclineUid] = useState<string | null>(null);
  const [reason,     setReason]     = useState('');
  const [reasonError, setReasonError] = useState<string | null>(null);

  const closeDecline = () => {
    setDeclineUid(null);
    setReason('');
    setReasonError(null);
  };

  // Android back closes the open decline form instead of popping the screen and
  // throwing away the reason the operator was mid-way through typing.
  useAndroidBack(declineUid !== null && busyUid === null, closeDecline);

  const openDecline = (uid: string) => {
    setDeclineUid(uid);
    setReason('');
    setReasonError(null);
  };

  const approve = async (app: PendingApplication) => {
    setBusyUid(app.uid);
    try {
      await approveApplication({
        uid:       app.uid,
        serviceId: app.serviceId,
        metro:     app.metro,
        tier:      app.tier,
      });
      closeDecline();
      reload();
    } catch (e) {
      // A territory can be claimed between load and approve, which comes back
      // as 'already-exists'. The server's wording is the truth here, so it is
      // shown verbatim and the list is refetched.
      Alert.alert('Could not approve', messageOf(e));
      reload();
    } finally {
      setBusyUid(null);
    }
  };

  const decline = async (app: PendingApplication) => {
    const text = reason.trim();
    if (!text) {
      setReasonError('Give a reason — the applicant is told why.');
      return;
    }

    setBusyUid(app.uid);
    setReasonError(null);
    try {
      await rejectApplication(app.uid, text);
      closeDecline();
      reload();
    } catch (e) {
      Alert.alert('Could not decline', messageOf(e));
    } finally {
      setBusyUid(null);
    }
  };

  // Only count once a load has actually landed — a header that says "0 waiting"
  // while the fetch is in flight is a number we have not earned.
  const settled = !loading && !error;
  const subtitle = settled
    ? `${data.length} ${data.length === 1 ? 'application' : 'applications'} waiting`
    : 'Realtors and vendors awaiting review';

  return (
    <View style={styles.root}>
      <ScreenHeader title="Approval Queue ✅" subtitle={subtitle} />

      <KeyboardAware>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 20 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <AsyncState
            loading={loading}
            error={error}
            empty={data.length === 0}
            emptyIcon="✅"
            emptyText="No applications waiting. Everyone is reviewed."
            onRetry={reload}
          >
            {data.map((app) => {
              const role    = ROLE_STYLE[app.role] ?? DEFAULT_ROLE_STYLE;
              const busy    = busyUid === app.uid;
              const showDecline = declineUid === app.uid;
              const service = app.serviceName ?? app.serviceId ?? DASH;

              return (
                <Card key={app.uid}>
                  {/* Identity */}
                  <View style={styles.topRow}>
                    <Avatar initials={initialsOf(app.name)} size={46} />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.name}>{app.name}</Text>
                      <Text style={styles.contact}>{app.email}</Text>
                      <Text style={styles.contact}>{app.phone ? `📞 ${app.phone}` : DASH}</Text>
                    </View>
                    <Badge label={app.role.toUpperCase()} color={role.color} bg={role.bg} />
                  </View>

                  {!!app.company && <Text style={styles.company}>{app.company}</Text>}
                  <Text style={styles.applied}>Applied {app.appliedAt}</Text>

                  {/* What a vendor is actually asking to hold */}
                  {app.role === 'vendor' && (
                    <View style={styles.requestBlock}>
                      <InfoRow label="Service" value={service} />
                      <InfoRow label="Metro" value={app.metro ?? DASH} />
                      <InfoRow label="Requested tier" value={tierLabel(app.tier)} last />
                    </View>
                  )}

                  {/*
                    A collision means someone already holds this service+metro.
                    Approving on Tier 1 would sell exclusivity twice, so the
                    primary action is blocked until the operator picks a way out.
                  */}
                  {!!app.collision && (
                    <View style={styles.collision}>
                      <Text style={styles.collisionText}>
                        ⚠️ {app.collision.holderName} already holds {service} in{' '}
                        {app.metro ?? DASH}. Approving on Tier 1 would break the
                        exclusivity promise.
                      </Text>
                      <Text style={styles.collisionHint}>
                        Two ways forward: approve them on a shared tier (Page 1 or Page 2),
                        or release the existing holding from the Territories screen first.
                      </Text>
                    </View>
                  )}

                  {/*
                    The NRDS check on a realtor application.

                    Shown for every realtor, including when it is clear — an
                    absent banner would be ambiguous between "checked, fine" and
                    "not checked", and those are very different things to an
                    operator deciding whether to approve.

                    A duplicate does NOT block the Approve button, unlike a
                    territory collision. A collision is a fact about our own
                    data and approving through it provably breaks a paid
                    promise; a duplicate id is a signal that something needs a
                    human look — it could equally be a typo or a genuine agent
                    whose id was mistyped onto another account. Blocking would
                    hand anyone who guesses a real id the power to lock that
                    agent out of the platform.
                  */}
                  {!!app.nrdsVerdict && app.nrdsVerdict.status !== 'missing' && (
                    <View style={app.nrdsVerdict.status === 'clear'
                      ? styles.nrdsClear : styles.nrdsWarn}>
                      <Text style={app.nrdsVerdict.status === 'clear'
                        ? styles.nrdsClearText : styles.nrdsWarnText}>
                        {app.nrdsVerdict.status === 'clear' ? '✓' : '⚠️'}{' '}
                        NRDS {app.nrdsId} — {app.nrdsVerdict.detail}
                      </Text>
                    </View>
                  )}
                  {app.nrdsVerdict?.status === 'missing' && (
                    <View style={styles.nrdsWarn}>
                      <Text style={styles.nrdsWarnText}>
                        ⚠️ No NRDS ID on this application. It predates the field,
                        or was filed another way — ask before approving.
                      </Text>
                    </View>
                  )}

                  {/* Actions */}
                  <View style={styles.actions}>
                    <GoldButton
                      label="Approve"
                      onPress={() => { void approve(app); }}
                      disabled={busy || !!app.collision}
                      style={styles.action}
                    />
                    <OutlineButton
                      label="Decline"
                      onPress={() => openDecline(app.uid)}
                      disabled={busy}
                      style={styles.action}
                    />
                  </View>

                  {busy && <ActivityIndicator color={Colors.gold} style={styles.spinner} />}

                  {/*
                    Alert.prompt is iOS-only, so the reason is collected inline and
                    works the same on Android and web.
                  */}
                  {showDecline && (
                    <View style={styles.declineBox}>
                      <Field
                        label="Reason for declining"
                        value={reason}
                        onChangeText={(t) => { setReason(t); setReasonError(null); }}
                        error={reasonError}
                        placeholder="Licence could not be verified"
                        multiline
                        editable={!busy}
                      />
                      <NavyButton
                        label="Confirm decline"
                        onPress={() => { void decline(app); }}
                        disabled={busy}
                      />
                      <TouchableOpacity
                        onPress={closeDecline}
                        disabled={busy}
                        activeOpacity={0.7}
                        style={styles.cancel}
                      >
                        <Text style={styles.cancelText}>Cancel</Text>
                      </TouchableOpacity>
                    </View>
                  )}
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

  topRow:  { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  name:    { fontSize: 15, fontWeight: '800', color: Colors.navy },
  contact: { fontSize: 11.5, color: Colors.textMuted, marginTop: 3 },
  company: { fontSize: 12.5, fontWeight: '700', color: Colors.text, marginTop: 12 },
  applied: { fontSize: 11, color: Colors.textMuted, marginTop: 6 },

  requestBlock: {
    marginTop: 12, backgroundColor: Colors.background,
    borderRadius: Radius.sm, paddingHorizontal: 12,
  },

  collision: {
    marginTop: 14, backgroundColor: Colors.errorLight,
    borderLeftWidth: 4, borderLeftColor: Colors.error,
    borderRadius: Radius.sm, padding: 13,
  },
  collisionText: { fontSize: 12.5, fontWeight: '700', color: Colors.navy, lineHeight: 18 },
  collisionHint: { fontSize: 11.5, color: Colors.textMuted, marginTop: 7, lineHeight: 17 },

  // Deliberately quieter than `collision`: a clear check is reassurance, not an
  // alert, and a duplicate is a prompt to look rather than a hard stop.
  nrdsClear: {
    marginTop: 14, backgroundColor: Colors.successLight,
    borderLeftWidth: 3, borderLeftColor: Colors.success,
    borderRadius: Radius.sm, padding: 11,
  },
  nrdsClearText: { fontSize: 11.5, color: Colors.textMuted, lineHeight: 17 },
  nrdsWarn: {
    marginTop: 14, backgroundColor: Colors.errorLight,
    borderLeftWidth: 3, borderLeftColor: Colors.error,
    borderRadius: Radius.sm, padding: 11,
  },
  nrdsWarnText: { fontSize: 12, fontWeight: '600', color: Colors.navy, lineHeight: 17 },

  actions: {
    flexDirection: 'row', gap: 10, marginTop: 14, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  action:  { flex: 1 },
  spinner: { marginTop: 12 },

  declineBox: {
    marginTop: 14, paddingTop: 14,
    borderTopWidth: 1, borderTopColor: Colors.border,
  },
  cancel:     { paddingVertical: 12, alignItems: 'center' },
  cancelText: { fontSize: 13, fontWeight: '700', color: Colors.textMuted },
});
