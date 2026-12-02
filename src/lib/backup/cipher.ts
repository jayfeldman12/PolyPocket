import { gcm } from '@noble/ciphers/aes.js';

/** AES-256-GCM. `encrypt` returns ciphertext with the 16-byte tag appended. */
export interface AeadCipher {
  encrypt(key: Uint8Array, nonce: Uint8Array, plaintext: Uint8Array, aad: Uint8Array): Promise<Uint8Array>;
  decrypt(key: Uint8Array, nonce: Uint8Array, sealed: Uint8Array, aad: Uint8Array): Promise<Uint8Array>;
}

/**
 * Pure-JS AES-GCM. Used in tests and as a fallback. The app uses the native
 * implementation in cipher.expo.ts because JS AES over a large photo backup is slow.
 * Both produce identical output (standard AES-256-GCM).
 */
export const nobleCipher: AeadCipher = {
  async encrypt(key, nonce, plaintext, aad) {
    return gcm(key, nonce, aad).encrypt(plaintext);
  },
  async decrypt(key, nonce, sealed, aad) {
    return gcm(key, nonce, aad).decrypt(sealed);
  },
};
