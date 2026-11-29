/** Fails if any skin pairs text and background below WCAG thresholds. Run: npx tsx scripts/check-contrast.ts */
import { SKINS } from '../src/theme/skins';

const lum = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r! + 0.7152 * g! + 0.0722 * b!;
};
export const ratio = (a: string, b: string) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x! + 0.05) / (y! + 0.05);
};

// [text, background, minimum]; buttons/banners use large bold text (WCAG large = 3:1, we require 4.5 for body).
const PAIRS: Array<[string, string, number]> = [
  ['ink', 'bg', 7], ['ink', 'surface', 7], ['inkSoft', 'surface', 4.5], ['muted', 'bg', 4.5], ['muted', 'surface', 4.5],
  ['panelInk', 'panel', 4.5], ['primaryInk', 'primary', 4.5], ['secondaryInk', 'secondary', 4.5], ['accentInk', 'accent', 4.5],
  ['sideInkA', 'sideA', 4.5], ['sideInkB', 'sideB', 4.5], ['highlightInk', 'highlight', 4.5], ['successInk', 'success', 4.5],
  ['danger', 'surface', 4.5], ['statProvisional', 'surface', 3],
];
let failed = 0;
for (const s of SKINS) {
  for (const [t, b, min] of PAIRS) {
    const c = s.colors as unknown as Record<string, string>;
    const r = ratio(c[t]!, c[b]!);
    if (r < min) {
      failed++;
      console.log(`${s.name.padEnd(16)} ${t} on ${b}: ${r.toFixed(2)} < ${min}`);
    }
  }
}
console.log(failed ? `${failed} contrast issue(s)` : `All ${SKINS.length} skins pass contrast checks`);
process.exitCode = failed ? 1 : 0;
