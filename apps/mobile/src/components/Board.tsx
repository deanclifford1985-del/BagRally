import React, { useState } from 'react';
import { Pressable, View, type LayoutChangeEvent } from 'react-native';
import Svg, { Circle, Ellipse, G, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import {
  BLOCKER_ZONE_V1,
  BOARD,
  HOLE_FRONT_Y,
  fromDisplay,
  isInHole,
  toDisplay,
  type BagView,
  type BoardPoint,
  type MarkerShape,
  type Side,
} from '@bagrally/shared';
import { colors } from '@/theme/tokens';

export interface BoardProps {
  bags: BagView[];
  flipped: boolean;
  markerFor: (side: Side) => MarkerShape;
  selectedBagId?: string | null;
  showZone?: boolean;
  /** Canonical coordinates; inHole is true when the tap landed inside the hole. */
  onTap?: (p: BoardPoint, inHole: boolean) => void;
  onSelectBag?: (bagId: string) => void;
  /** Width in points; height is 2× (board is 24" × 48"). */
  maxHeight?: number;
}

const ASPECT = BOARD.lengthIn / BOARD.widthIn;

/**
 * Top-down board. The board and all markers stay put while throwers rotate.
 * Flip View rotates the drawing only; taps are mapped back to canonical coordinates.
 */
export function Board({ bags, flipped, markerFor, selectedBagId, showZone, onTap, onSelectBag, maxHeight = 460 }: BoardProps) {
  const [w, setW] = useState(0);
  const onLayout = (e: LayoutChangeEvent) => setW(Math.min(e.nativeEvent.layout.width, maxHeight / ASPECT));
  const h = w * ASPECT;
  const px = (p: BoardPoint) => {
    const d = toDisplay(p, flipped);
    return { x: d.x * w, y: d.y * h };
  };
  const hole = px({ x: BOARD.hole.x, y: BOARD.hole.y });
  const z0 = px({ x: BOARD.hole.x - BLOCKER_ZONE_V1.halfWidth, y: HOLE_FRONT_Y });
  const z1 = px({ x: BOARD.hole.x + BLOCKER_ZONE_V1.halfWidth, y: HOLE_FRONT_Y + BLOCKER_ZONE_V1.depth });
  const bagR = Math.max(14, w * 0.075);

  const onBoard = bags.filter((b) => b.final.result === 'board' && b.final.point);

  return (
    <View onLayout={onLayout} style={{ width: '100%', alignItems: 'center' }}>
      {w > 0 && (
        <Pressable
          accessible={false}
          onPress={(e) => {
            if (!onTap) return;
            const d = { x: e.nativeEvent.locationX / w, y: e.nativeEvent.locationY / h };
            const p = fromDisplay({ x: clamp01(d.x), y: clamp01(d.y) }, flipped);
            onTap(p, isInHole(p));
          }}
          style={{ width: w, height: h }}
        >
          <Svg width={w} height={h}>
            <Rect x={0} y={0} width={w} height={h} rx={6} fill={colors.board} stroke={colors.boardEdge} strokeWidth={4} />
            {showZone && (
              <Rect
                x={Math.min(z0.x, z1.x)}
                y={Math.min(z0.y, z1.y)}
                width={Math.abs(z1.x - z0.x)}
                height={Math.abs(z1.y - z0.y)}
                fill={colors.zone}
                stroke={colors.sideB}
                strokeDasharray="6 6"
                strokeWidth={1.5}
              />
            )}
            <Ellipse cx={hole.x} cy={hole.y} rx={BOARD.hole.rx * w} ry={BOARD.hole.ry * h} fill={colors.hole} />
            <SvgText x={w / 2} y={flipped ? 20 : h - 10} fontSize={12} fill={colors.inkSoft} textAnchor="middle">
              pitcher's end
            </SvgText>
          </Svg>
          {/* Markers as separate pressables so each bag is selectable and labelled. */}
          {onBoard.map((b) => {
            const c = px(b.final.point!);
            const selected = b.throw.id === selectedBagId;
            const moved = b.moves.length > 0;
            return (
              <Pressable
                key={b.throw.id}
                accessibilityRole="button"
                accessibilityLabel={`Bag ${b.throw.seq + 1}, side ${b.throw.side}${moved ? ', moved' : ''}. Double tap to edit.`}
                onPress={() => onSelectBag?.(b.throw.id)}
                hitSlop={6}
                style={{ position: 'absolute', left: c.x - bagR, top: c.y - bagR, width: bagR * 2, height: bagR * 2 }}
              >
                <BagMarker side={b.throw.side} shape={markerFor(b.throw.side)} n={b.throw.seq + 1} r={bagR} selected={selected} />
              </Pressable>
            );
          })}
        </Pressable>
      )}
    </View>
  );
}

export function BagMarker({ side, shape, n, r, selected }: { side: Side; shape: MarkerShape; n: number; r: number; selected?: boolean }) {
  const fill = side === 'A' ? colors.sideA : colors.sideB;
  const d = r * 2;
  const stroke = selected ? colors.accent : '#141210';
  const sw = selected ? 4 : 2;
  return (
    <Svg width={d} height={d}>
      <G>
        {shape === 'circle' && <Circle cx={r} cy={r} r={r - 3} fill={fill} stroke={stroke} strokeWidth={sw} />}
        {shape === 'square' && <Rect x={3} y={3} width={d - 6} height={d - 6} rx={3} fill={fill} stroke={stroke} strokeWidth={sw} />}
        {shape === 'triangle' && <Polygon points={`${r},3 ${d - 3},${d - 3} 3,${d - 3}`} fill={fill} stroke={stroke} strokeWidth={sw} />}
        {shape === 'diamond' && <Polygon points={`${r},3 ${d - 3},${r} ${r},${d - 3} 3,${r}`} fill={fill} stroke={stroke} strokeWidth={sw} />}
        <SvgText x={r} y={r + r * 0.32} fontSize={r * 0.9} fontWeight="800" fill={side === 'A' ? colors.sideInkA : colors.sideInkB} textAnchor="middle">
          {n}
        </SvgText>
      </G>
    </Svg>
  );
}

const clamp01 = (v: number) => Math.max(0, Math.min(1, v));

/** Representative positions for accessible (non-precise) board entry. */
export const ACCESSIBLE_SPOTS: Array<{ label: string; point: BoardPoint }> = [
  { label: 'Blocker lane, in front of the hole', point: { x: 0.5, y: HOLE_FRONT_Y + 0.08 } },
  { label: 'Beside the hole', point: { x: 0.25, y: BOARD.hole.y } },
  { label: 'Behind the hole', point: { x: 0.5, y: 0.06 } },
  { label: 'Short, front of board', point: { x: 0.5, y: 0.85 } },
  { label: 'Left side', point: { x: 0.12, y: 0.55 } },
  { label: 'Right side', point: { x: 0.88, y: 0.55 } },
];
