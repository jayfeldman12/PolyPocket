/**
 * The Table tab's food view (docs/SPEC.md §8.5): everyone's food notes at once. Pure, so it's
 * tested; the screen is src/app/(tabs)/(table)/table.tsx.
 */
import { DIET_LEVELS, type DietCategory, type DietLevel } from './diet';

export interface TablePerson {
  id: string;
  isSelf: boolean;
  labelIds: string[];
}

export interface TableItem {
  profileId: string;
  category: DietCategory;
  level: DietLevel;
  name: string;
  note: string;
}

export interface PeopleFilter {
  /** Specific people. When non-empty, exactly these are shown. */
  personIds: ReadonlySet<string>;
  /** Otherwise: people with any of these labels. Empty = everyone. */
  labelIds: ReadonlySet<string>;
}

export function selectPeople<P extends TablePerson>(people: readonly P[], f: PeopleFilter): P[] {
  if (f.personIds.size > 0) return people.filter((p) => f.personIds.has(p.id));
  if (f.labelIds.size > 0) return people.filter((p) => p.labelIds.some((id) => f.labelIds.has(id)));
  return [...people];
}

/** Severity order: intolerances first. */
const RANK: Record<DietLevel, number> = Object.fromEntries(DIET_LEVELS.map((l, i) => [l, i])) as Record<DietLevel, number>;

export interface ItemRow {
  /** Lowercased, trimmed name: items with the same name across people are one row. */
  key: string;
  name: string;
  /** Most severe level anyone has for it. */
  worst: DietLevel;
  entries: { profileId: string; level: DietLevel; note: string }[];
}

/**
 * "By item": one row per item name (case-insensitive) among `people`, listing who has it at
 * which level. Rows with intolerances come first, then dislikes, then likes; within a level,
 * items more people share come first, then by name. Entries follow severity, then `people`'s order.
 */
export function rowsByItem(
  items: readonly TableItem[],
  people: readonly TablePerson[],
  category: DietCategory,
  levels: ReadonlySet<DietLevel>,
): ItemRow[] {
  const order = new Map(people.map((p, i) => [p.id, i]));
  const rows = new Map<string, ItemRow>();
  for (const item of items) {
    if (item.category !== category || !levels.has(item.level) || !order.has(item.profileId)) continue;
    const key = item.name.trim().toLowerCase();
    if (!key) continue;
    let row = rows.get(key);
    if (!row) {
      row = { key, name: item.name.trim(), worst: item.level, entries: [] };
      rows.set(key, row);
    }
    // One entry per person (if someone has the same item twice, keep the more severe).
    const existing = row.entries.find((e) => e.profileId === item.profileId);
    if (existing) {
      if (RANK[item.level] < RANK[existing.level]) Object.assign(existing, { level: item.level, note: item.note });
    } else row.entries.push({ profileId: item.profileId, level: item.level, note: item.note });
    if (RANK[item.level] < RANK[row.worst]) row.worst = item.level;
  }
  for (const row of rows.values()) {
    row.entries.sort((a, b) => RANK[a.level] - RANK[b.level] || order.get(a.profileId)! - order.get(b.profileId)!);
  }
  return [...rows.values()].sort(
    (a, b) =>
      RANK[a.worst] - RANK[b.worst] ||
      b.entries.length - a.entries.length ||
      a.name.localeCompare(b.name, undefined, { sensitivity: 'base' }),
  );
}

/** "By person": each person's items in this category, grouped by level (in severity order). */
export function itemsForPerson(
  items: readonly TableItem[],
  personId: string,
  category: DietCategory,
  levels: ReadonlySet<DietLevel>,
): { level: DietLevel; items: TableItem[] }[] {
  return DIET_LEVELS.filter((l) => levels.has(l))
    .map((level) => ({
      level,
      items: items.filter((i) => i.profileId === personId && i.category === category && i.level === level),
    }))
    .filter((g) => g.items.length > 0);
}
