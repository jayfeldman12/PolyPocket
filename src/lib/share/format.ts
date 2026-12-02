/**
 * The .polypocket-share file: a zip with manifest.json, profiles.json and photos/ (profile
 * pictures only). Not encrypted: it's meant to be sent to someone. Pure (fflate + zod).
 */
import { strFromU8, strToU8, unzipSync, zipSync, type Zippable } from 'fflate';
import { z } from 'zod';

import { type SharedProfile, sharedProfileSchema } from './profile';

export const SHARE_EXTENSION = 'polypocket-share';
/** Bump when the layout or profile shape changes incompatibly. */
export const SHARE_FORMAT_VERSION = 1;

const manifestSchema = z.object({
  kind: z.literal('polypocket-share'),
  formatVersion: z.number().int(),
  appVersion: z.string(),
  createdAt: z.string(),
});

export interface ShareContents {
  createdAt: string;
  profiles: SharedProfile[];
  /** photos/ entries: name → bytes. */
  photos: Map<string, Uint8Array>;
}

export class ShareFileError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ShareFileError';
  }
}

const SAFE_NAME = /^[A-Za-z0-9._-]+$/;

export function buildShareFile(contents: ShareContents, appVersion: string): Uint8Array {
  const photos: Zippable = {};
  for (const [name, bytes] of contents.photos) {
    if (!SAFE_NAME.test(name)) throw new Error(`Unsafe photo file name: ${name}`);
    photos[name] = [bytes, { level: 0 }];
  }
  return zipSync(
    {
      'manifest.json': strToU8(
        JSON.stringify({ kind: 'polypocket-share', formatVersion: SHARE_FORMAT_VERSION, appVersion, createdAt: contents.createdAt }),
      ),
      'profiles.json': strToU8(JSON.stringify(contents.profiles)),
      photos,
    },
    { level: 6 },
  );
}

export function parseShareFile(bytes: Uint8Array): ShareContents {
  let entries: Record<string, Uint8Array>;
  try {
    entries = unzipSync(bytes);
  } catch {
    throw new ShareFileError('This isn’t a PolyPocket share file, or it’s damaged.');
  }
  const manifest = manifestSchema.safeParse(json(entries['manifest.json']));
  if (!manifest.success) throw new ShareFileError('This isn’t a PolyPocket share file.');
  if (manifest.data.formatVersion > SHARE_FORMAT_VERSION) {
    throw new ShareFileError('This was shared from a newer version of PolyPocket. Update the app to open it.');
  }
  const profiles = z.array(sharedProfileSchema).safeParse(json(entries['profiles.json']));
  if (!profiles.success) {
    throw new ShareFileError(`This share file couldn’t be read (${profiles.error.issues[0]?.path.join('.') ?? 'unknown'}).`);
  }

  const photos = new Map<string, Uint8Array>();
  for (const [path, data] of Object.entries(entries)) {
    const name = path.startsWith('photos/') ? path.slice('photos/'.length) : '';
    if (name && SAFE_NAME.test(name)) photos.set(name, data);
  }
  // A picture whose image is missing is dropped rather than failing the whole file.
  const checked = (profiles.data as SharedProfile[]).map((p) =>
    p.picture && !(p.picture.file && photos.has(p.picture.file)) ? { ...p, picture: undefined } : p,
  );
  return { createdAt: manifest.data.createdAt, profiles: checked, photos };
}

function json(bytes: Uint8Array | undefined): unknown {
  if (!bytes) return undefined;
  try {
    return JSON.parse(strFromU8(bytes));
  } catch {
    return undefined;
  }
}
