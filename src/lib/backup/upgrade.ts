/**
 * Upgrades data.json from older schema versions to the current one.
 *
 * A backup records the schema version (number of applied migrations) it was made with.
 * Whenever a migration changes the shape of exported rows, add an upgrader here keyed by
 * the version it upgrades *from*, mirroring what the SQL migration does. Example:
 *
 *   2: (d) => ({ ...d, profile: d.profile.map((p) => ({ ...p, newColumn: null })) }),
 *
 * Versions whose migration doesn't change exported rows need no entry.
 */
import journal from '@/db/migrations/meta/_journal.json';
import { upgradeLegacyDietItem } from '@/lib/diet';

import { BACKUP_TABLE_KEYS } from './rows';

type Data = Record<string, unknown[]>;

const upgraders: Record<number, (data: Data) => Data> = {
  // 1 → 2 (0001_avatar_focus): profile gained avatarFocusX / avatarFocusY (null = centered).
  1: (d) => ({
    ...d,
    profile: (d.profile ?? []).map((p) => ({ avatarFocusX: null, avatarFocusY: null, ...(p as object) })),
  }),
  // 2 → 3 (0002_diet_sections): six diet levels collapsed to three; drinks merged into foods.
  2: (d) => ({
    ...d,
    dietItem: (d.dietItem ?? []).map((raw) => {
      const item = raw as { category: string; level: string };
      return { ...item, ...upgradeLegacyDietItem(item.category, item.level) };
    }),
  }),
  // 3 → 4 (0003_connections): labels gained isRelationship (default on); `connection` table
  // is new (filled in as empty below).
  3: (d) => ({
    ...d,
    label: (d.label ?? []).map((l) => ({ isRelationship: true, ...(l as object) })),
  }),
  // 4 → 5 (0004_web_layout): profiles gained a saved web position (null = not placed);
  // connections gained `tentative` (default off).
  4: (d) => ({
    ...d,
    profile: (d.profile ?? []).map((p) => ({ webX: null, webY: null, ...(p as object) })),
    connection: (d.connection ?? []).map((c) => ({ tentative: false, ...(c as object) })),
  }),
  // 5 → 6 (0005_people_oldest_first): people renumbered oldest first.
  5: (d) => ({ ...d, profile: peopleOldestFirst(d.profile ?? []) }),
  // 6 → 7 (0006_label_order): labels gained sortOrder, in the order they were created.
  6: (d) => ({ ...d, label: inCreationOrder(d.label ?? []) }),
  // 7 → 8 (0007_calendar_links): the new calendarLink table is filled in as empty below.
  // 8 → 9 (0008_date_reminders): fields gained remindDaysBefore; birthdays and anniversaries
  // get a reminder on the day.
  8: (d) => ({
    ...d,
    field: (d.field ?? []).map((raw) => {
      const f = raw as { type: string; label: string; builtinKey: string | null };
      const on = f.type === 'date' && (f.builtinKey === 'birthday' || /anniversar/i.test(f.label));
      return { remindDaysBefore: on ? 0 : null, ...(raw as object) };
    }),
  }),
};

type SortableProfile = { id: string; kind: string; createdAt: string; sortOrder: number };

function peopleOldestFirst(rows: unknown[]): unknown[] {
  const people = (rows as SortableProfile[])
    .filter((p) => p.kind === 'person')
    .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1));
  const order = new Map(people.map((p, i) => [p.id, i]));
  return (rows as SortableProfile[]).map((p) => (order.has(p.id) ? { ...p, sortOrder: order.get(p.id)! } : p));
}

function inCreationOrder(rows: unknown[]): unknown[] {
  const labels = rows as { id: string; createdAt: string }[];
  const order = new Map(
    [...labels]
      .sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : a.id < b.id ? -1 : 1))
      .map((l, i) => [l.id, i]),
  );
  return labels.map((l) => ({ ...l, sortOrder: order.get(l.id) ?? 0 }));
}

/** Number of migrations the app knows about. Exported backups record this. */
export const CURRENT_SCHEMA_VERSION = journal.entries.length;

export function upgradeBackupData(fromVersion: number, data: unknown): unknown {
  if (typeof data !== 'object' || data === null) return data;
  let current = data as Data;
  for (let v = fromVersion; v < CURRENT_SCHEMA_VERSION; v++) {
    const up = upgraders[v];
    if (up) current = up(current);
  }
  // Backups from older versions may lack tables added later; default them to empty.
  const filled: Data = { ...current };
  for (const key of BACKUP_TABLE_KEYS) filled[key] ??= [];
  return filled;
}
