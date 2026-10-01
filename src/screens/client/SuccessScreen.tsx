import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  ScrollView,
  Animated,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { RouteProp } from '@react-navigation/native';
import { Colors } from '../../theme/colors';
import Button from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';

type Props = {
  navigation: NativeStackNavigationProp<any>;
  route: RouteProp<any>;
};

const NEXT_STEPS = [
  {
    icon: '📞',
    title: 'Vendors Will Contact You',
    desc: 'Local professionals will reach out within 24-48 hours',
  },
  {
    icon: '🆓',
    title: 'No Obligations',
    desc: 'Getting quotes and information is completely free',
  },
  {
    icon: '🏆',
    title: 'Top-Rated Professionals',
    desc: 'All vendors are vetted and highly rated in your area',
  },
  {
    icon: '🔒',
    title: 'Your Data is Safe',
    desc: 'We never sell your information to third parties',
  },
];

export default function SuccessScreen({ navigation, route }: Props) {
  const { selectedCategories = [] } = (route.params || {}) as {
    selectedCategories?: string[];
  };

  const ring1Scale   = useRef(new Animated.Value(0)).current;
  const ring2Scale   = useRef(new Animated.Value(0)).current;
  const checkScale   = useRef(new Animated.Value(0)).current;
  const contentFade  = useRef(new Animated.Value(0)).current;
  const confettiFade = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.sequence([
      Animated.delay(100),
      Animated.parallel([
        Animated.spring(ring1Scale, { toValue: 1, useNativeDriver: true }),
        Animated.spring(checkScale, {
          toValue: 1,
          delay: 200,
          useNativeDriver: true,
          tension: 50,
        }),
      ]),
      Animated.spring(ring2Scale, { toValue: 1, useNativeDriver: true }),
      Animated.parallel([
        Animated.timing(contentFade, { toValue: 1, duration: 500, useNativeDriver: true }),
        Animated.timing(confettiFade, { toValue: 1, duration: 600, useNativeDriver: true }),
      ]),
    ]).start();
  }, []);

  return (
    <SafeAreaView style={styles.root}>
      <View style={styles.gradientBg} />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* CONFETTI */}
        <Animated.View style={[styles.confettiRow, { opacity: confettiFade }]}>
          {['🎊', '🎉', '✨', '🎊', '✨', '🎉'].map((emoji, i) => (
            <Text key={i} style={[styles.confettiEmoji, { marginTop: i % 2 === 0 ? 0 : 12 }]}>
              {emoji}
            </Text>
          ))}
        </Animated.View>

        {/* SUCCESS RINGS */}
        <View style={styles.ringsContainer}>
          <Animated.View
            style={[styles.ring, styles.ring2, { transform: [{ scale: ring2Scale }] }]}
          />
          <Animated.View
            style={[styles.ring, styles.ring1, { transform: [{ scale: ring1Scale }] }]}
          />
          <Animated.View
            style={[styles.checkCircle, { transform: [{ scale: checkScale }] }]}
          >
            <Text style={styles.checkMark}>✓</Text>
          </Animated.View>
        </View>

        <Animated.View style={[styles.textBlock, { opacity: contentFade }]}>
          <Text style={styles.heading}>You're All Set! 🎉</Text>
          <Text style={styles.subheading}>
            Your selections have been saved and vendors will be in touch shortly.
          </Text>

          {/* SELECTED SERVICES */}
          {selectedCategories.length > 0 && (
            <View style={styles.selectedWrap}>
              <Text style={styles.selectedTitle}>
                ✓ {selectedCategories.length} service{selectedCategories.length !== 1 ? 's' : ''} selected
              </Text>
            </View>
          )}

          {/* WHAT HAPPENS NEXT */}
          <Card style={styles.nextCard}>
            <Text style={styles.nextCardTitle}>What Happens Next</Text>
            {NEXT_STEPS.map((step, i) => (
              <View key={i} style={styles.nextStep}>
                <View style={styles.nextStepIconWrap}>
                  <Text style={styles.nextStepIcon}>{step.icon}</Text>
                </View>
                <View style={styles.nextStepText}>
                  <Text style={styles.nextStepTitle}>{step.title}</Text>
                  <Text style={styles.nextStepDesc}>{step.desc}</Text>
                </View>
              </View>
            ))}
          </Card>

          {/* DONE BUTTON */}
          <Button
            label="Go to My Profile →"
            onPress={() => navigation.navigate('CProfile')}
            color={Colors.client}
            variant="solid"
            size="lg"
            fullWidth
            style={styles.doneBtn}
          />

          <Text style={styles.footer}>
            Powered by HomeHub · Your trusted home services network
          </Text>
        </Animated.View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.client },
  gradientBg: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#1565C0',
  },
  content: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 40,
  },

  confettiRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 6,
    marginBottom: 16,
  },
  confettiEmoji: { fontSize: 24 },

  ringsContainer: {
    width: 160,
    height: 160,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 28,
  },
  ring: {
    position: 'absolute',
    borderRadius: 9999,
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.3)',
  },
  ring1: { width: 110, height: 110 },
  ring2: { width: 150, height: 150, borderColor: 'rgba(255,255,255,0.15)' },
  checkCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: Colors.white,
    justifyContent: 'center',
    alignItems: 'center',
  },
  checkMark: { fontSize: 36, color: Colors.client },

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
    color: 'rgba(255,255,255,0.85)',
    textAlign: 'center',
    lineHeight: 22,
    marginBottom: 16,
  },

  selectedWrap: {
    backgroundColor: 'rgba(255,255,255,0.18)',
    borderRadius: 20,
    paddingHorizontal: 16,
    paddingVertical: 8,
    marginBottom: 24,
  },
  selectedTitle: {
    color: Colors.white,
    fontWeight: '700',
    fontSize: 14,
  },

  nextCard: {
    width: '100%',
    padding: 20,
    marginBottom: 24,
  },
  nextCardTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.label,
    marginBottom: 16,
  },
  nextStep: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 14,
    gap: 12,
  },
  nextStepIconWrap: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.clientLight,
    justifyContent: 'center',
    alignItems: 'center',
    flexShrink: 0,
  },
  nextStepIcon: { fontSize: 18 },
  nextStepText: { flex: 1 },
  nextStepTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.label,
    marginBottom: 2,
  },
  nextStepDesc: { fontSize: 12, color: Colors.sublabel, lineHeight: 17 },

  doneBtn: { width: '100%' },
  footer: {
    color: 'rgba(255,255,255,0.6)',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 20,
  },
});
