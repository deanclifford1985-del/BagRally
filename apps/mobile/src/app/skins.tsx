import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { SkinPreview } from '@/components/SkinPreview';
import { Button, Card, Row, Screen, T } from '@/components/ui';
import { usePurchases } from '@/lib/purchases';
import { useApp } from '@/lib/store';
import { SKINS, type SkinId } from '@/theme/skins';
import { colors, radius, space } from '@/theme/tokens';

/** Preview, purchase and equip skins. Pro Tour is included; the rest are $0.99 each. */
export default function Skins() {
  const { settings, updateSettings } = useApp();
  const { priceFor, buy, restore, pending, error, connected } = usePurchases();
  const [preview, setPreview] = useState<SkinId>(settings.skin);
  const skin = SKINS.find((s) => s.id === preview)!;
  const owned = settings.ownedSkins.includes(preview);
  const equipped = settings.skin === preview;
  const ordered = [...SKINS].sort((a, b) => (a.id === 'pro-tour' ? -1 : b.id === 'pro-tour' ? 1 : a.number - b.number));

  return (
    <Screen>
      <Card style={{ alignItems: 'center' }}>
        <SkinPreview skin={skin} />
        <T v="title">{skin.name}</T>
        <T color={colors.inkSoft} style={{ textAlign: 'center' }}>
          {skin.tagline}
        </T>
        {equipped ? (
          <Button label="Equipped" kind="outline" disabled onPress={() => undefined} style={{ alignSelf: 'stretch' }} />
        ) : owned ? (
          <Button label={`Equip ${skin.name}`} size="lg" onPress={() => updateSettings({ skin: preview })} style={{ alignSelf: 'stretch' }} />
        ) : (
          <Button
            label={pending === preview ? 'Purchasing…' : `Buy for ${priceFor(preview)}`}
            size="lg"
            disabled={!!pending || !connected}
            onPress={() => buy(preview)}
            style={{ alignSelf: 'stretch' }}
          />
        )}
        {!owned && !connected && <T v="caption" color={colors.muted}>The App Store isn't available right now. Try again when you're online.</T>}
        {error && <T color={colors.danger}>{error}</T>}
        <T v="caption" color={colors.muted} style={{ textAlign: 'center' }}>
          Cosmetic only — skins never change scoring, stats or rankings. Preview shows sample scores.
        </T>
      </Card>

      <T v="heading">All skins</T>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: space.md, paddingVertical: space.xs }}>
        {ordered.map((s) => {
          const isOwned = settings.ownedSkins.includes(s.id);
          const on = s.id === preview;
          return (
            <Pressable
              key={s.id}
              accessibilityRole="button"
              accessibilityLabel={`${s.name}, ${settings.skin === s.id ? 'equipped' : isOwned ? 'owned' : priceFor(s.id)}`}
              accessibilityState={{ selected: on }}
              onPress={() => setPreview(s.id)}
              style={{ alignItems: 'center', gap: space.xs, padding: space.sm, borderRadius: radius.lg, borderWidth: 3, borderColor: on ? colors.accent : 'transparent' }}
            >
              <SkinPreview skin={s} compact />
              <T v="label">{s.name}</T>
              <T v="caption" color={colors.muted}>
                {settings.skin === s.id ? 'Equipped' : isOwned ? 'Owned' : priceFor(s.id)}
              </T>
            </Pressable>
          );
        })}
      </ScrollView>

      <Row>
        <View style={{ flex: 1 }}>
          <T v="caption" color={colors.muted}>
            1 included skin / 9 optional skins. Purchases are tied to your Apple ID and work across your devices.
          </T>
        </View>
      </Row>
      <Button
        label="Restore Purchases"
        kind="outline"
        onPress={async () => {
          try {
            await restore();
            Alert.alert('Purchases restored', 'Any skins bought with this Apple ID are now unlocked.');
          } catch (e) {
            Alert.alert('Restore failed', (e as Error).message);
          }
        }}
      />
    </Screen>
  );
}
