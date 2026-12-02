import { asc, eq, max } from 'drizzle-orm';

import type { Focus } from '@/lib/avatarFocus';
import { storePickedImage, type StoredPhoto } from '@/lib/photos/process';
import { deletePhotoFiles, photosDirectory } from '@/lib/photos/storage';

import { getDb } from '../client';
import { notifyDataChanged } from '../live';
import { type Photo, photo, profile } from '../schema';
import { newId, nowIso } from '../util';

export function listPhotos(profileId: string): Photo[] {
  return getDb()
    .select()
    .from(photo)
    .where(eq(photo.profileId, profileId))
    .orderBy(asc(photo.position), asc(photo.createdAt))
    .all();
}

export function getPhoto(id: string): Photo | undefined {
  return getDb().select().from(photo).where(eq(photo.id, id)).get();
}

export interface PickedImage {
  uri: string;
  width: number;
  height: number;
}

/** Processes and stores picked images, appending them to the profile's gallery. Returns new photo ids. */
export async function addPhotos(profileId: string, images: PickedImage[]): Promise<string[]> {
  const stored: StoredPhoto[] = [];
  try {
    for (const img of images) stored.push(await storePickedImage(img.uri, img.width, img.height));
  } catch (e) {
    deletePhotoFiles(...stored.flatMap((s) => [s.fileName, s.thumbFileName]));
    throw e;
  }

  const db = getDb();
  const ids: string[] = [];
  db.transaction((tx) => {
    const last = tx.select({ v: max(photo.position) }).from(photo).where(eq(photo.profileId, profileId)).get();
    let position = (last?.v ?? -1) + 1;
    for (const s of stored) {
      const id = newId();
      ids.push(id);
      tx.insert(photo)
        .values({ id, profileId, ...s, position: position++ })
        .run();
    }
  });
  notifyDataChanged();
  return ids;
}

/** Sets (or clears, with null) the profile picture and its focal point (null = centered). */
export function setAvatar(profileId: string, photoId: string | null, focus: Focus | null = null) {
  getDb()
    .update(profile)
    .set({
      avatarPhotoId: photoId,
      avatarFocusX: photoId ? (focus?.x ?? null) : null,
      avatarFocusY: photoId ? (focus?.y ?? null) : null,
      updatedAt: nowIso(),
    })
    .where(eq(profile.id, profileId))
    .run();
  notifyDataChanged();
}

export function deletePhoto(id: string) {
  const db = getDb();
  const p = getPhoto(id);
  if (!p) return;
  db.transaction((tx) => {
    tx.update(profile)
      .set({ avatarPhotoId: null, avatarFocusX: null, avatarFocusY: null })
      .where(eq(profile.avatarPhotoId, id))
      .run();
    tx.delete(photo).where(eq(photo.id, id)).run();
  });
  deletePhotoFiles(p.fileName, p.thumbFileName);
  notifyDataChanged();
}

/** Removes files in the photos directory that no photo row references. Run at startup. */
export function sweepOrphanPhotoFiles(): number {
  const referenced = new Set(
    getDb()
      .select({ f: photo.fileName, t: photo.thumbFileName })
      .from(photo)
      .all()
      .flatMap((r) => [r.f, r.t]),
  );
  let removed = 0;
  for (const entry of photosDirectory().list()) {
    if (!referenced.has(entry.name)) {
      try {
        entry.delete();
        removed += 1;
      } catch {
        // ignore
      }
    }
  }
  return removed;
}
