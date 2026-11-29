import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, View } from 'react-native';
import Svg, { Circle, Ellipse, Rect } from 'react-native-svg';
import { BOARD, type DefenseResult, type PprSplits, type PprSummary } from '@bagrally/shared';
import { Card, Empty, Row, Screen, Segmented, T } from '@/components/ui';
import { api } from '@/lib/api';
import { useApp } from '@/lib/store';
import { colors, font, space } from '@/theme/tokens';

interface Stats {
  profile: { id: string; handle: string | null; displayName: string | null };
  ratings: Array<{ pool: string; matches: number; wins: number; rating: number; provisional: boolean }>;
  rankedMatches: number;
  seasons: Array<{ season: number; pool: string; matches: number; wins: number; end_rating: number }>;
  recentForm: Array<{ won: boolean; delta: number; pool: string }>;
  ppr: { all: PprSplits; selectedFormat: PprSplits };
  bagAccuracy: { detailed_rounds: number; holes: number | null; boards: number | null; misses: number | null; fouls: number | null; near_hole: number | null; push_offs: number | null };
  defense: DefenseResult & { label: string };
  thresholds: { provisionalMatches: number };
}

const n1 = (v: number | null | undefined) => (v === null || v === undefined ? '—' : v.toFixed(1));

/** Defense Lab hierarchy: headline value → components → raw inputs → sample & thresholds. */
export default function PlayerStats() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { token } = useApp();
  const [tab, setTab] = useState<'overall' | 'ppr' | 'defense'>('overall');
  const [env, setEnv] = useState<'all' | 'indoor' | 'outdoor'>('all');
  const [s, setS] = useState<Stats | null>(null);
  const [heat, setHeat] = useState<{ points: Array<{ x: number; y: number }>; holes: number; total: number } | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<Stats>(`/profiles/${id}/stats?environment=${env}`, { token }).then(setS).catch((e) => setErr(e.message));
    api<typeof heat>(`/profiles/${id}/heatmap`, { token }).then(setHeat).catch(() => undefined);
  }, [id, env, token]);

  if (err) return <Screen><Empty title="Profile unavailable" body={err} /></Screen>;
  if (!s) return <Screen><ActivityIndicator /></Screen>;
  const singles = s.ratings.find((r) => r.pool === 'singles');
  const doubles = s.ratings.find((r) => r.pool === 'doubles');
  const d = s.defense;

  return (
    <Screen>
      <T v="title">{s.profile.handle ?? s.profile.displayName}</T>
      <Segmented label="Stats section" value={tab} onChange={setTab} options={[{ value: 'overall', label: 'Overall' }, { value: 'ppr', label: 'PPR' }, { value: 'defense', label: 'Defense' }]} />

      {tab === 'overall' && (
        <>
          {[singles, doubles].map((r, i) => (
            <Card key={i}>
              <T v="label" color={colors.muted}>
                {i === 0 ? 'Singles' : 'Doubles'} rating
              </T>
              {r ? (
                <>
                  <T style={[font.display, font.mono]}>{Math.round(r.rating)}</T>
                  <T>
                    {r.wins}–{r.matches - r.wins} · {r.matches} ranked matches{r.provisional ? ` · Provisional until ${s.thresholds.provisionalMatches}` : ''}
                  </T>
                </>
              ) : (
                <T color={colors.muted}>No ranked {i === 0 ? 'singles' : 'doubles'} yet</T>
              )}
            </Card>
          ))}
          <Card>
            <T v="heading">Recent form</T>
            <Row style={{ flexWrap: 'wrap', gap: space.xs }}>
              {s.recentForm.length === 0 && <T color={colors.muted}>No matches</T>}
              {s.recentForm.map((f, i) => (
                <View key={i} accessibilityLabel={`${f.won ? 'Win' : 'Loss'} ${f.pool}, ${f.delta >= 0 ? '+' : ''}${f.delta.toFixed(0)}`} style={{ width: 40, height: 40, borderRadius: 8, alignItems: 'center', justifyContent: 'center', backgroundColor: f.won ? colors.success : colors.surfaceAlt }}>
                  <T v="label" color={f.won ? colors.successInk : colors.ink}>
                    {f.won ? 'W' : 'L'}
                  </T>
                </View>
              ))}
            </Row>
          </Card>
          <Card>
            <T v="heading">Season history</T>
            {s.seasons.map((x) => (
              <Row key={`${x.season}${x.pool}`}>
                <T style={{ flex: 1 }}>
                  {x.season} · {x.pool}
                </T>
                <T style={font.mono}>
                  {x.wins}–{x.matches - x.wins} · {Math.round(x.end_rating)}
                </T>
              </Row>
            ))}
          </Card>
        </>
      )}

      {tab === 'ppr' && (
        <>
          <Segmented label="Conditions" value={env} onChange={setEnv} options={[{ value: 'all', label: 'All' }, { value: 'indoor', label: 'Indoor' }, { value: 'outdoor', label: 'Outdoor' }]} />
          <PprCard title="All rounds" s={s.ppr.all.overall} big />
          <Card>
            <T v="heading">Splits</T>
            {(['indoor', 'outdoor', 'unknown'] as const).map((k) => <SplitRow key={k} label={k === 'unknown' ? 'Unknown conditions' : k} s={s.ppr.all.byEnvironment[k]} />)}
            {(['singles', 'doubles'] as const).map((k) => <SplitRow key={k} label={k} s={s.ppr.all.byFormat[k]} />)}
            <T v="label" style={{ marginTop: space.sm }}>
              vs opponent pre-match rating
            </T>
            {(['<1400', '1400-1599', '1600-1799', '1800+'] as const).map((k) => <SplitRow key={k} label={k} s={s.ppr.all.byOpponentBand[k]} />)}
          </Card>
          <Card>
            <T v="heading">Bag accuracy (Detailed rounds only)</T>
            <T color={colors.muted}>{s.bagAccuracy.detailed_rounds} detailed rounds</T>
            {s.bagAccuracy.detailed_rounds > 0 && (
              <T>
                Hole {s.bagAccuracy.holes} · Board {s.bagAccuracy.boards} · Miss {s.bagAccuracy.misses} · Foul {s.bagAccuracy.fouls} · Near hole {s.bagAccuracy.near_hole}
              </T>
            )}
            {heat && heat.points.length > 0 && <Heatmap points={heat.points} />}
          </Card>
        </>
      )}

      {tab === 'defense' && (
        <>
          <Card>
            <T v="caption" color={colors.muted}>
              {d.label}. Singles only · {d.version}
            </T>
            <T v="label" color={colors.muted}>
              {d.status === 'full' ? 'Defense' : 'Provisional Defense estimate (suppression + prevention)'}
            </T>
            <T style={[font.display, font.mono, { color: d.status === 'full' ? colors.statPrimary : colors.statProvisional }]}>{n1(d.status === 'full' ? d.full : d.provisional)}</T>
            {d.missing.length > 0 && <T color={colors.inkSoft}>For a full ranked Defense score: {d.missing.join(', ')}.</T>}
            {d.calibrating && <T color={colors.statProvisional}>Rating pool is calibrating (small sample of league rounds).</T>}
          </Card>
          <Card>
            <T v="heading">Components</T>
            <MetricRow label="Suppression (65%)" value={n1(d.suppressionScore)} detail={`${n1(d.avgSuppression)} PPR below opponents' expected`} />
            <MetricRow label="Field-relative prevention (20%)" value={n1(d.preventionScore)} detail={`${n1(d.avgPrevention)} vs pool PPR`} />
            <MetricRow label="Placement (15%)" value={n1(d.placementScore)} detail={`${d.placementConversions}/${d.placementOpportunities} blocker opportunities${d.placementRate !== null ? ` (${(d.placementRate * 100).toFixed(0)}%)` : ''}`} />
          </Card>
          <Card>
            <T v="heading">Underlying values</T>
            <MetricRow label="Raw allowed PPR" value={n1(d.rawAllowedPpr)} />
            <MetricRow label="Eligible rounds" value={String(d.rounds)} detail={`${d.distinctOpponents} opponents · last 40 per opponent`} />
            <MetricRow label="Detailed-round coverage" value={`${(d.detailedCoverage * 100).toFixed(0)}%`} />
            <T v="caption" color={colors.muted}>
              Thresholds: {d.thresholds.rounds} rounds, {d.thresholds.distinctOpponents} opponents, {d.thresholds.placementOpportunities} placement opportunities. All weights are versioned starting values.
            </T>
          </Card>
        </>
      )}
    </Screen>
  );
}

function PprCard({ title, s, big }: { title: string; s: PprSummary; big?: boolean }) {
  return (
    <Card>
      <T v="label" color={colors.muted}>
        {title}
      </T>
      <T style={[big ? font.display : font.title, font.mono]}>{n1(s.scoredPpr)}</T>
      <T>
        Allowed {n1(s.allowedPpr)} · Net {n1(s.netPerRound)} · {s.rounds} rounds
      </T>
      {s.firstAt && (
        <T v="caption" color={colors.muted}>
          {new Date(s.firstAt).toLocaleDateString()} – {new Date(s.lastAt!).toLocaleDateString()}
        </T>
      )}
    </Card>
  );
}
function SplitRow({ label, s }: { label: string; s: PprSummary }) {
  return <MetricRow label={label} value={n1(s.scoredPpr)} detail={`n=${s.rounds}`} />;
}
function MetricRow({ label, value, detail }: { label: string; value: string; detail?: string }) {
  return (
    <Row style={{ minHeight: 40 }} >
      <View style={{ flex: 1 }}>
        <T v="label">{label}</T>
        {detail && (
          <T v="caption" color={colors.muted}>
            {detail}
          </T>
        )}
      </View>
      <T v="heading" style={font.mono}>
        {value}
      </T>
    </Row>
  );
}
function Heatmap({ points }: { points: Array<{ x: number; y: number }> }) {
  const w = 140;
  const h = 280;
  return (
    <View accessible accessibilityLabel={`Placement heatmap of ${points.length} board bags`} style={{ alignItems: 'center' }}>
      <Svg width={w} height={h}>
        <Rect width={w} height={h} rx={4} fill={colors.board} />
        <Ellipse cx={w / 2} cy={BOARD.hole.y * h} rx={BOARD.hole.rx * w} ry={BOARD.hole.ry * h} fill={colors.hole} />
        {points.map((p, i) => (
          <Circle key={i} cx={p.x * w} cy={p.y * h} r={6} fill={colors.sideA} opacity={0.25} />
        ))}
      </Svg>
    </View>
  );
}
