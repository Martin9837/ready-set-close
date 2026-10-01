import React from 'react';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from './src/context/AuthContext';
import RSCNavigator from './src/navigation/RSCNavigator';

/**
 * Ready Set Close — app entry point.
 *
 * `AuthProvider` decides what the navigator renders. With `DEMO_MODE` on (see
 * `src/config/env.ts`) it hands down a fixed buyer and every screen reads the
 * fixtures in `src/data/rscData.ts`, which is what makes the app presentable
 * without a backend. With it off, the same screens run on Firebase Auth and
 * Firestore through `src/data/repos/`.
 *
 * StripeProvider belongs here too once subscriptions are wired up.
 */
export default function App() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <SafeAreaProvider>
        <AuthProvider>
          <RSCNavigator />
        </AuthProvider>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
