import React from 'react';
import {
  View, Text, StyleSheet, ScrollView, TouchableOpacity, Linking, Alert,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Colors, Gradients, Radius, Shadow } from '../../theme/colors';
import { Gradient, GoldButton, Card, Avatar } from '../../components/rsc';
import { HOW_IT_WORKS } from '../../data/rscData';
import { useBuyerProfile, useRealtor } from '../../hooks/useRscData';

type Props = { navigation: NativeStackNavigationProp<any> };

export default function BuyerWelcomeScreen({ navigation }: Props) {
  const insets = useSafeAreaInsets();
  const buyer = useBuyerProfile();
  const { data: realtor } = useRealtor();

  // The realtor who referred this buyer fronts the welcome.
  const referrerName = realtor?.name ?? 'your realtor';
  const videoUrl     = realtor?.welcomeVideoUrl;

  const playVideo = () => {
    if (!videoUrl) return;
    Linking.openURL(videoUrl).catch(() => {
      Alert.alert('Could not play video', 'The link may have expired.');
    });
  };

  return (
    <View style={styles.root}>
      {/* Celebration header */}
      <Gradient
        colors={Gradients.navy}
        style={[styles.hero, { paddingTop: insets.top + 20 }]}
        direction="vertical"
      >
        <View style={styles.heroInner}>
          <Text style={styles.heroEmoji}>🎉</Text>
          <Text style={styles.heroTitle}>Congratulations, {buyer.firstName || 'there'}!</Text>
          <Text style={styles.heroSub}>Your new home journey starts now</Text>
        </View>
      </Gradient>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + 24 }]}
        showsVerticalScrollIndicator={false}
      >
        {/*
          Shown only when the buyer's professional actually recorded a welcome
          clip. Most have not, and a play button that does nothing is worse than
          no card at all.
        */}
        {!!videoUrl && (
          <Card>
            <Text style={styles.cardTitle}>📹 Welcome from {referrerName}</Text>
            <TouchableOpacity
              style={styles.videoBox}
              activeOpacity={0.85}
              onPress={playVideo}
            >
              <Gradient colors={Gradients.navy} style={styles.videoFill} direction="diagonal">
                <View style={styles.playCircle}>
                  <Text style={styles.playGlyph}>▶</Text>
                </View>
                <Text style={styles.videoCaption}>
                  A quick intro from {referrerName}
                </Text>
              </Gradient>
            </TouchableOpacity>
          </Card>
        )}

        {/* How it works */}
        <Card>
          <Text style={styles.cardTitle}>How RSC Works</Text>
          <Text style={styles.cardBody}>
            The gap between your inspection and your closing date is the perfect time to get
            your new home move-in ready — before you even get the keys.
          </Text>

          <View style={styles.steps}>
            {HOW_IT_WORKS.map((s) => (
              <View key={s.step} style={styles.stepRow}>
                <Gradient colors={Gradients.gold} style={styles.stepNum} direction="diagonal">
                  <Text style={styles.stepNumText}>{s.step}</Text>
                </Gradient>
                <Text style={styles.stepText}>{s.text}</Text>
              </View>
            ))}
          </View>
        </Card>

        {/* Realtor gift note */}
        <Card style={styles.giftCard}>
          <View style={styles.giftRow}>
            <Avatar initials={realtor?.initials ?? '??'} size={44} />
            <View style={{ flex: 1 }}>
              <Text style={styles.giftName}>{referrerName}</Text>
              <Text style={styles.giftBrokerage}>{realtor?.brokerage ?? ''}</Text>
            </View>
            <Text style={styles.giftEmoji}>🎁</Text>
          </View>
          <Text style={styles.giftNote}>
            "This is my closing gift to you — every vendor here gives RSC buyers $50 off.
            Consider it a head start on your new home."
          </Text>
        </Card>

        <GoldButton
          label="Set Up My Profile  →"
          onPress={() => navigation.navigate('ProfileSetup')}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: Colors.background },

  hero:       { paddingBottom: 28, paddingHorizontal: 24 },
  heroInner:  { alignItems: 'center', width: '100%' },
  heroEmoji:  { fontSize: 44, marginBottom: 10 },
  heroTitle:  { fontSize: 22, fontWeight: '800', color: Colors.white, textAlign: 'center' },
  heroSub:    { fontSize: 13, color: 'rgba(255,255,255,0.7)', marginTop: 6, textAlign: 'center' },

  content: { padding: 16 },

  cardTitle: { fontSize: 15, fontWeight: '800', color: Colors.navy, marginBottom: 12 },
  cardBody:  { fontSize: 13, color: Colors.textMuted, lineHeight: 20 },

  videoBox:  { height: 150, borderRadius: Radius.md, overflow: 'hidden' },
  videoFill: { width: '100%', height: '100%', alignItems: 'center', justifyContent: 'center', gap: 10 },
  playCircle: {
    width: 52, height: 52, borderRadius: 26,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 2, borderColor: 'rgba(255,255,255,0.5)',
    alignItems: 'center', justifyContent: 'center',
  },
  playGlyph:     { color: Colors.white, fontSize: 18, marginLeft: 3 },
  videoCaption:  { color: 'rgba(255,255,255,0.85)', fontSize: 12, fontWeight: '600' },

  steps:   { marginTop: 16, gap: 12 },
  stepRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12 },
  stepNum: { width: 26, height: 26, borderRadius: 13 },
  stepNumText: { color: Colors.navy, fontSize: 12, fontWeight: '800' },
  stepText: { flex: 1, fontSize: 13, color: Colors.text, lineHeight: 19, paddingTop: 3 },

  giftCard:     { borderLeftWidth: 4, borderLeftColor: Colors.gold },
  giftRow:      { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 12 },
  giftName:     { fontSize: 14, fontWeight: '800', color: Colors.navy },
  giftBrokerage:{ fontSize: 11.5, color: Colors.textMuted, marginTop: 1 },
  giftEmoji:    { fontSize: 26 },
  giftNote:     { fontSize: 13, color: Colors.text, lineHeight: 20, fontStyle: 'italic' },
});
