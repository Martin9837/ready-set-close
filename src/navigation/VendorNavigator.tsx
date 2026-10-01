import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator }   from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { Colors } from '../theme/colors';

import PaymentSetupScreen    from '../screens/vendor/PaymentSetupScreen';
import VendorOnboarding      from '../screens/vendor/VendorOnboarding';
import VendorDashboardScreen from '../screens/vendor/VendorDashboardScreen';
import LeadDetailScreen      from '../screens/vendor/LeadDetailScreen';
import UpdateStatusScreen    from '../screens/vendor/UpdateStatusScreen';
import VendorProfileScreen   from '../screens/vendor/VendorProfileScreen';
import EditProfileScreen     from '../screens/shared/EditProfileScreen';

const Stack = createNativeStackNavigator();
const Tab   = createBottomTabNavigator();

const Icon = (e: string, f: boolean) => <Text style={{ fontSize: 22, opacity: f ? 1 : 0.45 }}>{e}</Text>;

function VendorTabs() {
  return (
    <Tab.Navigator screenOptions={{
      headerShown: false,
      tabBarStyle:            { backgroundColor: Colors.card, borderTopColor: Colors.separator, height: 83, paddingBottom: 20 },
      tabBarActiveTintColor:   Colors.vendor,
      tabBarInactiveTintColor: Colors.sublabel,
      tabBarLabelStyle:        { fontSize: 10, fontWeight: '600' },
    }}>
      <Tab.Screen name="VDash"    component={VendorDashboardScreen} options={{ tabBarLabel: 'Home',    tabBarIcon: ({ focused }) => Icon('🏠', focused) }} />
      <Tab.Screen name="VProfile" component={VendorProfileScreen}   options={{ tabBarLabel: 'Profile', tabBarIcon: ({ focused }) => Icon('👤', focused) }} />
    </Tab.Navigator>
  );
}

export default function VendorNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="VTabs"         component={VendorTabs} />
      <Stack.Screen name="VLeadDetail"   component={LeadDetailScreen} />
      <Stack.Screen name="VUpdateStatus" component={UpdateStatusScreen} />
      <Stack.Screen name="VOnboarding"   component={VendorOnboarding} />
      <Stack.Screen name="EditProfile"   component={EditProfileScreen} />
      <Stack.Screen name="VPayment"      component={PaymentSetupScreen} />
    </Stack.Navigator>
  );
}
