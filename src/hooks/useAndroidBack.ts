import { useEffect } from 'react';
import { BackHandler, Platform } from 'react-native';

/**
 * Give the Android hardware/gesture back button something local to dismiss.
 *
 * Without a handler, back is handled by the navigator: on a tab screen with an
 * open inline form it pops the whole screen (or leaves the app from the first
 * tab), discarding whatever the operator had typed. iOS has no equivalent
 * gesture at this level, so the hook is a no-op there.
 *
 * `active` gates registration so back keeps its normal navigator behaviour
 * whenever there is nothing local to close.
 */
export function useAndroidBack(active: boolean, onBack: () => void) {
  useEffect(() => {
    if (Platform.OS !== 'android' || !active) return;

    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onBack();
      // true = handled here; stop the event before the navigator sees it.
      return true;
    });
    return () => sub.remove();
  }, [active, onBack]);
}

export default useAndroidBack;
