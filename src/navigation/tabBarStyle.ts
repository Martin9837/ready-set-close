import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Colors } from '../theme/colors';

/**
 * Shared bottom-tab-bar geometry for the buyer and admin tab bars.
 *
 * The height and bottom padding have to come from the live safe-area inset, not
 * from a per-platform constant. Both bars previously hard-coded
 * `height: Platform.OS === 'ios' ? 88 : 64` with
 * `paddingBottom: Platform.OS === 'ios' ? 28 : 8`, and because `tabBarStyle` is
 * applied *last* in `BottomTabBar`, those values overrode the library's own
 * `height: 49 + insets.bottom` / `paddingBottom: insets.bottom`.
 *
 * On Android that broke visibly: the app is edge-to-edge (`edgeToEdgeEnabled=
 * true`, mandatory from API 35), so the bar is laid out *under* the system
 * navigation bar. A device with 3-button navigation reports a ~48dp bottom
 * inset, which left 16dp of a 64dp bar actually visible — labels hidden, icons
 * clipped. iOS insets vary by device too (0 on a Touch ID phone, 34 on a
 * notched one), so a fixed 88/28 was only ever right for one class of device.
 */
export const TAB_BAR_CONTENT_HEIGHT = 56;

export function useTabBarStyle() {
  const insets = useSafeAreaInsets();
  return {
    backgroundColor: Colors.card,
    borderTopColor:  Colors.border,
    borderTopWidth:  1,
    height:          TAB_BAR_CONTENT_HEIGHT + insets.bottom,
    paddingTop:      6,
    // Where there is no inset at all (older Android, Touch ID iPhones) the
    // label still wants a little breathing room beneath it.
    paddingBottom:   Math.max(insets.bottom, 6),
  } as const;
}
