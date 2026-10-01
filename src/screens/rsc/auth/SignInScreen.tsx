import React, { useState } from 'react';
import {
  ActivityIndicator, Alert, ScrollView, StyleSheet, Text, TouchableOpacity, View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Colors, Spacing } from '../../../theme/colors';
import { GoldButton, Card } from '../../../components/rsc';
import Field from '../../../components/rsc/Field';
import { useAuth, getFriendlyError } from '../../../context/AuthContext';
import KeyboardAware from '../../../components/rsc/KeyboardAware';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route:      RouteProp<any>;
};

const ROLE_COPY: Record<string, { title: string; sub: string }> = {
  realtor: { title: 'Realtor Login', sub: 'Manage buyers & closing gifts' },
  vendor:  { title: 'Vendor Login',  sub: 'View leads & territory' },
};

export default function SignInScreen({ navigation, route }: Props) {
  const role = route.params?.role;
  const copy = (role && ROLE_COPY[role]) || { title: 'Sign In', sub: 'Welcome back' };

  const { signIn } = useAuth();
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [busy,     setBusy]     = useState(false);
  const [error,    setError]    = useState<string | null>(null);

  const canSubmit = email.trim().length > 3 && password.length >= 6 && !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await signIn(email, password);
      // On success the root navigator swaps to the signed-in stack; nothing to
      // navigate to from here.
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

          <Text style={s.title}>{copy.title}</Text>
          <Text style={s.sub}>{copy.sub}</Text>

          <Card style={s.card}>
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
              label="Password"
              value={password}
              onChangeText={(t) => { setPassword(t); setError(null); }}
              secureTextEntry
              autoComplete="current-password"
              placeholder="••••••••"
              editable={!busy}
              error={error}
            />

            <TouchableOpacity onPress={() => navigation.navigate('ForgotPassword')}>
              <Text style={s.link}>Forgot your password?</Text>
            </TouchableOpacity>

            {busy
              ? <ActivityIndicator color={Colors.gold} style={s.spinner} />
              : <GoldButton label="Sign In" onPress={submit} disabled={!canSubmit} />}
          </Card>

          {/*
            Admin accounts are never self-created — the rules only permit
            realtor/vendor at signup, so offering "Create one" here produced a
            guaranteed failure *after* the auth account was taken.
          */}
          {role !== 'admin' && (
            <View style={s.footer}>
              <Text style={s.footerText}>Don't have an account?</Text>
              <TouchableOpacity onPress={() => navigation.navigate('SignUp', { role })}>
                <Text style={s.footerLink}>Create one</Text>
              </TouchableOpacity>
            </View>
          )}
        </ScrollView>
      </KeyboardAware>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root:   { flex: 1, backgroundColor: Colors.navyDeep },
  flex:   { flex: 1 },
  scroll: { padding: Spacing.xl, paddingTop: Spacing.md, flexGrow: 1 },
  back:     { paddingVertical: 8, marginBottom: 4 },
  backText: { color: 'rgba(255,255,255,0.8)', fontSize: 15, fontWeight: '600' },
  title: { fontSize: 28, fontWeight: '800', color: Colors.white, marginTop: 8 },
  sub:   { fontSize: 14, color: 'rgba(255,255,255,0.6)', marginTop: 4, marginBottom: 24 },
  card:  { padding: Spacing.xl },
  link:  {
    color: Colors.navyLight, fontSize: 13, fontWeight: '600',
    textAlign: 'right', marginBottom: 18, marginTop: -4,
  },
  spinner: { paddingVertical: 16 },
  footer: {
    flexDirection: 'row', justifyContent: 'center', alignItems: 'center',
    gap: 6, marginTop: 24,
  },
  footerText: { color: 'rgba(255,255,255,0.6)', fontSize: 14 },
  footerLink: { color: Colors.gold, fontSize: 14, fontWeight: '700' },
});
