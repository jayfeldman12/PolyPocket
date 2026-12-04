import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { privacyPolicyMarkdown } from '@/lib/privacyPolicy';

describe('privacy policy', () => {
  it('PRIVACY.md matches the in-app policy (src/lib/privacyPolicy.ts)', () => {
    const published = readFileSync(join(__dirname, '../../PRIVACY.md'), 'utf8');
    // privacyPolicy.ts is the source. To regenerate PRIVACY.md after editing it:
    //   node --experimental-strip-types -e "import('./src/lib/privacyPolicy.ts').then(m => process.stdout.write(m.privacyPolicyMarkdown()))" > PRIVACY.md
    expect(published).toBe(privacyPolicyMarkdown());
  });
});
