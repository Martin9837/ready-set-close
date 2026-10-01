import React from 'react';
import { View, Text, StyleSheet, ActivityIndicator, TouchableOpacity } from 'react-native';
import { Colors, Spacing, Radius } from '../../theme/colors';

type Props = {
  loading:  boolean;
  error:    string | null;
  /** True when the load succeeded but produced nothing. */
  empty?:   boolean;
  emptyIcon?: string;
  emptyText?: string;
  onRetry?: () => void;
  children: React.ReactNode;
};

/**
 * Wraps content that comes from `useAsync`, so no screen has to hand-roll the
 * spinner / retry / empty trio.
 *
 * Children render as soon as data exists, even while a background refresh is in
 * flight — the spinner only replaces content on the first load.
 */
export default function AsyncState({
  loading, error, empty, emptyIcon = '📭', emptyText = 'Nothing here yet.',
  onRetry, children,
}: Props) {
  if (loading && !error) {
    return (
      <View style={s.center}>
        <ActivityIndicator color={Colors.gold} size="large" />
      </View>
    );
  }

  if (error) {
    return (
      <View style={s.center}>
        <Text style={s.icon}>⚠️</Text>
        <Text style={s.title}>Couldn't load</Text>
        <Text style={s.body}>{error}</Text>
        {!!onRetry && (
          <TouchableOpacity onPress={onRetry} style={s.retry} activeOpacity={0.8}>
            <Text style={s.retryText}>Try Again</Text>
          </TouchableOpacity>
        )}
      </View>
    );
  }

  if (empty) {
    return (
      <View style={s.center}>
        <Text style={s.icon}>{emptyIcon}</Text>
        <Text style={s.body}>{emptyText}</Text>
      </View>
    );
  }

  return <>{children}</>;
}

const s = StyleSheet.create({
  center: {
    paddingVertical: 56, paddingHorizontal: Spacing.xl,
    alignItems: 'center', justifyContent: 'center', gap: 8,
  },
  icon:  { fontSize: 34 },
  title: { fontSize: 17, fontWeight: '800', color: Colors.navy },
  body:  {
    fontSize: 14, color: Colors.textMuted,
    textAlign: 'center', lineHeight: 20,
  },
  retry: {
    marginTop: 10, paddingHorizontal: 22, paddingVertical: 11,
    backgroundColor: Colors.navy, borderRadius: Radius.sm,
  },
  retryText: { color: Colors.white, fontWeight: '700', fontSize: 14 },
});
