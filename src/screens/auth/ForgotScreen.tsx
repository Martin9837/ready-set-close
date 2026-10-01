import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity, Alert, SafeAreaView } from 'react-native';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import Input  from '../../components/ui/Input';
import Button from '../../components/ui/Button';

export default function ForgotScreen({ navigation }: any) {
  const { resetPassword } = useAuth();
  const [email,   setEmail]   = useState('');
  const [sent,    setSent]    = useState(false);
  const [loading, setLoading] = useState(false);

  const handle = async () => {
    if (!email) return Alert.alert('Enter your email address');
    setLoading(true);
    try {
      await resetPassword(email.trim().toLowerCase());
      setSent(true);
    } catch {
      Alert.alert('Error', 'Could not send reset email. Check the address and try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.back}>
          <Text style={styles.backText}>‹ Back</Text>
        </TouchableOpacity>

        <Text style={{ fontSize: 40, marginBottom: 20 }}>🔐</Text>
        <Text style={styles.title}>Reset Password</Text>
        <Text style={styles.sub}>We'll send you a link to reset your password.</Text>

        {sent ? (
          <View style={styles.successCard}>
            <Text style={{ fontSize: 32, marginBottom: 12 }}>✅</Text>
            <Text style={styles.successTitle}>Email Sent!</Text>
            <Text style={styles.successSub}>Check your inbox for a password reset link.</Text>
            <Button label="Back to Sign In" onPress={() => navigation.goBack()} color={Colors.inspector} style={{ marginTop: 20 }} />
          </View>
        ) : (
          <>
            <View style={styles.form}>
              <Input label="Email Address" value={email} onChangeText={setEmail} placeholder="you@example.com" keyboardType="email-address" autoCapitalize="none" icon="📧" />
            </View>
            <Button label="Send Reset Link" onPress={handle} color={Colors.inspector} loading={loading} />
          </>
        )}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:         { flex: 1, backgroundColor: Colors.background },
  container:    { flex: 1, padding: 24, paddingTop: 16 },
  back:         { marginBottom: 32 },
  backText:     { fontSize: 16, fontWeight: '600', color: Colors.inspector },
  title:        { fontSize: 26, fontWeight: '800', color: Colors.label, marginBottom: 6 },
  sub:          { fontSize: 14, color: Colors.sublabel, marginBottom: 28 },
  form:         { backgroundColor: Colors.card, borderRadius: 20, padding: 18, marginBottom: 20, shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  successCard:  { backgroundColor: Colors.card, borderRadius: 20, padding: 28, alignItems: 'center', shadowColor: '#000', shadowOpacity: 0.05, shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2 },
  successTitle: { fontSize: 20, fontWeight: '800', color: Colors.label, marginBottom: 8 },
  successSub:   { fontSize: 14, color: Colors.sublabel, textAlign: 'center', lineHeight: 20 },
});
