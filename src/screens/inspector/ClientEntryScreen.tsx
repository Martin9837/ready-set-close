import React, { useState, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  FlatList,
  TextInput as RNTextInput,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { runFraudChecks } from '../../services/fraud';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

interface AddressSuggestion {
  display_name: string;
  address: { postcode?: string; house_number?: string; road?: string; city?: string; state?: string };
}

export default function ClientEntryScreen({ navigation }: Props) {
  const { appUser } = useAuth();

  const [clientName,  setClientName]  = useState('');
  const [clientPhone, setClientPhone] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [address,     setAddress]     = useState('');
  const [zip,         setZip]         = useState('');
  const [loading,     setLoading]     = useState(false);
  const [errors,      setErrors]      = useState<Record<string, string>>({});

  // Address autocomplete state
  const [suggestions,     setSuggestions]     = useState<AddressSuggestion[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [fetchingAddress, setFetchingAddress] = useState(false);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const fetchAddressSuggestions = (text: string) => {
    setAddress(text);
    if (errors.address) setErrors((e) => ({ ...e, address: '' }));

    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (text.length < 4) { setSuggestions([]); setShowSuggestions(false); return; }

    debounceRef.current = setTimeout(async () => {
      setFetchingAddress(true);
      try {
        const res = await fetch(
          `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&limit=5&countrycodes=us&q=${encodeURIComponent(text)}`,
          { headers: { 'Accept-Language': 'en', 'User-Agent': 'HomeHubApp/1.0' } }
        );
        const data: AddressSuggestion[] = await res.json();
        setSuggestions(data);
        setShowSuggestions(data.length > 0);
      } catch {
        setSuggestions([]);
      } finally {
        setFetchingAddress(false);
      }
    }, 500);
  };

  const selectSuggestion = (item: AddressSuggestion) => {
    // Build clean address from parts
    const parts = [
      item.address.house_number,
      item.address.road,
      item.address.city,
      item.address.state,
    ].filter(Boolean);
    const cleanAddress = parts.length > 1
      ? parts.join(' ')
      : item.display_name.split(',').slice(0, 3).join(',').trim();

    setAddress(cleanAddress);
    if (item.address.postcode) {
      const usZip = item.address.postcode.replace(/[^0-9]/g, '').slice(0, 5);
      if (usZip.length === 5) setZip(usZip);
    }
    setSuggestions([]);
    setShowSuggestions(false);
  };

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!clientName.trim())  e.clientName  = 'Client name is required';
    if (!clientPhone.trim()) e.clientPhone = 'Phone number is required';
    if (clientEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clientEmail.trim()))
      e.clientEmail = 'Please enter a valid email address.';
    if (!address.trim())     e.address     = 'Property address is required';
    if (!zip.trim())         e.zip         = 'ZIP code is required';
    else if (!/^\d{5}$/.test(zip.trim())) e.zip = 'Enter a valid 5-digit ZIP code';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleVerify = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      const inspectorId = appUser?.inspectorId;
      if (!inspectorId) {
        Alert.alert('Error', 'Inspector ID not found. Please sign out and sign back in.');
        return;
      }
      const result = await runFraudChecks(inspectorId, address.trim());
      if (!result.pass) {
        Alert.alert('Submission Blocked', result.reason || 'Fraud check failed.');
        return;
      }
      navigation.navigate('PropertyVerify', {
        address:     address.trim(),
        zip:         zip.trim(),
        clientName:  clientName.trim(),
        clientPhone: clientPhone.trim(),
        clientEmail: clientEmail.trim(),
      });
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Something went wrong.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>New Inspection</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* CLIENT INFO */}
        <Text style={styles.sectionLabel}>Client Information</Text>
        <Card style={styles.card}>
          <Input
            label="Client Name"
            value={clientName}
            onChangeText={setClientName}
            placeholder="Jane Smith"
            icon="👤"
            accentColor={Colors.inspector}
            error={errors.clientName}
            autoCapitalize="words"
          />
          <View style={styles.inputGap} />
          <Input
            label="Client Phone"
            value={clientPhone}
            onChangeText={setClientPhone}
            placeholder="+1 (555) 000-0000"
            icon="📱"
            accentColor={Colors.inspector}
            keyboardType="phone-pad"
            error={errors.clientPhone}
            autoCapitalize="none"
          />
          <View style={styles.inputGap} />
          <Input
            label="Client Email (optional)"
            value={clientEmail}
            onChangeText={setClientEmail}
            placeholder="jane@email.com"
            icon="📧"
            accentColor={Colors.inspector}
            keyboardType="email-address"
            autoCapitalize="none"
          />
        </Card>

        {/* PROPERTY */}
        <Text style={styles.sectionLabel}>Property Details</Text>
        <Card style={styles.card}>
          {/* Address with autocomplete */}
          <Text style={styles.inputLabel}>🏠  Property Address</Text>
          <View>
            <RNTextInput
              style={[
                styles.addressInput,
                errors.address ? styles.addressInputError : null,
                showSuggestions ? styles.addressInputOpen : null,
              ]}
              value={address}
              onChangeText={fetchAddressSuggestions}
              placeholder="123 Main St, Springfield, IL"
              placeholderTextColor={Colors.tertiary}
              autoCapitalize="words"
              returnKeyType="done"
              onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
            />
            {fetchingAddress && (
              <Text style={styles.fetchingText}>Searching…</Text>
            )}
            {showSuggestions && (
              <View style={styles.suggestionsBox}>
                <FlatList
                  data={suggestions}
                  keyExtractor={(_, i) => i.toString()}
                  scrollEnabled={false}
                  renderItem={({ item }) => (
                    <TouchableOpacity
                      style={styles.suggestionItem}
                      onPress={() => selectSuggestion(item)}
                      activeOpacity={0.7}
                    >
                      <Text style={styles.suggestionIcon}>📍</Text>
                      <Text style={styles.suggestionText} numberOfLines={2}>
                        {item.display_name.split(',').slice(0, 4).join(',')}
                      </Text>
                    </TouchableOpacity>
                  )}
                />
              </View>
            )}
          </View>
          {errors.address ? <Text style={styles.errorText}>{errors.address}</Text> : null}

          <View style={styles.inputGap} />
          <Input
            label="ZIP Code"
            value={zip}
            onChangeText={setZip}
            placeholder="90210"
            icon="📮"
            accentColor={Colors.inspector}
            keyboardType="numeric"
            error={errors.zip}
            autoCapitalize="none"
          />
        </Card>

        {/* FRAUD WARNING */}
        <View style={styles.fraudCard}>
          <Text style={styles.fraudIcon}>🔒</Text>
          <View style={styles.fraudText}>
            <Text style={styles.fraudTitle}>Fraud Protection Active</Text>
            <Text style={styles.fraudDesc}>
              All submissions are checked for duplicate addresses and unusual
              activity. Suspicious entries are flagged automatically.
            </Text>
          </View>
        </View>

        <Button
          label={loading ? 'Checking...' : 'Verify Property →'}
          onPress={handleVerify}
          color={Colors.inspector}
          variant="solid"
          size="lg"
          fullWidth
          loading={loading}
          disabled={loading}
          style={styles.verifyBtn}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  navBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.card,
    paddingHorizontal: 8,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  backBtn: { padding: 8, width: 40 },
  backArrow: { fontSize: 28, color: Colors.inspector, lineHeight: 30 },
  navTitle: { fontSize: 17, fontWeight: '700', color: Colors.label },

  content: { padding: 20, paddingBottom: 40 },
  sectionLabel: {
    fontSize: 13, fontWeight: '600', color: Colors.sublabel,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 8, marginTop: 4,
  },
  card: { marginBottom: 20, padding: 16 },
  inputGap: { height: 14 },
  inputLabel: { fontSize: 13, fontWeight: '600', color: Colors.sublabel, marginBottom: 6 },

  // Address autocomplete
  addressInput: {
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: Colors.label,
    backgroundColor: Colors.background,
  },
  addressInputError: { borderColor: Colors.error },
  addressInputOpen:  { borderBottomLeftRadius: 0, borderBottomRightRadius: 0 },
  fetchingText: { color: Colors.sublabel, fontSize: 12, marginTop: 4 },

  suggestionsBox: {
    borderWidth: 1.5,
    borderTopWidth: 0,
    borderColor: Colors.inspector,
    borderBottomLeftRadius: 10,
    borderBottomRightRadius: 10,
    backgroundColor: Colors.card,
    overflow: 'hidden',
    maxHeight: 220,
  },
  suggestionItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    paddingHorizontal: 14,
    paddingVertical: 11,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
    gap: 8,
  },
  suggestionIcon: { fontSize: 14, marginTop: 1 },
  suggestionText: { flex: 1, fontSize: 13, color: Colors.label, lineHeight: 18 },

  errorText: { color: Colors.error, fontSize: 12, marginTop: 5 },

  fraudCard: {
    flexDirection: 'row',
    backgroundColor: '#FFFBEB',
    borderWidth: 1,
    borderColor: Colors.warning,
    borderRadius: 12,
    padding: 14,
    marginBottom: 24,
    alignItems: 'flex-start',
  },
  fraudIcon: { fontSize: 22, marginRight: 10, marginTop: 1 },
  fraudText: { flex: 1 },
  fraudTitle: { color: '#92400E', fontWeight: '700', fontSize: 14, marginBottom: 4 },
  fraudDesc:  { color: '#78350F', fontSize: 13, lineHeight: 18 },

  verifyBtn: { marginTop: 4 },
});
