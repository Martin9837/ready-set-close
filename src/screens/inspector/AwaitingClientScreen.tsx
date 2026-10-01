import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Animated,
  Alert,
  TouchableOpacity,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { updateLeadStatus, getLeadById } from '../../services/leads';
import { sendSMS } from '../../services/twilio';
import { subscribeInspectorLeads } from '../../services/leads';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<any>;
};

interface TimelineStep {
  label: string;
  icon: string;
  done: boolean;
}

export default function AwaitingClientScreen({ navigation, route }: Props) {
  const { leadId } = route.params as { leadId: string };
  const { appUser } = useAuth();

  const scaleAnim  = useRef(new Animated.Value(1)).current;
  const opacityAnim = useRef(new Animated.Value(0.6)).current;

  const [cancelLoading, setCancelLoading] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const [leadStatus, setLeadStatus] = useState<string>('pending_client');

  // Pulsing animation
  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.parallel([
          Animated.timing(scaleAnim, {
            toValue: 1.15,
            duration: 900,
            useNativeDriver: true,
          }),
          Animated.timing(opacityAnim, {
            toValue: 1,
            duration: 900,
            useNativeDriver: true,
          }),
        ]),
        Animated.parallel([
          Animated.timing(scaleAnim, {
            toValue: 1,
            duration: 900,
            useNativeDriver: true,
          }),
          Animated.timing(opacityAnim, {
            toValue: 0.6,
            duration: 900,
            useNativeDriver: true,
          }),
        ]),
      ])
    );
    pulse.start();
    return () => pulse.stop();
  }, []);

  // Subscribe to lead status changes
  useEffect(() => {
    if (!appUser?.inspectorId) return;
    const unsub = subscribeInspectorLeads(appUser.inspectorId, (leads) => {
      const lead = leads.find((l) => l.id === leadId);
      if (lead) {
        const newStatus = lead.status;
        setLeadStatus(newStatus);
        if (newStatus === 'client_verified' || newStatus === 'vendor_selected') {
          navigation.navigate('LeadDetail', { leadId });
        }
      }
    });
    return unsub;
  }, [leadId, appUser?.inspectorId]);

  const steps: TimelineStep[] = [
    { label: 'SMS Sent',               icon: '📨', done: true },
    { label: 'Client Receives Link',   icon: '📲', done: true },
    { label: 'Client Verifies Phone',  icon: '✅', done: leadStatus !== 'pending_client' },
    { label: 'Client Selects Vendor',  icon: '🏪', done: leadStatus === 'vendor_selected' || leadStatus === 'vendor_contacted' || leadStatus === 'closed_won' },
  ];

  const handleResend = async () => {
    setResendLoading(true);
    try {
      const lead = await getLeadById(leadId);
      if (!lead) return;
      const link = `https://homehub.app/client/${leadId}`;
      const message = `Reminder: Complete your HomeHub selections here: ${link}`;
      await sendSMS(lead.clientPhone, message);
      Alert.alert('SMS Resent', 'The invite link has been resent to the client.');
    } catch {
      Alert.alert('Error', 'Failed to resend SMS.');
    } finally {
      setResendLoading(false);
    }
  };

  const handleCancel = () => {
    Alert.alert(
      'Cancel Lead',
      'Are you sure you want to cancel this lead? This cannot be undone.',
      [
        { text: 'Keep Lead', style: 'cancel' },
        {
          text: 'Cancel Lead',
          style: 'destructive',
          onPress: async () => {
            setCancelLoading(true);
            try {
              await updateLeadStatus(leadId, 'cancelled');
              navigation.popToTop();
            } catch {
              Alert.alert('Error', 'Failed to cancel lead.');
            } finally {
              setCancelLoading(false);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.root}>
      {/* NAV */}
      <View style={styles.navBar}>
        <TouchableOpacity onPress={() => navigation.popToTop()} style={styles.backBtn}>
          <Text style={styles.backArrow}>‹</Text>
        </TouchableOpacity>
        <Text style={styles.navTitle}>Awaiting Client</Text>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.content}>
        {/* PULSING CIRCLE */}
        <View style={styles.pulseContainer}>
          <Animated.View
            style={[
              styles.pulseOuter,
              { transform: [{ scale: scaleAnim }], opacity: opacityAnim },
            ]}
          />
          <View style={styles.pulseMiddle} />
          <View style={styles.pulseInner}>
            <Text style={styles.pulseEmoji}>⏳</Text>
          </View>
        </View>

        <Text style={styles.statusTitle}>Waiting for client to respond...</Text>
        <Text style={styles.statusSub}>Lead ID: {leadId?.slice(0, 8)}...</Text>

        {/* TIMELINE */}
        <Card style={styles.timelineCard}>
          <Text style={styles.timelineHeading}>Progress</Text>
          {steps.map((step, i) => (
            <View key={i} style={styles.timelineStep}>
              <View
                style={[
                  styles.timelineDot,
                  step.done ? styles.timelineDotDone : styles.timelineDotPending,
                ]}
              >
                <Text style={styles.timelineDotIcon}>
                  {step.done ? '✓' : '○'}
                </Text>
              </View>
              {i < steps.length - 1 && (
                <View
                  style={[
                    styles.timelineLine,
                    step.done ? styles.timelineLineDone : styles.timelineLinePending,
                  ]}
                />
              )}
              <View style={styles.timelineLabelWrap}>
                <Text style={styles.timelineStepIcon}>{step.icon}</Text>
                <Text
                  style={[
                    styles.timelineLabel,
                    step.done ? styles.timelineLabelDone : styles.timelineLabelPending,
                  ]}
                >
                  {step.label}
                </Text>
                {step.done && (
                  <View style={styles.timelineBadge}>
                    <Text style={styles.timelineBadgeText}>✓</Text>
                  </View>
                )}
              </View>
            </View>
          ))}
        </Card>

        {/* BUTTONS */}
        <View style={styles.buttonStack}>
          <Button
            label="Resend SMS"
            onPress={handleResend}
            color={Colors.inspector}
            variant="outline"
            size="md"
            fullWidth
            loading={resendLoading}
          />
          <View style={{ height: 12 }} />
          <Button
            label="Cancel Lead"
            onPress={handleCancel}
            color={Colors.error}
            variant="outline"
            size="md"
            fullWidth
            loading={cancelLoading}
          />
        </View>
      </View>
    </SafeAreaView>
  );
}

const PULSE_SIZE = 140;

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

  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 32,
  },

  // Pulsing circles
  pulseContainer: {
    width: PULSE_SIZE,
    height: PULSE_SIZE,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 24,
  },
  pulseOuter: {
    position: 'absolute',
    width: PULSE_SIZE,
    height: PULSE_SIZE,
    borderRadius: PULSE_SIZE / 2,
    backgroundColor: Colors.inspectorLight,
    borderWidth: 2,
    borderColor: Colors.inspector,
  },
  pulseMiddle: {
    position: 'absolute',
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: 'rgba(230,57,70,0.12)',
  },
  pulseInner: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.inspector,
    justifyContent: 'center',
    alignItems: 'center',
  },
  pulseEmoji: { fontSize: 30 },

  statusTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: Colors.label,
    textAlign: 'center',
    marginBottom: 6,
  },
  statusSub: {
    fontSize: 13,
    color: Colors.sublabel,
    marginBottom: 28,
  },

  // Timeline
  timelineCard: {
    width: '100%',
    padding: 16,
    marginBottom: 24,
  },
  timelineHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.label,
    marginBottom: 16,
  },
  timelineStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 0,
    position: 'relative',
  },
  timelineDot: {
    width: 28,
    height: 28,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
    zIndex: 1,
  },
  timelineDotDone: { backgroundColor: Colors.success },
  timelineDotPending: {
    backgroundColor: Colors.background,
    borderWidth: 2,
    borderColor: Colors.tertiary,
  },
  timelineDotIcon: { fontSize: 12, color: Colors.white, fontWeight: '700' },
  timelineLine: {
    position: 'absolute',
    left: 13,
    top: 28,
    width: 2,
    height: 28,
  },
  timelineLineDone: { backgroundColor: Colors.success },
  timelineLinePending: { backgroundColor: Colors.tertiary },
  timelineLabelWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingBottom: 28,
    flex: 1,
  },
  timelineStepIcon: { fontSize: 16, marginRight: 8 },
  timelineLabel: { fontSize: 14, fontWeight: '500' },
  timelineLabelDone: { color: Colors.label },
  timelineLabelPending: { color: Colors.sublabel },
  timelineBadge: {
    marginLeft: 'auto',
    backgroundColor: '#E8F5E9',
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  timelineBadgeText: { color: Colors.success, fontSize: 11, fontWeight: '700' },

  buttonStack: { width: '100%' },
});
