import { asc, count, eq, inArray, sql } from 'drizzle-orm';

import { plannedLabelColors } from '@/lib/labelColors';

import { type AppDb, getDb } from '../client';
import { notifyDataChanged } from '../live';
import { type Label, label, profileLabel } from '../schema';
import { newId, nowIso } from '../util';

type Tx = Parameters<Parameters<AppDb['transaction']>[0]>[0];

export class LabelNameTakenError extends Error {
  constructor(name: string) {
    super(`A label named "${name}" already exists.`);
    this.name = 'LabelNameTakenError';
  }
}

export interface LabelWithCount extends Label {
  usageCount: number;
}

export function listLabels(): LabelWithCount[] {
  const db = getDb();
  const rows = db
    .select({ label, usageCount: count(profileLabel.profileId) })
    .from(label)
    .leftJoin(profileLabel, eq(profileLabel.labelId, label.id))
    .groupBy(label.id)
    .orderBy(asc(label.sortOrder), asc(label.createdAt))
    .all();
  return rows.map((r) => ({ ...r.label, usageCount: r.usageCount }));
}

/** Labels for each profile, in the profile's chosen order. */
export function labelsByProfile(profileIds?: string[]): Map<string, Label[]> {
  const db = getDb();
  const q = db
    .select({ profileId: profileLabel.profileId, position: profileLabel.position, label })
    .from(profileLabel)
    .innerJoin(label, eq(label.id, profileLabel.labelId))
    .orderBy(asc(profileLabel.profileId), asc(profileLabel.position));
  const rows = (profileIds ? q.where(inArray(profileLabel.profileId, profileIds)) : q).all();
  const map = new Map<string, Label[]>();
  for (const r of rows) {
    const list = map.get(r.profileId) ?? [];
    list.push(r.label);
    map.set(r.profileId, list);
  }
  return map;
}

/**
 * Resolves label names to ids (case-insensitive), creating labels that don't exist yet.
 * `chosen` holds colors picked in an editor (keyed by lowercase name): they're applied to new
 * labels and update existing ones. Other new labels get distinct default colors.
 * Returns a lowercase name → id map.
 */
export function resolveLabels(tx: Tx, names: string[], chosen: Record<string, string> = {}): Map<string, string> {
  const existing = tx.select().from(label).all();
  const byLower = new Map(existing.map((l) => [l.name.toLowerCase(), l]));
  const colors = plannedLabelColors(names, existing, chosen);
  let nextOrder = existing.reduce((m, l) => Math.max(m, l.sortOrder + 1), 0);
  const out = new Map<string, string>();
  for (const raw of names) {
    const name = raw.trim();
    const key = name.toLowerCase();
    if (!name || out.has(key)) continue;
    const found = byLower.get(key);
    const color = colors.get(key)!;
    if (found) {
      if (chosen[key] && chosen[key] !== found.color) {
        tx.update(label).set({ color: chosen[key], updatedAt: nowIso() }).where(eq(label.id, found.id)).run();
      }
      out.set(key, found.id);
    } else {
      const id = newId();
      // New labels go to the end of the list.
      tx.insert(label).values({ id, name, color, sortOrder: nextOrder++ }).run();
      out.set(key, id);
    }
  }
  return out;
}

/** Label ids for `names`, in order, without duplicates (see resolveLabels). */
export function resolveLabelNames(tx: Tx, names: string[], chosen: Record<string, string> = {}): string[] {
  const ids = resolveLabels(tx, names, chosen);
  return [...new Set(names.map((n) => ids.get(n.trim().toLowerCase())).filter((id): id is string => !!id))];
}

/** Replaces a profile's labels with `names`, in order (colors as in resolveLabels). */
export function setProfileLabels(tx: Tx, profileId: string, names: string[], chosen: Record<string, string> = {}) {
  const ids = resolveLabelNames(tx, names, chosen);
  tx.delete(profileLabel).where(eq(profileLabel.profileId, profileId)).run();
  ids.forEach((labelId, position) => {
    tx.insert(profileLabel).values({ profileId, labelId, position }).run();
  });
}

/** Saves the order labels are listed in (Settings → Labels → reorder). */
export function reorderLabels(orderedIds: string[]) {
  getDb().transaction((tx) => {
    orderedIds.forEach((id, i) => {
      tx.update(label).set({ sortOrder: i }).where(eq(label.id, id)).run();
    });
  });
  notifyDataChanged();
}

export function renameLabel(id: string, name: string) {
  const trimmed = name.trim();
  if (!trimmed) return;
  const db = getDb();
  const clash = db
    .select({ id: label.id })
    .from(label)
    .where(sql`lower(${label.name}) = ${trimmed.toLowerCase()} AND ${label.id} != ${id}`)
    .get();
  if (clash) throw new LabelNameTakenError(trimmed);
  db.update(label).set({ name: trimmed, updatedAt: nowIso() }).where(eq(label.id, id)).run();
  notifyDataChanged();
}

export function setLabelColor(id: string, color: string) {
  getDb().update(label).set({ color, updatedAt: nowIso() }).where(eq(label.id, id)).run();
  notifyDataChanged();
}

export function deleteLabel(id: string) {
  getDb().delete(label).where(eq(label.id, id)).run();
  notifyDataChanged();
}
