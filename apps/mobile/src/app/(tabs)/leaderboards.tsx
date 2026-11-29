import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { AppHeader, Banner, Button, Card, Display, Empty, Row, Screen, Segmented, T } from '@/components/ui';
import { api, isOffline } from '@/lib/api';
import { useApp } from '@/lib/store';
import { colors, font, space } from '@/theme/tokens';

type Board = 'overall' | 'ppr' | 'defense';
interface LbRow {
  profileId: string;
  handle: string;
  value: number;
  sample: number;
  rank: number;
  provisional?: boolean;
}
interface Lb {
  rows: LbRow[];
  me: LbRow | null;
  unsupported: string | null;
  preview: string | null;
  total: number;
  meSummary: { opponentPprVsExpected: number | null; status: string; provisional: number | null; rounds: number } | null;
  thresholds: { provisionalMatches: number; defense: { rounds: number; distinctOpponents: number; placementOpportunities: number } };
}

const YEAR = String(new Date().getFullYear());

export default function Leaderboards() {
  const { token } = useApp();
  const [board, setBoard] = useState<Board>('overall');
  const [season, setSeason] = useState<string>(YEAR);
  const [environment, setEnvironment] = useState<'all' | 'indoor' | 'outdoor'>('all');
  const [format, setFormat] = useState<'singles' | 'doubles'>('singles');
  const [preview, setPreview] = useState(false);
  const [data, setData] = useState<Lb | null>(null);
  const [state, setState] = useState<'loading' | 'ok' | 'offline' | 'error'>('loading');

  useFocusEffect(
    useCallback(() => {
      setState('loading');
      const q = new URLSearchParams({ season, environment, format, preview: preview ? '1' : '0' });
      api<Lb>(`/leaderboards/${board}?${q}`, { token })
        .then((d) => {
          setData(d);
          setState('ok');
        })
        .catch((e) => setState(isOffline(e) ? 'offline' : 'error'));
    }, [board, season, environment, format, preview, token]),
  );

  const unit = board === 'overall' ? 'rating' : board === 'ppr' ? 'PPR' : 'Defense';
  const fmt = (v: number) => (board === 'overall' ? Math.round(v).toString() : v.toFixed(1));

  return (
    <Screen>
      <AppHeader />
      <Banner kicker="GLOBAL" title="Leaderboard" />
      <Segmented<Board>
        label="Leaderboard"
        value={board}
        onChange={setBoard}
        options={[{ value: 'overall', label: 'Overall' }, { value: 'ppr', label: 'PPR' }, { value: 'defense', label: 'Defense' }]}
      />
      <Segmented label="Time range" value={season} onChange={setSeason} options={[{ value: YEAR, label: `Season ${YEAR}` }, { value: 'all', label: 'All Time' }]} />
      <Segmented
        label="Conditions"
        value={environment}
        onChange={setEnvironment}
        options={[{ value: 'all', label: 'All' }, { value: 'indoor', label: 'Indoor' }, { value: 'outdoor', label: 'Outdoor' }]}
      />
      <Segmented label="Format" value={format} onChange={setFormat} options={[{ value: 'singles', label: 'Singles' }, { value: 'doubles', label: 'Doubles' }]} />
      {__DEV__ && <Button kind="ghost" label={preview ? 'Dev preview: ON (fictional data)' : 'Dev preview'} onPress={() => setPreview((p) => !p)} />}

      {state === 'loading' && <ActivityIndicator />}
      {state === 'offline' && <Empty title="Offline" body="Leaderboards need a connection. Your scoring still works." />}
      {state === 'error' && <Empty title="Couldn't load" body="Try again in a moment." />}
      {state === 'ok' && data && (
        <>
          {data.preview && (
            <Card style={{ backgroundColor: colors.accent }}>
              <T v="label" color={colors.accentInk}>
                {data.preview} — not real players
              </T>
            </Card>
          )}
          {data.unsupported && (
            <Card style={{ backgroundColor: colors.surfaceAlt }}>
              <T v="label">Filter not supported</T>
              <T color={colors.inkSoft}>{data.unsupported}</T>
            </Card>
          )}
          {data.rows.length === 0 ? (
            <Empty title="No ranked players yet" body="Rankings fill in as confirmed ranked matches come in." />
          ) : (
            <Card style={{ gap: 0 }}>
              <Row style={{ paddingBottom: space.sm }}>
                <T v="caption" color={colors.muted} style={{ width: 40 }}>
                  #
                </T>
                <T v="caption" color={colors.muted} style={{ flex: 1 }}>
                  Player
                </T>
                <T v="caption" color={colors.muted}>
                  {unit} · sample
                </T>
              </Row>
              {data.rows.map((r) => (
                <LbLine key={r.profileId} row={r} unit={unit} fmt={fmt} />
              ))}
            </Card>
          )}
          {board === 'defense' && data.meSummary?.opponentPprVsExpected != null && (
            <T style={{ textAlign: 'center', fontStyle: 'italic' }} accessibilityLabel={`Your opponents' PPR versus expected: ${data.meSummary.opponentPprVsExpected.toFixed(2)}`}>
              Opponent PPR vs. expected:{' '}
              <T v="heading" color={colors.statProvisional}>
                {data.meSummary.opponentPprVsExpected >= 0 ? '+' : ''}
                {data.meSummary.opponentPprVsExpected.toFixed(2)}
              </T>
            </T>
          )}
          {data.me ? (
            <YourRank row={data.me} unit={unit} fmt={fmt} />
          ) : board === 'defense' && data.meSummary && data.meSummary.status !== 'none' ? (
            <Card style={{ backgroundColor: colors.highlight, borderColor: colors.highlight }}>
              <T v="label" color={colors.highlightInk}>
                Your provisional Defense: {data.meSummary.provisional?.toFixed(1) ?? '—'} · not yet on the full board ({data.meSummary.rounds} eligible rounds)
              </T>
            </Card>
          ) : null}
          <T v="caption" color={colors.muted}>
            {board === 'defense'
              ? `Full Defense rank needs ${data.thresholds.defense.rounds} eligible singles rounds, ${data.thresholds.defense.distinctOpponents} opponents and ${data.thresholds.defense.placementOpportunities} tracked placement opportunities. Observational metric.`
              : `Profiles are provisional (P) until ${data.thresholds.provisionalMatches} verified matches. Ties share a rank. Sample = ${board === 'ppr' ? 'rounds' : 'ranked matches'}.`}
          </T>
        </>
      )}
    </Screen>
  );
}

function YourRank({ row, unit, fmt }: { row: LbRow; unit: string; fmt: (v: number) => string }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`Your rank ${row.rank}, ${unit} ${fmt(row.value)}, sample ${row.sample}`}
      onPress={() => router.push({ pathname: '/stats/[id]', params: { id: row.profileId } })}
      style={{ flexDirection: 'row', alignItems: 'center', gap: space.lg, backgroundColor: colors.highlight, borderRadius: 16, padding: space.lg }}
    >
      <T v="label" color={colors.highlightInk}>
        Your rank
      </T>
      <Display size={30} color={colors.highlightInk}>
        #{row.rank}
      </Display>
      <View style={{ flex: 1, alignItems: 'flex-end' }}>
        <T v="heading" color={colors.highlightInk} style={font.mono}>
          {fmt(row.value)}
        </T>
        <T v="caption" color={colors.highlightInk}>
          {unit} · n={row.sample}
          {row.provisional ? ' · P' : ''}
        </T>
      </View>
    </Pressable>
  );
}

function LbLine({ row, unit, fmt, pinned }: { row: LbRow; unit: string; fmt: (v: number) => string; pinned?: boolean }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={`${pinned ? 'You: ' : ''}rank ${row.rank}, ${row.handle}, ${unit} ${fmt(row.value)}, sample ${row.sample}${row.provisional ? ', provisional' : ''}`}
      onPress={() => router.push({ pathname: '/stats/[id]', params: { id: row.profileId } })}
      style={{
        flexDirection: 'row',
        alignItems: 'center',
        minHeight: 52,
        gap: space.md,
        borderBottomWidth: pinned ? 0 : 1,
        borderBottomColor: colors.border,
        ...(pinned ? { backgroundColor: colors.surfaceAlt, borderRadius: 14, paddingHorizontal: space.md, borderWidth: 2, borderColor: colors.ink } : {}),
      }}
    >
      <View style={{ width: 40, height: 36, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: row.rank <= 3 ? colors.accent : colors.surfaceAlt, transform: [{ skewX: '-8deg' }] }}>
        <T v="heading" color={row.rank <= 3 ? colors.accentInk : colors.ink} style={font.mono}>
          {row.rank}
        </T>
      </View>
      <View style={{ flex: 1 }}>
        <T v="label">
          {row.handle}
          {pinned ? ' (you)' : ''}
        </T>
      </View>
      <T v="heading" style={font.mono}>
        {fmt(row.value)}
      </T>
      <T v="caption" color={colors.muted} style={{ minWidth: 48, textAlign: 'right' }}>
        n={row.sample}
        {row.provisional ? ' P' : ''}
      </T>
    </Pressable>
  );
}
