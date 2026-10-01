import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TextInput,
  TouchableOpacity,
  Alert,
  Keyboard,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { verifyOTP, sendOTP } from '../../services/twilio';
import { collection, query, where, getDocs, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<any>;
};

const CODE_LENGTH = 6;
const COUNTDOWN_SECONDS = 60;

export default function OTPScreen({ navigation, route }: Props) {
  const { phone } = route.params as { phone: string };
  const { user } = useAuth();

  const [digits, setDigits]     = useState<string[]>(Array(CODE_LENGTH).fill(''));
  const [focused, setFocused]   = useState(0);
  const [countdown, setCountdown] = useState(COUNTDOWN_SECONDS);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);

  const inputs = useRef<(TextInput | null)[]>(Array(CODE_LENGTH).fill(null));

  // Countdown timer
  useEffect(() => {
    if (countdown <= 0) return;
    const id = setInterval(() => setCountdown((c) => c - 1), 1000);
    return () => clearInterval(id);
  }, [countdown]);

  const handleChange = (text: string, index: number) => {
    const char = text.replace(/\D/g, '').slice(-1);
    const newDigits = [...digits];
    newDigits[index] = char;
    setDigits(newDigits);

    if (char && index < CODE_LENGTH - 1) {
      inputs.current[index + 1]?.focus();
      setFocused(index + 1);
    }
    // Just dismiss keyboard when last digit entered — user taps Verify button
    if (char && index === CODE_LENGTH - 1) {
      Keyboard.dismiss();
    }
  };

  const handleKeyPress = (key: string, index: number) => {
    if (key === 'Backspace') {
      const newDigits = [...digits];
      if (newDigits[index]) {
        newDigits[index] = '';
        setDigits(newDigits);
      } else if (index > 0) {
        newDigits[index - 1] = '';
        setDigits(newDigits);
        inputs.current[index - 1]?.focus();
        setFocused(index - 1);
      }
    }
  };

  const doVerify = async (code: string) => {
    setVerifying(true);
    try {
      const result = await verifyOTP(phone, code);
      if (result.valid) {
        // Update the lead status from pending_client → client_verified
        try {
          const digitsOnly = phone.replace(/\D/g, '');
          let leadDoc: any = null;
          // Try exact match first, then digits-only match (handles format differences)
          for (const [field, value] of [
            ['clientPhone', phone],
            ['clientPhoneDigits', digitsOnly],
          ]) {
            const q = query(
              collection(db, 'leads'),
              where(field, '==', value),
              where('status', '==', 'pending_client'),
            );
            const snap = await getDocs(q);
            if (!snap.empty) { leadDoc = snap.docs[0]; break; }
          }
          if (leadDoc) {
            await updateDoc(doc(db, 'leads', leadDoc.id), {
              status: 'client_verified',
              updatedAt: serverTimestamp(),
            });
          }
        } catch (e) {
          console.warn('[OTP] Failed to update lead status:', e);
        }
        // Save verified phone to user profile so app remembers on relaunch
        try {
          if (user) {
            await updateDoc(doc(db, 'users', user.uid), {
              verifiedPhone: phone,
              updatedAt: serverTimestamp(),
            });
          }
        } catch (e) {
          console.warn('[OTP] Failed to save verifiedPhone:', e);
        }
        navigation.navigate('CCategories', { phone });
      } else {
        Alert.alert('Invalid Code', 'The code you entered is incorrect. Please try again.');
        setDigits(Array(CODE_LENGTH).fill(''));
        inputs.current[0]?.focus();
        setFocused(0);
      }
    } catch (err: any) {
      const msg: string = err.message || 'Verification failed. Please try again.';
      Alert.alert(
        'Verification Failed',
        msg,
        [{ text: 'Resend Code', onPress: handleResend }, { text: 'OK' }],
      );
      setDigits(Array(CODE_LENGTH).fill(''));
      inputs.current[0]?.focus();
      setFocused(0);
    } finally {
      setVerifying(false);
    }
  };

  const handleVerify = () => {
    const code = digits.join('');
    if (code.length < CODE_LENGTH) {
      Alert.alert('Incomplete Code', 'Please enter all 6 digits.');
      return;
    }
    doVerify(code);
  };

  const handleResend = async () => {
    setResending(true);
    try {
      await sendOTP(phone);
      setCountdown(COUNTDOWN_SECONDS);
      setDigits(Array(CODE_LENGTH).fill(''));
      inputs.current[0]?.focus();
      setFocused(0);
      Alert.alert('Code Resent', `A new code was sent to ${phone}`);
    } catch {
      Alert.alert('Error', 'Failed to resend code.');
    } finally {
      setResending(false);
    }
  };

  const displayPhone = phone; // show full international number as-is
  const codeComplete = digits.every((d) => d !== '');

  return (
    <SafeAreaView style={styles.root}>
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backArrow}>‹</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        <View style={styles.lockCircle}>
          <Text style={styles.lockEmoji}>🔐</Text>
        </View>

        <Text style={styles.title}>Enter Verification Code</Text>
        <Text style={styles.subtitle}>
          We sent a 6-digit code to{'\n'}
          <Text style={styles.phoneHighlight}>{displayPhone}</Text>
        </Text>

        {/* OTP BOXES */}
        <View style={styles.otpRow}>
          {Array(CODE_LENGTH).fill(null).map((_, i) => (
            <TouchableOpacity
              key={i}
              activeOpacity={1}
              onPress={() => { inputs.current[i]?.focus(); setFocused(i); }}
            >
              <TextInput
                ref={(ref) => { inputs.current[i] = ref; }}
                style={[
                  styles.otpBox,
                  focused === i && styles.otpBoxActive,
                  digits[i] && styles.otpBoxFilled,
                ]}
                value={digits[i]}
                onChangeText={(t) => handleChange(t, i)}
                onKeyPress={({ nativeEvent }) => handleKeyPress(nativeEvent.key, i)}
                onFocus={() => setFocused(i)}
                keyboardType="numeric"
                maxLength={1}
                textAlign="center"
                selectTextOnFocus
                caretHidden
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* COUNTDOWN / RESEND */}
        <View style={styles.resendRow}>
          {countdown > 0 ? (
            <Text style={styles.countdownText}>
              Resend code in{' '}
              <Text style={styles.countdownTimer}>{countdown}s</Text>
            </Text>
          ) : (
            <TouchableOpacity onPress={handleResend} disabled={resending}>
              <Text style={styles.resendLink}>
                {resending ? 'Resending...' : 'Resend Code'}
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* VERIFY BUTTON */}
        <Button
          label={verifying ? 'Verifying...' : 'Verify →'}
          onPress={handleVerify}
          color={Colors.client}
          variant="solid"
          size="lg"
          fullWidth
          loading={verifying}
          disabled={!codeComplete || verifying}
          style={styles.verifyBtn}
        />

        <Text style={styles.hint}>
          Didn't receive a code? Check that your phone number is correct, or
          wait for the countdown to resend.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const BOX_SIZE = 50;

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  header: {
    flexDirection: 'row',
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: Colors.card,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  backBtn: { padding: 8, width: 40 },
  backArrow: { fontSize: 28, color: Colors.client, lineHeight: 30 },

  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 40,
  },

  lockCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.clientLight,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 20,
  },
  lockEmoji: { fontSize: 36 },

  title: {
    fontSize: 24,
    fontWeight: '800',
    color: Colors.label,
    marginBottom: 10,
    textAlign: 'center',
  },
  subtitle: {
    fontSize: 15,
    color: Colors.sublabel,
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 32,
  },
  phoneHighlight: { color: Colors.client, fontWeight: '700' },

  otpRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 24,
  },
  otpBox: {
    width: BOX_SIZE,
    height: 62,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.border,
    backgroundColor: Colors.card,
    fontSize: 24,
    fontWeight: '700',
    color: Colors.label,
    textAlign: 'center',
  },
  otpBoxActive: {
    borderColor: Colors.client,
    backgroundColor: Colors.clientLight,
  },
  otpBoxFilled: {
    borderColor: Colors.client,
  },

  resendRow: { marginBottom: 28 },
  countdownText: { color: Colors.sublabel, fontSize: 14 },
  countdownTimer: { color: Colors.error, fontWeight: '700' },
  resendLink: {
    color: Colors.client,
    fontWeight: '700',
    fontSize: 14,
    textDecorationLine: 'underline',
  },

  verifyBtn: { width: '100%' },
  hint: {
    color: Colors.tertiary,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 20,
    lineHeight: 17,
  },
});
