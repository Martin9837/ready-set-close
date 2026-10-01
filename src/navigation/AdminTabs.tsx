import React from 'react';
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Colors } from '../theme/colors';
import { useTabBarStyle } from './tabBarStyle';

import AdminOverviewScreen      from '../screens/rsc/admin/AdminOverviewScreen';
import ApprovalQueueScreen      from '../screens/rsc/admin/ApprovalQueueScreen';
import AdminUsersScreen         from '../screens/rsc/admin/AdminUsersScreen';
import TerritoryRegistryScreen  from '../screens/rsc/admin/TerritoryRegistryScreen';
import AdminMoreScreen          from '../screens/rsc/admin/AdminMoreScreen';

const Tab = createBottomTabNavigator();

/**
 * Five tabs is the practical ceiling before labels start truncating, and the
 * console has eight screens. The four an operator touches daily get their own
 * tab; leads, revenue, fraud and the activity log sit behind "More", which also
 * surfaces the sign-out.
 */
const ICONS: Record<string, string> = {
  AdminOverview:   '🛡️',
  AdminApprovals:  '⏳',
  AdminUsers:      '👥',
  AdminTerritories: '🗺️',
  AdminMore:       '⋯',
};

const LABELS: Record<string, string> = {
  AdminOverview:    'Overview',
  AdminApprovals:   'Approvals',
  AdminUsers:       'Users',
  AdminTerritories: 'Territory',
  AdminMore:        'More',
};

export default function AdminTabs() {
  // Shared with the buyer tabs so both bars clear the Android system navigation
  // bar and the iOS home indicator by the same rule.
  const tabBarStyle = useTabBarStyle();

  return (
    <Tab.Navigator
      screenOptions={({ route }) => ({
        headerShown: false,
        tabBarActiveTintColor:   Colors.gold,
        tabBarInactiveTintColor: Colors.textMuted,
        tabBarStyle,
        tabBarLabel: ({ color }) => (
          <Text
            allowFontScaling={false}
            numberOfLines={1}
            style={{ fontSize: 10, fontWeight: '700', color }}
          >
            {LABELS[route.name] ?? route.name}
          </Text>
        ),
        tabBarIcon: ({ focused }) => (
          <Text allowFontScaling={false} style={{ fontSize: 22, opacity: focused ? 1 : 0.55 }}>
            {ICONS[route.name] ?? '•'}
          </Text>
        ),
      })}
    >
      <Tab.Screen name="AdminOverview"    component={AdminOverviewScreen} />
      <Tab.Screen name="AdminApprovals"   component={ApprovalQueueScreen} />
      <Tab.Screen name="AdminUsers"       component={AdminUsersScreen} />
      <Tab.Screen name="AdminTerritories" component={TerritoryRegistryScreen} />
      <Tab.Screen name="AdminMore"        component={AdminMoreScreen} />
    </Tab.Navigator>
  );
}
