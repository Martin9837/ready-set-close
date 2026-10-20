import React, { useEffect, useRef, useState } from 'react';
import {
  View, Text, StyleSheet, Animated, TouchableOpacity, Easing, Image,
} from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients, Radius } from '../../theme/colors';
import { Gradient, GoldButton } from '../../components/rsc';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function SplashScreen({ navigation }: Props) {
  const fade  = useRef(new Animated.Value(0)).current;
  const rise  = useRef(new Animated.Value(16)).current;
  const [ready, setReady] = useState(false);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fade, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.timing(rise, { toValue: 0, duration: 700, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
    ]).start();

    const t = setTimeout(() => setReady(true), 1600);
    return () => clearTimeout(t);
  }, [fade, rise]);

  const goNext = () => navigation.replace('Welcome');

  return (
    <Gradient colors={Gradients.navyDeep} style={styles.root} direction="diagonal">
      <TouchableOpacity
        style={styles.tapArea}
        activeOpacity={1}
        onPress={ready ? goNext : undefined}
      >
        <Animated.View style={[styles.center, { opacity: fade, transform: [{ translateY: rise }] }]}>
          <Image source={require('../../../assets/brand-key.png')} style={styles.logo} resizeMode="contain" />
          <Text style={styles.title}>Ready Set Close</Text>
          <Text style={styles.byline}>by RSC Technologies</Text>

          <Text style={styles.tagline}>{'"Your new home.\nMove-in ready."'}</Text>

          <View style={styles.rule} />

          {!ready ? (
            <Text style={styles.loading}>Loading your experience...</Text>
          ) : (
            <View style={styles.ctaBlock}>
              <GoldButton label="Get Started  →" onPress={goNext} />
              <Text style={styles.hint}>Tap anywhere to continue</Text>
            </View>
          )}
        </Animated.View>
      </TouchableOpacity>
    </Gradient>
  );
}

const styles = StyleSheet.create({
  root:     { flex: 1 },
  tapArea:  { flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 40 },
  center:   { alignItems: 'center', width: '100%' },

  // The brand mark, not an emoji. It was 🏠 — a stand-in from before there
  // was any artwork, and the client flagged it. Height-led with width auto
  // so the key keeps its 0.62 aspect, and a bundled asset rather than a
  // glyph so it cannot render as tofu where the emoji font is absent.
  logo:   { width: 64, height: 103, marginBottom: 18 },
  title:  { fontSize: 32, fontWeight: '800', color: Colors.white, letterSpacing: -0.5 },
  byline: { fontSize: 13, color: 'rgba(255,255,255,0.55)', marginTop: 6 },

  tagline: {
    fontSize: 19, fontWeight: '700', color: Colors.white,
    textAlign: 'center', lineHeight: 28, marginTop: 28,
  },

  rule: { width: 90, height: 3, backgroundColor: Colors.gold, borderRadius: 2, marginVertical: 30 },

  loading: { fontSize: 13, color: 'rgba(255,255,255,0.45)' },

  ctaBlock: { width: '100%', alignItems: 'center' },
  hint:     { fontSize: 12, color: 'rgba(255,255,255,0.4)', marginTop: 16 },
});
