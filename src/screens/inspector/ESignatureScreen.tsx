import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TextInput,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

const LEGAL_TEXT = `HOMEHUB INSPECTOR AGREEMENT

This Inspector Services Agreement ("Agreement") is entered into between HomeHub Technologies, Inc. ("Company") and the inspector named below ("Inspector").

1. SERVICES
Inspector agrees to use the HomeHub platform solely for legitimate property inspection activities. Inspector shall provide accurate property addresses, valid client information, and truthful inspection reports.

2. LEAD FEES
Inspector acknowledges that a lead fee is charged per successful lead generation. The Inspector's share is paid upon confirmed vendor engagement. All fees are subject to change with 30 days notice.

3. FRAUD PREVENTION
Inspector shall not submit duplicate, fabricated, or fraudulent leads. Violations will result in immediate account suspension and potential legal action. HomeHub employs automated fraud detection systems.

4. COMPLIANCE
Inspector agrees to comply with all applicable federal, state, and local laws, including but not limited to consumer protection laws, data privacy regulations, and real estate inspection licensing requirements.

5. DATA & PRIVACY
Inspector agrees that HomeHub may collect, store, and process client data in accordance with our Privacy Policy. Inspector shall not share client data with unauthorized third parties.

6. TERMINATION
Either party may terminate this agreement with 30 days written notice. HomeHub may terminate immediately for fraud, violation of terms, or conduct detrimental to clients or the platform.

7. LIMITATION OF LIABILITY
HomeHub's liability shall not exceed the fees paid to Inspector in the preceding 3 months.

8. GOVERNING LAW
This Agreement is governed by the laws of the State of California.

By signing below, Inspector acknowledges reading, understanding, and agreeing to all terms of this Agreement.`;

export default function ESignatureScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [signature, setSignature] = useState('');
  const [agreed,    setAgreed]    = useState(false);
  const [loading,   setLoading]   = useState(false);

  const canSubmit = agreed && signature.trim().length >= 3;

  const handleComplete = async () => {
    if (!canSubmit) return;
    setLoading(true);
    try {
      if (!user) throw new Error('Not authenticated');
      await updateDoc(doc(db, 'users', user.uid), {
        signatureData: {
          name: signature,
          agreedAt: serverTimestamp(),
          agreed: true,
        },
      });
      navigation.navigate('AccountCreated');
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* PROGRESS BAR */}
      <View style={styles.progressContainer}>
        <View style={styles.progressTrack}>
          <View style={styles.progressFill} />
        </View>
        <Text style={styles.progressLabel}>Step 3 of 3 — Almost done!</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>E-Signature</Text>
        <Text style={styles.subtitle}>
          Please read and sign the Inspector Agreement below
        </Text>

        {/* TERMS CARD */}
        <Card style={styles.termsCard}>
          <Text style={styles.termsCardTitle}>Inspector Agreement</Text>
          <ScrollView
            style={styles.termsScroll}
            nestedScrollEnabled
            showsVerticalScrollIndicator
          >
            <Text style={styles.termsText}>{LEGAL_TEXT}</Text>
          </ScrollView>
        </Card>

        {/* SIGNATURE SECTION */}
        <Text style={styles.sectionLabel}>Your Signature</Text>
        <Card style={styles.signatureCard}>
          <Text style={styles.signatureHint}>
            Type your full legal name as your electronic signature
          </Text>
          <View style={styles.signatureLine}>
            <TextInput
              style={styles.signatureInput}
              value={signature}
              onChangeText={setSignature}
              placeholder="Sign here"
              placeholderTextColor={Colors.tertiary}
              autoCapitalize="words"
              autoCorrect={false}
            />
          </View>
          {signature.trim().length > 0 && (
            <View style={styles.signaturePreview}>
              <Text style={styles.signaturePreviewLabel}>Signed as:</Text>
              <Text style={styles.signaturePreviewName}>{signature}</Text>
              <Text style={styles.signaturePreviewDate}>
                {new Date().toLocaleDateString('en-US', {
                  month: 'long',
                  day: 'numeric',
                  year: 'numeric',
                })}
              </Text>
            </View>
          )}
        </Card>

        {/* CHECKBOX */}
        <TouchableOpacity
          style={styles.checkboxRow}
          onPress={() => setAgreed((v) => !v)}
          activeOpacity={0.7}
        >
          <View style={[styles.checkbox, agreed && styles.checkboxChecked]}>
            {agreed && <Text style={styles.checkboxTick}>✓</Text>}
          </View>
          <Text style={styles.checkboxLabel}>
            I have read and agree to the HomeHub Inspector Agreement and
            acknowledge that my typed signature is legally binding.
          </Text>
        </TouchableOpacity>

        {/* DISABLED HINT */}
        {!canSubmit && (
          <Text style={styles.disabledHint}>
            {!signature.trim()
              ? 'Please type your signature above'
              : !agreed
              ? 'Check the agreement box to continue'
              : ''}
          </Text>
        )}

        {/* COMPLETE BUTTON */}
        <Button
          label={loading ? 'Completing...' : 'Complete Registration'}
          onPress={handleComplete}
          color={Colors.inspector}
          variant="solid"
          size="lg"
          fullWidth
          loading={loading}
          disabled={!canSubmit || loading}
          style={styles.completeBtn}
        />

        <Text style={styles.legalNote}>
          By completing registration you agree to our Terms of Service and Privacy Policy.
          Your electronic signature has the same legal validity as a handwritten signature.
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  progressContainer: {
    backgroundColor: Colors.card,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  progressTrack: {
    height: 6,
    backgroundColor: Colors.separator,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 6,
  },
  progressFill: {
    height: '100%',
    width: '100%',
    backgroundColor: Colors.inspector,
    borderRadius: 3,
  },
  progressLabel: { color: Colors.sublabel, fontSize: 12, fontWeight: '600' },

  content: { padding: 20, paddingBottom: 40 },
  title: { fontSize: 26, fontWeight: '800', color: Colors.label, marginBottom: 6 },
  subtitle: { fontSize: 15, color: Colors.sublabel, marginBottom: 24 },

  termsCard: { marginBottom: 20, padding: 16 },
  termsCardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.label,
    marginBottom: 10,
  },
  termsScroll: {
    height: 150,
    borderWidth: 1,
    borderColor: Colors.separator,
    borderRadius: 8,
    padding: 10,
    backgroundColor: Colors.background,
  },
  termsText: {
    fontSize: 12,
    color: Colors.sublabel,
    lineHeight: 18,
  },

  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.sublabel,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  signatureCard: { marginBottom: 20, padding: 16 },
  signatureHint: {
    fontSize: 12,
    color: Colors.sublabel,
    marginBottom: 12,
  },
  signatureLine: {
    borderBottomWidth: 2,
    borderBottomColor: Colors.inspector,
    paddingBottom: 4,
    marginBottom: 8,
  },
  signatureInput: {
    fontSize: 22,
    fontStyle: 'italic',
    color: Colors.label,
    padding: 0,
    minHeight: 36,
  },
  signaturePreview: {
    backgroundColor: Colors.inspectorLight,
    borderRadius: 8,
    padding: 10,
    marginTop: 8,
  },
  signaturePreviewLabel: {
    fontSize: 11,
    color: Colors.sublabel,
    marginBottom: 2,
  },
  signaturePreviewName: {
    fontSize: 18,
    fontStyle: 'italic',
    color: Colors.inspector,
    fontWeight: '600',
  },
  signaturePreviewDate: {
    fontSize: 11,
    color: Colors.sublabel,
    marginTop: 2,
  },

  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 16,
    gap: 12,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 4,
    borderWidth: 2,
    borderColor: Colors.inspector,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 1,
    flexShrink: 0,
  },
  checkboxChecked: { backgroundColor: Colors.inspector },
  checkboxTick: { color: Colors.white, fontSize: 13, fontWeight: '800' },
  checkboxLabel: { flex: 1, color: Colors.label, fontSize: 14, lineHeight: 20 },

  disabledHint: {
    color: Colors.sublabel,
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 12,
  },
  completeBtn: { marginTop: 4 },
  legalNote: {
    color: Colors.tertiary,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 16,
    lineHeight: 16,
  },
});
