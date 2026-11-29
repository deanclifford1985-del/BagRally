import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator } from 'react-native';
import { computeMatch, roundRaw, type MatchConfig, type RoundRecord } from '@bagrally/shared';
import { Button, Card, Empty, Row, Screen, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp } from '@/lib/store';
import { colors, font } from '@/theme/tokens';

interface ServerMatch {
  id: string;
  code: string;
  status: 'pending' | 'confirmed' | 'voided';
  revision: number;
  config: MatchConfig;
  environment: string;
  kind: string;
  rules: string;
  venue: string | null;
  scoreA: number;
  scoreB: number;
  playedAt: string;
  participants: Array<{ id: string; name: string; side: 'A' | 'B'; slot: number; profile_id: string | null; accepted_at: string | null; handle: string | null }>;
  rounds: RoundRecord[];
  revisionNote: string | null;
  confirmations: Array<{ side: 'A' | 'B' }>;
}

/** Approval screen: complete rounds and conditions before anyone confirms. */
export default function Approve() {
  const { id: code } = useLocalSearchParams<{ id: string }>();
  const { token, me } = useApp();
  const [m, setM] = useState<ServerMatch | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<ServerMatch>(`/matches/code/${code}`, { token }).then(setM).catch((e) => setErr(e.message));
  }, [code, token]);
  useEffect(load, [load]);

  if (err) return <Screen><Empty title="Couldn't load match" body={err} /></Screen>;
  if (!m) return <Screen><ActivityIndicator /></Screen>;

  // Re-derive the score locally from the rounds to show it matches.
  let derived: string;
  try {
    const s = computeMatch(m.config, m.rounds);
    derived = s.scoreA === m.scoreA && s.scoreB === m.scoreB ? 'Rounds add up to the final score.' : 'Warning: rounds do not add up.';
  } catch (e) {
    derived = `Invalid rounds: ${(e as Error).message}`;
  }
  const mine = m.participants.find((p) => p.profile_id === me?.profile_id);
  const open = m.participants.filter((p) => !p.profile_id);
  const confirmedSides = new Set(m.confirmations.map((c) => c.side));

  const act = async (participantId?: string) => {
    setBusy(true);
    try {
      const res = participantId
        ? await api<ServerMatch>(`/matches/${m.id}/accept`, { token, body: { participantId, revision: m.revision, confirm: true } })
        : await api<ServerMatch>(`/matches/${m.id}/confirm`, { token, body: { revision: m.revision } });
      setM({ ...res, code: m.code });
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      <Card>
        <T v="title">
          {m.config.sideNames.A} {m.scoreA} – {m.scoreB} {m.config.sideNames.B}
        </T>
        <T>
          {m.kind} · {m.config.format} · {m.environment} · {m.rules} · rev {m.revision}
        </T>
        <T color={colors.muted}>{new Date(m.playedAt).toLocaleString()}</T>
        {m.revisionNote && <T>Correction note: {m.revisionNote}</T>}
        <T v="label">{derived}</T>
        <T>Status: {m.status === 'confirmed' ? 'Confirmed' : `Pending · Side A ${confirmedSides.has('A') ? '✓' : '—'} · Side B ${confirmedSides.has('B') ? '✓' : '—'}`}</T>
      </Card>

      <Card>
        <T v="heading">Every round</T>
        {m.rounds.map((r) => {
          const raw = roundRaw(r);
          const name = (pid: string) => m.participants.find((p) => p.id === pid)?.name ?? '?';
          return (
            <Row key={r.id}>
              <T style={[font.mono, { width: 28 }]}>{r.number}</T>
              <T style={{ flex: 1 }}>
                {name(r.pitchers.A)} {raw.rawA} – {raw.rawB} {name(r.pitchers.B)}
              </T>
              <T v="caption" color={colors.muted}>
                {r.mode}
              </T>
            </Row>
          );
        })}
      </Card>

      {m.status === 'pending' && (
        <Card>
          {mine ? (
            confirmedSides.has(mine.side) ? (
              <T>Your side has approved revision {m.revision}.</T>
            ) : (
              <Button label="Approve this result" size="lg" disabled={busy} onPress={() => act()} />
            )
          ) : open.length ? (
            <>
              <T v="label">Which player are you?</T>
              {open.map((p) => (
                <Button key={p.id} label={`I'm ${p.name} (Side ${p.side}) — approve`} disabled={busy} onPress={() => act(p.id)} />
              ))}
            </>
          ) : (
            <T>You're not in this match.</T>
          )}
          <T v="caption" color={colors.muted}>Ranked results publish only after a player from each side approves and every player has accepted their slot. Disagree? Don't approve — ask them to correct it.</T>
        </Card>
      )}
    </Screen>
  );
}
