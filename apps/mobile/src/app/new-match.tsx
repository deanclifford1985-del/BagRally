import { router } from 'expo-router';
import React, { useState } from 'react';
import { TextInput, View } from 'react-native';
import { newDraft, type Environment, type Format, type MatchConfig, type MatchKind, type Participant, type RoundMode, type Side } from '@bagrally/shared';
import { Button, Card, Marker, Row, Screen, Segmented, T, sideColor } from '@/components/ui';
import { newId } from '@/lib/ids';
import { useApp } from '@/lib/store';
import { colors, font, hit, radius, space } from '@/theme/tokens';

type Slot = { name: string; handle: string };

export default function NewMatch() {
  const { saveMatch, token, me } = useApp();
  const [format, setFormat] = useState<Format>('singles');
  const [environment, setEnvironment] = useState<Environment>('outdoor');
  const [kind, setKind] = useState<MatchKind>('casual');
  const [first, setFirst] = useState<Side>('A');
  const [mode, setMode] = useState<RoundMode>('quick');
  const [me0, setMe0] = useState<'A0' | 'none'>(token ? 'A0' : 'none');
  const [slots, setSlots] = useState<Record<string, Slot>>({
    A0: { name: me?.display_name ?? me?.handle ?? 'Player 1', handle: '' },
    A1: { name: 'Partner', handle: '' },
    B0: { name: 'Player 2', handle: '' },
    B1: { name: 'Partner 2', handle: '' },
  });

  const signedIn = !!token;
  const keys = format === 'singles' ? ['A0', 'B0'] : ['A0', 'A1', 'B0', 'B1'];
  const set = (k: string, p: Partial<Slot>) => setSlots((s) => ({ ...s, [k]: { ...s[k]!, ...p } }));

  const start = () => {
    const shapes = { A: ['circle', 'triangle'], B: ['square', 'diamond'] } as const;
    const participants: Participant[] = keys.map((k) => {
      const side = k[0] as Side;
      const slot = Number(k[1]) as 0 | 1;
      const isMe = me0 === k;
      const p: Participant & { handle?: string; profileId?: string } = {
        id: newId(),
        name: slots[k]!.name.trim() || `${side}${slot + 1}`,
        side,
        slot,
        registered: isMe || !!slots[k]!.handle.trim() || kind === 'ranked',
        marker: shapes[side][slot],
      };
      if (isMe && me) p.profileId = me.profile_id;
      if (!isMe && slots[k]!.handle.trim()) p.handle = slots[k]!.handle.trim().toLowerCase();
      return p;
    });
    const sideName = (s: Side) => participants.filter((p) => p.side === s).map((p) => p.name).join(' & ');
    const config: MatchConfig = {
      id: newId(),
      format,
      environment,
      kind,
      rules: 'standard-21',
      target: 21,
      firstThrower: first,
      defaultMode: mode,
      participants,
      sideNames: { A: sideName('A'), B: sideName('B') },
      createdAt: new Date().toISOString(),
    };
    const mine = me0 === 'none' ? null : participants.find((p) => `${p.side}${p.slot}` === me0)!.id;
    saveMatch({ draft: newDraft(config), myParticipantId: mine, sync: 'local' });
    router.replace({ pathname: '/match/[id]', params: { id: config.id } });
  };

  return (
    <Screen>
      <Card>
        <T v="label">Format</T>
        <Segmented label="Format" value={format} onChange={setFormat} options={[{ value: 'singles', label: 'Singles' }, { value: 'doubles', label: 'Doubles' }]} />
        <T v="label">Conditions</T>
        <Segmented
          label="Conditions"
          value={environment}
          onChange={setEnvironment}
          options={[{ value: 'outdoor', label: 'Outdoor' }, { value: 'indoor', label: 'Indoor' }, { value: 'unknown', label: 'Not sure' }]}
        />
        <T v="label">Match type</T>
        <Segmented label="Match type" value={kind} onChange={(k) => (k === 'ranked' && !signedIn ? null : setKind(k))} options={[{ value: 'casual', label: 'Casual' }, { value: 'ranked', label: 'Ranked' }]} />
        {!signedIn && <T v="caption" color={colors.muted}>Sign in on the Profile tab to play ranked. Guest scoring stays on this phone.</T>}
        {kind === 'ranked' && <T v="caption" color={colors.muted}>Ranked uses standard rules: first to 21 after a complete round. Every player needs a BagRally account and must approve.</T>}
      </Card>

      {(['A', 'B'] as Side[]).map((side) => (
        <Card key={side}>
          <Row>
            <Marker shape={side === 'A' ? 'circle' : 'square'} color={sideColor(side)} />
            <T v="heading">Side {side}</T>
          </Row>
          {keys
            .filter((k) => k[0] === side)
            .map((k) => (
              <View key={k} style={{ gap: space.xs }}>
                <T v="caption" color={colors.muted}>
                  {format === 'doubles' ? (k[1] === '0' ? 'Pitches odd rounds (1, 3, 5…)' : 'Pitches even rounds (2, 4, 6…)') : 'Player'}
                </T>
                <TextInput
                  accessibilityLabel={`Side ${side} player name`}
                  value={slots[k]!.name}
                  onChangeText={(t) => set(k, { name: t })}
                  style={input}
                  maxLength={40}
                />
                {signedIn && me0 !== k && (
                  <TextInput
                    accessibilityLabel={`Side ${side} player BagRally handle, optional`}
                    placeholder="BagRally handle (optional invite)"
                    placeholderTextColor={colors.muted}
                    autoCapitalize="none"
                    value={slots[k]!.handle}
                    onChangeText={(t) => set(k, { handle: t })}
                    style={input}
                  />
                )}
              </View>
            ))}
        </Card>
      ))}

      {signedIn && (
        <Card>
          <T v="label">Are you playing?</T>
          <Segmented label="Your slot" value={me0} onChange={setMe0} options={[{ value: 'A0', label: `Yes, as ${slots.A0!.name}` }, { value: 'none', label: 'Just scoring' }]} />
        </Card>
      )}

      <Card>
        <T v="label">First thrower</T>
        <Segmented label="First thrower" value={first} onChange={setFirst} options={[{ value: 'A', label: 'Side A' }, { value: 'B', label: 'Side B' }]} />
        <T v="label">Scoring mode</T>
        <Segmented label="Scoring mode" value={mode} onChange={setMode} options={[{ value: 'quick', label: 'Quick' }, { value: 'detailed', label: 'Detailed' }]} />
        <T v="caption" color={colors.muted}>You can switch modes between rounds.</T>
      </Card>

      <Button label="Start match" size="lg" onPress={start} disabled={kind === 'ranked' && me0 === 'none'} />
    </Screen>
  );
}

const input = {
  minHeight: hit.min,
  borderWidth: 1,
  borderColor: colors.border,
  borderRadius: radius.sm,
  paddingHorizontal: space.md,
  backgroundColor: colors.bg,
  color: colors.ink,
  ...font.body,
};
