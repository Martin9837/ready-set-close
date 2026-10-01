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
  navigation: NativeStackNavigationProp<AuthStackParams, 'SignUp'>;
  route:      RouteProp<AuthStackParams, 'SignUp'>;
};

const roleColors: Record<string, string> = { inspector: Colors.inspector, vendor: Colors.vendor, client: Colors.client, admin: Colors.admin };

export default function SignUpScreen({ navigation, route }: Props) {
  const { role } = route.params;
  const color = roleColors[role] || Colors.inspector;
  const { signUp } = useAuth();

  const [name,     setName]     = useState('');
  const [email,    setEmail]    = useState('');
  const [password, setPassword] = useState('');
  const [confirm,  setConfirm]  = useState('');
  const [loading,  setLoading]  = useState(false);

  const handleSignUp = async () => {
    if (!name || !email || !password || !confirm) return Alert.alert('Missing fields', 'Please fill in all fields.');
    if (password !== confirm) return Alert.alert('Password mismatch', 'Passwords do not match.');
    if (password.length < 8)  return Alert.alert('Weak password', 'Password must be at least 8 characters.');
    setLoading(true);
    try {
      await signUp(email.trim().toLowerCase(), password, role as UserRole, name.trim());
    } catch (e: any) {
      Alert.alert('Registration Failed', getFriendlyError(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAware>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
            <Text style={[styles.backText, { color }]}>‹ Back</Text>
          </TouchableOpacity>

          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.sub}>Join HomeHub as a{role === 'inspector' ? 'n' : ''} {role}</Text>

          <View style={styles.form}>
            <Input label="Full Name"       value={name}     onChangeText={setName}     placeholder="John Martinez"     icon="👤" accentColor={color} />
            <Input label="Email Address"   value={email}    onChangeText={setEmail}    placeholder="you@example.com"   icon="📧" keyboardType="email-address" autoCapitalize="none" accentColor={color} />
            <Input label="Password"        value={password} onChangeText={setPassword} placeholder="Min. 8 characters" icon="🔒" secureTextEntry accentColor={color} />
            <Input label="Confirm Password" value={confirm} onChangeText={setConfirm}  placeholder="Re-enter password" icon="✅" secureTextEntry accentColor={color} />
          </View>

          <Button label="Create Account" onPress={handleSignUp} color={color} loading={loading} style={styles.btn} />

          <View style={styles.signInRow}>
            <Text style={styles.signInLabel}>Already have an account?  </Text>
            <TouchableOpacity onPress={() => navigation.navigate('SignIn', { role })}>
              <Text style={[styles.signInLink, { color }]}>Sign in</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.terms}>By creating an account you agree to HomeHub's Terms of Service and Privacy Policy.</Text>
        </ScrollView>
      </KeyboardAware>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:       { flex: 1, backgroundColor: Colors.background },
  container:  { padding: 24, paddingTop: 12 },
  back:       { marginBottom: 24 },
  backText:   { fontSize: 16, fontWeight: '600' },
  title:      { fontSize: 26, fontWeight: '800', color: Colors.label, marginBottom: 6 },
  sub:        { fontSize: 14, color: Colors.sublabel, marginBottom: 28 },
  form:       { backgroundColor: Colors.card, borderRadius: 20, padding: 18, marginBottom: 20, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  btn:        { marginBottom: 24 },
  signInRow:  { flexDirection: 'row', justifyContent: 'center', marginBottom: 24 },
  signInLabel:{ fontSize: 14, color: Colors.sublabel },
  signInLink: { fontSize: 14, fontWeight: '700' },
  terms:      { fontSize: 11, color: Colors.tertiary, textAlign: 'center', lineHeight: 16 },
});
