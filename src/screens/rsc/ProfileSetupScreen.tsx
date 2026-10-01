import React, { useState } from 'react';
import {
  View, Text, StyleSheet, ScrollView, TextInput, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Radius } from '../../theme/colors';
import { Card, GoldButton } from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import { useAuth } from '../../context/AuthContext';
import { useBuyerProfile } from '../../hooks/useRscData';
import KeyboardAware from '../../components/rsc/KeyboardAware';

type Props = { navigation: NativeStackNavigationProp<any> };

type Field = {
  key:         string;
  label:       string;
  placeholder: string;
  keyboard?:   'default' | 'email-address' | 'phone-pad';
  autoCap?:    'none' | 'words';
};

const PERSONAL: Field[] = [
  { key: 'firstName', label: 'FIRST NAME',    placeholder: 'First name',                     autoCap: 'words' },
  { key: 'lastName',  label: 'LAST NAME',     placeholder: 'Last name',                 autoCap: 'words' },
  { key: 'email',     label: 'EMAIL ADDRESS', placeholder: 'you@email.com',            keyboard: 'email-address', autoCap: 'none' },
  { key: 'phone',     label: 'PHONE NUMBER',  placeholder: '(555) 000-0000',           keyboard: 'phone-pad' },
];

const HOME: Field[] = [
  { key: 'address',     label: 'NEW HOME ADDRESS',            placeholder: 'Street, city', autoCap: 'words' },
  { key: 'walkThrough', label: 'ESTIMATED WALK-THROUGH DATE', placeholder: 'e.g. 15 March 2027' },
  { key: 'closingDate', label: 'ESTIMATED CLOSING DATE',      placeholder: 'e.g. 1 April 2027' },
];

export default function ProfileSetupScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { saveBuyerProfile } = useAuth();
  const buyer = useBuyerProfile();

  // Prefilled from whatever signup already captured, so the buyer only fills the
  // gaps rather than retyping their name and email.
  const [form, setForm] = useState<Record<string, string>>({
    firstName:   buyer.firstName,
    lastName:    buyer.lastName,
    email:       buyer.email,
    phone:       buyer.phone,
    address:     buyer.address,
    walkThrough: buyer.walkThrough,
    closingDate: buyer.closingDate,
  });
  const [saving, setSaving] = useState(false);

  const set = (key: string, value: string) => setForm((f) => ({ ...f, [key]: value }));

  const required = ['firstName', 'lastName', 'email', 'phone', 'address'];
  const missing  = required.filter((k) => !form[k]?.trim());

  const handleSubmit = async () => {
    if (missing.length > 0) {
      Alert.alert('Almost there', 'Please fill in your name, email, phone, and new home address.');
      return;
    }

    setSaving(true);
    try {
      await saveBuyerProfile({
        firstName:   form.firstName.trim(),
        lastName:    form.lastName.trim(),
        email:       form.email.trim(),
        phone:       form.phone.trim(),
        address:     form.address.trim(),
        walkThrough: form.walkThrough.trim(),
        closingDate: form.closingDate.trim(),
      });
      // Marking the profile onboarded drops BuyerWelcome/ProfileSetup from the
      // stack, so BuyerTabs becomes the only route left.
      navigation.replace('BuyerTabs');
    } catch {
      Alert.alert('Could not save', 'Please check your connection and try again.');
    } finally {
      setSaving(false);
    }
  };

  const renderField = (f: Field) => (
    <View key={f.key} style={styles.field}>
      <Text style={styles.fieldLabel}>{f.label}</Text>
      <TextInput
        style={styles.input}
        value={form[f.key]}
        onChangeText={(v) => set(f.key, v)}
        placeholder={f.placeholder}
        placeholderTextColor={Colors.textMuted}
        keyboardType={f.keyboard ?? 'default'}
        autoCapitalize={f.autoCap ?? 'sentences'}
      />
    </View>
  );

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Your Profile"
        subtitle="Help us personalize your experience"
        onBack={() => navigation.goBack()}
      />

      <KeyboardAware>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          <Card>
            <Text style={styles.sectionHeading}>Personal Information</Text>
            {PERSONAL.map(renderField)}
          </Card>

          <Card>
            <Text style={styles.sectionHeading}>Home Information</Text>
            {HOME.map(renderField)}
          </Card>

          <GoldButton
            label={saving ? 'Saving…' : 'Start Exploring  →'}
            onPress={handleSubmit}
            disabled={saving}
          />

          <Text style={styles.privacyNote}>
            🔒 Your information is shared only with vendors you choose to contact.
          </Text>
        </ScrollView>
      </KeyboardAware>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  sectionHeading: { fontSize: 15, fontWeight: '800', color: Colors.navy, marginBottom: 14 },

  field:      { marginBottom: 14 },
  fieldLabel: {
    fontSize: 10, fontWeight: '800', color: Colors.textMuted,
    letterSpacing: 0.7, marginBottom: 6,
  },
  input: {
    height: 46,
    backgroundColor: Colors.background,
    borderWidth: 1.5, borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 12,
    fontSize: 14, color: Colors.text,
  },

  privacyNote: {
    fontSize: 11.5, color: Colors.textMuted, textAlign: 'center',
    marginTop: 14, lineHeight: 17,
  },
});
