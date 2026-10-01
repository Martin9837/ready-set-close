import React from 'react';
import { NavigationContainer, DefaultTheme } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { Colors } from '../theme/colors';
import { useAuth, awaitingApproval, isSuspended, isRejected } from '../context/AuthContext';

import SplashScreen              from '../screens/rsc/SplashScreen';
import WelcomeScreen             from '../screens/rsc/WelcomeScreen';
import BuyerWelcomeScreen        from '../screens/rsc/BuyerWelcomeScreen';
import ProfileSetupScreen        from '../screens/rsc/ProfileSetupScreen';
import BuyerTabs                 from './BuyerTabs';
import VendorDetailScreen        from '../screens/rsc/VendorDetailScreen';
import SMSConfirmScreen          from '../screens/rsc/SMSConfirmScreen';
import MovingSuppliesScreen     from '../screens/rsc/MovingSuppliesScreen';
import RealtorDashboardScreen    from '../screens/rsc/RealtorDashboardScreen';
import VendorDashboardScreen     from '../screens/rsc/VendorDashboardScreen';
import PricingScreen             from '../screens/rsc/PricingScreen';
import AccountScreen             from '../screens/rsc/AccountScreen';
import AdminTabs                 from './AdminTabs';
import AdminLeadsScreen          from '../screens/rsc/admin/AdminLeadsScreen';
import AdminRevenueScreen        from '../screens/rsc/admin/AdminRevenueScreen';
import AdminFraudScreen          from '../screens/rsc/admin/AdminFraudScreen';
import ActivityLogScreen         from '../screens/rsc/admin/ActivityLogScreen';

import SignInScreen          from '../screens/rsc/auth/SignInScreen';
import SignUpScreen          from '../screens/rsc/auth/SignUpScreen';
import InviteScreen          from '../screens/rsc/auth/InviteScreen';
import ForgotPasswordScreen  from '../screens/rsc/auth/ForgotPasswordScreen';
import ApprovalPendingScreen from '../screens/rsc/auth/ApprovalPendingScreen';
import AccountSuspendedScreen from '../screens/rsc/auth/AccountSuspendedScreen';
import ProfileRecoveryScreen  from '../screens/rsc/auth/ProfileRecoveryScreen';
import ApplicationDeclinedScreen from '../screens/rsc/auth/ApplicationDeclinedScreen';
import RoleRetiredScreen from '../screens/rsc/auth/RoleRetiredScreen';
import LegalGateScreen from '../screens/rsc/auth/LegalGateScreen';
import BillingResultScreen      from '../screens/rsc/BillingResultScreen';

export type RSCStackParams = {
  // Unauthenticated
  Splash:         undefined;
  Welcome:        undefined;
  SignIn:         { role?: string } | undefined;
  SignUp:         { role?: string } | undefined;
  Invite:         { code?: string } | undefined;
  ForgotPassword: undefined;

  // Gated
  ApprovalPending:    undefined;
  AccountSuspended:   undefined;
  ProfileRecovery:    undefined;
  ApplicationDeclined: undefined;
  RoleRetired:        undefined;
  LegalGate:          undefined;
  BillingResult:      { outcome?: string } | undefined;
  BuyerWelcome:       undefined;
  ProfileSetup:       undefined;
  BuyerTabs:          undefined;
  VendorDetail:       { serviceId: string };
  SMSConfirm:         { serviceId: string };
  MovingSupplies:     undefined;
  RealtorDashboard:   undefined;
  VendorDashboard:    undefined;
  Pricing:            undefined;
  Account:            undefined;

  // Admin console
  AdminTabs:     undefined;
  AdminLeads:    undefined;
  AdminRevenue:  undefined;
  AdminFraud:    undefined;
  AdminActivity: undefined;
};

const Stack = createNativeStackNavigator<RSCStackParams>();

/**
 * Deep links. `scheme` in app.json is `readysetclose`, so these resolve as
 * readysetclose://vendor/security on device and /vendor/security on web.
 *
 * `invite/:code` is the important one — it is how a realtor's invite link drops
 * a buyer straight into onboarding with the code already filled in.
 */
const linking = {
  prefixes: ['readysetclose://', 'https://readysetclose.app'],
  config: {
    screens: {
      Splash:         '',
      Welcome:        'welcome',
      SignIn:         'signin',
      SignUp:         'signup',
      Invite:         'invite/:code?',
      ForgotPassword: 'forgot-password',

      ApprovalPending:  'pending',
      AccountSuspended: 'suspended',
      ProfileRecovery:  'recover',
      ApplicationDeclined: 'declined',
      // Stripe's hosted checkout returns here. Without these routes the paid
      // flow ended on a 404 in the browser with no way back into the app.
      BillingResult: 'billing/:outcome',

      // Admin console. Nested so /admin/approvals addresses a tab directly.
      AdminTabs: {
        path: 'admin',
        screens: {
          AdminOverview:    'overview',
          AdminApprovals:   'approvals',
          AdminUsers:       'users',
          AdminTerritories: 'territories',
          AdminMore:        'more',
        },
      },
      AdminLeads:    'admin/leads',
      AdminRevenue:  'admin/revenue',
      AdminFraud:    'admin/fraud',
      AdminActivity: 'admin/activity',
      BuyerWelcome:    'buyer-welcome',
      ProfileSetup:    'profile-setup',
      BuyerTabs: {
        path: 'app',
        screens: {
          Home:    'home',
          Local:   'local',
          Updates: 'updates',
          Deals:   'deals',
          Profile: 'profile',
        },
      },
      VendorDetail:       'vendor/:serviceId',
      SMSConfirm:         'quote/:serviceId',
      MovingSupplies:     'moving-supplies',
      RealtorDashboard:   'realtor',
      VendorDashboard:    'vendor-dashboard',
      Pricing:            'pricing',
      Account:            'account',
    },
  },
};

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: Colors.background,
    card:       Colors.navy,
    primary:    Colors.gold,
    text:       Colors.text,
    border:     Colors.border,
  },
};

/**
 * Which stack a session lands in.
 *
 * Declaring only the reachable screens — rather than rendering them all and
 * redirecting — means there is no frame where a signed-out user can see a
 * dashboard, and no back-gesture out of the app into an authed screen.
 */
export default function RSCNavigator() {
  const { user, appUser, ready, creating, legalAccepted } = useAuth();

  if (!ready) {
    return (
      <View style={s.boot}>
        <StatusBar style="light" />
        <ActivityIndicator color={Colors.gold} size="large" />
      </View>
    );
  }

  /**
   * The auth session is the source of truth for "signed in", not the Firestore
   * profile.
   *
   * Keying this off `appUser` conflated three different situations — genuinely
   * signed out, signed in but offline, and signed in with a half-created account
   * — and showed all three the signed-out stack. In the latter two, tapping Sign
   * In succeeded and then did nothing at all, with no error, permanently.
   */
  const signedIn = user !== null;
  // `creating` excluded: mid-signup there is legitimately a session and no
  // profile yet, and that must not be mistaken for a broken account.
  const profileBroken = signedIn && appUser === null && !creating;
  const suspended = isSuspended(appUser);
  const declined  = isRejected(appUser);
  const pending   = awaitingApproval(appUser);
  const role      = appUser?.role;

  return (
    <NavigationContainer theme={navTheme} linking={linking}>
      {/* Every screen leads with a navy surface, so light content is always correct. */}
      <StatusBar style="light" />
      <Stack.Navigator screenOptions={{ headerShown: false, animation: 'slide_from_right' }}>
        {!signedIn && !legalAccepted ? (
          // The agreement gate, and the ONLY signed-out screen mounted while
          // acceptance is outstanding.
          //
          // It has to be mounted this way rather than redirected to from
          // Splash. The `linking` config above maps `invite/:code?`, `signup`,
          // `signin` and `welcome` as signed-out routes, and React Navigation
          // resolves a deep link straight to its target — so Splash would never
          // mount and its redirect would never run. The invite link is the
          // buyer funnel, so the largest group of new users would have walked
          // straight past the agreement with nothing looking wrong.
          //
          // Leaving every other route unmounted is what actually closes that:
          // there is no target for a link to resolve to. See LegalGateScreen
          // for the trade-off that creates.
          <Stack.Screen name="LegalGate" component={LegalGateScreen} options={{ animation: 'fade' }} />
        ) : !signedIn ? (
          <>
            <Stack.Screen name="Splash"         component={SplashScreen}  options={{ animation: 'fade' }} />
            <Stack.Screen name="Welcome"        component={WelcomeScreen} options={{ animation: 'fade' }} />
            <Stack.Screen name="SignIn"         component={SignInScreen} />
            <Stack.Screen name="SignUp"         component={SignUpScreen} />
            <Stack.Screen name="Invite"         component={InviteScreen} />
            <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
            {/* Public so a prospect can read pricing before creating an account. */}
            <Stack.Screen name="Pricing" component={PricingScreen} options={{ animation: 'slide_from_bottom' }} />
          </>
        ) : profileBroken ? (
          // Authenticated, but the profile is missing or unreachable. Always
          // escapable: retry, or sign out.
          <Stack.Screen name="ProfileRecovery" component={ProfileRecoveryScreen} options={{ animation: 'fade' }} />
        ) : suspended ? (
          <Stack.Screen name="AccountSuspended" component={AccountSuspendedScreen} options={{ animation: 'fade' }} />
        ) : declined ? (
          // Declined applicants used to be shown the pending screen forever,
          // told they were still under review, with the admin's reason hidden.
          <Stack.Screen name="ApplicationDeclined" component={ApplicationDeclinedScreen} options={{ animation: 'fade' }} />
        ) : pending ? (
          <Stack.Screen name="ApprovalPending" component={ApprovalPendingScreen} options={{ animation: 'fade' }} />
        ) : !legalAccepted ? (
          // An existing user who has not accepted the current LEGAL_VERSION.
          //
          // Placed after suspended/declined/pending so those states keep their
          // own screens — asking a suspended account to accept new terms would
          // be beside the point.
          //
          // `Account` is mounted alongside, and LegalGateScreen links to it.
          // Both halves are required: it is the only in-app route to account
          // deletion (Guideline 5.1.1(v)) and to cancelling a subscription, so
          // gating without it would lock a paying realtor out of an app that
          // keeps billing them. Mounting it without a link would be the same
          // trap one step further along — a route nothing can reach.
          <>
            <Stack.Screen name="LegalGate" component={LegalGateScreen} options={{ animation: 'fade' }} />
            <Stack.Screen name="Account"   component={AccountScreen} />
          </>
        ) : role === 'admin' ? (
          <>
            <Stack.Screen name="AdminTabs"     component={AdminTabs} options={{ animation: 'fade' }} />
            <Stack.Screen name="AdminLeads"    component={AdminLeadsScreen} />
            <Stack.Screen name="AdminRevenue"  component={AdminRevenueScreen} />
            <Stack.Screen name="AdminFraud"    component={AdminFraudScreen} />
            <Stack.Screen name="AdminActivity" component={ActivityLogScreen} />
            {/* Reached from More → Account & Data. Every role needs this route:
                Guideline 5.1.1(v) requires in-app account deletion. */}
            <Stack.Screen name="Account"       component={AccountScreen} />
            <Stack.Screen name="BillingResult" component={BillingResultScreen} options={{ animation: 'fade' }} />
          </>
        ) : role === 'buyer' ? (
          <>
            {/* A buyer who has not finished onboarding starts at the welcome video. */}
            {!appUser?.onboarded && (
              <>
                <Stack.Screen name="BuyerWelcome" component={BuyerWelcomeScreen} options={{ animation: 'fade' }} />
                <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
              </>
            )}
            <Stack.Screen name="BuyerTabs"    component={BuyerTabs} options={{ animation: 'fade' }} />
            <Stack.Screen name="VendorDetail" component={VendorDetailScreen} />
            <Stack.Screen name="SMSConfirm"   component={SMSConfirmScreen} />
            {/* Ungated for every buyer. Gating a link-out screen behind a paid
                plan is what would turn Guideline 3.1.1 from inapplicable into
                a review risk — see the screen for the full reasoning. */}
            <Stack.Screen name="MovingSupplies" component={MovingSuppliesScreen} />
            <Stack.Screen name="Pricing"      component={PricingScreen} options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="Account"      component={AccountScreen} />
          </>
        ) : role !== 'realtor' && role !== 'vendor' ? (
          // A role the platform no longer runs — `inspector` today.
          //
          // Without this arm such an account falls into the professional branch
          // below, where no dashboard is registered for it, so it lands on
          // Pricing: a screen whose back control is a no-op at the bottom of
          // the stack and whose only action navigates to `SignUp`, which is not
          // registered while signed in. Account is registered down there, but
          // nothing on Pricing can reach it — and a route with no way to it is
          // not the 5.1.1(v) escape hatch that comment intends.
          //
          // These accounts exist in Firestore even though the app can no longer
          // create one, so the state has to be handled rather than assumed away.
          <Stack.Screen name="RoleRetired" component={RoleRetiredScreen} options={{ animation: 'fade' }} />
        ) : (
          // The shared professional branch — realtors and vendors. Only the
          // dashboards are role-conditional, and the first one to render is the
          // landing route; everything below it is registered for both. Account
          // especially: Guideline 5.1.1(v) requires in-app account deletion
          // whatever the role.
          <>
            {role === 'realtor' && (
              <Stack.Screen name="RealtorDashboard" component={RealtorDashboardScreen} options={{ animation: 'fade' }} />
            )}
            {role === 'vendor' && (
              <Stack.Screen name="VendorDashboard" component={VendorDashboardScreen} options={{ animation: 'fade' }} />
            )}
            <Stack.Screen name="Pricing" component={PricingScreen} options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="Account" component={AccountScreen} />
            <Stack.Screen name="BillingResult" component={BillingResultScreen} options={{ animation: 'fade' }} />
          </>
        )}
      </Stack.Navigator>
    </NavigationContainer>
  );
}

const s = StyleSheet.create({
  boot: {
    flex: 1, alignItems: 'center', justifyContent: 'center',
    backgroundColor: Colors.navyDeep,
  },
});
