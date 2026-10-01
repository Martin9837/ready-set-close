import React from 'react';
import {
  View, Text, TextInput, StyleSheet, TextInputProps, StyleProp, ViewStyle, TextStyle,
} from 'react-native';
import { Colors, Radius } from '../../theme/colors';

type Props = Omit<TextInputProps, 'style'> & {
  label:   string;
  /** Shown in red beneath the input; also turns the border red. */
  error?:  string | null;
  hint?:   string;
  /** Styles the wrapper, not the input — use `inputStyle` for the input itself. */
  style?:      StyleProp<ViewStyle>;
  inputStyle?: StyleProp<TextStyle>;
};

/**
 * Labelled text input matching the RSC form styling.
 *
 * Editable by default — the demo's profile screen uses read-only-looking fields,
 * but real signup needs working inputs.
 */
export default function Field({ label, error, hint, style, inputStyle, ...input }: Props) {
  return (
    <View style={[s.wrap, style]}>
      <Text style={s.label}>{label.toUpperCase()}</Text>
      <TextInput
        placeholderTextColor={Colors.textMuted}
        {...input}
        style={[s.input, !!error && s.inputError, inputStyle]}
      />
      {!!error && <Text style={s.error}>{error}</Text>}
      {!error && !!hint && <Text style={s.hint}>{hint}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  wrap:  { marginBottom: 14 },
  label: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
    letterSpacing: 0.6,
    marginBottom: 6,
  },
  input: {
    backgroundColor: Colors.background,
    borderWidth: 1.5,
    borderColor: Colors.border,
    borderRadius: Radius.sm,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    color: Colors.text,
  },
  inputError: { borderColor: Colors.error },
  error: { fontSize: 12, color: Colors.error, marginTop: 5, fontWeight: '600' },
  hint:  { fontSize: 12, color: Colors.textMuted, marginTop: 5 },
});
