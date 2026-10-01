import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { useAuth } from '../context/AuthContext';

import ClientProfileScreen   from '../screens/client/ClientProfileScreen';
import PhoneEntryScreen      from '../screens/client/PhoneEntryScreen';
import OTPScreen             from '../screens/client/OTPScreen';
import VendorCategoriesScreen from '../screens/client/VendorCategoriesScreen';
import SuccessScreen          from '../screens/client/SuccessScreen';

const Stack = createNativeStackNavigator();

export default function ClientNavigator() {
  const { appUser } = useAuth();

  // If client already completed the flow, land on profile screen
  const initialRoute = appUser?.flowCompleted ? 'CProfile' : 'CPhone';

  return (
    <Stack.Navigator
      initialRouteName={initialRoute}
      screenOptions={{ headerShown: false }}
    >
      <Stack.Screen name="CProfile"     component={ClientProfileScreen} />
      <Stack.Screen name="CPhone"       component={PhoneEntryScreen} />
      <Stack.Screen name="COTP"         component={OTPScreen} />
      <Stack.Screen name="CCategories"  component={VendorCategoriesScreen} />
      <Stack.Screen name="CSuccess"     component={SuccessScreen} />
    </Stack.Navigator>
  );
}
