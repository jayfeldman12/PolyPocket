import { decideLaunchAction, hasPendingMigrations } from '@/db/lifecycle';
import { shouldShowBackupReminder } from '@/lib/backupReminder';
import { itemsInSection, levelsFor, upgradeLegacyDietItem, withPendingItems } from '@/lib/diet';
import { fitWithin } from '@/lib/photos/process';
import { initials, matchesSearch } from '@/lib/text';

jest.mock('expo-image-manipulator', () => ({}));
jest.mock('expo-file-system', () => ({}));
jest.mock('expo-crypto', () => ({}));

describe('diet sections', () => {
  const items = [
    { id: '1', name: 'Thai', category: 'cuisine' as const, level: 'like' as const, note: '', position: 0 },
    { id: '2', name: 'Peanuts', category: 'food' as const, level: 'intolerance' as const, note: '', position: 1 },
    { id: '3', name: 'Cilantro', category: 'food' as const, level: 'dislike' as const, note: '', position: 2 },
    { id: '4', name: 'Shellfish', category: 'food' as const, level: 'intolerance' as const, note: '', position: 3 },
  ];

  it('filters items into sections, keeping saved order', () => {
    expect(itemsInSection(items, { category: 'food', level: 'intolerance' }).map((i) => i.name)).toEqual([
      'Peanuts',
      'Shellfish',
    ]);
    expect(itemsInSection(items, { category: 'cuisine', level: 'like' }).map((i) => i.name)).toEqual(['Thai']);
  });

  it('only offers likes and dislikes for cuisines', () => {
    expect(levelsFor('cuisine')).toEqual(['like', 'dislike']);
    expect(levelsFor('food')).toEqual(['intolerance', 'dislike', 'like']);
  });

  it('saves text still typed in an add box, skipping blanks and duplicates', () => {
    let n = 0;
    const out = withPendingItems(
      items,
      { 'food:like': ' Mango ', 'food:dislike': 'cilantro', 'cuisine:dislike': '   ' },
      () => `new${++n}`,
    );
    expect(out.slice(items.length)).toEqual([
      { id: 'new1', name: 'Mango', category: 'food', level: 'like', note: '', position: 4 },
    ]);
  });

  it('maps the old six levels and drink category onto the new model', () => {
    expect(upgradeLegacyDietItem('food', 'allergy')).toEqual({ category: 'food', level: 'intolerance' });
    expect(upgradeLegacyDietItem('food', 'sick')).toEqual({ category: 'food', level: 'intolerance' });
    expect(upgradeLegacyDietItem('drink', 'wont_eat')).toEqual({ category: 'food', level: 'dislike' });
    expect(upgradeLegacyDietItem('drink', 'love')).toEqual({ category: 'food', level: 'like' });
    expect(upgradeLegacyDietItem('cuisine', 'allergy')).toEqual({ category: 'cuisine', level: 'dislike' });
  });
});

describe('launch decisions (SPEC §3.2)', () => {
  it.each([
    [true, true, 'open'],
    [false, false, 'create'],
    [true, false, 'discard-key-and-create'],
    [false, true, 'locked'],
  ] as const)('key=%s db=%s → %s', (key, db, expected) => {
    expect(decideLaunchAction(key, db)).toBe(expected);
  });

  it('detects pending migrations the same way Drizzle does', () => {
    const journal = { entries: [{ when: 100 }, { when: 200 }] };
    expect(hasPendingMigrations(journal, null)).toBe(true);
    expect(hasPendingMigrations(journal, { created_at: 100 })).toBe(true);
    expect(hasPendingMigrations(journal, { created_at: 200 })).toBe(false);
    expect(hasPendingMigrations({ entries: [] }, null)).toBe(false);
  });
});

describe('backup reminder', () => {
  const now = new Date('2026-11-27T12:00:00Z');
  const base = {
    enabled: true,
    lastBackupAt: null,
    lastDataChangeAt: null,
    snoozedUntil: null,
    hasAnyPeople: true,
  };

  it('shows when never backed up', () => {
    expect(shouldShowBackupReminder(base, now)).toBe(true);
  });

  it('stays quiet with no people, when disabled, or when snoozed', () => {
    expect(shouldShowBackupReminder({ ...base, hasAnyPeople: false }, now)).toBe(false);
    expect(shouldShowBackupReminder({ ...base, enabled: false }, now)).toBe(false);
    expect(shouldShowBackupReminder({ ...base, snoozedUntil: '2026-12-01T00:00:00Z' }, now)).toBe(false);
  });

  it('shows after 30 days only if data changed since the backup', () => {
    const old = { ...base, lastBackupAt: '2026-10-01T00:00:00Z' };
    expect(shouldShowBackupReminder({ ...old, lastDataChangeAt: '2026-09-30T00:00:00Z' }, now)).toBe(false);
    expect(shouldShowBackupReminder({ ...old, lastDataChangeAt: '2026-10-05T00:00:00Z' }, now)).toBe(true);
    const recent = { ...base, lastBackupAt: '2026-11-20T00:00:00Z', lastDataChangeAt: '2026-11-26T00:00:00Z' };
    expect(shouldShowBackupReminder(recent, now)).toBe(false);
  });
});

describe('misc helpers', () => {
  it('fits photos within the max edge without upscaling', () => {
    expect(fitWithin(4000, 3000, 2000)).toEqual({ width: 2000, height: 1500 });
    expect(fitWithin(1000, 3000, 2000)).toEqual({ width: 667, height: 2000 });
    expect(fitWithin(800, 600, 2000)).toEqual({ width: 800, height: 600 });
  });

  it('searches accent- and case-insensitively', () => {
    expect(matchesSearch('jose', 'José Ramírez')).toBe(true);
    expect(matchesSearch('', 'anything')).toBe(true);
    expect(matchesSearch('zz', 'Sam', null)).toBe(false);
  });

  it('makes initials', () => {
    expect(initials('Sam Rivera Lopez')).toBe('SR');
    expect(initials('cher')).toBe('C');
  });
});
