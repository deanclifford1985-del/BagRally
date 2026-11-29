/**
 * Live theme tokens. `colors` and `font` are swapped in place by applySkin();
 * the root remounts the tree on skin change so every screen re-reads them.
 * Skins only change appearance; spacing and hit targets are shared so the
 * layout (and accessibility) is identical in every skin.
 *
 * Rules every skin must keep:
 *  - Body text ≥ 4.5:1 contrast; scoring text is large and bold.
 *  - Side A / Side B always paired with a marker shape, never color alone.
 *  - Primary scoring hit targets ≥ 64pt; nothing interactive < 44pt.
 */
import { DEFAULT_SKIN, skinById, type Skin, type SkinColors, type SkinId } from './skins';

export const colors: SkinColors = { ...skinById(DEFAULT_SKIN).colors };

const base = {
  family: undefined as string | undefined,
  display: { fontSize: 64, fontWeight: '800' as const, letterSpacing: -1 },
  score: { fontSize: 88, fontWeight: '900' as const, letterSpacing: -2 },
  title: { fontSize: 28, fontWeight: '800' as const },
  heading: { fontSize: 20, fontWeight: '700' as const },
  body: { fontSize: 17, fontWeight: '400' as const },
  label: { fontSize: 15, fontWeight: '600' as const },
  caption: { fontSize: 13, fontWeight: '500' as const },
  mono: { fontVariant: ['tabular-nums'] as Array<'tabular-nums'> },
};
export const font = { ...base };

/** Style for big branded headings ("Riley throws", "GLOBAL LEADERBOARD", wordmark). */
export const displayStyle = {
  fontFamily: undefined as string | undefined,
  fontStyle: 'italic' as 'italic' | 'normal',
  textTransform: 'none' as 'none' | 'uppercase',
};

export let activeSkin: Skin = skinById(DEFAULT_SKIN);

export function applySkin(id: SkinId | string | undefined) {
  const s = skinById(id);
  activeSkin = s;
  Object.assign(colors, s.colors);
  displayStyle.fontFamily = s.type.display;
  displayStyle.fontStyle = s.type.italicDisplay ? 'italic' : 'normal';
  displayStyle.textTransform = s.type.upperDisplay ? 'uppercase' : 'none';
  return s;
}

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };
export const radius = { sm: 8, md: 14, lg: 22, pill: 999 };
export const hit = { min: 44, primary: 64, giant: 88 };
