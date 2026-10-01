import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { Colors } from '../theme/colors';

import OnboardingNavigator  from './InspectorOnboarding';
import DashboardScreen      from '../screens/inspector/DashboardScreen';
import ClientEntryScreen    from '../screens/inspector/ClientEntryScreen';
import PropertyVerifyScreen from '../screens/inspector/PropertyVerifyScreen';
import AwaitingClientScreen from '../screens/inspector/AwaitingClientScreen';
import LeadDetailScreen     from '../screens/inspector/LeadDetailScreen';
import ProfileScreen        from '../screens/inspector/ProfileScreen';
import EarningsScreen       from '../screens/inspector/EarningsScreen';
import EditProfileScreen    from '../screens/shared/EditProfileScreen';

export type InspectorStackParams = {
  Tabs:             undefined;
  ClientEntry:      undefined;
  PropertyVerify:   { address: string; zip: string; clientName: string; clientPhone: string };
  AwaitingClient:   { leadId: string };
  LeadDetail:       { leadId: string };
  Onboarding:       undefined;
  EditProfile:      undefined;
};

const Stack = createNativeStackNavigator<InspectorStackParams>();
const Tab   = createBottomTabNavigator();

const TabIcon = (emoji: string, focused: boolean) => (
  <Text style={{ fontSize: 22, opacity: focused ? 1 : 0.45 }}>{emoji}</Text>
);

function InspectorTabs() {
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarStyle:  { backgroundColor: Colors.card, borderTopColor: Colors.separator, height: 83, paddingBottom: 20 },
        tabBarActiveTintColor:   Colors.inspector,
        tabBarInactiveTintColor: Colors.sublabel,
        tabBarLabelStyle: { fontSize: 10, fontWeight: '600' },
      }}
    >
      <Tab.Screen name="Dashboard" component={DashboardScreen}
        options={{ tabBarLabel: 'Home',     tabBarIcon: ({ focused }) => TabIcon('🏠', focused) }} />
      <Tab.Screen name="Earnings"  component={EarningsScreen}
        options={{ tabBarLabel: 'Earnings', tabBarIcon: ({ focused }) => TabIcon('💰', focused) }} />
      <Tab.Screen name="Profile"   component={ProfileScreen}
        options={{ tabBarLabel: 'Profile',  tabBarIcon: ({ focused }) => TabIcon('👤', focused) }} />
    </Tab.Navigator>
  );
}

export default function InspectorNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Tabs"           component={InspectorTabs} />
      <Stack.Screen name="ClientEntry"    component={ClientEntryScreen} />
      <Stack.Screen name="PropertyVerify" component={PropertyVerifyScreen} />
      <Stack.Screen name="AwaitingClient" component={AwaitingClientScreen} />
      <Stack.Screen name="LeadDetail"     component={LeadDetailScreen} />
      <Stack.Screen name="EditProfile"    component={EditProfileScreen} />
      <Stack.Screen name="Onboarding"     component={OnboardingNavigator} />
    </Stack.Navigator>
  );
}
