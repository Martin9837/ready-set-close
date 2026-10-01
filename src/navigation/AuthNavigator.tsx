import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';

import SplashScreen   from '../screens/auth/SplashScreen';
import RoleSelectScreen from '../screens/auth/RoleSelectScreen';
import SignInScreen   from '../screens/auth/SignInScreen';
import SignUpScreen   from '../screens/auth/SignUpScreen';
import ForgotScreen   from '../screens/auth/ForgotScreen';

export type AuthStackParams = {
  Splash:      undefined;
  RoleSelect:  undefined;
  SignIn:      { role: string };
  SignUp:      { role: string };
  Forgot:      undefined;
};

const Stack = createNativeStackNavigator<AuthStackParams>();

export default function AuthNavigator() {
  return (
    <Stack.Navigator screenOptions={{ headerShown: false }}>
      <Stack.Screen name="Splash"     component={SplashScreen} />
      <Stack.Screen name="RoleSelect" component={RoleSelectScreen} />
      <Stack.Screen name="SignIn"     component={SignInScreen} />
      <Stack.Screen name="SignUp"     component={SignUpScreen} />
      <Stack.Screen name="Forgot"     component={ForgotScreen} />
    </Stack.Navigator>
  );
}
