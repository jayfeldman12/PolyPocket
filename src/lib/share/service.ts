/** Builds, sends and reads .polypocket-share files (docs/SPEC.md §8.2). */
import Constants from 'expo-constants';
import { Directory, File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

import { getProfile } from '@/db/repo/people';
import { getPhoto } from '@/db/repo/photos';
import { getProfileData } from '@/db/repo/share';
import { photoFile } from '@/lib/photos/storage';

import { buildShareFile, parseShareFile, SHARE_EXTENSION, type ShareContents } from './format';
import { encodeShareLink } from './link';
import { selectItems, type SharedProfile } from './profile';

function shareDir(): Directory {
  const d = new Directory(Paths.cache, 'share');
  if (!d.exists) d.create();
  return d;
}

/** "Sam.polypocket-share", "Sam and Alex…", "4 people…". */
function fileName(names: string[]): string {
  const safe = names.map((n) => n.replace(/[\\/:*?"<>|.\r\n\t]/g, '').trim() || 'Profile');
  const base = safe.length === 1 ? safe[0] : safe.length === 2 ? `${safe[0]} and ${safe[1]}` : `${safe.length} people`;
  return `${base}.${SHARE_EXTENSION}`;
}

type Selection = { profileId: string; keys: ReadonlySet<string> };

/** The chosen profiles with only their chosen items. Pictures are read when `withPictures`. */
async function collect(selections: Selection[], withPictures: boolean) {
  const profiles: SharedProfile[] = [];
  const photos = new Map<string, Uint8Array>();
  for (const { profileId, keys } of selections) {
    const data = getProfileData(profileId);
    const p = getProfile(profileId);
    if (!data || !p) continue;
    const picked = selectItems(data, keys);
    let picture = withPictures ? picked.picture : undefined;
    if (picture?.photoId) {
      const stored = getPhoto(picture.photoId);
      const f = stored ? photoFile(stored.fileName) : null;
      if (f?.exists) {
        const name = `${photos.size}.jpg`;
        photos.set(name, await f.bytes());
        picture = { width: picture.width, height: picture.height, focusX: picture.focusX, focusY: picture.focusY, file: name };
      } else picture = undefined;
    }
    profiles.push({ ...picked, picture, id: profileId, isSelf: p.kind === 'self' });
  }
  return { profiles, photos };
}

/** Builds a share file for these profiles with only the chosen items. Returns it (in the cache). */
export async function createShareFile(selections: Selection[]): Promise<File> {
  const dir = shareDir();
  for (const entry of dir.list()) entry.delete(); // Earlier shares.
  const { profiles, photos } = await collect(selections, true);
  const bytes = buildShareFile({ createdAt: new Date().toISOString(), profiles, photos }, Constants.expoConfig?.version ?? 'unknown');
  const file = new File(dir, fileName(profiles.map((p) => p.name)));
  file.create();
  file.write(bytes);
  return file;
}

/** The QR code link for these profiles (text only), and whether a chosen picture was left out. */
export async function createShareLink(selections: Selection[]): Promise<{ link: string; leftOutPicture: boolean }> {
  const { profiles } = await collect(selections, false);
  const leftOutPicture = selections.some((s) => s.keys.has('picture') && !!getProfileData(s.profileId)?.picture);
  const scheme = Constants.expoConfig?.scheme;
  const own = typeof scheme === 'string' ? scheme : Array.isArray(scheme) ? scheme[0] : undefined;
  return { link: encodeShareLink(profiles, new Date().toISOString(), own), leftOutPicture };
}

export async function sendShareFile(file: File): Promise<void> {
  await Sharing.shareAsync(file.uri, {
    mimeType: 'application/octet-stream',
    UTI: 'public.data',
    dialogTitle: 'Share profiles',
  });
}

/** Reads and validates a received file. Throws ShareFileError when it isn't one. */
export async function readShareFile(uri: string): Promise<ShareContents> {
  return parseShareFile(await new File(uri).bytes());
}
