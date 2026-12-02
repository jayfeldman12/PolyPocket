/**
 * User-selectable label colors, in hue order (that's how the picker shows them). Mid-tone
 * hues so the chip text, drawn in the color itself, reads on light and dark backgrounds.
 */
export const LABEL_COLORS = [
  { key: 'rose', name: 'Rose', hex: '#F43F5E' },
  { key: 'red', name: 'Red', hex: '#EF4444' },
  { key: 'coral', name: 'Coral', hex: '#F87171' },
  { key: 'orange', name: 'Orange', hex: '#F97316' },
  { key: 'sienna', name: 'Sienna', hex: '#C2410C' },
  { key: 'amber', name: 'Amber', hex: '#F59E0B' },
  { key: 'gold', name: 'Gold', hex: '#CA8A04' },
  { key: 'yellow', name: 'Yellow', hex: '#EAB308' },
  { key: 'lime', name: 'Lime', hex: '#84CC16' },
  { key: 'olive', name: 'Olive', hex: '#65A30D' },
  { key: 'green', name: 'Green', hex: '#22C55E' },
  { key: 'emerald', name: 'Emerald', hex: '#10B981' },
  { key: 'teal', name: 'Teal', hex: '#14B8A6' },
  { key: 'cyan', name: 'Cyan', hex: '#06B6D4' },
  { key: 'sky', name: 'Sky', hex: '#0EA5E9' },
  { key: 'blue', name: 'Blue', hex: '#3B82F6' },
  { key: 'indigo', name: 'Indigo', hex: '#6366F1' },
  { key: 'periwinkle', name: 'Periwinkle', hex: '#818CF8' },
  { key: 'violet', name: 'Violet', hex: '#7C5CFA' },
  { key: 'purple', name: 'Purple', hex: '#A855F7' },
  { key: 'lavender', name: 'Lavender', hex: '#C084FC' },
  { key: 'magenta', name: 'Magenta', hex: '#D946EF' },
  { key: 'pink', name: 'Pink', hex: '#EC4899' },
  { key: 'slate', name: 'Slate', hex: '#64748B' },
  { key: 'gray', name: 'Gray', hex: '#9CA3AF' },
] as const;

export type LabelColorKey = (typeof LABEL_COLORS)[number]['key'];

/**
 * Colors handed out automatically to new labels, in this order. Each one is far around the
 * color wheel from the one before, so labels created together never look alike.
 */
const DEFAULT_SEQUENCE: LabelColorKey[] = [
  'violet',
  'amber',
  'teal',
  'pink',
  'lime',
  'blue',
  'orange',
  'emerald',
  'magenta',
  'gold',
  'sky',
  'red',
  'green',
  'purple',
  'cyan',
  'rose',
  'olive',
  'indigo',
  'coral',
  'slate',
];

const HEX_BY_KEY = new Map<string, string>(LABEL_COLORS.map((c) => [c.key, c.hex]));

/**
 * Color for a new label, given the colors labels already have (including ones being created
 * in the same save): the first color in the default sequence that's used the least.
 */
export function nextLabelColor(used: readonly (string | null)[]): string {
  const counts = new Map<string, number>();
  for (const c of used) if (c) counts.set(c.toUpperCase(), (counts.get(c.toUpperCase()) ?? 0) + 1);
  let best = HEX_BY_KEY.get(DEFAULT_SEQUENCE[0])!;
  let bestCount = Infinity;
  for (const key of DEFAULT_SEQUENCE) {
    const hex = HEX_BY_KEY.get(key)!;
    const n = counts.get(hex.toUpperCase()) ?? 0;
    if (n < bestCount) {
      best = hex;
      bestCount = n;
    }
  }
  return best;
}

/** Colors for `count` new labels created together, after the ones already `used`. */
export function nextLabelColors(used: readonly (string | null)[], count: number): string[] {
  const all = [...used];
  const out: string[] = [];
  for (let i = 0; i < count; i++) {
    const c = nextLabelColor(all);
    out.push(c);
    all.push(c);
  }
  return out;
}

/**
 * The color each of `names` will have once saved, keyed by lowercase name: a color chosen
 * in the editor (`chosen`, keyed by lowercase name), else the label's current color, else
 * (new labels) the next default color. Used both to preview and to save, so they match.
 */
export function plannedLabelColors(
  names: readonly string[],
  existing: readonly { name: string; color: string | null }[],
  chosen: Readonly<Record<string, string>>,
): Map<string, string> {
  const current = new Map(existing.map((l) => [l.name.toLowerCase(), l.color]));
  const used: (string | null)[] = existing.map((l) => chosen[l.name.toLowerCase()] ?? l.color);
  const out = new Map<string, string>();
  for (const name of names) {
    const key = name.trim().toLowerCase();
    if (!key || out.has(key)) continue;
    if (chosen[key]) out.set(key, chosen[key]);
    else if (current.get(key)) out.set(key, current.get(key)!);
    if (!current.has(key)) used.push(out.get(key) ?? null);
  }
  // New labels without a chosen color get defaults, avoiding everything above.
  for (const name of names) {
    const key = name.trim().toLowerCase();
    if (!key || out.has(key)) continue;
    const color = nextLabelColor(used);
    out.set(key, color);
    used.push(color);
  }
  return out;
}

/** Appends an alpha channel to a #RRGGBB color. */
export function withAlpha(hex: string, alpha: number): string {
  const a = Math.round(Math.min(1, Math.max(0, alpha)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex.slice(0, 7)}${a}`;
}

// ---------------------------------------------------------------------------
// Readable text on tinted chips

type RGB = [number, number, number];

const toRgb = (hex: string): RGB => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as RGB;
const toHex = (c: RGB) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('').toUpperCase()}`;
const mix = (a: RGB, b: RGB, t: number): RGB => [0, 1, 2].map((i) => a[i] * (1 - t) + b[i] * t) as RGB;

function luminance([r, g, b]: RGB): number {
  const lin = (v: number) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
}

export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(toRgb(a)), luminance(toRgb(b))].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** Chip background: the label color at `alpha` over the surface. */
export function chipBackground(hex: string, surface: string, alpha = 0x2e / 255): string {
  return toHex(mix(toRgb(surface), toRgb(hex), alpha));
}

/**
 * Text color for a chip tinted with `hex`: the label color itself, darkened (light theme) or
 * lightened (dark theme) just enough to reach WCAG AA contrast (4.5:1) against the chip.
 */
export function readableChipText(hex: string, surface: string, dark: boolean, target = 4.5): string {
  const bg = chipBackground(hex, surface);
  const base = toRgb(hex);
  const toward: RGB = dark ? [255, 255, 255] : [0, 0, 0];
  for (let t = 0; t <= 1.0001; t += 0.05) {
    const candidate = toHex(mix(base, toward, t));
    if (contrastRatio(candidate, bg) >= target) return candidate;
  }
  return toHex(toward);
}

/** Black-ish or white text for a solid `hex` background, whichever contrasts more. */
export function textOnSolid(hex: string, darkText = '#16141C', lightText = '#FFFFFF'): string {
  return contrastRatio(lightText, hex) >= contrastRatio(darkText, hex) ? lightText : darkText;
}
