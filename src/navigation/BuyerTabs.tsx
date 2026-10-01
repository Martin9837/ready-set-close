import React from 'react';
import { Text } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Colors } from '../theme/colors';
import { useTabBarStyle } from './tabBarStyle';

import HomeScreen          from '../screens/rsc/HomeScreen';
import LocalServicesScreen from '../screens/rsc/LocalServicesScreen';
import UpdatesScreen       from '../screens/rsc/UpdatesScreen';
import DealsScreen         from '../screens/rsc/DealsScreen';
import BuyerProfileScreen  from '../screens/rsc/BuyerProfileScreen';

const Tab = createBottomTabNavigator();

const ICONS: Record<string, string> = {
  Home:    '🏠',
  Local:   '📍',
  Updates: '🔔',
  Deals:   '🏷️',
  Profile: '👤',
};

export default function BuyerTabs() {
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
            {route.name}
          </Text>
        ),
        // Emoji icons and 10pt labels are already at the small end of legible;
        // letting the OS text scale multiply them pushes both out of a 56dp bar.
        // Screen content still scales — this is only the chrome.
        tabBarIcon: ({ focused }) => (
          <Text allowFontScaling={false} style={{ fontSize: 22, opacity: focused ? 1 : 0.55 }}>
            {ICONS[route.name] ?? '•'}
          </Text>
        ),
      })}
    >
      <Tab.Screen name="Home"    component={HomeScreen} />
      <Tab.Screen name="Local"   component={LocalServicesScreen} />
      <Tab.Screen name="Updates" component={UpdatesScreen} />
      <Tab.Screen name="Deals"   component={DealsScreen} />
      <Tab.Screen name="Profile" component={BuyerProfileScreen} />
    </Tab.Navigator>
  );
}
