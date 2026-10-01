import { Platform } from 'react-native';

export const Fonts = {
  regular:  Platform.OS === 'ios' ? 'System' : 'Roboto',
  medium:   Platform.OS === 'ios' ? 'System' : 'Roboto-Medium',
  bold:     Platform.OS === 'ios' ? 'System' : 'Roboto-Bold',
};

export const FontSize = {
  xs:    11,
  sm:    13,
  base:  15,
  md:    17,
  lg:    20,
  xl:    24,
  xxl:   28,
  xxxl:  34,
};

export const FontWeight = {
  regular:    '400' as const,
  medium:     '500' as const,
  semibold:   '600' as const,
  bold:       '700' as const,
  extrabold:  '800' as const,
};
