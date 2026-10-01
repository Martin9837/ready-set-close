import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import type { RouteProp } from '@react-navigation/native';
import { Colors, Spacing, Radius } from '../../../theme/colors';
import { GoldButton, Card } from '../../../components/rsc';
import Field from '../../../components/rsc/Field';
import { useAuth, getFriendlyError } from '../../../context/AuthContext';
import KeyboardAware from '../../../components/rsc/KeyboardAware';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  /** `code` arrives pre-filled when the buyer taps a readysetclose:// invite link. */
  route: RouteProp<any>;
};

/**
 * Buyer onboarding.
 *
 * Buyers do not sign up cold — a realtor gives them a code, which is what links
 * the account to that professional and unlocks their vendor network. Validation
 * happens server-side in the `redeemInvite` callable.
 */
export default function InviteScreen({ navigation, route }: Props) {
  const { redeemInvite } = useAuth();

  const [code,     setCode]     = useState(route.params?.code?.toUpperCase() ?? '');
  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [busy,     setBusy]     = useState(false);
  const [error,    setError]    = useState<string | null>(null);

  const canSubmit =
    code.trim().length >= 5 &&
    name.trim().length > 1 &&
    email.trim().length > 3 &&
    password.length >= 6 &&
    !busy;

  const submit = async () => {
    if (!canSubmit) return;
    setBusy(true);
    setError(null);
    try {
      await redeemInvite(code, { email, password, name });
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

          <Text style={s.emoji}>🎉</Text>
          <Text style={s.title}>Welcome to{'\n'}Ready Set Close</Text>
          <Text style={s.sub}>
            Enter the code from your realtor to unlock your vendor network and
            $50 closing-gift discounts.
          </Text>

          <Card style={s.card}>
            <Field
              label="Invite code"
              value={code}
              onChangeText={(t) => { setCode(t.toUpperCase()); setError(null); }}
              autoCapitalize="characters"
              autoCorrect={false}
              placeholder="Enter your code"
              editable={!busy}
              style={s.codeField}
            />

            <View style={s.divider} />

            <Field
              label="Your name"
              value={name}
              onChangeText={(t) => { setName(t); setError(null); }}
              placeholder="Your full name"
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
              placeholder="you@gmail.com"
              editable={!busy}
            />
            <Field
              label="Create a password"
              value={password}
              onChangeText={(t) => { setPassword(t); setError(null); }}
              secureTextEntry
              placeholder="At least 6 characters"
              editable={!busy}
              error={error}
            />

            {busy
              ? <ActivityIndicator color={Colors.gold} style={s.spinner} />
              : <GoldButton label="Get Started  →" onPress={submit} disabled={!canSubmit} />}
          </Card>

          <TouchableOpacity onPress={() => navigation.navigate('SignIn', {})}>
            <Text style={s.footerLink}>Already have an account? Sign in</Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAware>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  root:   { flex: 1, backgroundColor: Colors.navyDeep },
  flex:   { flex: 1 },
  scroll: { padding: Spacing.xl, paddingTop: Spacing.md, flexGrow: 1 },
  back:     { paddingVertical: 8 },
  backText: { color: 'rgba(255,255,255,0.8)', fontSize: 15, fontWeight: '600' },
  emoji: { fontSize: 44, textAlign: 'center', marginTop: 8 },
  title: {
    fontSize: 28, fontWeight: '800', color: Colors.white,
    textAlign: 'center', marginTop: 10, lineHeight: 34,
  },
  sub: {
    fontSize: 14, color: 'rgba(255,255,255,0.65)', textAlign: 'center',
    marginTop: 10, marginBottom: 24, lineHeight: 20,
  },
  card:      { padding: Spacing.xl },
  codeField: { marginBottom: 4 },
  divider: {
    height: 1, backgroundColor: Colors.border,
    marginVertical: 18, marginHorizontal: -Spacing.xl,
  },
  spinner: { paddingVertical: 16 },
  footerLink: {
    color: Colors.gold, fontSize: 14, fontWeight: '700',
    textAlign: 'center', marginTop: 24,
  },
});
