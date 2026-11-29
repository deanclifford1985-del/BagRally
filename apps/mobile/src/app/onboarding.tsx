import { router } from 'expo-router';
import { View } from 'react-native';
import { Button, Card, Screen, T } from '@/components/ui';
import { useApp } from '@/lib/store';
import { colors, space } from '@/theme/tokens';

const POINTS = [
  ['Score any game', 'Guest scoring works on this device with no account. Quick Score for totals, Detailed for every bag.'],
  ['Ranked when both sides agree', 'Ranked results publish only after a signed-in player from each side approves the same rounds.'],
  ['Stats that show their work', 'PPR, ratings and the observational Defense rating always show sample sizes and thresholds.'],
  ['You control visibility', 'Public profile and rankings are opt-in. No exact location is ever required.'],
];

export default function Onboarding() {
  const { updateSettings } = useApp();
  const done = () => {
    updateSettings({ onboarded: true });
    router.replace('/');
  };
  return (
    <Screen>
      <View style={{ gap: space.sm, paddingTop: space.xl }}>
        <T v="title">BagRally</T>
        <T color={colors.muted}>Cornhole scoring and stats</T>
      </View>
      {POINTS.map(([h, b]) => (
        <Card key={h}>
          <T v="heading">{h}</T>
          <T color={colors.inkSoft}>{b}</T>
        </Card>
      ))}
      <Button label="Start scoring" size="lg" onPress={done} />
      <Button label="Privacy" kind="ghost" onPress={() => router.push('/privacy')} />
    </Screen>
  );
}
