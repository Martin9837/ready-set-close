import React from 'react';
import {
  KeyboardAvoidingView, Platform, StyleProp, ViewStyle,
} from 'react-native';

/**
 * Keyboard avoidance, with the one platform detail that is easy to get wrong.
 *
 * `behavior` is not optional on Android. The usual `Platform.OS === 'ios' ?
 * 'padding' : undefined` idiom assumes the Android window resizes itself when
 * the soft keyboard opens — which is what `android:windowSoftInputMode=
 * "adjustResize"` used to buy. Under edge-to-edge (mandatory from API 35, and
 * `edgeToEdgeEnabled=true` here for every version) the window is no longer
 * resized: the app draws behind the system bars and the IME, and is expected to
 * consume the insets itself. With `behavior` unset, `KeyboardAvoidingView`
 * renders a plain `View` and the keyboard simply covers the lower fields.
 *
 * 'height' rather than 'padding' on Android because 'padding' pads the
 * container's *inside*, which a `flex: 1` child then ignores.
 */
const BEHAVIOR = Platform.OS === 'ios' ? ('padding' as const) : ('height' as const);

type Props = {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  /** Extra offset when a header sits above the avoiding view (iOS only). */
  keyboardVerticalOffset?: number;
};

export default function KeyboardAware({
  children,
  style,
  keyboardVerticalOffset,
}: Props) {
  return (
    <KeyboardAvoidingView
      style={[{ flex: 1 }, style]}
      behavior={BEHAVIOR}
      keyboardVerticalOffset={keyboardVerticalOffset}
    >
      {children}
    </KeyboardAvoidingView>
  );
}
