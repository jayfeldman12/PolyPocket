import { randomUUID } from 'expo-crypto';

export const newId = (): string => randomUUID();
export const nowIso = (): string => new Date().toISOString();

/** Splits rows into ones to delete (present before, missing now). */
export function removedIds(before: readonly { id: string }[], after: readonly { id: string }[]): string[] {
  const keep = new Set(after.map((r) => r.id));
  return before.filter((r) => !keep.has(r.id)).map((r) => r.id);
}
