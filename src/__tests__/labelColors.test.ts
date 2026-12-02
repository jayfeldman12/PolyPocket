import {
  chipBackground,
  contrastRatio,
  nextLabelColor,
  nextLabelColors,
  plannedLabelColors,
  LABEL_COLORS,
  readableChipText,
  textOnSolid,
} from '@/lib/labelColors';

describe('label colors', () => {
  it('offers 25 distinct, valid colors', () => {
    expect(LABEL_COLORS).toHaveLength(25);
    const hexes = LABEL_COLORS.map((c) => c.hex);
    expect(new Set(hexes).size).toBe(hexes.length);
    expect(new Set(LABEL_COLORS.map((c) => c.key)).size).toBe(hexes.length);
    for (const h of hexes) expect(h).toMatch(/^#[0-9A-F]{6}$/);
  });

  it('gives labels created together clearly different colors', () => {
    expect(nextLabelColors([], 3)).toEqual(['#7C5CFA', '#F59E0B', '#14B8A6']); // violet, amber, teal
    const twenty = nextLabelColors([], 20);
    expect(new Set(twenty).size).toBe(20);
    for (const c of twenty) expect(LABEL_COLORS.map((x) => x.hex)).toContain(c);
  });

  it('skips colors already in use, then reuses the least used', () => {
    expect(nextLabelColor(['#7C5CFA', '#f59e0b'])).toBe('#14B8A6');
    const allOnce = LABEL_COLORS.map((c) => c.hex);
    expect(nextLabelColor([...allOnce, '#7C5CFA'])).toBe('#F59E0B');
  });
});

describe('planned label colors', () => {
  const existing = [
    { name: 'Partner', color: '#7C5CFA' },
    { name: 'Friend', color: '#F59E0B' },
  ];

  it('keeps existing colors, applies picks, and gives new labels distinct unused colors', () => {
    const planned = plannedLabelColors(['Friend', 'Wife', 'Spouse', 'partner'], existing, { friend: '#EF4444' });
    expect(Object.fromEntries(planned)).toEqual({
      friend: '#EF4444',
      partner: '#7C5CFA',
      wife: '#F59E0B', // amber is free again now that Friend is red
      spouse: '#14B8A6',
    });
  });

  it('honours a color picked for a new label', () => {
    expect(plannedLabelColors(['Wife'], existing, { wife: '#EC4899' }).get('wife')).toBe('#EC4899');
  });
});

describe('chip text contrast', () => {
  const LIGHT_SURFACE = '#FFFFFF';
  const DARK_SURFACE = '#1A1820';

  it('reaches WCAG AA (4.5:1) for every color in both themes', () => {
    for (const { hex } of LABEL_COLORS) {
      for (const [surface, dark] of [
        [LIGHT_SURFACE, false],
        [DARK_SURFACE, true],
      ] as const) {
        const fg = readableChipText(hex, surface, dark);
        expect(contrastRatio(fg, chipBackground(hex, surface))).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('leaves colors alone when they already read well', () => {
    expect(readableChipText('#F87171', DARK_SURFACE, true)).toBe('#F87171');
  });

  it('picks readable text for solid (selected) chips', () => {
    expect(textOnSolid('#EAB308')).toBe('#16141C');
    expect(textOnSolid('#6366F1')).toBe('#FFFFFF');
  });
});
