import { AESEncryptionKey, AESSealedData, aesDecryptAsync, aesEncryptAsync } from 'expo-crypto';

import type { AeadCipher } from './cipher';

/** Native AES-256-GCM via expo-crypto (CryptoKit on iOS, javax.crypto on Android). */
export const expoCipher: AeadCipher = {
  async encrypt(key, nonce, plaintext, aad) {
    const k = await AESEncryptionKey.import(key);
    const sealed = await aesEncryptAsync(plaintext, k, {
      nonce: { bytes: nonce },
      additionalData: aad,
    });
    return sealed.ciphertext({ includeTag: true });
  },
  async decrypt(key, nonce, sealed, aad) {
    const k = await AESEncryptionKey.import(key);
    const data = AESSealedData.fromParts(nonce, sealed, 16);
    return aesDecryptAsync(data, k, { output: 'bytes', additionalData: aad });
  },
};
