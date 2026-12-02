/**
 * Diet model (docs/SPEC.md §4.3). Foods and drinks share one list organized by how the
 * person feels about them; cuisines are a separate list with just likes and dislikes.
 */

export const DIET_LEVELS = ['intolerance', 'dislike', 'like'] as const;
export type DietLevel = (typeof DIET_LEVELS)[number];

export const DIET_CATEGORIES = ['food', 'cuisine'] as const;
export type DietCategory = (typeof DIET_CATEGORIES)[number];

export interface DietLevelMeta {
  key: DietLevel;
  emoji: string;
  /** Section title, e.g. "Intolerances". */
  title: string;
  /** Palette key in src/theme.ts. */
  tone: 'danger' | 'neutral' | 'positive';
}

export const DIET_LEVEL_META: Record<DietLevel, DietLevelMeta> = {
  intolerance: { key: 'intolerance', emoji: '⚠️', title: 'Intolerances', tone: 'danger' },
  dislike: { key: 'dislike', emoji: '👎', title: 'Dislikes', tone: 'neutral' },
  like: { key: 'like', emoji: '👍', title: 'Likes', tone: 'positive' },
};

export interface DietSection {
  category: DietCategory;
  level: DietLevel;
  /** Heading shown above the section. */
  title: string;
  placeholder: string;
}

/** Sections in display order. Cuisines only have likes and dislikes. */
export const DIET_SECTIONS: DietSection[] = [
  {
    category: 'food',
    level: 'intolerance',
    title: 'Intolerances',
    placeholder: 'Allergies, things that make them sick',
  },
  { category: 'food', level: 'dislike', title: 'Dislikes', placeholder: 'Foods or drinks they won’t eat' },
  { category: 'food', level: 'like', title: 'Likes', placeholder: 'Favorite foods and drinks' },
  { category: 'cuisine', level: 'like', title: 'Likes', placeholder: 'e.g. Thai, Ethiopian' },
  { category: 'cuisine', level: 'dislike', title: 'Dislikes', placeholder: 'e.g. Seafood restaurants' },
];

export const sectionKey = (s: Pick<DietSection, 'category' | 'level'>) => `${s.category}:${s.level}`;

export const SPICE_LEVELS = [
  { value: 0, caption: 'No spice' },
  { value: 1, caption: 'Barely any' },
  { value: 2, caption: 'Mild' },
  { value: 3, caption: 'Medium' },
  { value: 4, caption: 'Hot' },
  { value: 5, caption: 'Bring it on' },
] as const;

interface Item {
  category: DietCategory;
  level: DietLevel;
}

/** Items belonging to one section, keeping their order in `items` (the saved order). */
export function itemsInSection<T extends Item>(items: readonly T[], section: Pick<DietSection, 'category' | 'level'>): T[] {
  return items.filter((i) => i.category === section.category && i.level === section.level);
}

/** Levels an item in this category can be moved between. */
export function levelsFor(category: DietCategory): DietLevel[] {
  return category === 'cuisine' ? ['like', 'dislike'] : [...DIET_LEVELS];
}

/**
 * Maps the original six levels and three categories (schema v2 and earlier) onto the
 * current model. Used by the SQL migration's mirror in backup upgrades.
 */
export function upgradeLegacyDietItem(category: string, level: string): { category: DietCategory; level: DietLevel } {
  const cat: DietCategory = category === 'cuisine' ? 'cuisine' : 'food';
  let lvl: DietLevel;
  if (level === 'allergy' || level === 'sick' || level === 'intolerance') lvl = 'intolerance';
  else if (level === 'wont_eat' || level === 'dislike') lvl = 'dislike';
  else lvl = 'like';
  if (cat === 'cuisine' && lvl === 'intolerance') lvl = 'dislike';
  return { category: cat, level: lvl };
}

interface DraftItem {
  id: string;
  category: DietCategory;
  level: DietLevel;
  name: string;
  note: string;
  position: number;
}

/**
 * Adds anything still typed in a section's add box (keyed by sectionKey), so typing and
 * tapping Save works. Skips blanks and names already in that category.
 */
export function withPendingItems<T extends DraftItem>(items: T[], pending: Record<string, string>, newId: () => string): T[] {
  let out = items;
  for (const section of DIET_SECTIONS) {
    const name = pending[sectionKey(section)]?.trim();
    if (!name) continue;
    const taken = out.some((i) => i.category === section.category && i.name.toLowerCase() === name.toLowerCase());
    if (taken) continue;
    out = [...out, { id: newId(), category: section.category, level: section.level, name, note: '', position: out.length } as T];
  }
  return out;
}
