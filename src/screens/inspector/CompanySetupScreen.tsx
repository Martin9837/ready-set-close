import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  Alert,
  Image,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import Input from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function CompanySetupScreen({ navigation }: Props) {
  const { user } = useAuth();
  const [companyName,  setCompanyName]  = useState('');
  const [companyAddr,  setCompanyAddr]  = useState('');
  const [yearsInBiz,   setYearsInBiz]   = useState('');
  const [serviceZips,  setServiceZips]  = useState('');
  const [logoUri,      setLogoUri]      = useState<string | null>(null);
  const [loading,      setLoading]      = useState(false);
  const [errors,       setErrors]       = useState<Record<string, string>>({});

  const validate = (): boolean => {
    const e: Record<string, string> = {};
    if (!companyName.trim())  e.companyName = 'Company name is required';
    if (!companyAddr.trim())  e.companyAddr = 'Company address is required';
    if (!yearsInBiz.trim())   e.yearsInBiz  = 'Years in business is required';
    if (!serviceZips.trim())  e.serviceZips = 'At least one service ZIP is required';
    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const handlePickLogo = () => {
    Alert.alert(
      'Select Logo',
      'Choose a source',
      [
        {
          text: 'Camera Roll',
          onPress: () => Alert.alert('Photo Library', 'To add your logo, use your device settings to grant photo access, then rebuild the app with react-native-image-picker installed.'),
        },
        {
          text: 'Camera',
          onPress: () => Alert.alert('Photo Library', 'To add your logo, use your device settings to grant photo access, then rebuild the app with react-native-image-picker installed.'),
        },
        { text: 'Cancel', style: 'cancel' },
      ]
    );
  };

  const handleContinue = async () => {
    if (!validate()) return;
    setLoading(true);
    try {
      if (!user) throw new Error('Not authenticated');
      await updateDoc(doc(db, 'users', user.uid), {
        companyName,
        companyAddr,
        serviceZips: serviceZips.split(',').map((s) => s.trim()).filter(Boolean),
        yearsInBiz: parseInt(yearsInBiz) || 0,
        companySetupComplete: true,
        updatedAt: serverTimestamp(),
      });
      navigation.navigate('ESignature');
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to save company info.');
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
        <Text style={styles.progressLabel}>Step 2 of 3</Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.title}>Company Setup</Text>
        <Text style={styles.subtitle}>Tell us about your inspection business</Text>

        {/* LOGO PICKER */}
        <TouchableOpacity style={styles.logoPickerWrap} onPress={handlePickLogo}>
          {logoUri ? (
            <Image source={{ uri: logoUri }} style={styles.logoImage} />
          ) : (
            <View style={styles.logoPlaceholder}>
              <Text style={styles.logoPlaceholderIcon}>🏢</Text>
              <Text style={styles.logoPlaceholderText}>Tap to add logo</Text>
            </View>
          )}
        </TouchableOpacity>

        {/* COMPANY INFO CARD */}
        <Text style={styles.sectionLabel}>Business Information</Text>
        <Card style={styles.card}>
          <Input
            label="Company Name"
            value={companyName}
            onChangeText={setCompanyName}
            placeholder="Smith Home Inspections LLC"
            icon="🏢"
            accentColor={Colors.inspector}
            error={errors.companyName}
            autoCapitalize="words"
          />
          <View style={styles.gap} />
          <Input
            label="Company Address"
            value={companyAddr}
            onChangeText={setCompanyAddr}
            placeholder="123 Business Ave, Suite 100"
            icon="📍"
            accentColor={Colors.inspector}
            error={errors.companyAddr}
            autoCapitalize="words"
          />
          <View style={styles.gap} />
          <Input
            label="Years in Business"
            value={yearsInBiz}
            onChangeText={setYearsInBiz}
            placeholder="5"
            icon="📅"
            accentColor={Colors.inspector}
            keyboardType="numeric"
            error={errors.yearsInBiz}
            autoCapitalize="none"
          />
        </Card>

        {/* SERVICE AREA */}
        <Text style={styles.sectionLabel}>Service Area</Text>
        <Card style={styles.card}>
          <Input
            label="Service ZIP Codes"
            value={serviceZips}
            onChangeText={setServiceZips}
            placeholder="90210, 90211, 90212"
            icon="📮"
            accentColor={Colors.inspector}
            error={errors.serviceZips}
            hint="Separate multiple ZIPs with commas"
            autoCapitalize="none"
          />
        </Card>

        <View style={styles.infoNote}>
          <Text style={styles.infoNoteText}>
            ℹ️  This information will be displayed on your HomeHub inspector profile
            and used to match you with clients in your service area.
          </Text>
        </View>

        <Button
          label={loading ? 'Saving...' : 'Continue →'}
          onPress={handleContinue}
          color={Colors.inspector}
          variant="solid"
          size="lg"
          fullWidth
          loading={loading}
          disabled={loading}
        />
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
    width: '66%',
    backgroundColor: Colors.inspector,
    borderRadius: 3,
  },
  progressLabel: {
    color: Colors.sublabel,
    fontSize: 12,
    fontWeight: '600',
  },

  content: { padding: 20, paddingBottom: 40 },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.label,
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 15,
    color: Colors.sublabel,
    marginBottom: 28,
  },

  // Logo picker
  logoPickerWrap: {
    alignSelf: 'center',
    marginBottom: 28,
  },
  logoPlaceholder: {
    width: 100,
    height: 100,
    borderRadius: 50,
    borderWidth: 2,
    borderColor: Colors.inspector,
    borderStyle: 'dashed',
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.inspectorLight,
  },
  logoPlaceholderIcon: { fontSize: 28, marginBottom: 4 },
  logoPlaceholderText: {
    fontSize: 10,
    color: Colors.inspector,
    fontWeight: '600',
    textAlign: 'center',
  },
  logoImage: {
    width: 100,
    height: 100,
    borderRadius: 50,
  },

  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.sublabel,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: 4,
  },
  card: { marginBottom: 20, padding: 16 },
  gap: { height: 14 },

  infoNote: {
    backgroundColor: Colors.clientLight,
    borderRadius: 10,
    padding: 12,
    marginBottom: 24,
  },
  infoNoteText: { color: Colors.client, fontSize: 13, lineHeight: 18 },
});
