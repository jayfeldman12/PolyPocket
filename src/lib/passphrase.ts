import type { Tone } from '@/theme';

export const MIN_PASSPHRASE_LENGTH = 8;

/** A rough, honest hint. Length matters most for a passphrase guarded by a slow KDF. */
export function passphraseStrength(p: string): { acceptable: boolean; tone: Tone; message: string } {
  if (p.length < MIN_PASSPHRASE_LENGTH) {
    return { acceptable: false, tone: 'danger', message: `Use at least ${MIN_PASSPHRASE_LENGTH} characters.` };
  }
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(p)).length;
  const words = p.trim().split(/\s+/).length;
  if (p.length >= 20 || (words >= 4 && p.length >= 16)) {
    return { acceptable: true, tone: 'positive', message: 'Strong passphrase.' };
  }
  if (p.length >= 12 && classes >= 2) {
    return { acceptable: true, tone: 'positive', message: 'Good. A few random words make it even stronger.' };
  }
  return { acceptable: true, tone: 'caution', message: 'OK, but longer is better. Try a few random words.' };
}
