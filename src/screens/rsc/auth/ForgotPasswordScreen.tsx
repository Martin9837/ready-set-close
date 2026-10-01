import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, ActivityIndicator,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Spacing } from '../../../theme/colors';
import { GoldButton, Card } from '../../../components/rsc';
import Field from '../../../components/rsc/Field';
import { useAuth, getFriendlyError } from '../../../context/AuthContext';
import KeyboardAware from '../../../components/rsc/KeyboardAware';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function ForgotPasswordScreen({ navigation }: Props) {
  const { resetPassword } = useAuth();
  const [email, setEmail] = useState('');
  const [busy,  setBusy]  = useState(false);
  const [sent,  setSent]  = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (email.trim().length < 4 || busy) return;
    setBusy(true);
    setError(null);
    try {
      await resetPassword(email);
      setSent(true);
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

          <Text style={s.title}>Reset Password</Text>
          <Text style={s.sub}>We'll email you a link to set a new one.</Text>

          <Card style={s.card}>
            {sent ? (
              <View style={s.done}>
                <Text style={s.doneIcon}>📬</Text>
                <Text style={s.doneTitle}>Check your inbox</Text>
                <Text style={s.doneBody}>
                  If an account exists for {email.trim()}, a reset link is on its way.
                </Text>
                <GoldButton label="Back to Sign In" onPress={() => navigation.goBack()} />
              </View>
            ) : (
              <>
                <Field
                  label="Email address"
                  value={email}
                  onChangeText={(t) => { setEmail(t); setError(null); }}
                  autoCapitalize="none"
                  autoComplete="email"
                  keyboardType="email-address"
                  placeholder="you@company.com"
                  editable={!busy}
                  error={error}
                />
                {busy
                  ? <ActivityIndicator color={Colors.gold} style={s.spinner} />
                  : <GoldButton
                      label="Send Reset Link"
                      onPress={submit}
                      disabled={email.trim().length < 4}
                    />}
              </>
            )}
          </Card>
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
  spinner: { paddingVertical: 16 },
  done:      { alignItems: 'center', gap: 10 },
  doneIcon:  { fontSize: 40 },
  doneTitle: { fontSize: 18, fontWeight: '800', color: Colors.navy },
  doneBody:  {
    fontSize: 14, color: Colors.textMuted, textAlign: 'center',
    lineHeight: 20, marginBottom: 10,
  },
});
