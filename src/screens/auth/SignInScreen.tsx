import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Alert, SafeAreaView,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { AuthStackParams } from '../../navigation/AuthNavigator';
import { useAuth, getFriendlyError, UserRole } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import Input  from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import KeyboardAware from '../../components/rsc/KeyboardAware';

type Props = {
  navigation: NativeStackNavigationProp<AuthStackParams, 'SignIn'>;
  route:      RouteProp<AuthStackParams, 'SignIn'>;
};

const ROLE_META: Record<string, { color: string; icon: string; label: string }> = {
  inspector: { color: Colors.inspector, icon: '🔍', label: 'Inspector' },
  vendor:    { color: Colors.vendor,    icon: '🏦', label: 'Vendor' },
  client:    { color: Colors.client,    icon: '👤', label: 'Client' },
  admin:     { color: Colors.admin,     icon: '🛡️', label: 'Admin' },
};

export default function SignInScreen({ navigation, route }: Props) {
  const { role } = route.params;
  const meta = ROLE_META[role] || ROLE_META.inspector;
  const { signIn } = useAuth();

  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [loading,  setLoading]  = useState(false);
  const [showPw,   setShowPw]   = useState(false);

  const handleSignIn = async () => {
    if (!email || !password) return Alert.alert('Missing fields', 'Please enter your email and password.');
    setLoading(true);
    try {
      await signIn(email.trim().toLowerCase(), password);
    } catch (e: any) {
      Alert.alert('Sign In Failed', getFriendlyError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAware>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={[styles.backText, { color: meta.color }]}>‹ Back</Text>
          </TouchableOpacity>

          <View style={[styles.iconWrap, { backgroundColor: meta.color + '18' }]}>
            <Text style={{ fontSize: 36 }}>{meta.icon}</Text>
          </View>
          <Text style={styles.title}>Sign in as {meta.label}</Text>
          <Text style={styles.sub}>Enter your HomeHub credentials</Text>

          <View style={styles.form}>
            <Input
              label="Email address"
              value={email}
              onChangeText={setEmail}
              placeholder="you@example.com"
              keyboardType="email-address"
              autoCapitalize="none"
              icon="📧"
              accentColor={meta.color}
            />
            <Input
              label="Password"
              value={password}
              onChangeText={setPassword}
              placeholder="••••••••"
              secureTextEntry={!showPw}
              icon="🔒"
              rightIcon={showPw ? '🙈' : '👁️'}
              onRightPress={() => setShowPw(!showPw)}
              accentColor={meta.color}
            />
            <TouchableOpacity onPress={() => navigation.navigate('Forgot')} style={styles.forgotRow}>
              <Text style={[styles.forgotText, { color: meta.color }]}>Forgot password?</Text>
            </TouchableOpacity>
          </View>

          <Button label="Sign In" onPress={handleSignIn} color={meta.color} loading={loading} style={styles.btn} />

          <View style={styles.signUpRow}>
            <Text style={styles.signUpLabel}>Don't have an account?  </Text>
            <TouchableOpacity onPress={() => navigation.navigate('SignUp', { role })}>
              <Text style={[styles.signUpLink, { color: meta.color }]}>Create account</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAware>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:       { flex: 1, backgroundColor: Colors.background },
  container:  { padding: 24, paddingTop: 12, paddingBottom: 40 },
  back:       { marginBottom: 24 },
  backText:   { fontSize: 16, fontWeight: '600' },
  iconWrap:   { width: 72, height: 72, borderRadius: 20, alignItems: 'center', justifyContent: 'center', marginBottom: 18 },
  title:      { fontSize: 26, fontWeight: '800', color: Colors.label, marginBottom: 6 },
  sub:        { fontSize: 14, color: Colors.sublabel, marginBottom: 24 },
  form:       { backgroundColor: Colors.card, borderRadius: 20, padding: 18, marginBottom: 20, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  forgotRow:  { alignItems: 'flex-end', marginTop: -4 },
  forgotText: { fontSize: 13, fontWeight: '600' },
  btn:        { marginBottom: 24 },
  signUpRow:  { flexDirection: 'row', justifyContent: 'center' },
  signUpLabel:{ fontSize: 14, color: Colors.sublabel },
  signUpLink: { fontSize: 14, fontWeight: '700' },
});
