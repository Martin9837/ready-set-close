import React from 'react';
import { View, Text, StyleSheet, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients, Radius } from '../../theme/colors';
import { Gradient, SectionTitle } from '../../components/rsc';
import { RealtorHeader } from '../../components/rsc/Headers';
import ServiceCard from '../../components/rsc/ServiceCard';
import AsyncState from '../../components/rsc/AsyncState';
import { useServices, useRealtor } from '../../hooks/useRscData';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function LocalServicesScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data: services, loading, error, reload } = useServices('local');
  const { data: realtor } = useRealtor();

  const realtorFirst = realtor?.name?.split(' ')[0] ?? 'your realtor';

  return (
    <View style={styles.root}>
      <RealtorHeader />

      <ScrollView
        contentContainerStyle={{ paddingBottom: insets.bottom + 16 }}
        showsVerticalScrollIndicator={false}
      >
        <Gradient colors={Gradients.navy} style={styles.banner} direction="horizontal">
          <View style={styles.bannerInner}>
            <Text style={styles.bannerTitle}>Local Home Services 📍</Text>
            <Text style={styles.bannerSub}>
              Everyday needs, handled by {realtorFirst}'s trusted network
            </Text>
          </View>
        </Gradient>

        <SectionTitle>Neighborhood Services</SectionTitle>

        <AsyncState
          loading={loading}
          error={error}
          empty={services.length === 0}
          emptyIcon="📍"
          emptyText="No local services listed for your area yet."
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

          <View style={styles.tipBox}>
            <Text style={styles.tipEmoji}>💡</Text>
            <Text style={styles.tipText}>
              Book your move-in deep clean for the day before closing — an empty house
              is far easier to clean than a full one.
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
  bannerTitle: { fontSize: 19, fontWeight: '800', color: Colors.white },
  bannerSub:   { fontSize: 12.5, color: 'rgba(255,255,255,0.72)', marginTop: 6, lineHeight: 18 },

  grid: {
    flexDirection: 'row', flexWrap: 'wrap',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },

  tipBox: {
    flexDirection: 'row', gap: 12, alignItems: 'flex-start',
    marginHorizontal: 16, marginTop: 4,
    backgroundColor: Colors.warningLight,
    borderRadius: Radius.md, padding: 14,
  },
  tipEmoji: { fontSize: 18 },
  tipText:  { flex: 1, fontSize: 12.5, color: '#7c2d12', lineHeight: 18 },
});
