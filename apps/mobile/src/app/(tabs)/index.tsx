import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { snapshot } from '@bagrally/shared';
import { AppHeader, Button, Card, Empty, PressRow, Row, Screen, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp } from '@/lib/store';
import { colors, space } from '@/theme/tokens';

interface Approval {
  id: string;
  code: string;
  scoreA: number;
  scoreB: number;
  config: { sideNames: { A: string; B: string } };
}

export default function ScoreHome() {
  const { matches, token, syncNow } = useApp();
  const [approvals, setApprovals] = useState<Approval[]>([]);
  const [offline, setOffline] = useState(false);

  useFocusEffect(
    useCallback(() => {
      if (!token) return;
      void syncNow();
      api<Approval[]>('/me/approvals', { token })
        .then((a) => {
          setApprovals(a);
          setOffline(false);
        })
        .catch(() => setOffline(true));
    }, [token, syncNow]),
  );

  const list = Object.values(matches).sort((a, b) => (a.draft.updatedAt < b.draft.updatedAt ? 1 : -1));
  const live = list.filter((m) => !snapshot(m.draft).finished);
  const done = list.filter((m) => snapshot(m.draft).finished);

  return (
    <Screen>
      <AppHeader />
      <Button label="New Match" size="xl" onPress={() => router.push('/new-match')} />
      <Row>
        <Button label="Enter match code" kind="secondary" style={{ flex: 1 }} onPress={() => router.push('/join')} />
      </Row>

      {offline && (
        <Card style={{ backgroundColor: colors.surfaceAlt }}>
          <T v="label">Offline</T>
          <T color={colors.inkSoft}>Scoring keeps working. Finished matches sync when you're back online.</T>
        </Card>
      )}

      {approvals.length > 0 && (
        <Card>
          <T v="heading">Waiting for your approval</T>
          {approvals.map((a) => (
            <PressRow
              key={a.id}
              label={`${a.config.sideNames.A} ${a.scoreA} – ${a.scoreB} ${a.config.sideNames.B}`}
              detail={a.code}
              onPress={() => router.push({ pathname: '/approve/[id]', params: { id: a.code } })}
            />
          ))}
        </Card>
      )}

      {live.length > 0 && (
        <Card>
          <T v="heading">In progress</T>
          {live.map((m) => {
            const s = snapshot(m.draft);
            return (
              <PressRow
                key={m.draft.config.id}
                label={`${m.draft.config.sideNames.A} ${s.scoreA} – ${s.scoreB} ${m.draft.config.sideNames.B}`}
                detail={`Round ${s.nextRoundNumber}`}
                onPress={() => router.push({ pathname: '/match/[id]', params: { id: m.draft.config.id } })}
              />
            );
          })}
        </Card>
      )}

      <View style={{ gap: space.sm }}>
        <T v="heading">History</T>
        {done.length === 0 ? (
          <Empty title="No matches yet" body="Finished matches appear here. Guest and unconfirmed results stay private to you." />
        ) : (
          <Card>
            {done.map((m) => {
              const s = snapshot(m.draft);
              const status =
                m.serverStatus === 'confirmed' ? 'Confirmed' : m.sync === 'synced' ? `Awaiting approval · ${m.code}` : m.sync === 'queued' ? 'Will sync' : m.sync === 'error' ? 'Sync problem' : 'Private';
              return (
                <PressRow
                  key={m.draft.config.id}
                  label={`${m.draft.config.sideNames.A} ${s.scoreA} – ${s.scoreB} ${m.draft.config.sideNames.B}`}
                  detail={`${m.draft.config.kind === 'ranked' ? 'Ranked' : 'Casual'} · ${status}`}
                  onPress={() => router.push({ pathname: '/match/[id]', params: { id: m.draft.config.id } })}
                />
              );
            })}
          </Card>
        )}
      </View>
    </Screen>
  );
}
