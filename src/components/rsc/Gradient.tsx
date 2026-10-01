import React from 'react';
import { StyleSheet, ViewStyle, StyleProp } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';

/**
 * Thin wrapper over expo-linear-gradient that keeps the call sites in this app
 * declarative — pass colours and a direction, get the CSS `135deg` look the RSC
 * demo uses.
 */

type Props = {
  colors:     string[];
  style?:     StyleProp<ViewStyle>;
  children?:  React.ReactNode;
  direction?: 'vertical' | 'horizontal' | 'diagonal';
};

const VECTORS = {
  vertical:   { start: { x: 0,    y: 0 }, end: { x: 0, y: 1 } },
  horizontal: { start: { x: 0,    y: 0 }, end: { x: 1, y: 0 } },
  diagonal:   { start: { x: 0.05, y: 0 }, end: { x: 0.95, y: 1 } },
} as const;

export default function Gradient({ colors, style, children, direction = 'diagonal' }: Props) {
  const { start, end } = VECTORS[direction];

  return (
    <LinearGradient
      // expo-linear-gradient's types want a readonly tuple of 2+ colours.
      colors={colors as unknown as readonly [string, string, ...string[]]}
      start={start}
      end={end}
      style={[styles.base, style]}
    >
      {children}
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  base: { alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
});
