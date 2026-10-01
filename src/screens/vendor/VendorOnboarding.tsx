import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { addDoc, collection, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import {
  VendorCategory,
  VENDOR_CATEGORY_LABELS,
} from '../../services/vendors';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

type Plan = 'basic' | 'pro';

const CATEGORIES: VendorCategory[] = [
  'home_lending',
  'insurance',
  'home_warranty',
  'moving',
  'pest_control',
  'landscaping',
];

const CATEGORY_ICONS: Record<VendorCategory, string> = {
  home_lending:  '🏦',
  insurance:     '🛡️',
  home_warranty: '🔧',
  moving:        '📦',
  pest_control:  '🪲',
  landscaping:   '🌿',
};

export default function VendorOnboarding({ navigation }: Props) {
  const { appUser } = useAuth();

  // Step state
  const [step, setStep] = useState(1);

  // Step 1 — Company info
  const [companyName,  setCompanyName]  = useState('');
  const [contactName,  setContactName]  = useState('');
  const [phone,        setPhone]        = useState('');
  const [email,        setEmail]        = useState('');

  // Step 2 — Category & service area
  const [category,    setCategory]    = useState<VendorCategory | null>(null);
  const [serviceZips, setServiceZips] = useState('');

  // Step 3 — Plan
  const [plan,    setPlan]    = useState<Plan>('basic');
  const [loading, setLoading] = useState(false);

  const [errors, setErrors] = useState<Record<string, string>>({});

  const validateStep1 = () => {
    const e: Record<string, string> = {};
    if (!companyName.trim()) e.companyName = 'Required';
    if (!contactName.trim()) e.contactName = 'Required';
    if (!phone.trim())       e.phone       = 'Required';
    if (!email.trim())       e.email       = 'Required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const validateStep2 = () => {
    const e: Record<string, string> = {};
    if (!category)           e.category    = 'Please select a category';
    if (!serviceZips.trim()) e.serviceZips = 'Required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleNext = () => {
    if (step === 1 && validateStep1()) setStep(2);
    if (step === 2 && validateStep2()) setStep(3);
  };

  const handleComplete = async () => {
    setLoading(true);
    try {
      const zips = serviceZips
        .split(',')
        .map((z) => z.trim())
        .filter(Boolean);

      const vendorId = appUser!.vendorId || `VN${Math.floor(Math.random() * 9000000 + 1000000)}`;

      await addDoc(collection(db, 'vendors'), {
        uid:         appUser!.uid,
        vendorId,
        companyName,
        contactName,
        phone,
        email,
        category,
        serviceZips: zips,
        plan,
        active:      false, // pending admin approval
        leadsThisMonth: 0,
        totalLeads:     0,
        createdAt: serverTimestamp(),
      });

      await updateDoc(doc(db, 'users', appUser!.uid), { vendorId, companySetupComplete: true });
      navigation.navigate('VPayment', { plan });
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to complete setup.');
    } finally {
      setLoading(false);
    }
  };

  const progressPct = `${Math.round((step / 3) * 100)}%`;

  return (
    <SafeAreaView style={styles.root}>
      {/* PROGRESS */}
      <View style={styles.progressContainer}>
        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: progressPct as any }]} />
        </View>
        <View style={styles.progressStepRow}>
          {[1, 2, 3].map((s) => (
            <Text key={s} style={[styles.stepLabel, s === step && styles.stepLabelActive]}>
              {s === 1 ? 'Company' : s === 2 ? 'Category' : 'Plan'}
            </Text>
          ))}
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* ─── STEP 1: COMPANY INFO ─── */}
        {step === 1 && (
          <>
            <Text style={styles.stepTitle}>Company Information</Text>
            <Text style={styles.stepSubtitle}>Tell us about your business</Text>
            <Card style={styles.card}>
              <Input
                label="Company Name"
                value={companyName}
                onChangeText={setCompanyName}
                placeholder="ABC Home Lending LLC"
                icon="🏢"
                accentColor={Colors.vendor}
                error={errors.companyName}
                autoCapitalize="words"
              />
              <View style={styles.gap} />
              <Input
                label="Contact Name"
                value={contactName}
                onChangeText={setContactName}
                placeholder="John Smith"
                icon="👤"
                accentColor={Colors.vendor}
                error={errors.contactName}
                autoCapitalize="words"
              />
              <View style={styles.gap} />
              <Input
                label="Phone Number"
                value={phone}
                onChangeText={setPhone}
                placeholder="+1 (555) 000-0000"
                icon="📱"
                accentColor={Colors.vendor}
                keyboardType="phone-pad"
                error={errors.phone}
                autoCapitalize="none"
              />
              <View style={styles.gap} />
              <Input
                label="Email Address"
                value={email}
                onChangeText={setEmail}
                placeholder="john@abclending.com"
                icon="📧"
                accentColor={Colors.vendor}
                keyboardType="email-address"
                error={errors.email}
                autoCapitalize="none"
              />
            </Card>
          </>
        )}

        {/* ─── STEP 2: CATEGORY & SERVICE AREA ─── */}
        {step === 2 && (
          <>
            <Text style={styles.stepTitle}>Category & Service Area</Text>
            <Text style={styles.stepSubtitle}>What service do you provide?</Text>

            {errors.category ? (
              <Text style={styles.categoryError}>{errors.category}</Text>
            ) : null}

            <Card style={styles.card}>
              {CATEGORIES.map((cat) => (
                <TouchableOpacity
                  key={cat}
                  style={[
                    styles.categoryRow,
                    category === cat && styles.categoryRowSelected,
                  ]}
                  onPress={() => setCategory(cat)}
                  activeOpacity={0.7}
                >
                  <Text style={styles.catIcon}>{CATEGORY_ICONS[cat]}</Text>
                  <Text
                    style={[
                      styles.catLabel,
                      category === cat && styles.catLabelSelected,
                    ]}
                  >
                    {VENDOR_CATEGORY_LABELS[cat]}
                  </Text>
                  <View
                    style={[
                      styles.radio,
                      category === cat && styles.radioSelected,
                    ]}
                  >
                    {category === cat && <View style={styles.radioDot} />}
                  </View>
                </TouchableOpacity>
              ))}
            </Card>

            <Text style={styles.sectionLabel}>Service ZIP Codes</Text>
            <Card style={styles.card}>
              <Input
                label="ZIP Codes"
                value={serviceZips}
                onChangeText={setServiceZips}
                placeholder="90210, 90211, 90212"
                icon="📮"
                accentColor={Colors.vendor}
                error={errors.serviceZips}
                hint="Comma-separated ZIPs where you operate"
                autoCapitalize="none"
              />
            </Card>
          </>
        )}

        {/* ─── STEP 3: PLAN SELECTION ─── */}
        {step === 3 && (
          <>
            <Text style={styles.stepTitle}>Choose Your Plan</Text>
            <Text style={styles.stepSubtitle}>
              Start connecting with qualified leads
            </Text>

            <View style={styles.planRow}>
              {/* BASIC */}
              <TouchableOpacity
                style={[styles.planCard, plan === 'basic' && styles.planCardSelected]}
                onPress={() => setPlan('basic')}
                activeOpacity={0.8}
              >
                <Text style={styles.planName}>Basic</Text>
                <Text style={styles.planPrice}>$49</Text>
                <Text style={styles.planPer}>/month</Text>
                {['Up to 10 leads/mo', 'Email support', 'Standard listing'].map((f) => (
                  <Text key={f} style={styles.planFeature}>• {f}</Text>
                ))}
                {plan === 'basic' && <Text style={styles.planSelected}>✓ Selected</Text>}
              </TouchableOpacity>

              {/* PRO */}
              <TouchableOpacity
                style={[styles.planCard, styles.planCardPro, plan === 'pro' && styles.planCardSelected]}
                onPress={() => setPlan('pro')}
                activeOpacity={0.8}
              >
                <View style={styles.recommendedBadge}>
                  <Text style={styles.recommendedText}>POPULAR</Text>
                </View>
                <Text style={styles.planName}>Pro</Text>
                <Text style={styles.planPrice}>$99</Text>
                <Text style={styles.planPer}>/month</Text>
                {['Unlimited leads', 'Priority support', 'Featured listing', 'Analytics'].map((f) => (
                  <Text key={f} style={styles.planFeature}>• {f}</Text>
                ))}
                {plan === 'pro' && <Text style={styles.planSelected}>✓ Selected</Text>}
              </TouchableOpacity>
            </View>

            <View style={styles.infoNote}>
              <Text style={styles.infoNoteText}>
                💳  Payment will be set up in the next step. Your account is
                pending admin approval.
              </Text>
            </View>
          </>
        )}

        {/* NAVIGATION BUTTONS */}
        <View style={styles.buttonRow}>
          {step > 1 && (
            <Button
              label="Back"
              onPress={() => setStep((s) => s - 1)}
              color={Colors.vendor}
              variant="outline"
              size="md"
              style={styles.backBtn}
            />
          )}
          {step < 3 ? (
            <Button
              label="Next →"
              onPress={handleNext}
              color={Colors.vendor}
              variant="solid"
              size="md"
              style={styles.nextBtn}
            />
          ) : (
            <Button
              label={loading ? 'Setting up...' : 'Continue to Payment'}
              onPress={handleComplete}
              color={Colors.vendor}
              variant="solid"
              size="md"
              loading={loading}
              disabled={loading}
              style={styles.nextBtn}
            />
          )}
        </View>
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
    paddingBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  progressTrack: {
    height: 6,
    backgroundColor: Colors.separator,
    borderRadius: 3,
    overflow: 'hidden',
    marginBottom: 8,
  },
  progressFill: {
    height: '100%' as any,
    backgroundColor: Colors.vendor,
    borderRadius: 3,
  },
  progressStepRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  stepLabel: { fontSize: 12, color: Colors.sublabel },
  stepLabelActive: { color: Colors.vendor, fontWeight: '700' },

  content: { padding: 20, paddingBottom: 40 },
  stepTitle: { fontSize: 24, fontWeight: '800', color: Colors.label, marginBottom: 6 },
  stepSubtitle: { fontSize: 14, color: Colors.sublabel, marginBottom: 20 },

  card: { marginBottom: 20, padding: 16 },
  gap: { height: 14 },

  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.sublabel,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
  },

  // Category rows
  categoryError: { color: Colors.error, fontSize: 13, marginBottom: 8 },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 4,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  categoryRowSelected: { backgroundColor: Colors.vendorLight, borderRadius: 8, paddingHorizontal: 10 },
  catIcon: { fontSize: 22, marginRight: 12 },
  catLabel: { flex: 1, fontSize: 15, color: Colors.label },
  catLabelSelected: { color: Colors.vendor, fontWeight: '700' },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.tertiary,
    justifyContent: 'center',
    alignItems: 'center',
  },
  radioSelected: { borderColor: Colors.vendor },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: Colors.vendor,
  },

  // Plan cards
  planRow: { flexDirection: 'row', gap: 12, marginBottom: 20 },
  planCard: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 16,
    borderWidth: 2,
    borderColor: Colors.border,
    alignItems: 'center',
    position: 'relative',
  },
  planCardPro: { borderColor: Colors.vendor },
  planCardSelected: {
    borderColor: Colors.vendor,
    backgroundColor: Colors.vendorLight,
  },
  recommendedBadge: {
    position: 'absolute',
    top: -10,
    backgroundColor: Colors.vendor,
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  recommendedText: { color: Colors.white, fontSize: 9, fontWeight: '800' },
  planName: { fontSize: 16, fontWeight: '700', color: Colors.label, marginTop: 8, marginBottom: 4 },
  planPrice: { fontSize: 30, fontWeight: '800', color: Colors.vendor },
  planPer: { fontSize: 12, color: Colors.sublabel, marginBottom: 12 },
  planFeature: { fontSize: 12, color: Colors.sublabel, marginBottom: 4, alignSelf: 'flex-start' },
  planSelected: { color: Colors.vendor, fontWeight: '700', fontSize: 13, marginTop: 8 },

  infoNote: {
    backgroundColor: Colors.vendorLight,
    borderRadius: 10,
    padding: 12,
    marginBottom: 20,
  },
  infoNoteText: { color: Colors.vendor, fontSize: 13 },

  buttonRow: { flexDirection: 'row', gap: 10 },
  backBtn: { flex: 1 },
  nextBtn: { flex: 2 },
});
