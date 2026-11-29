import { router } from 'expo-router';
import React, { useState } from 'react';
import { TextInput } from 'react-native';
import { Button, Card, Screen, T } from '@/components/ui';
import { useApp } from '@/lib/store';
import { colors, font, hit, radius, space } from '@/theme/tokens';

export default function Join() {
  const { token } = useApp();
  const [code, setCode] = useState('');
  if (!token)
    return (
      <Screen>
        <Card>
          <T v="heading">Sign in to approve results</T>
          <T color={colors.inkSoft}>Match codes let a signed-in player from each side approve a ranked result.</T>
          <Button label="Go to Profile" onPress={() => router.replace('/profile')} />
        </Card>
      </Screen>
    );
  return (
    <Screen>
      <T>Ask the other side for the six-character code shown after their match.</T>
      <TextInput
        accessibilityLabel="Match code"
        autoCapitalize="characters"
        autoCorrect={false}
        maxLength={6}
        value={code}
        onChangeText={(t) => setCode(t.toUpperCase())}
        style={{ ...font.title, letterSpacing: 6, textAlign: 'center', minHeight: hit.primary, borderRadius: radius.md, borderWidth: 2, borderColor: colors.border, backgroundColor: colors.surface, color: colors.ink, padding: space.md }}
      />
      <Button label="Review match" size="lg" disabled={code.length !== 6} onPress={() => router.replace({ pathname: '/approve/[id]', params: { id: code } })} />
    </Screen>
  );
}
