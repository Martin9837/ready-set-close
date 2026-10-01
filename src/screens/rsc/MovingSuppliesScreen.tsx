import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Radius, Spacing } from '../../theme/colors';
import { Card } from '../../components/rsc';
import { ScreenHeader } from '../../components/rsc/Headers';
import {
  SUPPLY_GROUPS, amazonSearchUrl, isAffiliateActive,
} from '../../data/movingSupplies';

type Props = { navigation: NativeStackNavigationProp<any> };

/**
 * A shortcut to the supplies people forget until the week they move.
 *
 * Every row opens Amazon in the browser. There is no in-app purchase here and
 * there must never be one: these are physical goods bought from a third party,
 * which App Store Guideline 3.1.1 permits precisely because the transaction
 * happens outside the app and Apple takes no part in it.
 *
 * The screen is available to every signed-in buyer, deliberately ungated. If it
 * were ever put behind a paid plan it would stop being a link-out and start
 * being "unlocking features within the app", which is the first sentence of
 * 3.1.1 and the one thing that would make this feature a review risk instead of
 * a safe one.
 */
export default function MovingSuppliesScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();

  const open = (query: string) => {
    Linking.openURL(amazonSearchUrl(query)).catch(() => {
      // No browser, or the URL was rejected. Silent: a failed link-out is a
      // dead end, not an error state worth a banner on a convenience screen.
    });
  };

  return (
    <View style={styles.root}>
      <ScreenHeader
        title="Moving Supplies 📦"
        subtitle="The things people forget until the week they move"
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.intro}>
          Tap anything to see it on Amazon. Prices and availability are theirs,
          not ours.
        </Text>

        {SUPPLY_GROUPS.map((group) => (
          <View key={group.id} style={styles.group}>
            <Text style={styles.groupTitle}>{group.title}</Text>
            <Card style={styles.card}>
              {group.items.map((item, i) => (
                <TouchableOpacity
                  key={item.id}
                  style={[styles.row, i > 0 && styles.rowDivided]}
                  onPress={() => open(item.query)}
                  activeOpacity={0.6}
                  accessibilityRole="link"
                  accessibilityLabel={`${item.name}. ${item.note}. Opens Amazon.`}
                >
                  <Text style={styles.rowIcon}>{item.icon}</Text>
                  <View style={styles.rowBody}>
                    <Text style={styles.rowName}>{item.name}</Text>
                    <Text style={styles.rowNote}>{item.note}</Text>
                  </View>
                  <Text style={styles.rowChevron}>›</Text>
                </TouchableOpacity>
              ))}
            </Card>
          </View>
        ))}

        {/*
          Required by the Amazon Associates Operating Agreement whenever
          affiliate links are used, and rendered off the same constant that
          turns the tag on — so the disclosure cannot be left behind when
          someone enables it. Absent today because the links carry no tag.
        */}
        {isAffiliateActive && (
          <Text style={styles.disclosure}>
            As an Amazon Associate, Ready Set Close earns from qualifying
            purchases. It costs you nothing extra.
          </Text>
        )}

        <Text style={styles.footer}>
          Ready Set Close isn't affiliated with Amazon and doesn't handle these
          orders. We just know what you're about to need.
        </Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root:    { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.lg },

  intro: {
    fontSize: 13, color: Colors.textMuted, lineHeight: 19,
    marginBottom: Spacing.lg,
  },

  group:      { marginBottom: Spacing.xl },
  groupTitle: {
    fontSize: 11, fontWeight: '800', color: Colors.textMuted,
    letterSpacing: 0.8, textTransform: 'uppercase', marginBottom: 8,
  },
  card: { padding: 0, overflow: 'hidden' },

  row: {
    flexDirection: 'row', alignItems: 'center',
    paddingVertical: 14, paddingHorizontal: 16,
  },
  rowDivided:  { borderTopWidth: 1, borderTopColor: Colors.border },
  rowIcon:     { fontSize: 22, marginRight: 14 },
  rowBody:     { flex: 1 },
  rowName:     { fontSize: 15, fontWeight: '700', color: Colors.navy },
  rowNote:     { fontSize: 12.5, color: Colors.textMuted, marginTop: 3, lineHeight: 17 },
  rowChevron:  { fontSize: 22, color: Colors.textMuted, marginLeft: 8 },

  disclosure: {
    fontSize: 11.5, color: Colors.textMuted, lineHeight: 17,
    marginBottom: Spacing.md, fontStyle: 'italic',
  },
  footer: {
    fontSize: 11.5, color: Colors.textMuted, lineHeight: 17,
    textAlign: 'center', marginTop: Spacing.sm,
  },
});
