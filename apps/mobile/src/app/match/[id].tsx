import { Stack, router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Share, View } from 'react-native';
import {
  confirmQuick,
  correctQuickRound,
  finishDetailed,
  roundRaw,
  setMode,
  snapshot,
  undo,
  type MatchDraft,
  type RoundMode,
  type Side,
} from '@bagrally/shared';
import { DetailedScore } from '@/components/DetailedScore';
import { QuickScore } from '@/components/QuickScore';
import { AppHeader, Display, Button, Card, Empty, Row, Screen, Scoreboard, Segmented, T } from '@/components/ui';
import { haptic } from '@/lib/haptics';
import { newId } from '@/lib/ids';
import { useApp } from '@/lib/store';
import { colors, font, space } from '@/theme/tokens';

export default function MatchScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { matches, updateDraft, settings, updateSettings, token, syncNow, removeMatch } = useApp();
  const m = matches[id];
  const [editing, setEditing] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!m) return <Screen><Empty title="Match not found" body="It may have been removed from this device." /></Screen>;

  const d = m.draft;
  const s = snapshot(d);
  const names = d.config.sideNames;
  const apply = (fn: () => MatchDraft) => {
    try {
      setError(null);
      updateDraft(id, fn());
    } catch (e) {
      haptic.warn();
      setError((e as Error).message);
    }
  };
  const pitcher = (side: Side) => d.config.participants.find((p) => p.id === s.nextPitchers[side]);
  const mode = d.current.mode;
  const midRound = d.current.actions.length > 0;
  const editable = !d.locked;

  return (
    <Screen>
      <Stack.Screen options={{ title: s.finished ? 'Final' : `Round ${s.nextRoundNumber}` }} />
      <AppHeader />
      <Scoreboard
        names={names}
        scores={{ A: s.scoreA, B: s.scoreB }}
        round={s.finished ? 'F' : s.nextRoundNumber}
        active={s.finished ? null : s.nextOpener}
        markers={{ A: pitcher('A')?.marker ?? 'circle', B: pitcher('B')?.marker ?? 'square' }}
      />
      <T v="caption" color={colors.muted}>
        {d.config.kind === 'ranked' ? 'Ranked' : 'Casual'} · {d.config.format} · {d.config.environment} · first to {d.config.target}
      </T>

      {error && (
        <Card style={{ borderColor: colors.danger }}>
          <T color={colors.danger}>{error}</T>
        </Card>
      )}

      {s.finished ? (
        <Card>
          <Display size={34}>{names[s.winner!]} win</Display>
          <T>
            {s.scoreA} – {s.scoreB} in {s.roundsPlayed} rounds
          </T>
          {m.myParticipantId && token ? (
            m.sync === 'synced' ? (
              <>
                <T>{m.serverStatus === 'confirmed' ? 'Confirmed by both sides.' : `Waiting for the other side to approve. Match code ${m.code}`}</T>
                {m.code && <Button label="Share match code" onPress={() => Share.share({ message: `Approve our BagRally match with code ${m.code}` })} />}
              </>
            ) : (
              <>
                <T color={colors.inkSoft}>{m.sync === 'error' ? `Sync problem: ${m.lastError}` : 'Will submit for approval when online.'}</T>
                <Button label="Sync now" onPress={() => void syncNow()} />
              </>
            )
          ) : (
            <T color={colors.inkSoft}>Saved privately on this phone.</T>
          )}
          {editable && <Button kind="ghost" label="Undo last round" onPress={() => apply(() => undo(d))} />}
        </Card>
      ) : editing !== null ? (
        <Card>
          <T v="heading">Correct round {editing}</T>
          <QuickScore
            names={names}
            opener={d.rounds[editing - 1]!.opener}
            initial={roundRaw(d.rounds[editing - 1]!)}
            confirmLabel="Save correction"
            onConfirm={(a, b) => {
              apply(() => correctQuickRound(d, editing, a, b));
              setEditing(null);
            }}
          />
          <Button kind="ghost" label="Cancel" onPress={() => setEditing(null)} />
        </Card>
      ) : (
        <>
          {!midRound && (
            <Segmented<RoundMode>
              label="Scoring mode for this round"
              value={mode}
              onChange={(v) => apply(() => setMode(d, v))}
              options={[{ value: 'quick', label: 'Quick' }, { value: 'detailed', label: 'Detailed' }]}
            />
          )}
          {mode === 'quick' ? (
            <QuickScore names={names} opener={s.nextOpener} onConfirm={(a, b) => apply(() => confirmQuick(d, a, b, newId))} />
          ) : (
            <DetailedScore
              draft={d}
              onChange={(nd) => updateDraft(id, nd)}
              onFinish={() => apply(() => finishDetailed(d, newId))}
              onUndo={() => apply(() => undo(d))}
              flipped={settings.flipView}
              onToggleFlip={() => updateSettings({ flipView: !settings.flipView })}
            />
          )}
          {mode === 'quick' && <Button kind="outline" icon="↺" label="Undo" onPress={() => apply(() => undo(d))} disabled={!midRound && d.rounds.length === 0} accessibilityHint="Restores the previous state and thrower" />}
        </>
      )}

      {/* Round history */}
      <Card>
        <T v="heading">Rounds</T>
        {s.outcomes.length === 0 && <T color={colors.muted}>No rounds yet.</T>}
        {s.outcomes.map((o, i) => {
          const r = d.rounds[i]!;
          return (
            <Row key={r.id} style={{ minHeight: 44 }}>
              <T style={[font.mono, { width: 28 }]}>{i + 1}</T>
              <T style={{ flex: 1 }}>
                {o.rawA}–{o.rawB} {o.winner ? `+${o.pointsA || o.pointsB} ${names[o.winner]}` : 'cancel'}
              </T>
              <T v="caption" color={colors.muted}>
                {r.mode}
              </T>
              {editable && !s.finished && r.mode === 'quick' && <Button kind="ghost" label="Edit" onPress={() => setEditing(r.number)} />}
            </Row>
          );
        })}
      </Card>

      {!m.code && (
        <Button
          kind="ghost"
          label="Delete match from this phone"
          onPress={() =>
            Alert.alert('Delete match?', 'This removes it from this phone only.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Delete', style: 'destructive', onPress: () => (removeMatch(id), router.back()) },
            ])
          }
        />
      )}
    </Screen>
  );
}
