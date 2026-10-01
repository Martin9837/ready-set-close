import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { ActivityIndicator, View } from 'react-native';
import { useAuth } from '../context/AuthContext';
import { Colors } from '../theme/colors';

import AuthNavigator         from './AuthNavigator';
import InspectorNavigator    from './InspectorNavigator';
import ClientNavigator       from './ClientNavigator';
import VendorNavigator       from './VendorNavigator';
import AdminNavigator        from './AdminNavigator';
import ApprovalPendingScreen from '../screens/auth/ApprovalPendingScreen';

const Root = createNativeStackNavigator();

export default function RootNavigator() {
  const { user, appUser, loading } = useAuth();

  if (loading) {
    return (
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: Colors.inspector }}>
        <ActivityIndicator color="#fff" size="large" />
      </View>
    );
  }

  const isAuthenticated = user !== null && appUser !== null;

  return (
    <NavigationContainer>
      <Root.Navigator screenOptions={{ headerShown: false }}>
        {!isAuthenticated ? (
          <Root.Screen name="Auth" component={AuthNavigator} />
        ) : !appUser.approved && (appUser.role === 'inspector' || appUser.role === 'vendor') ? (
          <Root.Screen name="ApprovalPending" component={ApprovalPendingScreen} />
        ) : appUser.role === 'inspector' ? (
          <Root.Screen name="Inspector" component={InspectorNavigator} />
        ) : appUser.role === 'client' ? (
          <Root.Screen name="Client" component={ClientNavigator} />
        ) : appUser.role === 'vendor' ? (
          <Root.Screen name="Vendor" component={VendorNavigator} />
        ) : (
          <Root.Screen name="Admin" component={AdminNavigator} />
        )}
      </Root.Navigator>
    </NavigationContainer>
  );
}
