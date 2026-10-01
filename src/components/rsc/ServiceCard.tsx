import React from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { Colors, Radius, Shadow, Gradients } from '../../theme/colors';
import { Gradient, DiscountBadge } from './index';
import { Service } from '../../data/rscData';

/**
 * A single vendor tile. Two per row, matching the demo's services grid.
 * The whole card opens the vendor detail; "Get Quote" jumps straight to the
 * SMS confirmation flow.
 */
export default function ServiceCard({
  service, onPress, onGetQuote,
}: {
  service:    Service;
  onPress:    () => void;
  onGetQuote: () => void;
}) {
  return (
    <TouchableOpacity style={styles.card} onPress={onPress} activeOpacity={0.9}>
      <Gradient colors={Gradients.navy} style={styles.icon}>
        <Text style={styles.iconGlyph}>{service.icon}</Text>
      </Gradient>

      <View style={styles.logo}>
        <Text style={styles.logoText}>LOGO</Text>
      </View>

      <Text style={styles.name} numberOfLines={2}>{service.name}</Text>
      <Text style={styles.rating}>⭐ {service.rating} ({service.reviews})</Text>

      <DiscountBadge amount={service.discount} />

      <TouchableOpacity style={styles.quoteBtn} onPress={onGetQuote} activeOpacity={0.8}>
        <Text style={styles.quoteBtnText}>Get Quote</Text>
      </TouchableOpacity>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '48%',
    backgroundColor: Colors.card,
    borderRadius: Radius.md,
    padding: 14,
    marginBottom: 12,
    alignItems: 'center',
    gap: 8,
    ...Shadow.card,
  },
  icon:      { width: 54, height: 54, borderRadius: 14 },
  iconGlyph: { fontSize: 26 },

  logo: {
    width: 38, height: 38, borderRadius: 10,
    backgroundColor: Colors.background,
    borderWidth: 1, borderColor: Colors.border,
    alignItems: 'center', justifyContent: 'center',
  },
  logoText: { fontSize: 8, fontWeight: '800', color: Colors.textMuted },

  name:   { fontSize: 12, fontWeight: '800', color: Colors.text, textAlign: 'center' },
  rating: { fontSize: 11, color: Colors.textMuted },

  quoteBtn: {
    backgroundColor: Colors.navy,
    borderRadius: Radius.sm,
    paddingVertical: 8,
    width: '100%',
    alignItems: 'center',
  },
  quoteBtnText: { color: Colors.white, fontSize: 11, fontWeight: '800' },
});
