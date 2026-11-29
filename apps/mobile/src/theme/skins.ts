/**
 * BagRally skins — from the Skin Catalog (10 skins). Colors were sampled from the
 * concept sheets, then nudged where needed to keep text contrast readable in
 * sunlight (see scripts/check-contrast in the README).
 *
 * Pro Tour is included and equipped on first launch. The other nine are $0.99
 * non-consumable in-app purchases. Skins are purely cosmetic: they never change
 * scoring, stats or rankings.
 */

export type SkinId =
  | 'pro-tour'
  | 'court-classic'
  | 'friday-night'
  | 'high-noon'
  | 'backyard-league'
  | 'court-blueprint'
  | 'clubhouse'
  | 'utility'
  | 'sunset-social'
  | 'defense-lab';

export interface SkinColors {
  bg: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  ink: string;
  inkSoft: string;
  muted: string;
  /** Header / scoreboard / banner panel */
  panel: string;
  panelInk: string;
  /** Hole button */
  primary: string;
  primaryInk: string;
  /** Miss button */
  secondary: string;
  secondaryInk: string;
  /** Active segmented control, "Riley throws" banner */
  accent: string;
  accentInk: string;
  /** Opener / Side A and Side B (always paired with a marker shape) */
  sideA: string;
  sideB: string;
  sideInkA: string;
  sideInkB: string;
  /** "Your rank" pinned bar */
  highlight: string;
  highlightInk: string;
  board: string;
  boardEdge: string;
  hole: string;
  zone: string;
  danger: string;
  success: string;
  successInk: string;
  statPrimary: string;
  statProvisional: string;
}

export interface SkinType {
  /** iOS font family for headings; undefined = San Francisco */
  display?: string;
  italicDisplay: boolean;
  upperDisplay: boolean;
}

export interface Skin {
  id: SkinId;
  number: number;
  name: string;
  tagline: string;
  /** App Store Connect product id; null for the included skin. */
  productId: string | null;
  priceFallback: string;
  dark: boolean;
  colors: SkinColors;
  type: SkinType;
}

const BUNDLE = 'com.bagrally.app';
const pid = (id: SkinId) => `${BUNDLE}.skin.${id.replace(/-/g, '_')}`;

const WOOD = { board: '#DDB57E', boardEdge: '#9C7240', hole: '#141210' };

export const SKINS: Skin[] = [
  {
    id: 'pro-tour',
    number: 5,
    name: 'Pro Tour',
    tagline: 'Broadcast navy, electric cyan and trophy gold.',
    productId: null,
    priceFallback: 'Included',
    dark: true,
    type: { italicDisplay: true, upperDisplay: false },
    colors: {
      bg: '#0A1930', surface: '#0F2443', surfaceAlt: '#163057', border: '#2A4D7D',
      ink: '#FFFFFF', inkSoft: '#D2DEEE', muted: '#9DB2CF',
      panel: '#061325', panelInk: '#FFFFFF',
      primary: '#F4C15D', primaryInk: '#0A1930',
      secondary: '#00C8E9', secondaryInk: '#04121F',
      accent: '#00C8E9', accentInk: '#04121F',
      sideA: '#F4C15D', sideB: '#00C8E9', sideInkA: '#0A1930', sideInkB: '#04121F',
      highlight: '#F4C15D', highlightInk: '#0A1930',
      ...WOOD, zone: 'rgba(0,200,233,0.18)',
      danger: '#FF6B6B', success: '#3DDC97', successInk: '#04121F',
      statPrimary: '#FFFFFF', statProvisional: '#F4C15D',
    },
  },
  {
    id: 'court-classic',
    number: 1,
    name: 'Court Classic',
    tagline: 'Cream courtside styling with cobalt and coral.',
    productId: pid('court-classic'),
    priceFallback: '$0.99',
    dark: false,
    type: { italicDisplay: true, upperDisplay: false },
    colors: {
      bg: '#FBF4EC', surface: '#FFFFFF', surfaceAlt: '#F3E7DA', border: '#E2D1BE',
      ink: '#14213D', inkSoft: '#36425C', muted: '#5F687D',
      panel: '#235AC1', panelInk: '#FFFFFF',
      primary: '#235AC1', primaryInk: '#FFFFFF',
      secondary: '#C8453A', secondaryInk: '#FFFFFF',
      accent: '#235AC1', accentInk: '#FFFFFF',
      sideA: '#235AC1', sideB: '#C8453A', sideInkA: '#FFFFFF', sideInkB: '#FFFFFF',
      highlight: '#FBE0D6', highlightInk: '#14213D',
      ...WOOD, zone: 'rgba(35,90,193,0.16)',
      danger: '#B3261E', success: '#1F7A3A', successInk: '#FFFFFF',
      statPrimary: '#14213D', statProvisional: '#A8521A',
    },
  },
  {
    id: 'friday-night',
    number: 2,
    name: 'Friday Night',
    tagline: 'Charcoal, lime and violet for evening play.',
    productId: pid('friday-night'),
    priceFallback: '$0.99',
    dark: true,
    type: { italicDisplay: true, upperDisplay: false },
    colors: {
      bg: '#18171B', surface: '#222126', surfaceAlt: '#2D2B32', border: '#423F48',
      ink: '#F5F5F5', inkSoft: '#D4D0DA', muted: '#A39DAE',
      panel: '#222126', panelInk: '#F5F5F5',
      primary: '#BFEB39', primaryInk: '#18171B',
      secondary: '#8A3CF2', secondaryInk: '#FFFFFF',
      accent: '#BFEB39', accentInk: '#18171B',
      sideA: '#BFEB39', sideB: '#A66BFF', sideInkA: '#18171B', sideInkB: '#18171B',
      highlight: '#BFEB39', highlightInk: '#18171B',
      ...WOOD, zone: 'rgba(191,235,57,0.18)',
      danger: '#FF6B6B', success: '#BFEB39', successInk: '#18171B',
      statPrimary: '#F5F5F5', statProvisional: '#BFEB39',
    },
  },
  {
    id: 'high-noon',
    number: 3,
    name: 'High Noon',
    tagline: 'Bright white, dark teal and orange for daytime games.',
    productId: pid('high-noon'),
    priceFallback: '$0.99',
    dark: false,
    type: { italicDisplay: true, upperDisplay: false },
    colors: {
      bg: '#FFFFFF', surface: '#FFFFFF', surfaceAlt: '#F1F4F3', border: '#D5DEDD',
      ink: '#0F1F21', inkSoft: '#2F4547', muted: '#566A6B',
      panel: '#0B5258', panelInk: '#FFFFFF',
      primary: '#0B5258', primaryInk: '#FFFFFF',
      secondary: '#BF5210', secondaryInk: '#FFFFFF',
      accent: '#BF5210', accentInk: '#FFFFFF',
      sideA: '#0B5258', sideB: '#BF5210', sideInkA: '#FFFFFF', sideInkB: '#FFFFFF',
      highlight: '#0B5258', highlightInk: '#FFFFFF',
      ...WOOD, zone: 'rgba(11,82,88,0.15)',
      danger: '#B3261E', success: '#0B5258', successInk: '#FFFFFF',
      statPrimary: '#0F1F21', statProvisional: '#B5500C',
    },
  },
  {
    id: 'backyard-league',
    number: 4,
    name: 'Backyard League',
    tagline: 'Warm tan and pine green with stitched varsity details.',
    productId: pid('backyard-league'),
    priceFallback: '$0.99',
    dark: false,
    type: { display: 'Georgia-Bold', italicDisplay: false, upperDisplay: false },
    colors: {
      bg: '#F2E3CC', surface: '#FBF3E4', surfaceAlt: '#EAD6B8', border: '#C9AE87',
      ink: '#1E2A20', inkSoft: '#3B4A3D', muted: '#5E6556',
      panel: '#294F3B', panelInk: '#FBF3E4',
      primary: '#294F3B', primaryInk: '#FBF3E4',
      secondary: '#A5422B', secondaryInk: '#FFFFFF',
      accent: '#A5422B', accentInk: '#FFFFFF',
      sideA: '#294F3B', sideB: '#A5422B', sideInkA: '#FBF3E4', sideInkB: '#FFFFFF',
      highlight: '#294F3B', highlightInk: '#FBF3E4',
      ...WOOD, zone: 'rgba(41,79,59,0.16)',
      danger: '#8E1B10', success: '#294F3B', successInk: '#FBF3E4',
      statPrimary: '#1E2A20', statProvisional: '#8A3A24',
    },
  },
  {
    id: 'court-blueprint',
    number: 6,
    name: 'Court Blueprint',
    tagline: 'Technical grid lines with icy blue and orange.',
    productId: pid('court-blueprint'),
    priceFallback: '$0.99',
    dark: true,
    type: { italicDisplay: false, upperDisplay: false },
    colors: {
      bg: '#0A2A4D', surface: '#0E3560', surfaceAlt: '#134070', border: '#4C86BD',
      ink: '#EEF6FF', inkSoft: '#C9DDF2', muted: '#9AB8D8',
      panel: '#082341', panelInk: '#EEF6FF',
      primary: '#FF842A', primaryInk: '#0A2A4D',
      secondary: '#134070', secondaryInk: '#EEF6FF',
      accent: '#FF842A', accentInk: '#0A2A4D',
      sideA: '#FF842A', sideB: '#8CCBF5', sideInkA: '#0A2A4D', sideInkB: '#0A2A4D',
      highlight: '#FF842A', highlightInk: '#0A2A4D',
      ...WOOD, zone: 'rgba(140,203,245,0.2)',
      danger: '#FF8A80', success: '#8CCBF5', successInk: '#0A2A4D',
      statPrimary: '#EEF6FF', statProvisional: '#FF842A',
    },
  },
  {
    id: 'clubhouse',
    number: 7,
    name: 'Clubhouse',
    tagline: 'Ivory, burgundy and muted green with classic type.',
    productId: pid('clubhouse'),
    priceFallback: '$0.99',
    dark: false,
    type: { display: 'Georgia-Bold', italicDisplay: false, upperDisplay: false },
    colors: {
      bg: '#F8F0E3', surface: '#FFFBF3', surfaceAlt: '#EFE3CF', border: '#D6C3A4',
      ink: '#2A1A14', inkSoft: '#4A3A32', muted: '#6B5D52',
      panel: '#365344', panelInk: '#FFFBF3',
      primary: '#365344', primaryInk: '#FFFBF3',
      secondary: '#FFFBF3', secondaryInk: '#70263A',
      accent: '#70263A', accentInk: '#FFFBF3',
      sideA: '#365344', sideB: '#70263A', sideInkA: '#FFFBF3', sideInkB: '#FFFBF3',
      highlight: '#EFE3CF', highlightInk: '#2A1A14',
      ...WOOD, zone: 'rgba(112,38,58,0.14)',
      danger: '#8E1B2C', success: '#365344', successInk: '#FFFBF3',
      statPrimary: '#2A1A14', statProvisional: '#70263A',
    },
  },
  {
    id: 'utility',
    number: 8,
    name: 'Utility',
    tagline: 'Slate and vivid yellow with bold scoring controls.',
    productId: pid('utility'),
    priceFallback: '$0.99',
    dark: true,
    type: { italicDisplay: true, upperDisplay: true },
    colors: {
      bg: '#1F2328', surface: '#2A2F35', surfaceAlt: '#343A41', border: '#4F5862',
      ink: '#F5F5F6', inkSoft: '#D3D7DC', muted: '#A2A9B2',
      panel: '#15181C', panelInk: '#F5F5F6',
      primary: '#F5DF16', primaryInk: '#111316',
      secondary: '#2A2F35', secondaryInk: '#F5DF16',
      accent: '#F5DF16', accentInk: '#111316',
      sideA: '#F5DF16', sideB: '#C9CED6', sideInkA: '#111316', sideInkB: '#111316',
      highlight: '#F5DF16', highlightInk: '#111316',
      ...WOOD, zone: 'rgba(245,223,22,0.18)',
      danger: '#FF7A70', success: '#F5DF16', successInk: '#111316',
      statPrimary: '#F5F5F6', statProvisional: '#F5DF16',
    },
  },
  {
    id: 'sunset-social',
    number: 9,
    name: 'Sunset Social',
    tagline: 'Apricot, indigo and orchid with sunset gradients.',
    productId: pid('sunset-social'),
    priceFallback: '$0.99',
    dark: false,
    type: { italicDisplay: true, upperDisplay: false },
    colors: {
      bg: '#FDE9DF', surface: '#FFF7F2', surfaceAlt: '#F8DCCF', border: '#E8BFAE',
      ink: '#2B1B3D', inkSoft: '#4A3A5C', muted: '#6E5F7A',
      panel: '#3B2A78', panelInk: '#FFFFFF',
      primary: '#F39679', primaryInk: '#2B1B3D',
      secondary: '#8A47AA', secondaryInk: '#FFFFFF',
      accent: '#3B2A78', accentInk: '#FFFFFF',
      sideA: '#3B2A78', sideB: '#8A47AA', sideInkA: '#FFFFFF', sideInkB: '#FFFFFF',
      highlight: '#3B2A78', highlightInk: '#FFFFFF',
      ...WOOD, zone: 'rgba(59,42,120,0.14)',
      danger: '#A3221A', success: '#3B2A78', successInk: '#FFFFFF',
      statPrimary: '#2B1B3D', statProvisional: '#8A47AA',
    },
  },
  {
    id: 'defense-lab',
    number: 10,
    name: 'Defense Lab',
    tagline: 'Light gray, ultramarine and mint for a clean stats view.',
    productId: pid('defense-lab'),
    priceFallback: '$0.99',
    dark: false,
    type: { italicDisplay: true, upperDisplay: false },
    colors: {
      bg: '#EEF1F8', surface: '#FFFFFF', surfaceAlt: '#E3E8F3', border: '#CBD3E5',
      ink: '#121A33', inkSoft: '#323B57', muted: '#58617A',
      panel: '#FFFFFF', panelInk: '#121A33',
      primary: '#2754EC', primaryInk: '#FFFFFF',
      secondary: '#4AE7B9', secondaryInk: '#0B2A22',
      accent: '#2754EC', accentInk: '#FFFFFF',
      sideA: '#2754EC', sideB: '#1FB487', sideInkA: '#FFFFFF', sideInkB: '#0B2A22',
      highlight: '#2754EC', highlightInk: '#FFFFFF',
      ...WOOD, zone: 'rgba(39,84,236,0.14)',
      danger: '#B3261E', success: '#1FB487', successInk: '#0B2A22',
      statPrimary: '#121A33', statProvisional: '#2754EC',
    },
  },
];

export const DEFAULT_SKIN: SkinId = 'pro-tour';
export const skinById = (id: string | undefined): Skin => SKINS.find((s) => s.id === id) ?? SKINS[0]!;
export const PURCHASABLE_PRODUCT_IDS = SKINS.flatMap((s) => (s.productId ? [s.productId] : []));
