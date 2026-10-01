import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  TextInput,
  Modal,
  FlatList,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { sendOTP } from '../../services/twilio';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<any>;
};

type Country = { flag: string; name: string; code: string; digits: number };

const COUNTRIES: Country[] = [
  { flag: '🇺🇸', name: 'United States',   code: '+1',   digits: 10 },
  { flag: '🇨🇦', name: 'Canada',           code: '+1',   digits: 10 },
  { flag: '🇬🇧', name: 'United Kingdom',   code: '+44',  digits: 10 },
  { flag: '🇦🇺', name: 'Australia',        code: '+61',  digits: 9  },
  { flag: '🇮🇳', name: 'India',            code: '+91',  digits: 10 },
  { flag: '🇦🇪', name: 'UAE',              code: '+971', digits: 9  },
  { flag: '🇵🇰', name: 'Pakistan',         code: '+92',  digits: 10 },
  { flag: '🇸🇦', name: 'Saudi Arabia',     code: '+966', digits: 9  },
  { flag: '🇳🇬', name: 'Nigeria',          code: '+234', digits: 10 },
  { flag: '🇿🇦', name: 'South Africa',     code: '+27',  digits: 9  },
  { flag: '🇩🇪', name: 'Germany',          code: '+49',  digits: 10 },
  { flag: '🇫🇷', name: 'France',           code: '+33',  digits: 9  },
  { flag: '🇲🇽', name: 'Mexico',           code: '+52',  digits: 10 },
  { flag: '🇧🇷', name: 'Brazil',           code: '+55',  digits: 11 },
  { flag: '🇸🇬', name: 'Singapore',        code: '+65',  digits: 8  },
  { flag: '🇵🇭', name: 'Philippines',      code: '+63',  digits: 10 },
  { flag: '🇮🇩', name: 'Indonesia',        code: '+62',  digits: 10 },
  { flag: '🇯🇵', name: 'Japan',            code: '+81',  digits: 10 },
  { flag: '🇰🇷', name: 'South Korea',      code: '+82',  digits: 10 },
  { flag: '🇲🇾', name: 'Malaysia',         code: '+60',  digits: 9  },
];

export default function PhoneEntryScreen({ navigation, route }: Props) {
  const propertyAddress = (route.params as any)?.propertyAddress || '123 Main St';
  const [phone,        setPhone]        = useState('');
  const [loading,      setLoading]      = useState(false);
  const [error,        setError]        = useState('');
  const [country,      setCountry]      = useState<Country>(COUNTRIES[0]);
  const [pickerVisible, setPickerVisible] = useState(false);

  const rawDigits = phone.replace(/\D/g, '');
  const isValid   = rawDigits.length >= country.digits;

  const handlePhoneChange = (text: string) => {
    const digits = text.replace(/\D/g, '').slice(0, country.digits + 2);
    setPhone(digits);
    if (error) setError('');
  };

  const handleSendCode = async () => {
    if (!isValid) {
      setError(`Please enter a valid phone number for ${country.name}`);
      return;
    }
    setLoading(true);
    try {
      const fullPhone = `${country.code}${rawDigits}`;
      await sendOTP(fullPhone);
      navigation.navigate('COTP', { phone: fullPhone, countryCode: country.code });
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to send verification code.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* BLUE HEADER */}
      <View style={styles.header}>
        <View style={styles.headerIconWrap}>
          <Text style={styles.headerIcon}>🏠</Text>
        </View>
        <Text style={styles.headerTitle}>HomeHub Client Portal</Text>
        <Text style={styles.headerSubtitle}>Your free services for</Text>
        <View style={styles.addressPill}>
          <Text style={styles.addressText} numberOfLines={1}>
            📍 {propertyAddress}
          </Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionTitle}>Verify Your Phone</Text>
        <Text style={styles.sectionSubtitle}>
          We'll send a one-time code to confirm your identity and connect you
          with free home services.
        </Text>

        {/* PHONE INPUT CARD */}
        <Card style={styles.inputCard}>
          <Text style={styles.inputLabel}>Mobile Phone Number</Text>
          <View style={[styles.phoneRow, error ? styles.phoneRowError : null]}>
            {/* Country Picker Button */}
            <TouchableOpacity
              style={styles.countryCode}
              onPress={() => setPickerVisible(true)}
              activeOpacity={0.7}
            >
              <Text style={styles.flagEmoji}>{country.flag}</Text>
              <Text style={styles.countryCodeText}>{country.code}</Text>
              <Text style={styles.dropdownArrow}>▾</Text>
            </TouchableOpacity>
            <View style={styles.phoneInputDivider} />
            <TextInput
              style={styles.phoneInput}
              value={phone}
              onChangeText={handlePhoneChange}
              placeholder={`${'0'.repeat(country.digits)}`}
              placeholderTextColor={Colors.tertiary}
              keyboardType="phone-pad"
              returnKeyType="done"
              onSubmitEditing={handleSendCode}
            />
          </View>
          {error ? <Text style={styles.errorText}>{error}</Text> : null}
          <Text style={styles.countryHint}>Tap the flag to change country</Text>
        </Card>

        {/* HOW IT WORKS */}
        <View style={styles.howItWorks}>
          <Text style={styles.howTitle}>How it works</Text>
          {[
            { icon: '📱', text: 'Enter your phone number' },
            { icon: '🔐', text: 'Verify with a 6-digit code' },
            { icon: '🎁', text: 'Choose your free home services' },
          ].map((step, i) => (
            <View key={i} style={styles.howStep}>
              <Text style={styles.howStepIcon}>{step.icon}</Text>
              <Text style={styles.howStepText}>{step.text}</Text>
            </View>
          ))}
        </View>

        <Button
          label={loading ? 'Sending Code...' : 'Send Verification Code'}
          onPress={handleSendCode}
          color={Colors.client}
          variant="solid"
          size="lg"
          fullWidth
          loading={loading}
          disabled={!isValid || loading}
        />

        <Text style={styles.disclaimer}>
          By continuing, you agree to receive a one-time SMS. Message and data
          rates may apply.
        </Text>
      </ScrollView>

      {/* COUNTRY PICKER MODAL */}
      <Modal visible={pickerVisible} animationType="slide" transparent>
        <View style={styles.modalOverlay}>
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Select Country</Text>
              <TouchableOpacity onPress={() => setPickerVisible(false)}>
                <Text style={styles.modalClose}>✕</Text>
              </TouchableOpacity>
            </View>
            <FlatList
              data={COUNTRIES}
              keyExtractor={(item) => item.name}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={[
                    styles.countryRow,
                    item.name === country.name && styles.countryRowSelected,
                  ]}
                  onPress={() => {
                    setCountry(item);
                    setPhone('');
                    setError('');
                    setPickerVisible(false);
                  }}
                >
                  <Text style={styles.countryRowFlag}>{item.flag}</Text>
                  <Text style={styles.countryRowName}>{item.name}</Text>
                  <Text style={styles.countryRowCode}>{item.code}</Text>
                  {item.name === country.name && (
                    <Text style={styles.countryRowCheck}>✓</Text>
                  )}
                </TouchableOpacity>
              )}
            />
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  header: {
    backgroundColor: Colors.client,
    paddingHorizontal: 24,
    paddingTop: 32,
    paddingBottom: 32,
    alignItems: 'center',
  },
  headerIconWrap: {
    width: 64, height: 64, borderRadius: 32,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center', alignItems: 'center', marginBottom: 12,
  },
  headerIcon:    { fontSize: 32 },
  headerTitle:   { color: Colors.white, fontSize: 22, fontWeight: '800', marginBottom: 6, textAlign: 'center' },
  headerSubtitle:{ color: 'rgba(255,255,255,0.8)', fontSize: 13, marginBottom: 8 },
  addressPill:   { backgroundColor: 'rgba(255,255,255,0.18)', borderRadius: 20, paddingHorizontal: 14, paddingVertical: 6, maxWidth: '90%' },
  addressText:   { color: Colors.white, fontSize: 13, fontWeight: '600' },

  content: { padding: 20, paddingBottom: 40 },
  sectionTitle:   { fontSize: 22, fontWeight: '800', color: Colors.label, marginBottom: 8, marginTop: 8 },
  sectionSubtitle:{ fontSize: 14, color: Colors.sublabel, lineHeight: 20, marginBottom: 24 },

  inputCard:  { padding: 16, marginBottom: 20 },
  inputLabel: { fontSize: 12, fontWeight: '600', color: Colors.sublabel, textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 10 },

  phoneRow: {
    flexDirection: 'row', alignItems: 'center',
    borderWidth: 1.5, borderColor: Colors.border,
    borderRadius: 10, overflow: 'hidden',
    backgroundColor: Colors.background,
  },
  phoneRowError:  { borderColor: Colors.error },
  countryCode:    { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10, paddingVertical: 14, gap: 4, backgroundColor: Colors.background },
  flagEmoji:      { fontSize: 20 },
  countryCodeText:{ fontSize: 14, fontWeight: '700', color: Colors.label },
  dropdownArrow:  { fontSize: 10, color: Colors.sublabel, marginTop: 1 },
  phoneInputDivider: { width: 1, height: '60%', backgroundColor: Colors.border },
  phoneInput: { flex: 1, paddingHorizontal: 14, paddingVertical: 14, fontSize: 18, color: Colors.label, fontWeight: '500' },
  errorText:  { color: Colors.error, fontSize: 12, marginTop: 6 },
  countryHint:{ fontSize: 11, color: Colors.tertiary, marginTop: 6 },

  howItWorks: { backgroundColor: Colors.clientLight, borderRadius: 12, padding: 16, marginBottom: 24 },
  howTitle:   { fontSize: 14, fontWeight: '700', color: Colors.client, marginBottom: 12 },
  howStep:    { flexDirection: 'row', alignItems: 'center', marginBottom: 8, gap: 10 },
  howStepIcon:{ fontSize: 18 },
  howStepText:{ color: Colors.label, fontSize: 14 },

  disclaimer: { color: Colors.tertiary, fontSize: 11, textAlign: 'center', marginTop: 16, lineHeight: 16 },

  // Modal
  modalOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet:   { backgroundColor: Colors.card, borderTopLeftRadius: 20, borderTopRightRadius: 20, maxHeight: '75%' },
  modalHeader:  { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 20, borderBottomWidth: 1, borderBottomColor: Colors.separator },
  modalTitle:   { fontSize: 18, fontWeight: '700', color: Colors.label },
  modalClose:   { fontSize: 18, color: Colors.sublabel, padding: 4 },

  countryRow:         { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: Colors.separator, gap: 12 },
  countryRowSelected: { backgroundColor: Colors.clientLight },
  countryRowFlag:     { fontSize: 24 },
  countryRowName:     { flex: 1, fontSize: 15, color: Colors.label },
  countryRowCode:     { fontSize: 14, color: Colors.sublabel, fontWeight: '600' },
  countryRowCheck:    { fontSize: 16, color: Colors.client, fontWeight: '800' },
});
