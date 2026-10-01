import React from 'react';
import { View, Text, StyleSheet, ScrollView, TouchableOpacity } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Radius } from '../../theme/colors';
import { Card, Avatar, Badge } from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import AsyncState from '../../components/rsc/AsyncState';
import { useTips, useRealtor } from '../../hooks/useRscData';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function UpdatesScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const { data: tips, loading, error, reload } = useTips();
  const { data: realtor } = useRealtor();

  const subtitle = realtor
    ? `From ${realtor.name}${realtor.brokerage ? ` · ${realtor.brokerage.replace(' Realty', '')}` : ''}`
    : 'Seasonal and closing-day reminders';

  return (
    <View style={styles.root}>
      <ScreenHeader title="Updates & Tips 🔔" subtitle={subtitle} />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 16 }]}
        showsVerticalScrollIndicator={false}
      >
        <AsyncState
          loading={loading}
          error={error}
          empty={tips.length === 0}
          emptyIcon="🔔"
          emptyText="No updates yet. Your realtor's seasonal tips will show up here."
          onRetry={reload}
        >
          {tips.map((tip) => (
            <Card key={tip.id}>
              <View style={styles.header}>
                <Avatar initials={tip.initials} size={36} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.author}>{tip.author}</Text>
                  <Text style={styles.meta}>{tip.title} · {tip.date}</Text>
                </View>
                <Badge
                  label={tip.category}
                  color={tip.category === 'SEASONAL' ? '#7c2d12' : Colors.navy}
                  bg={tip.category === 'SEASONAL' ? Colors.warningLight : Colors.infoLight}
                />
              </View>

              <Text style={styles.body}>{tip.body}</Text>

              <TouchableOpacity
                style={styles.link}
                activeOpacity={0.6}
                onPress={() => navigation.navigate('Home')}
              >
                <Text style={styles.linkText}>Connect with Vendor  →</Text>
              </TouchableOpacity>
            </Card>
          ))}
        </AsyncState>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: 16 },

  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  author: { fontSize: 13.5, fontWeight: '800', color: Colors.navy },
  meta:   { fontSize: 11, color: Colors.textMuted, marginTop: 2 },

  body: { fontSize: 13, color: Colors.text, lineHeight: 20 },

  link:     { marginTop: 12, alignSelf: 'flex-start' },
  linkText: { fontSize: 12.5, fontWeight: '800', color: Colors.gold },
});
