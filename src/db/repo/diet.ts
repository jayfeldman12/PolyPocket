import { and, asc, eq, inArray, ne, sql } from 'drizzle-orm';

import { type Focus, focusFrom } from '@/lib/avatarFocus';
import type { DietCategory, DietLevel } from '@/lib/diet';
import type { TableItem } from '@/lib/foodTable';

import { getDb } from '../client';
import { notifyDataChanged } from '../live';
import { dietItem, orderPreference, photo, profile } from '../schema';
import { nowIso, removedIds } from '../util';
import { labelsByProfile } from './labels';

export interface DietItemDraft {
  id: string;
  category: DietCategory;
  name: string;
  level: DietLevel;
  note: string;
  position: number;
}

export interface OrderDraft {
  id: string;
  label: string;
  orderText: string;
}

export interface DietDraft {
  items: DietItemDraft[];
  spiceTolerance: number | null;
  orders: OrderDraft[];
}

export function getDiet(profileId: string): DietDraft {
  const db = getDb();
  const items = db
    .select()
    .from(dietItem)
    .where(eq(dietItem.profileId, profileId))
    .orderBy(asc(dietItem.position))
    .all()
    .map((i) => ({
      id: i.id,
      category: i.category,
      name: i.name,
      level: i.level,
      note: i.note ?? '',
      position: i.position,
    }));
  const orders = db
    .select()
    .from(orderPreference)
    .where(eq(orderPreference.profileId, profileId))
    .orderBy(asc(orderPreference.position))
    .all()
    .map((o) => ({ id: o.id, label: o.label, orderText: o.orderText }));
  const p = db.select({ s: profile.spiceTolerance }).from(profile).where(eq(profile.id, profileId)).get();
  return { items, orders, spiceTolerance: p?.s ?? null };
}

export function saveDiet(profileId: string, draft: DietDraft) {
  const db = getDb();
  const now = nowIso();
  const items = draft.items.filter((i) => i.name.trim());
  const orders = draft.orders.filter((o) => o.label.trim() || o.orderText.trim());

  db.transaction((tx) => {
    tx.update(profile)
      .set({ spiceTolerance: draft.spiceTolerance, updatedAt: now })
      .where(eq(profile.id, profileId))
      .run();

    const beforeItems = tx.select({ id: dietItem.id }).from(dietItem).where(eq(dietItem.profileId, profileId)).all();
    const goneItems = removedIds(beforeItems, items);
    if (goneItems.length) tx.delete(dietItem).where(inArray(dietItem.id, goneItems)).run();
    items.forEach((i, position) => {
      const values = {
        category: i.category,
        name: i.name.trim(),
        level: i.level,
        note: i.note.trim() || null,
        position,
        updatedAt: now,
      };
      tx.insert(dietItem)
        .values({ id: i.id, profileId, ...values })
        .onConflictDoUpdate({ target: dietItem.id, set: values })
        .run();
    });

    const beforeOrders = tx
      .select({ id: orderPreference.id })
      .from(orderPreference)
      .where(eq(orderPreference.profileId, profileId))
      .all();
    const goneOrders = removedIds(beforeOrders, orders);
    if (goneOrders.length) tx.delete(orderPreference).where(inArray(orderPreference.id, goneOrders)).run();
    orders.forEach((o, position) => {
      const values = { label: o.label.trim() || 'Order', orderText: o.orderText.trim(), position, updatedAt: now };
      tx.insert(orderPreference)
        .values({ id: o.id, profileId, ...values })
        .onConflictDoUpdate({ target: orderPreference.id, set: values })
        .run();
    });
  });
  notifyDataChanged();
}

/** Item names used for other profiles in this category, for autocomplete. Most used first. */
export function dietSuggestions(category: DietCategory, excludeProfileId?: string): string[] {
  const db = getDb();
  const where = excludeProfileId
    ? and(eq(dietItem.category, category), ne(dietItem.profileId, excludeProfileId))
    : eq(dietItem.category, category);
  return db
    .select({ name: dietItem.name, n: sql<number>`count(*)` })
    .from(dietItem)
    .where(where)
    .groupBy(sql`lower(${dietItem.name})`)
    .orderBy(sql`count(*) desc`, asc(dietItem.name))
    .limit(200)
    .all()
    .map((r) => r.name);
}

export function orderLabelSuggestions(): string[] {
  const used = getDb()
    .selectDistinct({ label: orderPreference.label })
    .from(orderPreference)
    .limit(50)
    .all()
    .map((r) => r.label);
  return Array.from(new Set(['Coffee', 'Tea', 'Boba', 'Bar', 'Smoothie', ...used]));
}

// ---------------------------------------------------------------------------
// Table tab: everyone's food notes at once (src/lib/foodTable.ts)

export interface TablePersonRow {
  id: string;
  isSelf: boolean;
  name: string;
  emoji: string | null;
  avatarThumb: string | null;
  avatarFocus: Focus | null;
  labelIds: string[];
  spiceTolerance: number | null;
}

/** You first, then people in their list order: who the Table tab can show. */
export function listTablePeople(): TablePersonRow[] {
  const rows = getDb()
    .select({ p: profile, thumb: photo.thumbFileName })
    .from(profile)
    .leftJoin(photo, eq(photo.id, profile.avatarPhotoId))
    .where(inArray(profile.kind, ['person', 'self']))
    .orderBy(sql`${profile.kind} = 'self' DESC`, asc(profile.sortOrder), asc(profile.createdAt))
    .all();
  const labels = labelsByProfile();
  return rows.map(({ p, thumb }) => ({
    id: p.id,
    isSelf: p.kind === 'self',
    name: p.name,
    emoji: p.emoji,
    avatarThumb: thumb,
    avatarFocus: focusFrom(p.avatarFocusX, p.avatarFocusY),
    labelIds: (labels.get(p.id) ?? []).map((l) => l.id),
    spiceTolerance: p.spiceTolerance,
  }));
}

/** Every food item of people and you, for the Table tab's food view. */
export function listTableDietItems(): TableItem[] {
  return getDb()
    .select()
    .from(dietItem)
    .innerJoin(profile, eq(profile.id, dietItem.profileId))
    .where(inArray(profile.kind, ['person', 'self']))
    .orderBy(asc(dietItem.position))
    .all()
    .map(({ diet_item: i }) => ({ profileId: i.profileId, category: i.category, level: i.level, name: i.name, note: i.note ?? '' }));
}
