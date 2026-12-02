/**
 * App-side backup export and restore (docs/SPEC.md §7). Glues the pure container/payload
 * code to the database, the photo directory, and the share sheet.
 */
import Constants from 'expo-constants';
import { getRandomBytes } from 'expo-crypto';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { getDb } from '@/db/client';
import { notifyDataChanged } from '@/db/live';
import { setSetting } from '@/db/repo/settings';
import * as schema from '@/db/schema';
import { appKdf, saveFileAs } from '@/lib/native';
import { photoFile, photosDirectory } from '@/lib/photos/storage';

import { expoCipher } from './cipher.expo';
import { openBackup, sealBackup } from './container';
import { type BackupContents, buildPayload, countsFor, PAYLOAD_FORMAT_VERSION, parsePayload } from './payload';
import type { BackupData } from './rows';
import { CURRENT_SCHEMA_VERSION } from './upgrade';

export const BACKUP_EXTENSION = 'polypocket';
const INSERT_CHUNK = 100;

function readAllData(): BackupData {
  const db = getDb();
  return {
    profile: db.select().from(schema.profile).all(),
    label: db.select().from(schema.label).all(),
    profileLabel: db.select().from(schema.profileLabel).all(),
    field: db.select().from(schema.field).all(),
    dietItem: db.select().from(schema.dietItem).all(),
    orderPreference: db.select().from(schema.orderPreference).all(),
    note: db.select().from(schema.note).all(),
    photo: db.select().from(schema.photo).all(),
    connection: db.select().from(schema.connection).all(),
    calendarLink: db.select().from(schema.calendarLink).all(),
    setting: db.select().from(schema.setting).all(),
  };
}

function backupFileName(now = new Date()): string {
  const d = now.toISOString().slice(0, 10);
  return `polypocket-backup-${d}.${BACKUP_EXTENSION}`;
}

/** Removes backup files left in the cache by earlier exports. */
export function cleanUpExportedBackups() {
  try {
    for (const entry of Paths.cache.list()) {
      if (entry instanceof File && entry.name.endsWith(`.${BACKUP_EXTENSION}`)) entry.delete();
    }
  } catch {
    // ignore
  }
}

/** Builds and encrypts a backup of everything. Returns the file in the cache directory. */
export async function createBackupFile(passphrase: string): Promise<File> {
  cleanUpExportedBackups();
  const data = readAllData();
  const photos = new Map<string, Uint8Array>();
  for (const p of data.photo) {
    for (const name of [p.fileName, p.thumbFileName]) {
      const f = photoFile(name);
      if (f.exists) photos.set(name, await f.bytes());
    }
  }
  const contents: BackupContents = {
    manifest: {
      formatVersion: PAYLOAD_FORMAT_VERSION,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      appVersion: Constants.expoConfig?.version ?? 'unknown',
      exportedAt: new Date().toISOString(),
      counts: countsFor(data),
    },
    data,
    photos,
  };
  const zip = buildPayload(contents);
  const sealed = await sealBackup(zip, passphrase, { cipher: expoCipher, randomBytes: getRandomBytes, kdf: appKdf });

  const file = new File(Paths.cache, backupFileName());
  if (file.exists) file.delete();
  file.create();
  file.write(sealed);
  return file;
}

/** Opens the share sheet for a backup file and records the backup time. */
export async function shareBackupFile(file: File): Promise<void> {
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/octet-stream',
    UTI: 'public.data',
    dialogTitle: 'Save your PolyPocket backup',
  });
  // We can't know whether the user actually saved it, but the share sheet completing is the best signal.
  setSetting('lastBackupAt', new Date().toISOString());
}

/**
 * Android: saves a backup with the system's "save as" screen (Downloads, Drive, an SD card…),
 * since Android's share sheet has no "save to this phone". Returns false if the user backed out.
 */
export async function saveBackupToPhone(file: File): Promise<boolean> {
  const saved = await saveFileAs(file.uri, file.name, 'application/octet-stream');
  if (saved) setSetting('lastBackupAt', new Date().toISOString());
  return saved;
}

/** Decrypts and validates a backup file. Throws WrongPassphraseError / BackupFormatError / BackupContentError. */
export async function readBackupFile(uri: string, passphrase: string): Promise<BackupContents> {
  const bytes = await new File(uri).bytes();
  const zip = await openBackup(bytes, passphrase, expoCipher, appKdf);
  return parsePayload(zip, CURRENT_SCHEMA_VERSION);
}

/** Members reference their system's profile, so parents must be inserted first. */
function parentsFirst(profiles: BackupData['profile']): BackupData['profile'] {
  return [...profiles].sort((a, b) => Number(a.parentId != null) - Number(b.parentId != null));
}

/** Drops photo rows whose files are missing from the backup and clears avatars that pointed at them. */
export function reconcilePhotos(data: BackupData, available: Set<string>): BackupData {
  const photo = data.photo.filter((p) => available.has(p.fileName) && available.has(p.thumbFileName));
  const kept = new Set(photo.map((p) => p.id));
  const profile = data.profile.map((p) =>
    p.avatarPhotoId && !kept.has(p.avatarPhotoId) ? { ...p, avatarPhotoId: null } : p,
  );
  return { ...data, photo, profile };
}

function chunks<T>(rows: T[]): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < rows.length; i += INSERT_CHUNK) out.push(rows.slice(i, i + INSERT_CHUNK));
  return out;
}

/**
 * Replaces ALL current data with the backup's contents. Photos are staged first; if the
 * database transaction fails, nothing existing is touched.
 */
export async function restoreBackup(contents: BackupContents): Promise<void> {
  const data = reconcilePhotos(contents.data, new Set(contents.photos.keys()));

  // 1. Stage photo files.
  const staging = new Directory(Paths.document, 'photos-restore');
  if (staging.exists) staging.delete();
  staging.create({ intermediates: true });
  const needed = new Set(data.photo.flatMap((p) => [p.fileName, p.thumbFileName]));
  for (const name of needed) {
    const f = new File(staging, name);
    f.create();
    f.write(contents.photos.get(name)!);
  }

  // 2. Replace database rows atomically.
  const db = getDb();
  try {
    db.transaction((tx) => {
      // Children before parents.
      tx.delete(schema.calendarLink).run();
      tx.delete(schema.connection).run();
      tx.delete(schema.profileLabel).run();
      tx.delete(schema.field).run();
      tx.delete(schema.dietItem).run();
      tx.delete(schema.orderPreference).run();
      tx.delete(schema.note).run();
      tx.delete(schema.photo).run();
      tx.delete(schema.profile).run();
      tx.delete(schema.label).run();
      tx.delete(schema.setting).run();

      const insertAll = <T extends Record<string, unknown>>(table: Parameters<typeof tx.insert>[0], rows: T[]) => {
        for (const chunk of chunks(rows)) if (chunk.length) tx.insert(table).values(chunk as never).run();
      };
      insertAll(schema.profile, parentsFirst(data.profile));
      insertAll(schema.label, data.label);
      insertAll(schema.profileLabel, data.profileLabel);
      insertAll(schema.field, data.field);
      insertAll(schema.dietItem, data.dietItem);
      insertAll(schema.orderPreference, data.orderPreference);
      insertAll(schema.note, data.note);
      insertAll(schema.photo, data.photo);
      insertAll(schema.connection, data.connection);
      insertAll(schema.calendarLink, data.calendarLink);
      insertAll(schema.setting, data.setting);
    });
  } catch (e) {
    staging.delete();
    throw e;
  }

  // 3. Swap photo files.
  const dir = photosDirectory();
  for (const entry of dir.list()) entry.delete();
  for (const name of needed) new File(staging, name).moveSync(photoFile(name));
  staging.delete();

  // The restored settings carry the old lastBackupAt; the backup itself is at least that recent.
  setSetting('lastBackupAt', contents.manifest.exportedAt, { notify: false });
  // Restored data matches the backup, so this shouldn't count as an unbacked-up change.
  notifyDataChanged('settings');
}
