import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  Animated,
  TouchableOpacity,
  Alert,
  Share,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { useAuth } from '../../context/AuthContext';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function AccountCreatedScreen({ navigation }: Props) {
  const { appUser } = useAuth();
  const [copied, setCopied] = useState(false);

  // Success ring animations
  const ring1 = useRef(new Animated.Value(0)).current;
  const ring2 = useRef(new Animated.Value(0)).current;
  const ring3 = useRef(new Animated.Value(0)).current;
  const checkScale = useRef(new Animated.Value(0)).current;
  const contentFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(200),
      Animated.parallel([
        Animated.spring(ring1, { toValue: 1, useNativeDriver: true, tension: 60 }),
        Animated.spring(checkScale, { toValue: 1, useNativeDriver: true, tension: 50, delay: 150 }),
      ]),
      Animated.spring(ring2, { toValue: 1, useNativeDriver: true, tension: 50 }),
      Animated.spring(ring3, { toValue: 1, useNativeDriver: true, tension: 40 }),
      Animated.timing(contentFade, { toValue: 1, duration: 400, useNativeDriver: true }),
    ]).start();
  }, []);

  const handleCopyId = async () => {
    const id = appUser?.inspectorId || '';
    try {
      await Share.share({ message: `My HomeHub Inspector ID: ${id}` });
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // User cancelled share sheet — no action needed
    }
  };

  const ringInterpolate = (anim: Animated.Value) => ({
    transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.5, 1] }) }],
    opacity: anim.interpolate({ inputRange: [0, 1], outputRange: [0, 1] }),
  });

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.gradientBg} />
      <View style={styles.content}>
        {/* SUCCESS RINGS */}
        <View style={styles.ringsContainer}>
          <Animated.View style={[styles.ring, styles.ring3, ringInterpolate(ring3)]} />
          <Animated.View style={[styles.ring, styles.ring2, ringInterpolate(ring2)]} />
          <Animated.View style={[styles.ring, styles.ring1, ringInterpolate(ring1)]} />
          <Animated.View
            style={[
              styles.checkCircle,
              { transform: [{ scale: checkScale }] },
            ]}
          >
            <Text style={styles.checkMark}>✓</Text>
          </Animated.View>
        </View>

        <Animated.View style={[styles.textBlock, { opacity: contentFade }]}>
          <Text style={styles.heading}>Account Approved! 🎉</Text>
          <Text style={styles.subheading}>
            Welcome to the HomeHub network. You're ready to start generating leads.
          </Text>

          {/* INSPECTOR ID CARD */}
          <Card style={styles.idCard}>
            <Text style={styles.idCardLabel}>Your Inspector ID</Text>
            <Text style={styles.idValue}>
              {appUser?.inspectorId || 'Loading...'}
            </Text>
            <Text style={styles.idHint}>
              Keep this ID safe — you'll need it to access your account
            </Text>
            <TouchableOpacity
              style={[styles.copyButton, copied && styles.copyButtonDone]}
              onPress={handleCopyId}
              activeOpacity={0.7}
            >
              <Text style={[styles.copyButtonText, copied && styles.copyButtonTextDone]}>
                {copied ? '✓ Shared!' : '📋 Share ID'}
              </Text>
            </TouchableOpacity>
          </Card>

          {/* QUICK TIPS */}
          <View style={styles.tipsRow}>
            {[
              { icon: '📱', tip: 'Download the app' },
              { icon: '🏠', tip: 'Start inspecting' },
              { icon: '💰', tip: 'Earn per lead' },
            ].map((item) => (
              <View key={item.tip} style={styles.tipItem}>
                <Text style={styles.tipIcon}>{item.icon}</Text>
                <Text style={styles.tipText}>{item.tip}</Text>
              </View>
            ))}
          </View>

          <Button
            label="Start Inspecting →"
            onPress={() => navigation.popToTop()}
            color={Colors.inspector}
            variant="solid"
            size="lg"
            fullWidth
            style={styles.startBtn}
          />
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.inspector },
  gradientBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.inspectorDark,
  },
  content: {
    flex: 1,
    alignItems: 'center',
    paddingHorizontal: 24,
    paddingTop: 48,
  },

  // Rings
  ringsContainer: {
    width: 180,
    height: 180,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 32,
  },
  ring: {
    position: 'absolute',
    borderRadius: 9999,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  ring1: { width: 110, height: 110 },
  ring2: { width: 140, height: 140, borderColor: 'rgba(255,255,255,0.2)' },
  ring3: { width: 170, height: 170, borderColor: 'rgba(255,255,255,0.1)' },
  checkCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkMark: { fontSize: 36, color: Colors.inspector },

  textBlock: { width: '100%', alignItems: 'center' },
  heading: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.white,
    textAlign: 'center',
    marginBottom: 10,
  },
  subheading: {
    fontSize: 15,
    color: 'rgba(255,255,255,0.8)',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 28,
  },

  // ID Card
  idCard: {
    width: '100%',
    padding: 20,
    marginBottom: 24,
    alignItems: 'center',
  },
  idCardLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.sublabel,
    textTransform: 'uppercase',
    letterSpacing: 1,
    marginBottom: 10,
  },
  idValue: {
    fontSize: 32,
    fontWeight: '800',
    color: Colors.inspector,
    letterSpacing: 4,
    fontVariant: ['tabular-nums'],
    marginBottom: 8,
  },
  idHint: {
    fontSize: 12,
    color: Colors.sublabel,
    textAlign: 'center',
    marginBottom: 14,
  },
  copyButton: {
    backgroundColor: Colors.inspectorLight,
    borderRadius: 8,
    paddingHorizontal: 20,
    paddingVertical: 8,
  },
  copyButtonDone: { backgroundColor: '#E8F5E9' },
  copyButtonText: { color: Colors.inspector, fontWeight: '600', fontSize: 14 },
  copyButtonTextDone: { color: Colors.success },

  // Tips
  tipsRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 24,
  },
  tipItem: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 10,
    padding: 12,
    alignItems: 'center',
  },
  tipIcon: { fontSize: 22, marginBottom: 6 },
  tipText: { color: Colors.white, fontSize: 11, fontWeight: '500', textAlign: 'center' },

  startBtn: {},
});
