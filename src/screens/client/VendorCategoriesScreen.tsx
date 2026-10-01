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
import { RouteProp } from '@react-navigation/native';
import {
  getVendorsByCategory,
  VendorCategory,
  VENDOR_CATEGORY_LABELS,
} from '../../services/vendors';
import { collection, query, where, getDocs, updateDoc, doc, serverTimestamp } from 'firebase/firestore';
import { db } from '../../config/firebase';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<any>;
};

const CATEGORIES: { key: VendorCategory; icon: string; desc: string }[] = [
  { key: 'home_lending',  icon: '🏦', desc: 'Mortgage & refinancing' },
  { key: 'insurance',     icon: '🛡️', desc: 'Home & property insurance' },
  { key: 'home_warranty', icon: '🔧', desc: 'Appliance & system coverage' },
  { key: 'moving',        icon: '📦', desc: 'Local & long-distance movers' },
  { key: 'pest_control',  icon: '🪲', desc: 'Inspection & treatment' },
  { key: 'landscaping',   icon: '🌿', desc: 'Lawn & garden services' },
];

export default function VendorCategoriesScreen({ navigation, route }: Props) {
  const { phone } = (route.params || {}) as { phone?: string };
  const { user } = useAuth();
  const [selected, setSelected] = useState<Set<VendorCategory>>(new Set());
  const [loading,  setLoading]  = useState(false);

  const toggleCategory = (cat: VendorCategory) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(cat)) next.delete(cat);
      else               next.add(cat);
      return next;
    });
  };

  const handleConfirm = async () => {
    if (selected.size === 0) {
      Alert.alert('Select Services', 'Please select at least one service category.');
      return;
    }
    setLoading(true);
    try {
      // Fetch vendors for each selected category
      const vendorPromises = Array.from(selected).map((cat) =>
        getVendorsByCategory(cat) // zip from lead context in production
      );
      await Promise.all(vendorPromises as Promise<any>[]);

      // Find lead by clientPhone and update with selected categories
      try {
        const digitsOnly = (phone || '').replace(/\D/g, '');
        let leadDoc: any = null;
        const phonePairs: [string, string][] = [
          ['clientPhone', phone || ''],
          ['clientPhoneDigits', digitsOnly],
        ];
        // Search across multiple statuses + both exact and digits-only phone fields
        outer: for (const status of ['client_verified', 'pending_client']) {
          for (const [field, value] of phonePairs) {
            if (!value) continue;
            const q = query(
              collection(db, 'leads'),
              where(field, '==', value),
              where('status', '==', status),
            );
            const snap = await getDocs(q);
            if (!snap.empty) { leadDoc = snap.docs[0]; break outer; }
          }
        }
        if (leadDoc) {
          await updateDoc(doc(db, 'leads', leadDoc.id), {
            selectedCategories: Array.from(selected),
            status: 'vendor_selected',
            clientVerifiedAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } else {
          console.warn('[VendorCategories] No matching lead found for phone:', phone);
        }
      } catch (e) {
        console.warn('[VendorCategories] Failed to update lead:', e);
      }

      // Mark flow as completed in user profile so app remembers on relaunch
      try {
        if (user) {
          await updateDoc(doc(db, 'users', user.uid), {
            flowCompleted:      true,
            selectedCategories: Array.from(selected),
            updatedAt:          serverTimestamp(),
          });
        }
      } catch (e) {
        console.warn('[VendorCategories] Failed to save flowCompleted:', e);
      }

      navigation.navigate('CSuccess', {
        selectedCategories: Array.from(selected),
      });
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Something went wrong. Please try again.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* BLUE HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerGreeting}>Hi! 👋</Text>
        <Text style={styles.headerTitle}>Choose Your Free Services</Text>
        <Text style={styles.headerSubtitle}>
          Select the services you'd like to receive information about — at no cost to you
        </Text>
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.hint}>Tap to select (you can choose multiple)</Text>

        {/* 2x3 GRID */}
        <View style={styles.grid}>
          {CATEGORIES.map((cat) => {
            const isSelected = selected.has(cat.key);
            return (
              <TouchableOpacity
                key={cat.key}
                style={[styles.categoryCard, isSelected && styles.categoryCardSelected]}
                onPress={() => toggleCategory(cat.key)}
                activeOpacity={0.7}
              >
                {/* CHECK MARK */}
                {isSelected && (
                  <View style={styles.checkBadge}>
                    <Text style={styles.checkBadgeText}>✓</Text>
                  </View>
                )}
                <Text style={styles.categoryIcon}>{cat.icon}</Text>
                <Text
                  style={[
                    styles.categoryLabel,
                    isSelected && styles.categoryLabelSelected,
                  ]}
                >
                  {VENDOR_CATEGORY_LABELS[cat.key]}
                </Text>
                <Text
                  style={[
                    styles.categoryDesc,
                    isSelected && styles.categoryDescSelected,
                  ]}
                >
                  {cat.desc}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {selected.size > 0 && (
          <View style={styles.selectedSummary}>
            <Text style={styles.selectedSummaryText}>
              {selected.size} service{selected.size !== 1 ? 's' : ''} selected:
            </Text>
            <Text style={styles.selectedSummaryNames}>
              {Array.from(selected)
                .map((k) => VENDOR_CATEGORY_LABELS[k])
                .join(', ')}
            </Text>
          </View>
        )}
      </ScrollView>

      {/* BOTTOM CONFIRM BUTTON */}
      <View style={styles.bottomBar}>
        <Button
          label={
            loading
              ? 'Loading...'
              : selected.size === 0
              ? 'Select at least one service'
              : `Confirm Selection (${selected.size} selected)`
          }
          onPress={handleConfirm}
          color={Colors.client}
          variant="solid"
          size="lg"
          fullWidth
          loading={loading}
          disabled={selected.size === 0 || loading}
        />
        <Text style={styles.freeNote}>
          ✓ 100% free — no hidden fees or obligations
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  header: {
    backgroundColor: Colors.client,
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 28,
    alignItems: 'center',
  },
  headerGreeting: {
    color: 'rgba(255,255,255,0.9)',
    fontSize: 16,
    marginBottom: 4,
  },
  headerTitle: {
    color: Colors.white,
    fontSize: 22,
    fontWeight: '800',
    textAlign: 'center',
    marginBottom: 8,
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.8)',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 18,
  },

  content: { padding: 16, paddingBottom: 20 },
  hint: {
    color: Colors.sublabel,
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 16,
  },

  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
    justifyContent: 'space-between',
  },
  categoryCard: {
    width: '47%',
    backgroundColor: Colors.card,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    borderWidth: 2,
    borderColor: 'transparent',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
    position: 'relative',
  },
  categoryCardSelected: {
    borderColor: Colors.client,
    backgroundColor: Colors.clientLight,
  },
  checkBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.client,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkBadgeText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  categoryIcon: { fontSize: 32, marginBottom: 8 },
  categoryLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.label,
    textAlign: 'center',
    marginBottom: 4,
  },
  categoryLabelSelected: { color: Colors.client },
  categoryDesc: {
    fontSize: 11,
    color: Colors.sublabel,
    textAlign: 'center',
    lineHeight: 15,
  },
  categoryDescSelected: { color: Colors.client },

  selectedSummary: {
    marginTop: 16,
    backgroundColor: Colors.clientLight,
    borderRadius: 10,
    padding: 12,
  },
  selectedSummaryText: {
    color: Colors.client,
    fontWeight: '700',
    fontSize: 13,
    marginBottom: 4,
  },
  selectedSummaryNames: { color: Colors.client, fontSize: 13 },

  bottomBar: {
    backgroundColor: Colors.card,
    padding: 16,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderTopColor: Colors.separator,
  },
  freeNote: {
    color: Colors.success,
    fontSize: 12,
    textAlign: 'center',
    marginTop: 8,
    fontWeight: '600',
  },
});
