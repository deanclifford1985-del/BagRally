import React from 'react';
import { Text, View } from 'react-native';
import Svg, { Ellipse, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import type { Skin } from '@/theme/skins';

/**
 * Self-contained preview drawn with a given skin's colors (not the equipped
 * skin), so players can see any skin before buying it. Sample data only.
 */
export function SkinPreview({ skin, compact = false }: { skin: Skin; compact?: boolean }) {
  const c = skin.colors;
  const disp = { fontFamily: skin.type.display, fontStyle: skin.type.italicDisplay ? ('italic' as const) : ('normal' as const), fontWeight: '900' as const };
  const up = (s: string) => (skin.type.upperDisplay ? s.toUpperCase() : s);
  const scale = compact ? 0.62 : 1;
  const W = 260 * scale;
  return (
    <View
      accessible
      accessibilityLabel={`${skin.name} preview: ${skin.tagline} Sample score Dean 12, Riley 8.`}
      style={{ width: W, backgroundColor: c.bg, borderRadius: 26 * scale, padding: 12 * scale, gap: 8 * scale, borderWidth: 3, borderColor: '#111' }}
    >
      <Text style={[disp, { color: c.ink, fontSize: 20 * scale }]}>BagRally</Text>
      <View style={{ flexDirection: 'row', backgroundColor: c.panel, borderRadius: 10 * scale, padding: 4 * scale, gap: 4 * scale, borderWidth: 1, borderColor: c.border }}>
        {[
          ['Dean', '12', c.sideA, c.sideInkA, true],
          ['Round', '5', 'transparent', c.panelInk, false],
          ['Riley', '8', 'transparent', c.panelInk, false],
        ].map(([n, v, bg, ink, on], i) => (
          <View key={i} style={{ flex: 1, alignItems: 'center', backgroundColor: bg as string, borderRadius: 7 * scale, borderWidth: i === 1 ? 0 : 1.5, borderColor: i === 2 ? c.sideB : c.sideA, paddingVertical: 2 }}>
            <Text style={{ color: ink as string, fontSize: 10 * scale, fontWeight: '700' }}>{n as string}</Text>
            <Text style={{ color: (on ? ink : c.panelInk) as string, fontSize: 20 * scale, fontWeight: '900' }}>{v as string}</Text>
          </View>
        ))}
      </View>
      <View style={{ backgroundColor: c.accent, borderRadius: 8 * scale, paddingVertical: 4 * scale, transform: [{ skewX: skin.type.italicDisplay ? '-8deg' : '0deg' }] }}>
        <Text style={[disp, { color: c.accentInk, fontSize: 16 * scale, textAlign: 'center' }]}>{up('Riley throws')}</Text>
      </View>
      <View style={{ alignItems: 'center' }}>
        <Svg width={90 * scale} height={150 * scale}>
          <Rect width={90 * scale} height={150 * scale} rx={4} fill={c.board} stroke={c.boardEdge} strokeWidth={3} />
          <Ellipse cx={45 * scale} cy={28 * scale} rx={11 * scale} ry={11 * scale} fill={c.hole} />
          {[
            [30, 70, c.sideA, c.sideInkA, '1'],
            [58, 95, c.sideB, c.sideInkB, '2'],
            [34, 120, c.sideA, c.sideInkA, '3'],
          ].map(([x, y, f, ink, n]) => (
            <React.Fragment key={n as string}>
              <Polygon
                points={`${(x as number) * scale},${((y as number) - 9) * scale} ${((x as number) + 9) * scale},${(y as number) * scale} ${(x as number) * scale},${((y as number) + 9) * scale} ${((x as number) - 9) * scale},${(y as number) * scale}`}
                fill={f as string}
                stroke="#111"
                strokeWidth={1.5}
              />
              <SvgText x={(x as number) * scale} y={((y as number) + 4) * scale} fontSize={10 * scale} fontWeight="800" fill={ink as string} textAnchor="middle">
                {n as string}
              </SvgText>
            </React.Fragment>
          ))}
        </Svg>
      </View>
      <View style={{ flexDirection: 'row', gap: 6 * scale }}>
        <View style={{ flex: 1, backgroundColor: c.primary, borderRadius: 9 * scale, paddingVertical: 6 * scale, alignItems: 'center' }}>
          <Text style={[disp, { color: c.primaryInk, fontSize: 16 * scale }]}>{up('Hole')}</Text>
        </View>
        <View style={{ flex: 1, backgroundColor: c.secondary, borderRadius: 9 * scale, paddingVertical: 6 * scale, alignItems: 'center', borderWidth: c.secondary === c.surface || c.secondary === c.bg ? 1.5 : 0, borderColor: c.secondaryInk }}>
          <Text style={[disp, { color: c.secondaryInk, fontSize: 16 * scale }]}>{up('Miss')}</Text>
        </View>
      </View>
    </View>
  );
}
