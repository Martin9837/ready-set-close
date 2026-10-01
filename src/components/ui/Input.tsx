import React, { useState } from 'react';
import {
  View, Text, TextInput, StyleSheet,
  TextInputProps, TouchableOpacity,
} from 'react-native';
import { Colors } from '../../theme/colors';

interface Props extends TextInputProps {
  label?:       string;
  error?:       string;
  hint?:        string;
  icon?:        string;
  rightIcon?:   string;
  onRightPress?: () => void;
  accentColor?: string;
}

const Input: React.FC<Props> = ({
  label, error, hint, icon, rightIcon, onRightPress,
  accentColor = Colors.info,
  style, ...rest
}) => {
  const [focused, setFocused] = useState(false);

  const borderColor = error
    ? Colors.error
    : focused
    ? accentColor
    : Colors.border;

  return (
    <View style={styles.wrapper}>
      {label && <Text style={styles.label}>{label}</Text>}
      <View style={[
        styles.inputRow,
        { borderColor },
        focused && { backgroundColor: accentColor + '0A' },
      ]}>
        {icon && <Text style={styles.icon}>{icon}</Text>}
        <TextInput
          {...rest}
          style={[styles.input, style]}
          placeholderTextColor={Colors.tertiary}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
        />
        {rightIcon && (
          <TouchableOpacity onPress={onRightPress}>
            <Text style={styles.icon}>{rightIcon}</Text>
          </TouchableOpacity>
        )}
      </View>
      {error && <Text style={styles.error}>{error}</Text>}
      {hint  && !error && <Text style={styles.hint}>{hint}</Text>}
    </View>
  );
};

const styles = StyleSheet.create({
  wrapper:  { marginBottom: 14 },
  label:    { fontSize: 13, fontWeight: '600', color: Colors.sublabel, marginBottom: 6 },
  inputRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: Colors.card, borderWidth: 1.5, borderRadius: 14, paddingHorizontal: 14, minHeight: 52 },
  icon:     { fontSize: 18, marginRight: 8 },
  input:    { flex: 1, fontSize: 15, color: Colors.label, paddingVertical: 14 },
  error:    { fontSize: 12, color: Colors.error,   marginTop: 4 },
  hint:     { fontSize: 12, color: Colors.sublabel, marginTop: 4 },
});

export default Input;
