import { router } from 'expo-router';
import React, { useState } from 'react';
import { Alert, TextInput } from 'react-native';
import { Button, Card, Screen, T } from '@/components/ui';
import { api } from '@/lib/api';
import { appleToken, googleToken, type ProviderToken } from '@/lib/auth';
import { useApp, type Me } from '@/lib/store';
import { secure } from '@/lib/storage';
import { colors, font, hit, radius, space } from '@/theme/tokens';

export default function Account() {
  const { me, token, setMe, signOut } = useApp();
  const [confirmText, setConfirmText] = useState('');
  const [err, setErr] = useState<string | null>(null);
  if (!me || !token) return <Screen><T>Not signed in.</T></Screen>;
  const has = (p: string) => me.identities.some((i) => i.provider === p);
  const current = has('apple') ? 'apple' : 'google';
  const missing = has('apple') ? (has('google') ? null : 'google') : 'apple';
  const get = (p: string) => (p === 'apple' ? appleToken : googleToken);

  /** Explicit confirmation, then re-auth with an existing provider, then the new one. */
  const link = () =>
    Alert.alert(`Link ${missing === 'apple' ? 'Apple' : 'Google'}?`, `You'll confirm it's you with ${current === 'apple' ? 'Apple' : 'Google'} first. Both sign-ins will then open this same BagRally account.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Continue',
        onPress: async () => {
          setErr(null);
          try {
            const reauth: ProviderToken | null = await get(current)();
            if (!reauth) return;
            const add = await get(missing!)();
            if (!add) return;
            setMe(await api<Me>('/auth/link', { token, body: { reauth, add, confirm: true } }));
          } catch (e) {
            setErr((e as Error).message);
          }
        },
      },
    ]);

  const del = async () => {
    try {
      await api('/me', { method: 'DELETE', token, body: { confirm: 'DELETE' } });
      await secure.clearToken();
      await signOut();
      router.replace('/');
    } catch (e) {
      setErr((e as Error).message);
    }
  };

  return (
    <Screen>
      {err && <T color={colors.danger}>{err}</T>}
      <Card>
        <T v="heading">Sign-in methods</T>
        {me.identities.map((i) => (
          <T key={i.provider}>
            {i.provider === 'apple' ? 'Apple' : 'Google'}
            {i.email ? ` · ${i.email}` : ''}
          </T>
        ))}
        {me.email_is_relay && <T v="caption" color={colors.muted}>Your email is hidden with Apple's private relay.</T>}
        {missing && <Button label={`Link ${missing === 'apple' ? 'Apple' : 'Google'}`} kind="secondary" onPress={link} />}
      </Card>
      <Card style={{ borderColor: colors.danger }}>
        <T v="heading">Delete account</T>
        <T color={colors.inkSoft}>
          Removes your sign-ins and public profile. Confirmed results stay in opponents' history as "Deleted player". Matches saved on this phone are kept unless you delete them.
        </T>
        <TextInput
          accessibilityLabel="Type DELETE to confirm"
          placeholder="Type DELETE to confirm"
          placeholderTextColor={colors.muted}
          autoCapitalize="characters"
          value={confirmText}
          onChangeText={setConfirmText}
          style={{ ...font.body, minHeight: hit.min, borderWidth: 1, borderColor: colors.border, borderRadius: radius.sm, paddingHorizontal: space.md, color: colors.ink }}
        />
        <Button label="Delete my account" kind="danger" disabled={confirmText !== 'DELETE'} onPress={del} />
      </Card>
    </Screen>
  );
}
