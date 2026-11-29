import { router } from 'expo-router';
import React from 'react';
import { Alert, Switch } from 'react-native';
import { SkinPreview } from '@/components/SkinPreview';
import { Button, Card, Row, Screen, T } from '@/components/ui';
import { activeSkin } from '@/theme/tokens';
import { useApp } from '@/lib/store';
import { colors } from '@/theme/tokens';

export default function Settings() {
  const { settings, updateSettings, clearLocal } = useApp();
  return (
    <Screen>
      <Card style={{ alignItems: 'center' }}>
        <T v="heading">Skin: {activeSkin.name}</T>
        <SkinPreview skin={activeSkin} compact />
        <Button label="Preview, buy & equip skins" size="lg" style={{ alignSelf: 'stretch' }} onPress={() => router.push('/skins')} />
      </Card>
      <Card>
        <Row>
          <T style={{ flex: 1 }}>Haptics</T>
          <Switch accessibilityLabel="Haptics" value={settings.haptics} onValueChange={(v) => updateSettings({ haptics: v })} />
        </Row>
        <Row>
          <T style={{ flex: 1 }}>Flip View by default (Detailed board)</T>
          <Switch accessibilityLabel="Flip View" value={settings.flipView} onValueChange={(v) => updateSettings({ flipView: v })} />
        </Row>
      </Card>
      <Card>
        <T color={colors.inkSoft}>Clear every match stored on this phone. Synced matches stay on your account.</T>
        <Button
          label="Clear local matches"
          kind="danger"
          onPress={() =>
            Alert.alert('Clear local matches?', 'Unsynced and guest matches will be lost.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Clear', style: 'destructive', onPress: () => void clearLocal() },
            ])
          }
        />
      </Card>
    </Screen>
  );
}
