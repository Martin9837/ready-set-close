import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  TouchableOpacity,
  TextInput,
  Alert,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { updateLeadStatus, LeadStatus } from '../../services/leads';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<any>;
};

interface StatusOption {
  status: LeadStatus;
  label: string;
  icon: string;
  desc: string;
  color: string;
  bg: string;
}

const STATUS_OPTIONS: StatusOption[] = [
  {
    status: 'vendor_contacted',
    label:  'Contacted',
    icon:   '✓',
    desc:   'You have successfully made contact with the client',
    color:  Colors.success,
    bg:     '#E8F5E9',
  },
  {
    status: 'attempted',
    label:  'Attempted',
    icon:   '📞',
    desc:   'You tried to contact the client but did not reach them',
    color:  Colors.client,
    bg:     Colors.clientLight,
  },
  {
    status: 'closed_won',
    label:  'Closed Won',
    icon:   '🏆',
    desc:   'Deal closed — client became your customer',
    color:  Colors.vendor,
    bg:     Colors.vendorLight,
  },
  {
    status: 'closed_lost',
    label:  '❌ Closed Lost',
    icon:   '❌',
    desc:   'This lead did not convert',
    color:  Colors.error,
    bg:     Colors.background,
  },
];

const MAX_NOTES = 300;

export default function UpdateStatusScreen({ navigation, route }: Props) {
  const { leadId } = route.params as { leadId: string };

  const [selectedStatus, setSelectedStatus] = useState<LeadStatus | null>(null);
  const [notes,   setNotes]   = useState('');
  const [loading, setLoading] = useState(false);

  const handleSave = async () => {
    if (!selectedStatus) {
      Alert.alert('Select Status', 'Please choose a status to save.');
      return;
    }
    setLoading(true);
    try {
      await updateLeadStatus(leadId, selectedStatus, {
        notes: notes.trim() || undefined,
      });
      Alert.alert('Status Updated', 'The lead status has been saved.', [
        { text: 'OK', onPress: () => navigation.goBack() },
      ]);
    } catch (err: any) {
      Alert.alert('Error', err.message || 'Failed to update status.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* NAV BAR */}
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={styles.backBtn}>
          <Text style={styles.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>Update Status</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.sectionLabel}>Select New Status</Text>

        {/* STATUS CARDS */}
        {STATUS_OPTIONS.map((opt) => {
          const isSelected = selectedStatus === opt.status;
          return (
            <TouchableOpacity
              key={opt.status}
              style={[
                styles.statusCard,
                { borderColor: isSelected ? opt.color : Colors.border },
                isSelected && { backgroundColor: opt.bg },
              ]}
              onPress={() => setSelectedStatus(opt.status)}
              activeOpacity={0.7}
            >
              <View style={[styles.statusIconWrap, { backgroundColor: opt.bg }]}>
                <Text style={[styles.statusIcon, { color: opt.color }]}>
                  {opt.icon}
                </Text>
              </View>
              <View style={styles.statusTextWrap}>
                <Text style={[styles.statusLabel, isSelected && { color: opt.color }]}>
                  {opt.label}
                </Text>
                <Text style={styles.statusDesc}>{opt.desc}</Text>
              </View>
              <View
                style={[
                  styles.radio,
                  isSelected && { borderColor: opt.color },
                ]}
              >
                {isSelected && (
                  <View style={[styles.radioDot, { backgroundColor: opt.color }]} />
                )}
              </View>
            </TouchableOpacity>
          );
        })}

        {/* NOTES */}
        <Text style={[styles.sectionLabel, { marginTop: 20 }]}>Notes (optional)</Text>
        <Card style={styles.notesCard}>
          <TextInput
            style={styles.notesInput}
            value={notes}
            onChangeText={(t) => setNotes(t.slice(0, MAX_NOTES))}
            placeholder="Add context about this interaction..."
            placeholderTextColor={Colors.tertiary}
            multiline
            numberOfLines={4}
            textAlignVertical="top"
          />
          <Text style={styles.charCount}>
            {notes.length}/{MAX_NOTES}
          </Text>
        </Card>

        {/* SAVE BUTTON */}
        {!selectedStatus && (
          <Text style={styles.selectHint}>Select a status above to continue</Text>
        )}
        <Button
          label={loading ? 'Saving...' : 'Save Status'}
          onPress={handleSave}
          color={Colors.vendor}
          variant="solid"
          size="lg"
          fullWidth
          loading={loading}
          disabled={!selectedStatus || loading}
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
  backArrow: { fontSize: 28, color: Colors.vendor, lineHeight: 30 },
  navTitle: { fontSize: 17, fontWeight: '700', color: Colors.label },

  content: { padding: 20, paddingBottom: 40 },

  sectionLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.sublabel,
    textTransform: 'uppercase',
    letterSpacing: 0.8,
    marginBottom: 12,
  },

  statusCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 10,
    borderWidth: 2,
    shadowColor: '#000',
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 1,
    gap: 12,
  },
  statusIconWrap: {
    width: 44,
    height: 44,
    borderRadius: 22,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  statusIcon: { fontSize: 20, fontWeight: '700' },
  statusTextWrap: { flex: 1 },
  statusLabel: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.label,
    marginBottom: 2,
  },
  statusDesc: { fontSize: 12, color: Colors.sublabel, lineHeight: 16 },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: Colors.tertiary,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },

  notesCard: { padding: 12, marginBottom: 20 },
  notesInput: {
    fontSize: 14,
    color: Colors.label,
    minHeight: 100,
    lineHeight: 20,
  },
  charCount: {
    color: Colors.tertiary,
    fontSize: 11,
    textAlign: 'right',
    marginTop: 6,
  },

  selectHint: {
    color: Colors.sublabel,
    fontSize: 13,
    textAlign: 'center',
    marginBottom: 8,
  },
});
