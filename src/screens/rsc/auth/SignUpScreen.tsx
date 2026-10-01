import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator, Linking,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Colors, Spacing, Radius } from '../../../theme/colors';
import { GoldButton, Card } from '../../../components/rsc';
import Field from '../../../components/rsc/Field';
import { useAuth, getFriendlyError } from '../../../context/AuthContext';
import { SERVICE_CATEGORIES } from '../../../data/serviceCategories';
import { VENDOR_PLANS } from '../../../data/rscData';
import KeyboardAware from '../../../components/rsc/KeyboardAware';
import {
  NAR_LOOKUP_URL, isWellFormedNrdsId, nrdsFieldError, normalizeNrdsId,
} from '../../../config/nrds';

type ProRole = 'realtor' | 'vendor';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route:      RouteProp<any>;
};

const ROLES: { key: ProRole; icon: string; label: string }[] = [
  { key: 'realtor', icon: '🏡', label: 'Realtor' },
  { key: 'vendor',  icon: '🔧', label: 'Vendor' },
];

export default function SignUpScreen({ navigation, route }: Props) {
  const { signUpPro } = useAuth();

  // `route` is RouteProp<any>, so `params.role` is `any` and typechecks even when
  // it is 'admin' — which the Firestore rules reject, but only *after*
  // createUserWithEmailAndPassword has already taken the email. Validate here.
  const requested = route.params?.role;
  const initialRole: ProRole = ROLES.some((r) => r.key === requested)
    ? (requested as ProRole)
    : 'realtor';

  const [role,     setRole]     = useState<ProRole>(initialRole);
  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [phone,    setPhone]    = useState('');
  const [password, setPassword] = useState('');
  const [confirm,  setConfirm]  = useState('');
  // A vendor's application. `approveUser` REQUIRES serviceId and metro — without
  // them every vendor approval failed with "A vendor needs vendorId, serviceId
  // and metro", so no vendor could ever be published and the buyer catalogue
  // stayed empty. The tier is what they are *asking* for; the admin confirms it.
  const [serviceId, setServiceId] = useState('');
  const [metro,     setMetro]     = useState('');
  const [tier,      setTier]      = useState<'tier1' | 'page1' | 'page2'>('tier1');
  // A realtor's NAR membership id. Collected at signup because it is the one
  // thing an admin can check against anything; see src/config/nrds.ts for what
  // that check can and cannot establish.
  const [nrdsId,    setNrdsId]    = useState('');
  const [busy,     setBusy]     = useState(false);
  const [error,    setError]    = useState<string | null>(null);

  const mismatch = confirm.length > 0 && confirm !== password;
  // A vendor application is incomplete without a category and a market.
  const vendorReady = role !== 'vendor' || (serviceId !== '' && metro.trim().length > 1);
  // A realtor application without an NRDS ID cannot be checked against
  // anything, so it is required rather than optional. Vendors are not NAR
  // members and must never be asked for one.
  const realtorReady = role !== 'realtor' || isWellFormedNrdsId(nrdsId);
  const canSubmit =
    name.trim().length > 1 &&
    email.trim().length > 3 &&
    password.length >= 6 &&
    !mismatch &&
    confirm.length > 0 &&
    vendorReady &&
    realtorReady &&
    !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await signUpPro({
        email, password, name, role,
        phone: phone || undefined,
        ...(role === 'vendor'
          ? { serviceId, metro: metro.trim(), requestedTier: tier }
          : { nrdsId: normalizeNrdsId(nrdsId) }),
      });
      // Root navigator routes to the approval-pending screen from here.
    } catch (e) {
      setError(getFriendlyError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={s.root} edges={['top', 'bottom']}>
      <KeyboardAware
        style={s.flex}
      >
        <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={s.back}>
            <Text style={s.backText}>‹  Back</Text>
          </TouchableOpacity>

          <Text style={s.title}>Create Account</Text>
          <Text style={s.sub}>Join the Ready Set Close network</Text>

          <Card style={s.card}>
            <Text style={s.roleLabel}>I AM A</Text>
            <View style={s.roleRow}>
              {ROLES.map((r) => {
                const active = r.key === role;
                return (
                  <TouchableOpacity
                    key={r.key}
                    style={[s.roleChip, active && s.roleChipActive]}
                    onPress={() => setRole(r.key)}
                    disabled={busy}
                    activeOpacity={0.8}
                  >
                    <Text style={s.roleIcon}>{r.icon}</Text>
                    <Text style={[s.roleText, active && s.roleTextActive]}>{r.label}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {/*
              Vendor-only application details. Collected here because approval is
              a territory claim: an admin has to know which service and which
              market before they can check nobody already holds it.
            */}
            {role === 'vendor' && (
              <View style={s.vendorBlock}>
                <Text style={s.pickerLabel}>SERVICE CATEGORY</Text>
                <View style={s.chipWrap}>
                  {SERVICE_CATEGORIES.map((c) => {
                    const active = c.id === serviceId;
                    return (
                      <TouchableOpacity
                        key={c.id}
                        style={[s.chip, active && s.chipActive]}
                        activeOpacity={0.8}
                        onPress={() => { setServiceId(c.id); setError(null); }}
                        disabled={busy}
                      >
                        <Text style={[s.chipText, active && s.chipTextActive]}>
                          {c.icon} {c.name}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>

                <Field
                  label="Market / metro"
                  value={metro}
                  onChangeText={(v) => { setMetro(v); setError(null); }}
                  placeholder="e.g. Denver Metro"
                  autoCapitalize="words"
                  editable={!busy}
                  hint="The metro you want to serve. Tier 1 locks it exclusively."
                />

                <Text style={s.pickerLabel}>PLAN YOU'RE APPLYING FOR</Text>
                <View style={s.chipWrap}>
                  {VENDOR_PLANS.map((plan) => {
                    const key = plan.key as 'tier1' | 'page1' | 'page2';
                    const active = key === tier;
                    return (
                      <TouchableOpacity
                        key={plan.key}
                        style={[s.chip, active && s.chipActive]}
                        activeOpacity={0.8}
                        onPress={() => setTier(key)}
                        disabled={busy}
                      >
                        <Text style={[s.chipText, active && s.chipTextActive]}>
                          {plan.name} · ${plan.price}
                        </Text>
                      </TouchableOpacity>
                    );
                  })}
                </View>
              </View>
            )}

            {/*
              Realtor-only. A vendor is not a NAR member and must never be shown
              this — asking would make the field meaningless and the duplicate
              check noisy.
            */}
            {role === 'realtor' && (
              <View style={s.realtorBlock}>
                <Field
                  label="NRDS ID (9 Digits)"
                  value={nrdsId}
                  onChangeText={(t) => { setNrdsId(t); setError(null); }}
                  placeholder="123456789"
                  keyboardType="number-pad"
                  // 13 not 9: people paste ids with dashes or spaces, and
                  // `normalizeNrdsId` strips them. Capping at exactly 9 would
                  // silently truncate a pasted "123-456-789" to "123-456-7".
                  maxLength={13}
                  editable={!busy}
                  error={nrdsFieldError(nrdsId)}
                  hint="Your NAR membership number. We use it to verify you are a REALTOR®."
                />
                <Text
                  style={s.lookupLink}
                  onPress={() => { Linking.openURL(NAR_LOOKUP_URL).catch(() => {}); }}
                >
                  Don't know your NRDS ID? Look it up here
                </Text>
              </View>
            )}

            <Field
              label={role === 'vendor' ? 'Company name' : 'Full name'}
              value={name}
              onChangeText={(t) => { setName(t); setError(null); }}
              placeholder={role === 'vendor' ? 'Your company name' : 'Your full name'}
              autoCapitalize="words"
              editable={!busy}
            />
            <Field
              label="Email address"
              value={email}
              onChangeText={(t) => { setEmail(t); setError(null); }}
              autoCapitalize="none"
              autoComplete="email"
              keyboardType="email-address"
              placeholder="you@company.com"
              editable={!busy}
            />
            <Field
              label="Phone number"
              value={phone}
              onChangeText={setPhone}
              keyboardType="phone-pad"
              placeholder="(555) 000-0000"
              editable={!busy}
              hint="Optional — used for buyer callbacks."
            />
            <Field
              label="Password"
              value={password}
              onChangeText={(t) => { setPassword(t); setError(null); }}
              secureTextEntry
              placeholder="At least 6 characters"
              editable={!busy}
            />
            <Field
              label="Confirm password"
              value={confirm}
              onChangeText={(t) => { setConfirm(t); setError(null); }}
              secureTextEntry
              placeholder="Re-enter your password"
              editable={!busy}
              error={mismatch ? 'Passwords do not match.' : error}
            />

            <Text style={s.note}>
              Realtor and vendor accounts are reviewed before activation.
              You'll get an email once you're approved.
            </Text>

            {busy
              ? <ActivityIndicator color={Colors.gold} style={s.spinner} />
              : <GoldButton label="Create Account" onPress={submit} disabled={!canSubmit} />}
          </Card>

          <View style={s.footer}>
            <Text style={s.footerText}>Already have an account?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('SignIn', { role })}>
              <Text style={s.footerLink}>Sign in</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAware>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  vendorBlock:  { marginBottom: 4 },
  realtorBlock: { marginBottom: 4 },
  lookupLink: {
    // Sits directly under the field's own hint, so it pulls up to read as part
    // of the same block rather than as a stray line.
    marginTop: -6, marginBottom: 14,
    fontSize: 12, color: Colors.gold, fontWeight: '600',
    textDecorationLine: 'underline',
  },
  pickerLabel: {
    fontSize: 10, fontWeight: '800', color: Colors.textMuted,
    letterSpacing: 0.7, marginBottom: 8,
  },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 16 },
  chip: {
    paddingVertical: 8, paddingHorizontal: 12,
    borderRadius: Radius.pill,
    borderWidth: 1.5, borderColor: Colors.border,
    backgroundColor: Colors.background,
  },
  chipActive:     { borderColor: Colors.gold, backgroundColor: Colors.gold },
  chipText:       { fontSize: 12, fontWeight: '700', color: Colors.textMuted },
  chipTextActive: { color: Colors.navy },

  root:   { flex: 1, backgroundColor: Colors.navyDeep },
  flex:   { flex: 1 },
  scroll: { padding: Spacing.xl, paddingTop: Spacing.md, flexGrow: 1 },
  back:     { paddingVertical: 8, marginBottom: 4 },
  backText: { color: 'rgba(255,255,255,0.8)', fontSize: 15, fontWeight: '600' },
  title: { fontSize: 28, fontWeight: '800', color: Colors.white, marginTop: 8 },
  sub:   { fontSize: 14, color: 'rgba(255,255,255,0.6)', marginTop: 4, marginBottom: 24 },
  card:  { padding: Spacing.xl },

  roleLabel: {
    fontSize: 11, fontWeight: '700', color: Colors.textMuted,
    letterSpacing: 0.6, marginBottom: 8,
  },
  roleRow:  { flexDirection: 'row', gap: 8, marginBottom: 18 },
  roleChip: {
    flex: 1, alignItems: 'center', paddingVertical: 12,
    borderRadius: Radius.sm, borderWidth: 1.5, borderColor: Colors.border,
    backgroundColor: Colors.background, gap: 4,
  },
  roleChipActive: { borderColor: Colors.gold, backgroundColor: '#fdf8ea' },
  roleIcon:       { fontSize: 20 },
  roleText:       { fontSize: 12, fontWeight: '700', color: Colors.textMuted },
  roleTextActive: { color: Colors.navy },

  note: {
    fontSize: 12, color: Colors.textMuted, lineHeight: 17,
    marginBottom: 16, marginTop: 2,
  },
  spinner: { paddingVertical: 16 },
  footer: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 6, marginTop: 24,
  },
  footerText: { color: 'rgba(255,255,255,0.6)', fontSize: 14 },
  footerLink: { color: Colors.gold, fontSize: 14, fontWeight: '700' },
});
