import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients } from '../../theme/colors';
import { Gradient, SectionTitle } from '../../components/rsc';
import { RealtorHeader } from '../../components/rsc/Headers';
import ServiceCard from '../../components/rsc/ServiceCard';
import AsyncState from '../../components/rsc/AsyncState';
import { useServices, useRealtor } from '../../hooks/useRscData';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function HomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data: services, loading, error, reload } = useServices('premium');
  const { data: realtor } = useRealtor();

  const realtorName  = realtor?.name ?? 'your realtor';
  const realtorFirst = realtor?.name?.split(' ')[0] ?? 'your realtor';

  return (
    <View style={styles.root}>
      <RealtorHeader />

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        showsVerticalScrollIndicator={false}
      >
        {/* Gold banner */}
        <Gradient colors={Gradients.gold} style={styles.banner} direction="horizontal">
          <View style={styles.bannerInner}>
            <Text style={styles.bannerTitle}>
              Make Your New Home{'\n'}Move-In Ready 🏠
            </Text>
            <Text style={styles.bannerSub}>
              Exclusive deals from {realtorFirst}'s trusted vendors — just for you
            </Text>
          </View>
        </Gradient>

        <SectionTitle>Premium Services</SectionTitle>

        <AsyncState
          loading={loading}
          error={error}
          empty={services.length === 0}
          emptyIcon="🔧"
          emptyText="No premium services in your area yet. Check back soon."
          onRetry={reload}
        >
          <View style={styles.grid}>
            {services.map((svc) => (
              <ServiceCard
                key={svc.id}
                service={svc}
                onPress={() => navigation.navigate('VendorDetail', { serviceId: svc.id })}
                onGetQuote={() => navigation.navigate('SMSConfirm', { serviceId: svc.id })}
              />
            ))}
          </View>

          <View style={styles.footerNote}>
            <Text style={styles.footerText}>
              Every vendor is vetted by {realtorName} and honors your $50 closing-gift discount.
            </Text>
          </View>
        </AsyncState>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  banner:      { margin: 16, borderRadius: 14 },
  bannerInner: { padding: 18, width: '100%' },
  bannerTitle: { fontSize: 19, fontWeight: '800', color: Colors.navy, lineHeight: 26 },
  bannerSub:   { fontSize: 12.5, color: 'rgba(26,39,68,0.75)', marginTop: 8, lineHeight: 18 },

  grid: {
    flexDirection: 'row', flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },

  footerNote: { paddingHorizontal: 24, paddingTop: 8 },
  footerText: { fontSize: 11.5, color: Colors.textMuted, textAlign: 'center', lineHeight: 17 },
});
