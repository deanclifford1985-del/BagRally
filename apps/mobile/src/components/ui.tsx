import React from 'react';
import { Pressable, ScrollView, Text, View, type PressableProps, type TextProps, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Polygon, Rect } from 'react-native-svg';
import type { MarkerShape, Side } from '@bagrally/shared';
import { activeSkin, colors, displayStyle, font, hit, radius, space } from '@/theme/tokens';
import { haptic } from '@/lib/haptics';

/*
 * Every color here is read at render time from the live skin tokens; there are
 * no StyleSheet.create color captures, so a skin change (which remounts the tree)
 * restyles every component.
 */

export function Screen({ children, scroll = true, style }: { children: React.ReactNode; scroll?: boolean; style?: ViewStyle }) {
  const inner = <View style={[{ padding: space.lg, gap: space.lg }, style]}>{children}</View>;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'left', 'right']}>
      {scroll ? <ScrollView contentInsetAdjustmentBehavior="automatic">{inner}</ScrollView> : inner}
    </SafeAreaView>
  );
}

type Variant = 'title' | 'heading' | 'body' | 'label' | 'caption';
export function T({ v = 'body', color, style, ...rest }: TextProps & { v?: Variant; color?: string }) {
  return <Text allowFontScaling maxFontSizeMultiplier={2} style={[font[v], { color: color ?? colors.ink }, style]} {...rest} />;
}

/** Branded heading: skin font, italic/uppercase per skin ("Riley throws", "Global Leaderboard"). */
export function Display({ size = 30, color, style, ...rest }: TextProps & { size?: number; color?: string }) {
  return (
    <Text
      allowFontScaling
      maxFontSizeMultiplier={1.6}
      style={[{ fontSize: size, fontWeight: '900', color: color ?? colors.ink, letterSpacing: -0.5 }, displayStyle, style]}
      {...rest}
    />
  );
}

export type ButtonKind = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost' | 'accent';
export function Button({
  label,
  onPress,
  kind = 'primary',
  size = 'md',
  disabled,
  accessibilityHint,
  style,
  icon,
}: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  size?: 'md' | 'lg' | 'xl';
  disabled?: boolean;
  accessibilityHint?: string;
  style?: ViewStyle;
  icon?: string;
}) {
  const bg = { primary: colors.primary, secondary: colors.secondary, accent: colors.accent, danger: colors.danger, outline: colors.surface, ghost: 'transparent' }[kind];
  const fg = { primary: colors.primaryInk, secondary: colors.secondaryInk, accent: colors.accentInk, danger: '#FFFFFF', outline: colors.ink, ghost: colors.ink }[kind];
  const minHeight = size === 'xl' ? hit.giant - 16 : size === 'lg' ? hit.primary : hit.min;
  const bordered = kind === 'outline' || kind === 'ghost' || (kind === 'secondary' && colors.secondary === colors.surface);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        haptic.tap();
        onPress();
      }}
      style={({ pressed }) => [
        {
          borderRadius: radius.md,
          paddingHorizontal: space.lg,
          alignItems: 'center',
          justifyContent: 'center',
          flexDirection: 'row',
          gap: space.sm,
          backgroundColor: bg,
          minHeight,
          opacity: disabled ? 0.4 : pressed ? 0.82 : 1,
          transform: [{ scale: pressed ? 0.98 : 1 }],
          borderWidth: bordered ? 2 : 0,
          borderColor: kind === 'secondary' ? colors.secondaryInk : colors.border,
        },
        style,
      ]}
    >
      {icon ? (
        <Text style={{ color: fg, fontSize: size === 'xl' ? 24 : 17, fontWeight: '900' }} accessible={false}>
          {icon}
        </Text>
      ) : null}
      {size === 'xl' ? (
        <Display size={30} color={fg}>
          {label}
        </Display>
      ) : (
        <T v={size === 'lg' ? 'heading' : 'label'} color={fg}>
          {label}
        </T>
      )}
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border, gap: space.md }, style]}>{children}</View>;
}

export function Segmented<V extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: Array<{ value: V; label: string }>;
  value: V;
  onChange: (v: V) => void;
  label: string;
}) {
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label} style={{ flexDirection: 'row', backgroundColor: colors.surfaceAlt, borderRadius: radius.md, padding: 4, gap: 4, borderWidth: 1, borderColor: colors.border }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <Pressable
            key={o.value}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            accessibilityState={{ selected: on }}
            onPress={() => {
              haptic.tap();
              onChange(o.value);
            }}
            style={{ flex: 1, minHeight: hit.min, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center', paddingHorizontal: space.sm, backgroundColor: on ? colors.accent : 'transparent' }}
          >
            <T v="label" color={on ? colors.accentInk : colors.ink} style={{ fontWeight: on ? '800' : '600' }}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export const sideColor = (side: Side) => (side === 'A' ? colors.sideA : colors.sideB);
export const sideInk = (side: Side) => (side === 'A' ? colors.sideInkA : colors.sideInkB);

/** Shape + color, so the active player never relies on color alone. */
export function Marker({ shape, color, size = 22, label }: { shape: MarkerShape; color: string; size?: number; label?: string }) {
  const h = size / 2;
  const stroke = activeSkin.dark ? '#FFFFFF' : '#141210';
  return (
    <Svg width={size} height={size} accessibilityLabel={label}>
      {shape === 'circle' && <Circle cx={h} cy={h} r={h - 2} fill={color} stroke={stroke} strokeWidth={2} />}
      {shape === 'square' && <Rect x={2} y={2} width={size - 4} height={size - 4} fill={color} stroke={stroke} strokeWidth={2} />}
      {shape === 'triangle' && <Polygon points={`${h},2 ${size - 2},${size - 2} 2,${size - 2}`} fill={color} stroke={stroke} strokeWidth={2} />}
      {shape === 'diamond' && <Polygon points={`${h},2 ${size - 2},${h} ${h},${size - 2} 2,${h}`} fill={color} stroke={stroke} strokeWidth={2} />}
    </Svg>
  );
}

export function Row({ children, style }: { children: React.ReactNode; style?: ViewStyle }) {
  return <View style={[{ flexDirection: 'row', alignItems: 'center', gap: space.md }, style]}>{children}</View>;
}

export function Empty({ title, body, action }: { title: string; body: string; action?: React.ReactNode }) {
  return (
    <Card style={{ alignItems: 'center', gap: space.sm, paddingVertical: space.xxl }}>
      <T v="heading">{title}</T>
      <T color={colors.muted} style={{ textAlign: 'center' }}>
        {body}
      </T>
      {action}
    </Card>
  );
}

export function PressRow({ label, detail, onPress, ...rest }: { label: string; detail?: string; onPress: () => void } & PressableProps) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={detail ? `${label}, ${detail}` : label}
      onPress={onPress}
      style={{ minHeight: hit.min + 8, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, borderBottomWidth: 1, borderBottomColor: colors.border }}
      {...rest}
    >
      <T v="label" style={{ flex: 1 }}>
        {label}
      </T>
      {detail ? <T color={colors.muted}>{detail}</T> : null}
      <T color={colors.muted}>›</T>
    </Pressable>
  );
}

/** App header: BagRally wordmark + equipped skin badge (as in the catalog). */
export function AppHeader({ right }: { right?: React.ReactNode }) {
  return (
    <Row style={{ justifyContent: 'space-between' }}>
      <View accessibilityRole="header" accessibilityLabel="BagRally">
        <Display size={30}>BagRally</Display>
        <View style={{ height: 3, width: 64, backgroundColor: colors.accent, borderRadius: 2, marginTop: -2 }} />
      </View>
      {right ?? (
        <View style={{ borderWidth: 1.5, borderColor: colors.highlight === colors.surface ? colors.accent : colors.highlight, borderRadius: radius.pill, paddingHorizontal: space.md, paddingVertical: 4 }}>
          <T v="caption" style={[displayStyle, { fontWeight: '800' }]} color={colors.ink}>
            {String(activeSkin.number).padStart(2, '0')} {activeSkin.name.toUpperCase()}
          </T>
        </View>
      )}
    </Row>
  );
}

/** "Dean 12 | Round 5 | Riley 8" scoreboard panel. Active opener gets a shape marker + thick edge. */
export function Scoreboard({
  names,
  scores,
  round,
  active,
  markers,
}: {
  names: Record<Side, string>;
  scores: Record<Side, number>;
  round: number | string;
  active: Side | null;
  markers: Record<Side, MarkerShape>;
}) {
  const cell = (side: Side) => {
    const on = active === side;
    return (
      <View
        accessible
        accessibilityLabel={`${names[side]}, ${scores[side]} points${on ? ', opens this round' : ''}`}
        style={{ flex: 1.3, alignItems: 'center', paddingVertical: space.sm, borderRadius: radius.md, backgroundColor: on ? sideColor(side) : 'transparent', borderWidth: 2, borderColor: sideColor(side) }}
      >
        <Row style={{ gap: 6 }}>
          <Marker shape={markers[side]} color={on ? sideInk(side) : sideColor(side)} size={14} />
          <T v="label" numberOfLines={1} color={on ? sideInk(side) : colors.panelInk} style={{ maxWidth: 110 }}>
            {names[side]}
          </T>
        </Row>
        <Text style={[font.mono, { fontSize: 44, fontWeight: '900', color: on ? sideInk(side) : colors.panelInk }]}>{scores[side]}</Text>
      </View>
    );
  };
  return (
    <View style={{ flexDirection: 'row', gap: space.sm, backgroundColor: colors.panel, padding: space.sm, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.border }}>
      {cell('A')}
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
        <T v="caption" color={colors.panelInk}>
          Round
        </T>
        <Text style={[font.mono, { fontSize: 32, fontWeight: '900', color: colors.panelInk }]}>{round}</Text>
      </View>
      {cell('B')}
    </View>
  );
}

/** "Riley throws" banner + "Bag 4 of 8" progress dots. */
export function ThrowBanner({ title, sub, filled, total = 8 }: { title: string; sub?: string; filled?: number; total?: number }) {
  return (
    <View style={{ gap: space.xs, alignItems: 'center' }}>
      <View style={{ alignSelf: 'stretch', backgroundColor: colors.accent, borderRadius: radius.md, paddingVertical: space.sm, paddingHorizontal: space.lg, transform: [{ skewX: activeSkin.type.italicDisplay ? '-8deg' : '0deg' }] }}>
        <Display size={28} color={colors.accentInk} style={{ textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit>
          {title}
        </Display>
      </View>
      {sub !== undefined && (
        <Row style={{ gap: space.sm }}>
          <T v="label">{sub}</T>
          {filled !== undefined && (
            <Row style={{ gap: 5 }}>
              {Array.from({ length: total }, (_, i) => (
                <View key={i} style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: i < filled ? colors.accent : colors.border }} />
              ))}
            </Row>
          )}
        </Row>
      )}
    </View>
  );
}

/** Leaderboard-style banner ("GLOBAL LEADERBOARD"). */
export function Banner({ kicker, title }: { kicker?: string; title: string }) {
  return (
    <View style={{ backgroundColor: colors.panel, borderRadius: radius.lg, padding: space.lg, borderWidth: 1, borderColor: colors.border, overflow: 'hidden' }}>
      {kicker && (
        <T v="caption" color={colors.panelInk} style={{ letterSpacing: 2, fontWeight: '800' }}>
          {kicker}
        </T>
      )}
      <Display size={30} color={colors.panelInk}>
        {title}
      </Display>
      <View style={{ position: 'absolute', right: 18, top: -10, bottom: -10, width: 10, backgroundColor: colors.accent, transform: [{ skewX: '-20deg' }] }} />
      <View style={{ position: 'absolute', right: 36, top: -10, bottom: -10, width: 10, backgroundColor: colors.accent, opacity: 0.6, transform: [{ skewX: '-20deg' }] }} />
    </View>
  );
}
