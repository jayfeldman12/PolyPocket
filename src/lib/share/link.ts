/**
 * Share links for QR codes (docs/SPEC.md §8.2): `<scheme>://share/receive?d=<data>`, where
 * data is the profiles' JSON, deflated and base64url-encoded. Scanning the code with a phone's
 * camera opens PolyPocket's Import screen. Text only (pictures don't fit), and like share files
 * it isn't encrypted. Pure, so it's unit tested.
 */
import { deflateSync, inflateSync, strFromU8, strToU8 } from 'fflate';
import { z } from 'zod';

import { base64ToBytes, bytesToBase64 } from '../base64';
import { ShareFileError, type ShareContents } from './format';
import { type SharedProfile, sharedProfileSchema } from './profile';

/** The release app's scheme; the development build has its own (app.config.ts). */
export const DEFAULT_SCHEME = 'polypocket';
export const shareLinkBase = (scheme = DEFAULT_SCHEME) => `${scheme}://share/receive?d=`;
export const SHARE_LINK_BASE = shareLinkBase();
/** Longer links make QR codes too dense to scan reliably off a screen. */
export const MAX_SHARE_LINK_LENGTH = 1800;

const LINK_VERSION = 1;

const payloadSchema = z.object({ v: z.number().int(), at: z.string(), p: z.array(sharedProfileSchema) });

const toBase64Url = (bytes: Uint8Array) => bytesToBase64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromBase64Url = (s: string) => base64ToBytes(s.replace(/-/g, '+').replace(/_/g, '/'));

/**
 * Identifies one share: when it was made and who's in it. A QR code always carries the same
 * share, so this recognizes the same code coming back (e.g. Android re-delivering the link that
 * opened the app after recreating it).
 */
export function shareFingerprint(contents: Pick<ShareContents, 'createdAt' | 'profiles'>): string {
  return `${contents.createdAt}|${contents.profiles.map((p) => p.id).join(',')}`;
}

/** The link for these profiles (pictures left out). */
/** `scheme`: this app's own, so the code opens the same app (release or development) on the other phone. */
export function encodeShareLink(profiles: readonly SharedProfile[], createdAt: string, scheme = DEFAULT_SCHEME): string {
  const p = profiles.map(({ picture: _picture, ...rest }) => rest);
  const json = JSON.stringify({ v: LINK_VERSION, at: createdAt, p });
  return shareLinkBase(scheme) + toBase64Url(deflateSync(strToU8(json), { level: 9 }));
}

/** Reads the `d` parameter of a share link. Throws ShareFileError when it's damaged. */
export function decodeShareLink(d: string): ShareContents {
  let json: unknown;
  try {
    json = JSON.parse(strFromU8(inflateSync(fromBase64Url(d))));
  } catch {
    throw new ShareFileError('This QR code couldn’t be read. Try scanning it again.');
  }
  const parsed = payloadSchema.safeParse(json);
  if (!parsed.success) throw new ShareFileError('This QR code isn’t a PolyPocket share, or it’s damaged.');
  if (parsed.data.v > LINK_VERSION) {
    throw new ShareFileError('This was shared from a newer version of PolyPocket. Update the app to open it.');
  }
  return { createdAt: parsed.data.at, profiles: parsed.data.p as SharedProfile[], photos: new Map() };
}
