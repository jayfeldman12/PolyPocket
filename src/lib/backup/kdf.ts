import { pbkdf2Async } from '@noble/hashes/pbkdf2.js';
import { sha256 } from '@noble/hashes/sha2.js';

/**
 * PBKDF2-HMAC-SHA256 over the UTF-8 bytes of `passphrase`. The passphrase is already
 * NFKC-normalized by the caller. Implementations must be byte-for-byte interchangeable.
 */
export type Kdf = (passphrase: string, salt: Uint8Array, iterations: number, keyLength: number) => Promise<Uint8Array>;

/** Pure JS. Fine in tests and on desktop JITs; slow (tens of seconds) under Hermes at 600k iterations. */
export const nobleKdf: Kdf = (passphrase, salt, iterations, keyLength) =>
  pbkdf2Async(sha256, passphrase, salt, { c: iterations, dkLen: keyLength, asyncTick: 25 });
