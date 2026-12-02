
import { strToU8 } from 'fflate';

import { base64ToBytes, bytesToBase64 } from '@/lib/base64';
import { nobleKdf } from '@/lib/backup/kdf';

const hex = (b: Uint8Array) => Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');

describe('PBKDF2-HMAC-SHA256 (must match the native implementations byte for byte)', () => {
  it('matches the published test vectors', async () => {
    expect(hex(await nobleKdf('password', strToU8('salt'), 1, 32))).toBe(
      '120fb6cffcf8b32c43e7225256c4f837a86548c92ccc35480805987cb70be17b',
    );
    expect(hex(await nobleKdf('password', strToU8('salt'), 4096, 32))).toBe(
      'c5e478d59288c841aa530db6845c4c8d962893a001ce4e11a4963873aa98134a',
    );
  });
});

describe('base64', () => {
  it.each([[[]], [[0]], [[1, 2]], [[255, 254, 253]], [[0, 1, 2, 3, 4, 5, 6]]])('round-trips %j', (arr) => {
    const bytes = new Uint8Array(arr);
    const b64 = bytesToBase64(bytes);
    expect(b64).toBe(Buffer.from(bytes).toString('base64'));
    expect(Array.from(base64ToBytes(b64))).toEqual(arr);
  });

  it('encodes UTF-8 passphrases the way native code will see them', () => {
    expect(bytesToBase64(strToU8('café 🌻'))).toBe(Buffer.from('café 🌻', 'utf8').toString('base64'));
  });
});
