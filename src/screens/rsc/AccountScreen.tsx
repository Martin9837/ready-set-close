import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
  Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../config/firebase';
import { Colors, Radius } from '../../theme/colors';
import { Card, GoldButton } from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import Field from '../../components/rsc/Field';
import { useAuth } from '../../context/AuthContext';
import KeyboardAware from '../../components/rsc/KeyboardAware';

type Props = { navigation: NativeStackNavigationProp<any> };

type ExportResult = {
  counts:    { leads: number; deals: number; invites: number };
  truncated: string[];
};

/**
 * Account & Data.
 *
 * Exists because App Store Guideline 5.1.1(v) requires in-app account deletion
 * for any app that lets people create an account, and Google Play requires an
 * equivalent path. Without this screen RSC would be rejected at review.
 *
 * The copy here deliberately matches what `requestAccountDeletion` actually
 * does — including the part that is inconvenient to admit, that leads are
 * anonymised rather than erased.
 */
export default function AccountScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { appUser, logOut } = useAuth();

  const [confirm,  setConfirm]  = useState('');
  const [deleting, setDeleting] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error,    setError]    = useState<string | null>(null);
  const [exported, setExported] = useState<ExportResult | null>(null);

  const isVendor = appUser?.role === 'vendor';
  const canDelete = confirm.trim().toUpperCase() === 'DELETE' && !deleting;

  const runExport = async () => {
    setExporting(true);
    setError(null);
    try {
      const call = httpsCallable<Record<string, never>, ExportResult>(
        functions, 'exportMyData',
      );
      const { data } = await call({});
      setExported(data);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not prepare your data.');
    } finally {
      setExporting(false);
    }
  };

  const runDelete = async () => {
    if (!canDelete) return;
    setDeleting(true);
    setError(null);
    try {
      const call = httpsCallable<{ confirmText: string }, { ok: boolean }>(
        functions, 'requestAccountDeletion',
      );
      await call({ confirmText: confirm.trim() });
      // The account is gone; drop the session so the app returns to Welcome.
      await logOut();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not delete your account.');
      setDeleting(false);
    }
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Account & Data"
        subtitle="Export a copy, or close your account"
        onBack={() => navigation.goBack()}
      />

      <KeyboardAware>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {!!error && (
            <View style={styles.errorBanner}>
              <Text style={styles.errorText}>{error}</Text>
            </View>
          )}

          {/* ─── What we hold ─────────────────────────────────────────────── */}
          <Card>
            <Text style={styles.cardTitle}>What we hold about you</Text>
            <Text style={styles.body}>
              Your name, email and phone number; your new home's address; your
              walk-through and closing dates; and which vendors you asked for
              quotes.
            </Text>
            <Text style={[styles.body, styles.spaced]}>
              When you request a quote, your name, phone number and property
              address are shared with that vendor — that is how they reach you.
            </Text>

            {exporting ? (
              <ActivityIndicator color={Colors.gold} style={styles.spinner} />
            ) : (
              <GoldButton label="Prepare my data" onPress={runExport} style={styles.action} />
            )}

            {!!exported && (
              <View style={styles.exportBox}>
                <Text style={styles.exportTitle}>Your copy is ready</Text>
                <Text style={styles.exportLine}>
                  {exported.counts.leads} quote request
                  {exported.counts.leads === 1 ? '' : 's'} ·{' '}
                  {exported.counts.deals} deal
                  {exported.counts.deals === 1 ? '' : 's'} ·{' '}
                  {exported.counts.invites} invite
                  {exported.counts.invites === 1 ? '' : 's'}
                </Text>
                {/*
                  Deliberately not claiming a file was saved: Expo has no plain
                  filesystem download, so promising one would be a lie the user
                  could check.
                */}
                <Text style={styles.exportNote}>
                  We'll email the full copy to {appUser?.email ?? 'your address'}{' '}
                  shortly.
                </Text>
                {exported.truncated.length > 0 && (
                  <Text style={styles.exportNote}>
                    Some records were too numerous to list here (
                    {exported.truncated.join(', ')}); the emailed copy is complete.
                  </Text>
                )}
              </View>
            )}
          </Card>

          {/* ─── Deletion ─────────────────────────────────────────────────── */}
          <Card style={styles.dangerCard}>
            <Text style={styles.cardTitle}>Delete my account</Text>

            <Text style={styles.body}>Here is exactly what happens:</Text>

            <Bullet text="Your profile, home details and saved deals are deleted." />
            <Bullet
              text={
                'Your past quote requests are kept, but stripped of your name and ' +
                'contact details. They are also the vendor’s and your ' +
                'realtor’s own business records, so we cannot erase them ' +
                'outright.'
              }
            />
            {isVendor && (
              <Bullet text="Your exclusive service area is released immediately and may be claimed by another vendor." />
            )}
            <Bullet text="You are signed out on every device." last />

            <Text style={styles.warning}>This cannot be undone.</Text>

            <Field
              label="Type DELETE to confirm"
              value={confirm}
              onChangeText={(t) => { setConfirm(t); setError(null); }}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="DELETE"
              editable={!deleting}
              style={styles.confirmField}
            />

            {deleting ? (
              <ActivityIndicator color={Colors.error} style={styles.spinner} />
            ) : (
              <TouchableOpacity
                onPress={runDelete}
                disabled={!canDelete}
                activeOpacity={0.85}
                style={[styles.dangerBtn, !canDelete && styles.dangerBtnDisabled]}
              >
                <Text style={styles.dangerBtnLabel}>Delete my account</Text>
              </TouchableOpacity>
            )}

            <Text style={styles.footnote}>
              Prefer to keep your account? Close this screen — nothing changes
              until you tap the button above.
            </Text>
          </Card>
        </ScrollView>
        <View style={styles.legalRow}>
          <TouchableOpacity
            onPress={() => { Linking.openURL('https://readysetclose.app/terms').catch(() => {}); }}
          >
            <Text style={styles.legalLink}>Terms of Use</Text>
          </TouchableOpacity>
          <Text style={styles.legalDot}>·</Text>
          <TouchableOpacity
            onPress={() => { Linking.openURL('https://readysetclose.app/privacy').catch(() => {}); }}
          >
            <Text style={styles.legalLink}>Privacy Policy</Text>
          </TouchableOpacity>
        </View>
      </KeyboardAware>
    </View>
  );
}

function Bullet({ text, last }: { text: string; last?: boolean }) {
  return (
    <View style={[styles.bullet, last && styles.bulletLast]}>
      <View style={styles.dot} />
      <Text style={styles.bulletText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  legalRow: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 8, paddingBottom: 10,
  },
  legalLink: {
    fontSize: 12.5, color: Colors.navy, fontWeight: '700',
    textDecorationLine: 'underline', paddingVertical: 12,
  },
  legalDot: { fontSize: 12.5, color: Colors.textMuted },

  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  errorBanner: {
    backgroundColor: Colors.errorLight,
    borderLeftWidth: 4, borderLeftColor: Colors.error,
    borderRadius: Radius.sm, padding: 14, marginBottom: 12,
  },
  errorText: { fontSize: 13, color: Colors.error, fontWeight: '600', lineHeight: 18 },

  cardTitle: { fontSize: 16, fontWeight: '800', color: Colors.navy, marginBottom: 10 },
  body:      { fontSize: 13.5, color: Colors.text, lineHeight: 20 },
  spaced:    { marginTop: 10 },
  action:    { marginTop: 16 },
  spinner:   { paddingVertical: 14 },

  exportBox: {
    marginTop: 14, backgroundColor: Colors.background,
    borderRadius: Radius.sm, padding: 14,
  },
  exportTitle: { fontSize: 13.5, fontWeight: '800', color: Colors.navy },
  exportLine:  { fontSize: 13, color: Colors.text, marginTop: 5 },
  exportNote:  { fontSize: 12, color: Colors.textMuted, marginTop: 7, lineHeight: 17 },

  dangerCard: { marginTop: 14, borderLeftWidth: 4, borderLeftColor: Colors.error },

  bullet:     { flexDirection: 'row', gap: 10, marginTop: 12, alignItems: 'flex-start' },
  bulletLast: { marginBottom: 4 },
  dot: {
    width: 6, height: 6, borderRadius: 3,
    backgroundColor: Colors.error, marginTop: 7,
  },
  bulletText: { flex: 1, fontSize: 13, color: Colors.text, lineHeight: 19 },

  warning: {
    fontSize: 13, fontWeight: '800', color: Colors.error,
    marginTop: 16, marginBottom: 4,
  },
  confirmField: { marginTop: 12 },

  // The kit has no danger button — this matches GoldButton's metrics so the two
  // read as the same class of control.
  dangerBtn: {
    backgroundColor: Colors.error,
    borderRadius: Radius.md,
    paddingVertical: 15,
    alignItems: 'center',
  },
  dangerBtnDisabled: { opacity: 0.4 },
  dangerBtnLabel:    { fontSize: 15, fontWeight: '800', color: Colors.white },

  footnote: { fontSize: 12, color: Colors.textMuted, marginTop: 14, lineHeight: 17 },
});
