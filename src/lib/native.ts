/**
 * Local native module (modules/polypocket-native). Optional, so tests and a stale native
 * build degrade to JS fallbacks instead of crashing.
 */
import { requireOptionalNativeModule } from 'expo';
import { strToU8 } from 'fflate';

import { bytesToBase64, base64ToBytes } from './base64';
import { type Kdf, nobleKdf } from './backup/kdf';

interface PolyPocketNativeModule {
  excludeFromBackup(uri: string): boolean;
  pbkdf2Sha256(passwordB64: string, saltB64: string, iterations: number, keyLength: number): Promise<string>;
  /** Android only. */
  saveFileAs?(sourceUri: string, suggestedName: string, mimeType: string): Promise<string | null>;
}

const native = requireOptionalNativeModule<PolyPocketNativeModule>('PolyPocketNative');

/** Excludes a file or directory from iOS device backups. No-op on Android (allowBackup=false). */
export function excludeFromBackup(uri: string): boolean {
  if (!native) return false;
  try {
    return native.excludeFromBackup(uri);
  } catch {
    return false;
  }
}

/** PBKDF2-HMAC-SHA256: native when available (fast), pure JS otherwise (slow on device). */
export const appKdf: Kdf = async (passphrase, salt, iterations, keyLength) => {
  if (!native) return nobleKdf(passphrase, salt, iterations, keyLength);
  const out = await native.pbkdf2Sha256(bytesToBase64(strToU8(passphrase)), bytesToBase64(salt), iterations, keyLength);
  return base64ToBytes(out);
};

export const hasNativeKdf = native != null;

/**
 * Android's "save as" screen for a file in app storage. Resolves true when saved, false when the
 * user backed out. Throws if this build doesn't have it (an older native build).
 */
export async function saveFileAs(sourceUri: string, suggestedName: string, mimeType: string): Promise<boolean> {
  if (!native?.saveFileAs) throw new Error('Saving to the phone needs the latest app build.');
  return (await native.saveFileAs(sourceUri, suggestedName, mimeType)) !== null;
}

/** RFC 7914 §11 / RFC 6070-style vector for PBKDF2-HMAC-SHA256("password", "salt", 4096, 32). */
const VECTOR_HEX = 'c5e478d59288c841aa530db6845c4c8d962893a001ce4e11a4963873aa98134a';

/** Dev-only sanity check that the native KDF matches the spec (and therefore the JS fallback). */
export async function selfCheckNativeKdf(): Promise<'ok' | 'mismatch' | 'unavailable'> {
  if (!native) return 'unavailable';
  const out = await appKdf('password', strToU8('salt'), 4096, 32);
  const hex = Array.from(out, (b) => b.toString(16).padStart(2, '0')).join('');
  return hex === VECTOR_HEX ? 'ok' : 'mismatch';
}
