/**
 * Encrypted `.polypocket` backup container (docs/SPEC.md §7.1).
 *
 *   [4]  magic "PPKT"
 *   [1]  container format version
 *   [16] salt
 *   [4]  PBKDF2 iteration count (uint32, big-endian)
 *   [12] AES-GCM nonce
 *   [..] ciphertext + 16-byte GCM tag
 *
 * The 25-byte header (magic through iterations) is also passed to AES-GCM as additional
 * authenticated data, so tampering with the iteration count or salt fails decryption.
 *
 * This module is pure (no native code) so it can be unit tested; the actual AES
 * implementation is injected (see cipher.ts).
 */
import type { AeadCipher } from './cipher';
import { type Kdf, nobleKdf } from './kdf';

export const MAGIC = new Uint8Array([0x50, 0x50, 0x4b, 0x54]); // "PPKT"
export const CONTAINER_VERSION = 1;
export const SALT_LENGTH = 16;
export const NONCE_LENGTH = 12;
export const TAG_LENGTH = 16;
export const DEFAULT_ITERATIONS = 600_000;
const HEADER_LENGTH = MAGIC.length + 1 + SALT_LENGTH + 4; // authenticated header
const PREFIX_LENGTH = HEADER_LENGTH + NONCE_LENGTH;

export class BackupFormatError extends Error {
  constructor(
    message: string,
    readonly code: 'not-a-backup' | 'unsupported-version' | 'truncated',
  ) {
    super(message);
    this.name = 'BackupFormatError';
  }
}

export class WrongPassphraseError extends Error {
  constructor() {
    super("That passphrase didn't unlock this backup.");
    this.name = 'WrongPassphraseError';
  }
}

export interface ContainerParts {
  salt: Uint8Array;
  iterations: number;
  nonce: Uint8Array;
  /** Ciphertext with the GCM tag appended. */
  sealed: Uint8Array;
}

function header(salt: Uint8Array, iterations: number): Uint8Array {
  const out = new Uint8Array(HEADER_LENGTH);
  out.set(MAGIC, 0);
  out[4] = CONTAINER_VERSION;
  out.set(salt, 5);
  new DataView(out.buffer).setUint32(5 + SALT_LENGTH, iterations, false);
  return out;
}

export function encodeContainer(parts: ContainerParts): Uint8Array {
  const h = header(parts.salt, parts.iterations);
  const out = new Uint8Array(PREFIX_LENGTH + parts.sealed.length);
  out.set(h, 0);
  out.set(parts.nonce, HEADER_LENGTH);
  out.set(parts.sealed, PREFIX_LENGTH);
  return out;
}

export function decodeContainer(bytes: Uint8Array): ContainerParts & { header: Uint8Array } {
  if (bytes.length < MAGIC.length || !MAGIC.every((b, i) => bytes[i] === b)) {
    throw new BackupFormatError("This file isn't a PolyPocket backup.", 'not-a-backup');
  }
  if (bytes.length < PREFIX_LENGTH + TAG_LENGTH) {
    throw new BackupFormatError('This backup file is incomplete or damaged.', 'truncated');
  }
  const version = bytes[4];
  if (version !== CONTAINER_VERSION) {
    throw new BackupFormatError(
      'This backup was made by a newer version of PolyPocket. Update the app to restore it.',
      'unsupported-version',
    );
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {
    header: bytes.slice(0, HEADER_LENGTH),
    salt: bytes.slice(5, 5 + SALT_LENGTH),
    iterations: view.getUint32(5 + SALT_LENGTH, false),
    nonce: bytes.slice(HEADER_LENGTH, PREFIX_LENGTH),
    sealed: bytes.slice(PREFIX_LENGTH),
  };
}

export function deriveKey(
  passphrase: string,
  salt: Uint8Array,
  iterations: number,
  kdf: Kdf = nobleKdf,
): Promise<Uint8Array> {
  // NFKC so the same passphrase typed on different keyboards (composed vs decomposed accents) matches.
  return kdf(passphrase.normalize('NFKC'), salt, iterations, 32);
}

export interface SealOptions {
  cipher: AeadCipher;
  randomBytes: (n: number) => Uint8Array;
  iterations?: number;
  kdf?: Kdf;
}

export async function sealBackup(
  plaintext: Uint8Array,
  passphrase: string,
  { cipher, randomBytes, iterations = DEFAULT_ITERATIONS, kdf }: SealOptions,
): Promise<Uint8Array> {
  const salt = randomBytes(SALT_LENGTH);
  const nonce = randomBytes(NONCE_LENGTH);
  const key = await deriveKey(passphrase, salt, iterations, kdf);
  const sealed = await cipher.encrypt(key, nonce, plaintext, header(salt, iterations));
  return encodeContainer({ salt, iterations, nonce, sealed });
}

export async function openBackup(
  file: Uint8Array,
  passphrase: string,
  cipher: AeadCipher,
  kdf?: Kdf,
): Promise<Uint8Array> {
  const parts = decodeContainer(file);
  const key = await deriveKey(passphrase, parts.salt, parts.iterations, kdf);
  try {
    return await cipher.decrypt(key, parts.nonce, parts.sealed, parts.header);
  } catch {
    // AES-GCM can't tell a wrong key from a corrupted file; a wrong passphrase is far more likely.
    throw new WrongPassphraseError();
  }
}
