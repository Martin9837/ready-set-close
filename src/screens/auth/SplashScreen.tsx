import React, { useEffect } from 'react';
import { View, Text, StyleSheet, Animated } from 'react-native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { AuthStackParams } from '../../navigation/AuthNavigator';
import { Colors } from '../../theme/colors';

type Props = { navigation: NativeStackNavigationProp<AuthStackParams, 'Splash'> };

export default function SplashScreen({ navigation }: Props) {
  const opacity = new Animated.Value(0);
  const scale   = new Animated.Value(0.85);

  useEffect(() => {
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
      Animated.spring(scale,   { toValue: 1, friction: 6,   useNativeDriver: true }),
    ]).start();
    const t = setTimeout(() => navigation.replace('RoleSelect'), 2200);
    return () => clearTimeout(t);
  }, []);

  return (
    <View style={styles.container}>
      <View style={styles.circle1} />
      <View style={styles.circle2} />
      <Animated.View style={[styles.content, { opacity, transform: [{ scale }] }]}>
        <View style={styles.logoBox}>
          <Text style={{ fontSize: 44 }}>🏠</Text>
        </View>
        <Text style={styles.title}>HomeHub</Text>
        <Text style={styles.sub}>Property Intelligence Platform</Text>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.inspector, alignItems: 'center', justifyContent: 'center' },
  circle1:   { position: 'absolute', width: 340, height: 340, borderRadius: 170, backgroundColor: 'rgba(255,255,255,0.07)', top: -80, right: -80 },
  circle2:   { position: 'absolute', width: 240, height: 240, borderRadius: 120, backgroundColor: 'rgba(255,255,255,0.05)', bottom: -60, left: -60 },
  content:   { alignItems: 'center' },
  logoBox:   { width: 100, height: 100, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center', marginBottom: 20, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.3)' },
  title:     { fontSize: 36, fontWeight: '800', color: '#fff', letterSpacing: -0.5 },
  sub:       { fontSize: 14, color: 'rgba(255,255,255,0.7)', marginTop: 6, fontWeight: '500' },
});
