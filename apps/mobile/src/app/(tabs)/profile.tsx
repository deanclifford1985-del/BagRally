import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Switch, TextInput } from 'react-native';
import { AppHeader, Button, Card, Display, PressRow, Row, Screen, T } from '@/components/ui';
import { api } from '@/lib/api';
import { appleAvailable, appleToken, googleToken, type ProviderToken } from '@/lib/auth';
import { useApp, type Me } from '@/lib/store';
import { colors, font, hit, radius, space } from '@/theme/tokens';

export default function Profile() {
  const { token, me, signIn, setMe, signOut } = useApp();
  const [apple, setApple] = useState(false);
  const [handle, setHandle] = useState(me?.handle ?? '');
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => void appleAvailable().then(setApple), []);
  useEffect(() => setHandle(me?.handle ?? ''), [me?.handle]);

  const go = async (get: () => Promise<ProviderToken | null>) => {
    setErr(null);
    try {
      const t = await get();
      if (t) await signIn(t);
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const save = async (patch: Record<string, unknown>) => {
    setErr(null);
    try {
      setMe(await api<Me>('/me/profile', { method: 'PATCH', token, body: patch }));
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <Screen>
      <AppHeader />
      <Display>Profile</Display>
      {err && <T color={colors.danger}>{err}</T>}
      {!token || !me ? (
        <Card>
          <T v="heading">Sign in for ranked play</T>
          <T color={colors.inkSoft}>Guest scoring works without an account. Sign in to approve results, keep history across devices and opt in to rankings.</T>
          {apple && (
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.SIGN_IN}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.BLACK}
              cornerRadius={radius.md}
              style={{ width: '100%', height: hit.primary }}
              onPress={() => go(appleToken)}
            />
          )}
          <Button label="Sign in with Google" kind="ghost" size="lg" onPress={() => go(googleToken)} />
        </Card>
      ) : (
        <>
          <Card>
            <T v="label">Public handle</T>
            <TextInput
              accessibilityLabel="Public handle"
              autoCapitalize="none"
              autoCorrect={false}
              value={handle}
              onChangeText={(t) => setHandle(t.toLowerCase())}
              placeholder="3–20 letters, numbers or _"
              placeholderTextColor={colors.muted}
              style={{ ...font.body, minHeight: hit.min, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: space.md, color: colors.ink }}
            />
            <Button label="Save handle" kind="secondary" disabled={!handle || handle === me.handle} onPress={() => save({ handle })} />
            <Row>
              <T style={{ flex: 1 }}>Show me on public leaderboards</T>
              <Switch
                accessibilityLabel="Public ranking"
                value={me.public_ranking}
                disabled={!me.handle}
                onValueChange={(v) => save({ publicRanking: v })}
              />
            </Row>
            {!me.handle && <T v="caption" color={colors.muted}>Choose a handle before opting in.</T>}
          </Card>
          <Card style={{ gap: 0 }}>
            <PressRow label="My stats" onPress={() => router.push({ pathname: '/stats/[id]', params: { id: me.profile_id } })} />
            <PressRow label="Account & sign-in" detail={me.identities.map((i) => i.provider).join(', ')} onPress={() => router.push('/account')} />
          </Card>
        </>
      )}
      <Card style={{ gap: 0 }}>
        <PressRow label="Skins" onPress={() => router.push('/skins')} />
        <PressRow label="Settings" onPress={() => router.push('/settings')} />
        <PressRow label="Privacy" onPress={() => router.push('/privacy')} />
        <PressRow label="Support" onPress={() => router.push('/support')} />
      </Card>
      {token && <Button label="Sign out" kind="ghost" onPress={signOut} />}
    </Screen>
  );
}
