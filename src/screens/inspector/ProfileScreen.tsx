import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { subscribeInspectorLeads, Lead } from '../../services/leads';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card, SectionHeader } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

function getInitials(name: string): string {
  return name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .toUpperCase()
    .slice(0, 2);
}

export default function ProfileScreen({ navigation }: Props) {
  const { appUser, logOut } = useAuth();
  const [leads,   setLeads]   = useState<Lead[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!appUser?.inspectorId) return;
    const unsub = subscribeInspectorLeads(appUser.inspectorId, setLeads);
    return unsub;
  }, [appUser?.inspectorId]);

  const totalEarned = leads
    .filter((l) => l.status === 'closed_won')
    .reduce((acc, l) => acc + (l.inspectorEarning || 0), 0);

  const handleSignOut = () => {
    Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Sign Out',
        style: 'destructive',
        onPress: async () => {
          setLoading(true);
          try {
            await logOut();
          } catch {
            Alert.alert('Error', 'Failed to sign out.');
          } finally {
            setLoading(false);
          }
        },
      },
    ]);
  };

  const handleEditProfile = () => {
    navigation.navigate('EditProfile');
  };

  const wonLeads     = leads.filter((l) => l.status === 'closed_won');
  const activeLeads  = leads.filter((l) => !['cancelled', 'closed_lost', 'closed_won'].includes(l.status));

  return (
    <SafeAreaView style={styles.root}>
      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* AVATAR + NAME */}
        <View style={styles.profileHeader}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {getInitials(appUser?.name || 'IN')}
            </Text>
          </View>
          <Text style={styles.profileName}>{appUser?.name || 'Inspector'}</Text>
          <Text style={styles.profileEmail}>{appUser?.email}</Text>
          <View style={styles.roleBadge}>
            <Text style={styles.roleBadgeText}>🏠 Home Inspector</Text>
          </View>
          <Button
            label="Edit Profile"
            onPress={handleEditProfile}
            color={Colors.inspector}
            variant="outline"
            size="sm"
            style={styles.editBtn}
          />
        </View>

        {/* INSPECTOR ID */}
        <Card style={styles.idCard}>
          <Text style={styles.idLabel}>Inspector ID</Text>
          <Text style={styles.idValue}>{appUser?.inspectorId || '—'}</Text>
        </Card>

        {/* STATS */}
        <SectionHeader title="Performance" />
        <View style={styles.statsGrid}>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{leads.length}</Text>
            <Text style={styles.statLabel}>Total Leads</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{wonLeads.length}</Text>
            <Text style={styles.statLabel}>Closed Won</Text>
          </Card>
          <Card style={styles.statCard}>
            <Text style={styles.statValue}>{activeLeads.length}</Text>
            <Text style={styles.statLabel}>Active</Text>
          </Card>
          <Card style={StyleSheet.flatten([styles.statCard, styles.earningCard])}>
            <Text style={[styles.statValue, styles.earningValue]}>
              ${(totalEarned / 100).toFixed(0)}
            </Text>
            <Text style={styles.statLabel}>Earned</Text>
          </Card>
        </View>

        {/* ACCOUNT INFO */}
        <SectionHeader title="Account" />
        <Card style={styles.infoCard}>
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Role</Text>
            <Text style={styles.infoVal}>Inspector</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Status</Text>
            <View style={styles.statusBadge}>
              <Text style={styles.statusBadgeText}>
                {appUser?.approved ? '✓ Approved' : '⏳ Pending'}
              </Text>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.infoRow}>
            <Text style={styles.infoLabel}>Member Since</Text>
            <Text style={styles.infoVal}>
              {appUser?.createdAt?.toDate
                ? appUser.createdAt.toDate().toLocaleDateString('en-US', {
                    month: 'long',
                    year: 'numeric',
                  })
                : 'N/A'}
            </Text>
          </View>
        </Card>

        {/* COMPLETE SETUP CARD */}
        {!appUser?.companySetupComplete && (
          <TouchableOpacity
            style={styles.setupCard}
            onPress={() => navigation.navigate('Onboarding')}
            activeOpacity={0.85}
          >
            <View style={styles.setupCardInner}>
              <Text style={styles.setupIcon}>📋</Text>
              <View style={styles.setupText}>
                <Text style={styles.setupTitle}>Complete Your Setup</Text>
                <Text style={styles.setupSub}>Add your company info and e-sign your agreement to activate your account</Text>
              </View>
              <Text style={styles.setupChevron}>›</Text>
            </View>
          </TouchableOpacity>
        )}

        {/* SIGN OUT */}
        <Button
          label={loading ? 'Signing out...' : 'Sign Out'}
          onPress={handleSignOut}
          color={Colors.error}
          variant="outline"
          size="lg"
          fullWidth
          loading={loading}
          style={styles.signOutBtn}
        />

        <Text style={styles.version}>HomeHub v1.0.0</Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },
  content: { padding: 20, paddingBottom: 40 },

  profileHeader: {
    alignItems: 'center',
    paddingVertical: 24,
    backgroundColor: Colors.card,
    borderRadius: 16,
    marginBottom: 20,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
  avatar: {
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: Colors.inspector,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 12,
  },
  avatarText: { color: Colors.white, fontSize: 32, fontWeight: '800' },
  profileName: { fontSize: 22, fontWeight: '800', color: Colors.label, marginBottom: 4 },
  profileEmail: { fontSize: 14, color: Colors.sublabel, marginBottom: 10 },
  roleBadge: {
    backgroundColor: Colors.inspectorLight,
    borderRadius: 20,
    paddingHorizontal: 14,
    paddingVertical: 4,
    marginBottom: 14,
  },
  roleBadgeText: { color: Colors.inspector, fontWeight: '700', fontSize: 13 },
  editBtn: {},

  idCard: {
    padding: 16,
    marginBottom: 20,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  idLabel: { color: Colors.sublabel, fontSize: 13 },
  idValue: {
    color: Colors.inspector,
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: 2,
  },

  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 20,
  },
  statCard: {
    width: '47%' as any,
    padding: 16,
    alignItems: 'center',
  },
  earningCard: {},
  statValue: {
    fontSize: 26,
    fontWeight: '800',
    color: Colors.label,
    marginBottom: 4,
  },
  earningValue: { color: Colors.inspector },
  statLabel: { fontSize: 12, color: Colors.sublabel, fontWeight: '500' },

  infoCard: { marginBottom: 24, padding: 16 },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  infoLabel: { color: Colors.sublabel, fontSize: 14 },
  infoVal: { color: Colors.label, fontSize: 14, fontWeight: '500' },
  divider: { height: 1, backgroundColor: Colors.separator, marginVertical: 10 },
  statusBadge: {
    backgroundColor: '#E8F5E9',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  statusBadgeText: { color: Colors.success, fontSize: 13, fontWeight: '600' },

  signOutBtn: { marginBottom: 16 },
  version: {
    color: Colors.tertiary,
    fontSize: 12,
    textAlign: 'center',
  },

  setupCard: { backgroundColor: Colors.inspectorLight, borderRadius: 16, marginBottom: 20, borderWidth: 1.5, borderColor: Colors.inspector + '40' },
  setupCardInner: { flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12 },
  setupIcon: { fontSize: 28 },
  setupText: { flex: 1 },
  setupTitle: { fontSize: 15, fontWeight: '700', color: Colors.inspector, marginBottom: 2 },
  setupSub: { fontSize: 12, color: Colors.sublabel, lineHeight: 16 },
  setupChevron: { fontSize: 22, color: Colors.inspector },
});
