import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  FlatList,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  collection, onSnapshot, query, where,
  orderBy, doc, updateDoc, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../../config/firebase';
import { FraudFlag } from '../../services/fraud';
import { Colors } from '../../theme/colors';
import { Card, SectionHeader, Badge } from '../../components/ui/Card';

const SEVERITY_COLORS: Record<string, string> = {
  high:   Colors.error,
  medium: Colors.warning,
  low:    Colors.sublabel,
};

const SEVERITY_BG: Record<string, string> = {
  high:   '#FFF5F5',
  medium: '#FFFBEB',
  low:    Colors.background,
};

const TYPE_LABELS: Record<string, string> = {
  duplicate_address: 'Duplicate Address',
  volume_spike:      'Volume Spike',
  unverified_address:'Unverified Address',
  pattern_match:     'Pattern Match',
};

const PREVENTION_RULES = [
  { icon: '🔁', rule: 'Max 2 submissions of same address within 24 hours' },
  { icon: '⏱',  rule: 'Max 5 leads per inspector per hour' },
  { icon: '✅',  rule: 'All property addresses verified via ATTOM API' },
  { icon: '📱',  rule: 'Client phone numbers verified via OTP before vendor access' },
  { icon: '🔍',  rule: 'Pattern matching on address sequences and zip clusters' },
];

export default function FraudMonitorScreen() {
  const [flags,   setFlags]   = useState<FraudFlag[]>([]);
  const [loading, setLoading] = useState(true);
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  useEffect(() => {
    const q = query(
      collection(db, 'fraudFlags'),
      where('resolved', '==', false),
      orderBy('detectedAt', 'desc')
    );
    const unsub = onSnapshot(q, (snap) => {
      setFlags(snap.docs.map((d) => ({ id: d.id, ...d.data() } as FraudFlag)));
      setLoading(false);
    }, () => setLoading(false));
    return unsub;
  }, []);

  const doAction = async (
    flag: FraudFlag,
    action: 'clear' | 'block' | 'suspend'
  ) => {
    if (!flag.id) return;
    const labels = { clear: 'Clear', block: 'Block Inspector', suspend: 'Suspend Inspector' };
    Alert.alert(
      `${labels[action]}?`,
      action === 'clear'
        ? 'Mark this fraud flag as resolved.'
        : `This will ${action} inspector ${flag.inspectorId}. Continue?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: labels[action],
          style: action === 'clear' ? 'default' : 'destructive',
          onPress: async () => {
            setActionLoading(flag.id!);
            try {
                await updateDoc(doc(db, 'fraudFlags', flag.id!), {
                resolved: true, resolvedAction: action, resolvedAt: serverTimestamp(),
              });
              if (action === 'suspend') Alert.alert('Inspector Suspended', `Inspector ${flag.inspectorId} has been suspended.`);
            } catch {
              Alert.alert('Error', 'Action failed.');
            } finally {
              setActionLoading(null);
            }
          },
        },
      ]
    );
  };

  const formatTime = (ts: any): string => {
    if (!ts) return '—';
    const d = ts.toDate ? ts.toDate() : new Date(ts);
    return d.toLocaleString('en-US', {
      month: 'short', day: 'numeric',
      hour: '2-digit', minute: '2-digit',
    });
  };

  const highCount   = flags.filter((f) => f.severity === 'high').length;
  const mediumCount = flags.filter((f) => f.severity === 'medium').length;

  const renderFlag = ({ item }: { item: FraudFlag }) => {
    const isLoading = actionLoading === item.id;
    return (
      <View
        style={[
          styles.flagCard,
          { borderLeftColor: SEVERITY_COLORS[item.severity], backgroundColor: SEVERITY_BG[item.severity] },
        ]}
      >
        {/* HEADER */}
        <View style={styles.flagHeader}>
          <View style={styles.flagTitleRow}>
            <Badge
              label={item.severity.toUpperCase()}
              color={Colors.white}
              bg={SEVERITY_COLORS[item.severity]}
            />
            <Badge
              label={TYPE_LABELS[item.type] || item.type}
              color={Colors.label}
              bg={Colors.background}
            />
          </View>
          <Text style={styles.flagTime}>{formatTime(item.detectedAt)}</Text>
        </View>

        {/* DESCRIPTION */}
        <Text style={styles.flagDesc}>{item.description}</Text>

        {/* SIGNALS */}
        <View style={styles.signalList}>
          <Text style={styles.signalTitle}>Signals:</Text>
          <Text style={styles.signalItem}>• Inspector: {item.inspectorId}</Text>
          {item.propertyAddress && (
            <Text style={styles.signalItem}>• Address: {item.propertyAddress}</Text>
          )}
          {item.leadId && (
            <Text style={styles.signalItem}>• Lead ID: {item.leadId}</Text>
          )}
          <Text style={styles.signalItem}>• Type: {TYPE_LABELS[item.type]}</Text>
        </View>

        {/* ACTION BUTTONS */}
        <View style={styles.actionRow}>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionBtnClear]}
            onPress={() => doAction(item, 'clear')}
            disabled={isLoading}
          >
            <Text style={styles.actionBtnTextClear}>Clear</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionBtnBlock]}
            onPress={() => doAction(item, 'block')}
            disabled={isLoading}
          >
            <Text style={styles.actionBtnTextDanger}>Block</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionBtn, styles.actionBtnSuspend]}
            onPress={() => doAction(item, 'suspend')}
            disabled={isLoading}
          >
            {isLoading ? (
              <ActivityIndicator size="small" color={Colors.white} />
            ) : (
              <Text style={styles.actionBtnTextWhite}>Suspend</Text>
            )}
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* HEADER */}
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Fraud Monitor</Text>
        <Text style={styles.headerSub}>
          {flags.length} active alert{flags.length !== 1 ? 's' : ''}
        </Text>
      </View>

      {/* ALERT BANNER */}
      {flags.length > 0 && (
        <View style={styles.alertBanner}>
          <Text style={styles.alertBannerText}>
            🚨 {highCount > 0 ? `${highCount} high-severity` : ''}{' '}
            {mediumCount > 0 ? `${mediumCount} medium-severity` : ''}{' '}
            flag{flags.length !== 1 ? 's' : ''} require attention
          </Text>
        </View>
      )}

      <FlatList
        data={flags}
        keyExtractor={(item) => item.id || Math.random().toString()}
        renderItem={renderFlag}
        contentContainerStyle={styles.list}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          loading ? (
            <ActivityIndicator color={Colors.admin} style={{ marginTop: 40 }} />
          ) : (
            <View style={styles.emptyState}>
              <Text style={styles.emptyIcon}>✅</Text>
              <Text style={styles.emptyTitle}>No Active Fraud Flags</Text>
              <Text style={styles.emptySubtext}>
                All clear! The system is monitoring for suspicious activity.
              </Text>
            </View>
          )
        }
        ListFooterComponent={
          <View>
            {/* PREVENTION RULES */}
            <View style={styles.rulesSection}>
              <SectionHeader title="Prevention Rules" />
              <Card style={styles.rulesCard}>
                {PREVENTION_RULES.map((rule, i) => (
                  <View key={i} style={styles.ruleRow}>
                    <Text style={styles.ruleIcon}>{rule.icon}</Text>
                    <Text style={styles.ruleText}>{rule.rule}</Text>
                  </View>
                ))}
              </Card>
            </View>
          </View>
        }
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  header: {
    backgroundColor: Colors.admin,
    paddingHorizontal: 20,
    paddingVertical: 16,
  },
  headerTitle: { color: Colors.white, fontSize: 20, fontWeight: '800' },
  headerSub: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: 2 },

  alertBanner: {
    backgroundColor: '#FFF5F5',
    borderBottomWidth: 1,
    borderBottomColor: Colors.error,
    padding: 12,
  },
  alertBannerText: {
    color: Colors.error,
    fontWeight: '700',
    fontSize: 14,
    textAlign: 'center',
  },

  list: { padding: 12, paddingBottom: 20 },

  flagCard: {
    borderRadius: 12,
    borderLeftWidth: 4,
    padding: 14,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOpacity: 0.06,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 2 },
    elevation: 3,
  },
  flagHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  flagTitleRow: { flexDirection: 'row', gap: 6, flexWrap: 'wrap', flex: 1 },
  flagTime: { fontSize: 11, color: Colors.sublabel, marginLeft: 8, flexShrink: 0 },
  flagDesc: { fontSize: 14, color: Colors.label, fontWeight: '500', marginBottom: 10 },

  signalList: {
    backgroundColor: 'rgba(0,0,0,0.04)',
    borderRadius: 8,
    padding: 10,
    marginBottom: 12,
  },
  signalTitle: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.sublabel,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 4,
  },
  signalItem: { fontSize: 12, color: Colors.label, marginBottom: 2 },

  actionRow: { flexDirection: 'row', gap: 8 },
  actionBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBtnClear: {
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  actionBtnBlock: {
    backgroundColor: '#FFF5F5',
    borderWidth: 1,
    borderColor: Colors.error,
  },
  actionBtnSuspend: { backgroundColor: Colors.error },
  actionBtnTextClear: { color: Colors.label, fontWeight: '600', fontSize: 13 },
  actionBtnTextDanger: { color: Colors.error, fontWeight: '700', fontSize: 13 },
  actionBtnTextWhite: { color: Colors.white, fontWeight: '700', fontSize: 13 },

  emptyState: { alignItems: 'center', paddingTop: 60, paddingBottom: 24 },
  emptyIcon: { fontSize: 48, marginBottom: 12 },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: Colors.label, marginBottom: 6 },
  emptySubtext: {
    fontSize: 14,
    color: Colors.sublabel,
    textAlign: 'center',
    paddingHorizontal: 32,
  },

  rulesSection: { paddingHorizontal: 0 },
  rulesCard: { padding: 16, marginBottom: 20 },
  ruleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 12,
    gap: 10,
  },
  ruleIcon: { fontSize: 18, flexShrink: 0 },
  ruleText: { flex: 1, fontSize: 13, color: Colors.label, lineHeight: 18 },
});
