import { desc, eq } from 'drizzle-orm';

import { getDb } from '../client';
import { notifyDataChanged } from '../live';
import { type Note, note } from '../schema';
import { newId, nowIso } from '../util';

export function listNotes(profileId: string): Note[] {
  return getDb().select().from(note).where(eq(note.profileId, profileId)).orderBy(desc(note.updatedAt)).all();
}

export function getNote(id: string): Note | undefined {
  return getDb().select().from(note).where(eq(note.id, id)).get();
}

export function createNote(profileId: string): string {
  const id = newId();
  getDb().insert(note).values({ id, profileId }).run();
  notifyDataChanged();
  return id;
}

export function updateNote(id: string, patch: { title: string; body: string }) {
  getDb()
    .update(note)
    .set({ title: patch.title, body: patch.body, updatedAt: nowIso() })
    .where(eq(note.id, id))
    .run();
  notifyDataChanged();
}

export function deleteNote(id: string) {
  getDb().delete(note).where(eq(note.id, id)).run();
  notifyDataChanged();
}
