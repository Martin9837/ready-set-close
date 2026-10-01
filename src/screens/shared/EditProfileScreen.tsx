import React, { useState } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView, TouchableOpacity, Alert,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import Input  from '../../components/ui/Input';
import Button from '../../components/ui/Button';
import KeyboardAware from '../../components/rsc/KeyboardAware';

type Props = { navigation: NativeStackNavigationProp<any> };

function getInitials(name: string): string {
  return name.split(' ').map((w) => w[0]).join('').toUpperCase().slice(0, 2);
}

const ROLE_COLORS: Record<string, string> = {
  inspector: Colors.inspector,
  vendor:    Colors.vendor,
  client:    Colors.client,
  admin:     Colors.admin,
};

export default function EditProfileScreen({ navigation }: Props) {
  const { appUser, updateProfile } = useAuth();
  const color = ROLE_COLORS[appUser?.role ?? 'inspector'];

  const [name,    setName]    = useState(appUser?.name    ?? '');
  const [phone,   setPhone]   = useState(appUser?.phone   ?? '');
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    const trimName = name.trim();
    if (!trimName) return Alert.alert('Name required', 'Please enter your full name.');

    setLoading(true);
    try {
      await updateProfile({ name: trimName, phone: phone.trim() || undefined });
      Alert.alert('Profile Updated', 'Your changes have been saved.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (e: any) {
      Alert.alert('Update Failed', e?.message ?? 'Could not save changes. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAware>
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">

          {/* HEADER */}
          <View style={styles.header}>
            <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
              <Text style={[styles.backText, { color }]}>‹ Back</Text>
            </TouchableOpacity>
            <Text style={styles.title}>Edit Profile</Text>
            <Text style={styles.sub}>Update your personal information</Text>
          </View>

          {/* AVATAR */}
          <View style={styles.avatarSection}>
            <View style={[styles.avatar, { backgroundColor: color }]}>
              <Text style={styles.avatarText}>{getInitials(name || appUser?.name || '?')}</Text>
            </View>
          </View>

          {/* FORM */}
          <View style={styles.form}>
            <Input
              label="Full Name"
              value={name}
              onChangeText={setName}
              placeholder="Your full name"
              icon="👤"
              accentColor={color}
              autoCapitalize="words"
            />
            <Input
              label="Phone Number"
              value={phone}
              onChangeText={setPhone}
              placeholder="+1 (555) 000-0000"
              icon="📞"
              keyboardType="phone-pad"
              accentColor={color}
            />
          </View>

          {/* READ-ONLY INFO */}
          <View style={styles.readOnlyCard}>
            <Text style={styles.readOnlyTitle}>Account Info (Read-only)</Text>
            <View style={styles.readOnlyRow}>
              <Text style={styles.readOnlyLabel}>Email</Text>
              <Text style={styles.readOnlyValue}>{appUser?.email}</Text>
            </View>
            <View style={styles.divider} />
            <View style={styles.readOnlyRow}>
              <Text style={styles.readOnlyLabel}>Role</Text>
              <Text style={styles.readOnlyValue} numberOfLines={1}>
                {appUser?.role ? appUser.role.charAt(0).toUpperCase() + appUser.role.slice(1) : '—'}
              </Text>
            </View>
            {appUser?.inspectorId && (
              <>
                <View style={styles.divider} />
                <View style={styles.readOnlyRow}>
                  <Text style={styles.readOnlyLabel}>Inspector ID</Text>
                  <Text style={[styles.readOnlyValue, { color, fontWeight: '700', letterSpacing: 1 }]}>
                    {appUser.inspectorId}
                  </Text>
                </View>
              </>
            )}
            {appUser?.vendorId && (
              <>
                <View style={styles.divider} />
                <View style={styles.readOnlyRow}>
                  <Text style={styles.readOnlyLabel}>Vendor ID</Text>
                  <Text style={[styles.readOnlyValue, { color, fontWeight: '700', letterSpacing: 1 }]}>
                    {appUser.vendorId}
                  </Text>
                </View>
              </>
            )}
          </View>

          <Button
            label="Save Changes"
            onPress={handleSave}
            color={color}
            loading={loading}
            fullWidth
            style={styles.saveBtn}
          />
        </ScrollView>
      </KeyboardAware>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe:      { flex: 1, backgroundColor: Colors.background },
  container: { padding: 24, paddingBottom: 40 },

  header:    { marginBottom: 24 },
  backBtn:   { marginBottom: 16 },
  backText:  { fontSize: 16, fontWeight: '600' },
  title:     { fontSize: 26, fontWeight: '800', color: Colors.label, marginBottom: 4 },
  sub:       { fontSize: 14, color: Colors.sublabel },

  avatarSection: { alignItems: 'center', marginBottom: 28 },
  avatar: {
    width: 88, height: 88, borderRadius: 44,
    justifyContent: 'center', alignItems: 'center',
  },
  avatarText: { color: '#fff', fontSize: 32, fontWeight: '800' },

  form: {
    backgroundColor: Colors.card, borderRadius: 20, padding: 18,
    marginBottom: 20, shadowColor: '#000', shadowOpacity: 0.05,
    shadowRadius: 8, shadowOffset: { width: 0, height: 2 }, elevation: 2,
  },

  readOnlyCard: {
    backgroundColor: Colors.card, borderRadius: 16, padding: 16,
    marginBottom: 24, borderWidth: 1, borderColor: Colors.border,
  },
  readOnlyTitle: {
    fontSize: 11, fontWeight: '700', color: Colors.tertiary,
    textTransform: 'uppercase', letterSpacing: 0.8, marginBottom: 12,
  },
  readOnlyRow:   { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  readOnlyLabel: { fontSize: 13, color: Colors.sublabel },
  readOnlyValue: { fontSize: 13, color: Colors.label, fontWeight: '500', maxWidth: '60%', textAlign: 'right' },
  divider:       { height: 1, backgroundColor: Colors.separator, marginVertical: 10 },

  saveBtn: {},
});
