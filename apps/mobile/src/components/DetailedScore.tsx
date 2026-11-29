import React, { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import {
  currentDetailed,
  logThrow,
  moveBag,
  previewQuick,
  type BagState,
  type BoardPoint,
  type MatchDraft,
  type Participant,
  type Side,
} from '@bagrally/shared';
import { colors, space } from '@/theme/tokens';
import { haptic } from '@/lib/haptics';
import { newId } from '@/lib/ids';
import { ACCESSIBLE_SPOTS, Board } from './Board';
import { Button, Card, Row, T, ThrowBanner } from './ui';

/**
 * Detailed Score (catalog layout): shooter banner + bag dots, board, Hole / Miss,
 * then Undo / Review Round. Each accepted input logs exactly one throw and
 * advances the shooter. Selecting a placed bag enters edit mode: repositioning
 * it or setting it to Hole / Off board never advances the shooter.
 */
export function DetailedScore({
  draft,
  onChange,
  onFinish,
  onUndo,
  flipped,
  onToggleFlip,
}: {
  draft: MatchDraft;
  onChange: (d: MatchDraft) => void;
  onFinish: () => void;
  onUndo: () => void;
  flipped: boolean;
  onToggleFlip: () => void;
}) {
  const { state, match, nextPlayerId } = currentDetailed(draft);
  const [selected, setSelected] = useState<string | null>(null);
  const [linkToLast, setLinkToLast] = useState(false);
  const [review, setReview] = useState(false);
  const [a11ySpots, setA11ySpots] = useState(false);
  const busy = useRef(false); // blocks double-submission of the same tap

  const people = new Map(draft.config.participants.map((p) => [p.id, p]));
  const markerFor = (side: Side) => people.get(match.nextPitchers[side])?.marker ?? (side === 'A' ? 'circle' : 'square');
  const nextPlayer: Participant | undefined = nextPlayerId ? people.get(nextPlayerId) : undefined;
  const lastThrow = state.bags.at(-1)?.throw;
  const sel = state.bags.find((b) => b.throw.id === selected);
  const showReview = review || state.complete;

  useEffect(() => {
    if (nextPlayer && !state.complete) AccessibilityInfo.announceForAccessibility(`${nextPlayer.name} to throw, bag ${state.throwsLogged + 1} of 8`);
    else if (state.complete) AccessibilityInfo.announceForAccessibility(`All 8 bags in. Raw ${state.rawA} to ${state.rawB}. Last look.`);
  }, [nextPlayer?.id, state.throwsLogged, state.complete]); // eslint-disable-line react-hooks/exhaustive-deps

  const submit = (bag: BagState) => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (sel) {
        const cause = linkToLast && lastThrow && lastThrow.seq > sel.throw.seq ? lastThrow.id : undefined;
        onChange(moveBag(draft, sel.throw.id, bag, newId(), newId(), cause));
        setSelected(null);
        setLinkToLast(false);
        haptic.confirm();
      } else if (!state.complete) {
        onChange(logThrow(draft, bag, newId(), newId()));
        haptic.tap();
      }
    } catch {
      haptic.warn();
    } finally {
      setTimeout(() => (busy.current = false), 150);
    }
  };

  const onTap = (p: BoardPoint, inHole: boolean) => submit(inHole ? { result: 'hole' } : { result: 'board', point: p });
  const preview = previewQuick(state.rawA, state.rawB, match.nextOpener);
  const inputsOff = state.complete && !sel;

  return (
    <View style={{ gap: space.md }}>
      {sel ? (
        <ThrowBanner title={`Editing bag ${sel.throw.seq + 1}`} sub="Tap the board, Hole or Off · shooter stays" />
      ) : state.complete ? (
        <ThrowBanner title="Last look" sub="All 8 bags in" filled={8} />
      ) : (
        <ThrowBanner title={`${nextPlayer?.name ?? ''} throws`} sub={`Bag ${state.throwsLogged + 1} of 8`} filled={state.throwsLogged} />
      )}

      <Board
        bags={state.bags}
        flipped={flipped}
        markerFor={markerFor}
        selectedBagId={selected}
        onTap={inputsOff ? undefined : onTap}
        onSelectBag={(id) => {
          haptic.tap();
          setSelected((s) => (s === id ? null : id));
        }}
        maxHeight={400}
      />

      <Row>
        <Button label="Hole" icon="◎" size="xl" kind="primary" style={{ flex: 1 }} onPress={() => submit({ result: 'hole' })} disabled={inputsOff} />
        <Button label={sel ? 'Off' : 'Miss'} icon="✕" size="xl" kind="secondary" style={{ flex: 1 }} onPress={() => submit({ result: 'miss' })} disabled={inputsOff} />
      </Row>
      <Row>
        <Button label="Undo" icon="↺" kind="outline" style={{ flex: 1 }} onPress={onUndo} accessibilityHint="Restores the previous state and thrower" />
        <Button label={showReview && !state.complete ? 'Hide review' : 'Review Round'} icon="☰" kind="outline" style={{ flex: 1.4 }} onPress={() => setReview((v) => !v)} />
      </Row>

      {sel && lastThrow && lastThrow.seq > sel.throw.seq && (
        <Button
          kind={linkToLast ? 'accent' : 'outline'}
          label={linkToLast ? `Moved by bag ${lastThrow.seq + 1} ✓` : `I saw bag ${lastThrow.seq + 1} move it`}
          onPress={() => setLinkToLast((v) => !v)}
          accessibilityHint="Optionally link this movement to the throw that caused it"
        />
      )}
      {sel && <Button kind="ghost" label="Cancel edit" onPress={() => setSelected(null)} />}

      {showReview && (
        <Card>
          <T v="heading">Round review</T>
          <T v="caption" color={colors.muted}>
            Tap any bag to reposition it or set it to Hole / Off. * = moved after landing.
          </T>
          <Row style={{ flexWrap: 'wrap', gap: space.sm }}>
            {state.bags.map((b) => (
              <Button
                key={b.throw.id}
                kind={b.throw.id === selected ? 'accent' : 'outline'}
                label={`${b.throw.seq + 1}·${draft.config.sideNames[b.throw.side].split(' ')[0]} ${b.final.result}${b.moves.length ? '*' : ''}`}
                onPress={() => setSelected((s) => (s === b.throw.id ? null : b.throw.id))}
              />
            ))}
            {state.bags.length === 0 && <T color={colors.muted}>No bags yet</T>}
          </Row>
          <T v="heading">
            Raw {state.rawA} – {state.rawB}
            {preview && preview.winner ? `  ·  +${preview.pointsA || preview.pointsB} ${draft.config.sideNames[preview.winner]}` : preview ? '  ·  cancels' : ''}
          </T>
          {state.complete && !sel && <Button size="lg" label="Confirm round" onPress={onFinish} />}
        </Card>
      )}

      <Row>
        <Button kind="ghost" label="Foul" style={{ flex: 1 }} onPress={() => submit({ result: 'foul' })} disabled={inputsOff || !!sel} accessibilityHint="Logs a foul bag, scores zero" />
        <Button kind="ghost" label={flipped ? 'Flip: on' : 'Flip View'} style={{ flex: 1 }} onPress={onToggleFlip} accessibilityHint="Rotates the drawing only" />
        <Button kind="ghost" label="Spots" style={{ flex: 1 }} onPress={() => setA11ySpots((v) => !v)} accessibilityHint="Log board bags by area instead of a precise tap" />
      </Row>
      {a11ySpots && (
        <Card>
          <T v="label">Log a board bag by area</T>
          {ACCESSIBLE_SPOTS.map((s) => (
            <Button key={s.label} kind="outline" label={s.label} onPress={() => submit({ result: 'board', point: s.point })} disabled={inputsOff} />
          ))}
        </Card>
      )}
    </View>
  );
}
