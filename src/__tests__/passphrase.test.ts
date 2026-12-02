import { passphraseStrength } from '@/lib/passphrase';

describe('backup passphrase', () => {
  it('needs at least 6 characters, and nudges toward longer ones', () => {
    expect(passphraseStrength('abc12').acceptable).toBe(false);
    expect(passphraseStrength('abc123')).toMatchObject({ acceptable: true, tone: 'caution' });
    expect(passphraseStrength('purple otter lamp river')).toMatchObject({ acceptable: true, tone: 'positive' });
  });
});
