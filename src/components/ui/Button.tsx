import React from 'react';
import { TouchableOpacity, Text, ActivityIndicator, StyleSheet, ViewStyle } from 'react-native';
import { Colors } from '../../theme/colors';

interface Props {
  label:       string;
  onPress:     () => void;
  color?:      string;
  variant?:    'solid' | 'outline' | 'ghost';
  size?:       'sm' | 'md' | 'lg';
  loading?:    boolean;
  disabled?:   boolean;
  fullWidth?:  boolean;
  style?:      ViewStyle;
}

const Button: React.FC<Props> = ({
  label, onPress, color = Colors.inspector,
  variant = 'solid', size = 'md',
  loading = false, disabled = false,
  fullWidth = true, style,
}) => {
  const heights  = { sm: 40, md: 52, lg: 58 };
  const radii    = { sm: 12, md: 14, lg: 16 };
  const fSizes   = { sm: 13, md: 15, lg: 17 };

  const isSolid   = variant === 'solid';
  const isOutline = variant === 'outline';

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled || loading}
      activeOpacity={0.82}
      style={[
        styles.base,
        { height: heights[size], borderRadius: radii[size] },
        isSolid   && { backgroundColor: disabled ? Colors.border : color },
        isOutline && { backgroundColor: 'transparent', borderWidth: 1.5, borderColor: color },
        !fullWidth && { alignSelf: 'flex-start', paddingHorizontal: 24 },
        (disabled || loading) && styles.disabled,
        style,
      ]}
    >
      {loading
        ? <ActivityIndicator color={isSolid ? Colors.white : color} />
        : <Text style={[
            styles.label,
            { fontSize: fSizes[size] },
            isSolid   && { color: Colors.white },
            isOutline && { color },
            variant === 'ghost' && { color },
          ]}>
            {label}
          </Text>
      }
    </TouchableOpacity>
  );
};

const styles = StyleSheet.create({
  base:     { alignItems: 'center', justifyContent: 'center', width: '100%' },
  label:    { fontWeight: '700', letterSpacing: 0.2 },
  disabled: { opacity: 0.45 },
});

export default Button;
