import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { ACHIEVABLE_RAW_TOTALS, bagCombosFor, previewQuick, type Side } from '@bagrally/shared';
import { colors, font, hit, radius, space } from '@/theme/tokens';
import { haptic } from '@/lib/haptics';
import { Button, Marker, Row, T, sideColor } from './ui';

/**
 * Quick Score: each side's final raw round total with big one-handed steppers.
 * The stepper only lands on achievable four-bag totals (11 is skipped).
 */
export function QuickScore({
  names,
  opener,
  initial,
  confirmLabel = 'Confirm round',
  onConfirm,
}: {
  names: Record<Side, string>;
  opener: Side;
  initial?: { rawA: number; rawB: number };
  confirmLabel?: string;
  onConfirm: (rawA: number, rawB: number) => void;
}) {
  const [raw, setRaw] = useState<Record<Side, number>>({ A: initial?.rawA ?? 0, B: initial?.rawB ?? 0 });
  const preview = previewQuick(raw.A, raw.B, opener);
  const step = (side: Side, dir: 1 | -1) => {
    const i = ACHIEVABLE_RAW_TOTALS.indexOf(raw[side]);
    const next = ACHIEVABLE_RAW_TOTALS[Math.max(0, Math.min(ACHIEVABLE_RAW_TOTALS.length - 1, i + dir))]!;
    if (next !== raw[side]) haptic.tap();
    setRaw((r) => ({ ...r, [side]: next }));
  };

  const result =
    !preview ? 'Not a possible total' : preview.winner === null ? 'Cancels out — no points' : `+${preview.winner === 'A' ? preview.pointsA : preview.pointsB} to ${names[preview.winner]}`;

  return (
    <View style={{ gap: space.md }}>
      <Row style={{ alignItems: 'stretch' }}>
        {(['A', 'B'] as Side[]).map((side) => (
          <View key={side} style={{ flex: 1, gap: space.sm, backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.md, borderWidth: 3, borderColor: sideColor(side) }}>
            <Row style={{ justifyContent: 'center' }}>
              <Marker shape={side === 'A' ? 'circle' : 'square'} color={sideColor(side)} size={18} />
              <T v="label" numberOfLines={1} style={{ flexShrink: 1 }}>
                {names[side]}
              </T>
            </Row>
            <T
              accessibilityRole="adjustable"
              accessibilityLabel={`${names[side]} raw total`}
              accessibilityValue={{ text: String(raw[side]) }}
              accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
              onAccessibilityAction={(e) => step(side, e.nativeEvent.actionName === 'increment' ? 1 : -1)}
              style={[font.score, font.mono, { textAlign: 'center', color: colors.ink }]}
            >
              {raw[side]}
            </T>
            <T v="caption" color={colors.muted} style={{ textAlign: 'center' }}>
              {bagCombosFor(raw[side]).map((c) => `${c.holes}×hole ${c.boards}×board`).join(' or ')}
            </T>
            <Row>
              <StepButton label="−" a11y={`Lower ${names[side]} total`} onPress={() => step(side, -1)} />
              <StepButton label="+" a11y={`Raise ${names[side]} total`} onPress={() => step(side, 1)} />
            </Row>
          </View>
        ))}
      </Row>
      <View accessibilityLiveRegion="polite" style={{ alignItems: 'center', minHeight: 32 }}>
        <T v="heading">{`${raw.A} – ${raw.B}  ·  ${result}`}</T>
      </View>
      <Button
        label={confirmLabel}
        size="lg"
        disabled={!preview}
        onPress={() => {
          haptic.confirm();
          onConfirm(raw.A, raw.B);
          setRaw({ A: 0, B: 0 });
        }}
      />
    </View>
  );
}

function StepButton({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      onPress={onPress}
      style={({ pressed }) => ({
        flex: 1,
        minHeight: hit.giant,
        borderRadius: radius.md,
        backgroundColor: pressed ? colors.border : colors.surfaceAlt,
        alignItems: 'center',
        justifyContent: 'center',
      })}
    >
      <T style={{ fontSize: 44, fontWeight: '900' }}>{label}</T>
    </Pressable>
  );
}
