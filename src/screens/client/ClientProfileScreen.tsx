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
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

const CATEGORY_LABELS: Record<string, string> = {
  home_lending:  '🏦 Home Lending',
  insurance:     '🛡️ Insurance',
  home_warranty: '🔧 Home Warranty',
  moving:        '📦 Moving',
  pest_control:  '🪲 Pest Control',
  landscaping:   '🌿 Landscaping',
};

function getInitials(name: string) {
  return name
    .split(' ')
    .map((w) => w[0] ?? '')
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function ClientProfileScreen({ navigation }: Props) {
  const { appUser, logOut } = useAuth();
  const [loggingOut, setLoggingOut] = useState(false);

  const handleLogOut = () => {
    Alert.alert(
      'Sign Out',
      'Are you sure you want to sign out?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            setLoggingOut(true);
            try {
              await logOut();
            } catch {
              Alert.alert('Error', 'Failed to sign out. Please try again.');
            } finally {
              setLoggingOut(false);
            }
          },
        },
      ]
    );
  };

  const categories: string[] = appUser?.selectedCategories ?? [];

  return (
    <SafeAreaView style={styles.root}>
      {/* BLUE HEADER */}
      <View style={styles.header}>
        <View style={styles.avatarCircle}>
          <Text style={styles.avatarText}>
            {getInitials(appUser?.name || 'CL')}
          </Text>
        </View>
        <Text style={styles.name}>{appUser?.name || 'Client'}</Text>
        <Text style={styles.email}>{appUser?.email || ''}</Text>
        <View style={styles.completedBadge}>
          <Text style={styles.completedBadgeText}>✓ Verification Complete</Text>
        </View>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* VERIFIED PHONE */}
        <Card style={styles.card}>
          <Text style={styles.cardLabel}>Verified Phone Number</Text>
          <View style={styles.phoneRow}>
            <Text style={styles.phoneIcon}>📱</Text>
            <Text style={styles.phoneValue}>
              {appUser?.verifiedPhone || appUser?.phone || '—'}
            </Text>
          </View>
        </Card>

        {/* SELECTED SERVICES */}
        {categories.length > 0 && (
          <Card style={styles.card}>
            <Text style={styles.cardLabel}>Your Selected Services</Text>
            {categories.map((cat) => (
              <View key={cat} style={styles.serviceRow}>
                <Text style={styles.serviceText}>
                  {CATEGORY_LABELS[cat] ?? cat}
                </Text>
                <View style={styles.serviceBadge}>
                  <Text style={styles.serviceBadgeText}>Active</Text>
                </View>
              </View>
            ))}
          </Card>
        )}

        {/* WHAT HAPPENS NEXT */}
        <Card style={styles.card}>
          <Text style={styles.cardLabel}>What Happens Next</Text>
          <View style={styles.nextRow}>
            <Text style={styles.nextIcon}>📞</Text>
            <Text style={styles.nextText}>
              Local vendors will contact you within 24–48 hours
            </Text>
          </View>
          <View style={styles.nextRow}>
            <Text style={styles.nextIcon}>🆓</Text>
            <Text style={styles.nextText}>
              All quotes and information are completely free
            </Text>
          </View>
          <View style={styles.nextRow}>
            <Text style={styles.nextIcon}>🔒</Text>
            <Text style={styles.nextText}>
              Your data is never sold to third parties
            </Text>
          </View>
        </Card>

        {/* SIGN OUT */}
        <Button
          label={loggingOut ? 'Signing Out...' : 'Sign Out'}
          onPress={handleLogOut}
          color={Colors.error}
          variant="outline"
          size="lg"
          fullWidth
          loading={loggingOut}
          style={styles.logoutBtn}
        />

        <Text style={styles.footer}>
          Powered by HomeHub · Your trusted home services network
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  header: {
    backgroundColor: Colors.client,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 32,
    alignItems: 'center',
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.25)',
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.4)',
  },
  avatarText: { color: Colors.white, fontSize: 28, fontWeight: '800' },
  name: {
    color: Colors.white,
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 4,
  },
  email: {
    color: 'rgba(255,255,255,0.75)',
    fontSize: 13,
    marginBottom: 14,
  },
  completedBadge: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 6,
  },
  completedBadgeText: {
    color: Colors.white,
    fontSize: 13,
    fontWeight: '700',
  },

  content: { padding: 20, paddingBottom: 40 },

  card: { marginBottom: 16, padding: 16 },
  cardLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.sublabel,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 12,
  },

  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  phoneIcon: { fontSize: 20 },
  phoneValue: { fontSize: 17, fontWeight: '600', color: Colors.label },

  serviceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.separator,
  },
  serviceText: { fontSize: 15, color: Colors.label, fontWeight: '500' },
  serviceBadge: {
    backgroundColor: '#E8F5E9',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  serviceBadgeText: { color: Colors.success, fontSize: 12, fontWeight: '700' },

  nextRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    marginBottom: 10,
  },
  nextIcon: { fontSize: 18, marginTop: 1 },
  nextText: { flex: 1, fontSize: 13, color: Colors.sublabel, lineHeight: 19 },

  logoutBtn: { marginTop: 8, marginBottom: 4 },
  footer: {
    color: Colors.tertiary,
    fontSize: 11,
    textAlign: 'center',
    marginTop: 20,
  },
});
