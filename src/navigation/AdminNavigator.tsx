import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator }   from '@react-navigation/bottom-tabs';
import { Text } from 'react-native';
import { Colors } from '../theme/colors';

import AdminDashboardScreen  from '../screens/admin/AdminDashboardScreen';
import UserManagementScreen  from '../screens/admin/UserManagementScreen';
import LeadTrackerScreen     from '../screens/admin/LeadTrackerScreen';
import PaymentReportsScreen  from '../screens/admin/PaymentReportsScreen';
import FraudMonitorScreen    from '../screens/admin/FraudMonitorScreen';
import LeadDetailScreen      from '../screens/inspector/LeadDetailScreen';

type AdminStackParams = {
  ATabs: undefined;
  ALeadDetail: { leadId: string };
};

const Stack = createNativeStackNavigator<AdminStackParams>();
const Tab   = createBottomTabNavigator();

const Icon = (e: string, f: boolean) => <Text style={{ fontSize: 22, opacity: f ? 1 : 0.45 }}>{e}</Text>;

function AdminTabs() {
  return (
    <Tab.Navigator screenOptions={{
      headerShown: false,
      tabBarStyle:            { backgroundColor: Colors.card, borderTopColor: Colors.separator, height: 83, paddingBottom: 20 },
      tabBarActiveTintColor:   Colors.admin,
      tabBarInactiveTintColor: Colors.sublabel,
      tabBarLabelStyle:        { fontSize: 10, fontWeight: '600' },
    }}>
      <Tab.Screen name="ADash"    component={AdminDashboardScreen} options={{ tabBarLabel: 'Home',     tabBarIcon: ({ focused }) => Icon('🏠', focused) }} />
      <Tab.Screen name="AUsers"   component={UserManagementScreen} options={{ tabBarLabel: 'Users',    tabBarIcon: ({ focused }) => Icon('👥', focused) }} />
      <Tab.Screen name="ALeads"   component={LeadTrackerScreen}    options={{ tabBarLabel: 'Leads',    tabBarIcon: ({ focused }) => Icon('📋', focused) }} />
      <Tab.Screen name="APayment" component={PaymentReportsScreen} options={{ tabBarLabel: 'Revenue',  tabBarIcon: ({ focused }) => Icon('💳', focused) }} />
      <Tab.Screen name="AFraud"   component={FraudMonitorScreen}   options={{ tabBarLabel: 'Fraud',    tabBarIcon: ({ focused }) => Icon('🚨', focused) }} />
    </Tab.Navigator>
  );
}

export default function AdminNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="ATabs" component={AdminTabs} />
      <Stack.Screen name="ALeadDetail" component={LeadDetailScreen} />
    </Stack.Navigator>
  );
}
