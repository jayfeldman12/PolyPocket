/**
 * The decrypted contents of a backup: a zip with manifest.json, data.json and photos/.
 * Pure (fflate + zod) so it can be unit tested.
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { z } from 'zod';

import { backupDataSchema, type BackupData } from './rows';
import { upgradeBackupData } from './upgrade';

/** Bump when the zip layout or manifest shape changes (not for schema changes). */
export const PAYLOAD_FORMAT_VERSION = 1;

export const manifestSchema = z.object({
  formatVersion: z.number().int(),
  schemaVersion: z.number().int(),
  appVersion: z.string(),
  exportedAt: z.string(),
  counts: z.object({
    people: z.number().int(),
    members: z.number().int(),
    photos: z.number().int(),
    notes: z.number().int(),
  }),
});
export type Manifest = z.infer<typeof manifestSchema>;

export interface BackupContents {
  manifest: Manifest;
  data: BackupData;
  /** File name (as stored in photo rows) → bytes. */
  photos: Map<string, Uint8Array>;
}

export class BackupContentError extends Error {
  constructor(
    message: string,
    readonly code: 'newer-schema' | 'invalid',
  ) {
    super(message);
    this.name = 'BackupContentError';
  }
}

export function countsFor(data: BackupData): Manifest['counts'] {
  return {
    people: data.profile.filter((p) => p.kind === 'person').length,
    members: data.profile.filter((p) => p.kind === 'member').length,
    photos: data.photo.length,
    notes: data.note.length,
  };
}

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

export function buildPayload(contents: BackupContents): Uint8Array {
  const files: Zippable = {
    'manifest.json': strToU8(JSON.stringify(contents.manifest, null, 2)),
    'data.json': strToU8(JSON.stringify(contents.data)),
  };
  const photos: Zippable = {};
  for (const [name, bytes] of contents.photos) {
    if (!SAFE_NAME.test(name)) throw new Error(`Unsafe photo file name: ${name}`);
    // JPEGs are already compressed; level 0 avoids wasting time.
    photos[name] = [bytes, { level: 0 }];
  }
  files['photos'] = photos;
  return zipSync(files, { level: 6 });
}

export function parsePayload(zip: Uint8Array, currentSchemaVersion: number): BackupContents {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(zip);
  } catch {
    throw new BackupContentError('This backup is damaged and could not be read.', 'invalid');
  }
  const manifestBytes = entries['manifest.json'];
  const dataBytes = entries['data.json'];
  if (!manifestBytes || !dataBytes) {
    throw new BackupContentError('This backup is missing required files.', 'invalid');
  }

  const manifest = manifestSchema.safeParse(safeJson(manifestBytes));
  if (!manifest.success) {
    throw new BackupContentError('This backup has an unreadable manifest.', 'invalid');
  }
  if (manifest.data.formatVersion > PAYLOAD_FORMAT_VERSION || manifest.data.schemaVersion > currentSchemaVersion) {
    throw new BackupContentError(
      'This backup was made by a newer version of PolyPocket. Update the app to restore it.',
      'newer-schema',
    );
  }

  const upgraded = upgradeBackupData(manifest.data.schemaVersion, safeJson(dataBytes));
  const data = backupDataSchema.safeParse(upgraded);
  if (!data.success) {
    throw new BackupContentError(
      `This backup's data didn't pass validation (${data.error.issues[0]?.path.join('.') ?? 'unknown'}).`,
      'invalid',
    );
  }

  const photos = new Map<string, Uint8Array>();
  for (const [path, bytes] of Object.entries(entries)) {
    if (!path.startsWith('photos/') || path.endsWith('/')) continue;
    const name = path.slice('photos/'.length);
    if (SAFE_NAME.test(name)) photos.set(name, bytes);
  }

  return { manifest: manifest.data, data: data.data, photos };
}

function safeJson(bytes: Uint8Array): unknown {
  try {
    return JSON.parse(strFromU8(bytes));
  } catch {
    return undefined;
  }
}
