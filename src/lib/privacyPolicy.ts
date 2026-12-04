/**
 * The privacy policy, shown in Settings → Privacy policy and published as PRIVACY.md at the
 * repo root (the URL given to the App Store and Google Play). This file is the source of truth:
 * a test checks that PRIVACY.md equals privacyPolicyMarkdown(), so edit here and regenerate it
 * (command in src/__tests__/privacyPolicy.node.test.ts).
 * When app behavior changes what the policy says, update it and the effective date.
 */

export const REPO_URL = 'https://github.com/jayfeldman12/PolyPocket';
export const PRIVACY_POLICY_URL = `${REPO_URL}/blob/main/PRIVACY.md`;
export const ISSUES_URL = `${REPO_URL}/issues`;

/** A paragraph, or a bulleted list. */
export type PolicyBlock = string | { list: string[] };

export interface PolicySection {
  heading: string;
  blocks: PolicyBlock[];
}

export const privacyPolicy = {
  title: 'PolyPocket Privacy Policy',
  effective: 'December 4, 2026',
  intro: [
    'PolyPocket is a free, open-source app for keeping track of the people in your life, made by Lex Fuller. This policy explains what happens to the information you put into it.',
  ] as PolicyBlock[],
  sections: [
    {
      heading: 'Summary',
      blocks: [
        {
          list: [
            'PolyPocket has no accounts and no servers, and the app makes no network requests.',
            'There are no ads, analytics, crash reporting or tracking of any kind.',
            'I (the developer) never receive any of the information you enter.',
            'Information leaves your phone only when you send it somewhere yourself: by exporting a backup, sharing profiles, or tapping a phone number, address or link.',
          ],
        },
      ],
    },
    {
      heading: 'Information PolyPocket collects',
      blocks: [
        'None. Everything you enter, including people, names, pronouns, birthdays, addresses, food preferences, notes, photos, connections, labels and settings, is stored only on your device. It is never sent to me or anyone else, never sold, and never used for advertising.',
      ],
    },
    {
      heading: 'How your information is stored',
      blocks: [
        {
          list: [
            'The database is encrypted with SQLCipher (256-bit AES). Its key is generated on your phone and kept in the iOS Keychain or Android Keystore, set so that it never leaves the device or syncs to other devices.',
            "Photos are saved as files in the app’s private storage, protected by your phone’s built-in encryption. When you add a photo, PolyPocket re-saves it without location or other metadata.",
            "PolyPocket’s data is left out of iCloud and Android device backups.",
            'Uninstalling PolyPocket, or using Settings → Delete all data, permanently deletes everything. I can’t recover it for you, because I never have a copy. Export a backup if you want to keep your data.',
          ],
        },
      ],
    },
    {
      heading: 'Permissions',
      blocks: [
        'PolyPocket asks for a permission only when you first use the feature that needs it. Everything else works without it.',
        {
          list: [
            'Photos: to choose pictures of people. PolyPocket only receives the photos you pick.',
            'Camera: to take a picture of someone.',
            'Calendars: to show events from the calendars you connect to people. Events are read when you view them and are never copied into PolyPocket’s database or backups. On Android, if you choose “Turn on syncing” for a calendar, PolyPocket asks for calendar write access and uses it only to switch on syncing for that calendar. It never creates, changes or deletes events.',
            'Notifications: for birthday and date reminders, which are scheduled on your phone with no push server. You can hide names in reminders (Settings → Reminders) so nothing private shows on your lock screen.',
          ],
        },
      ],
    },
    {
      heading: 'When information leaves your phone',
      blocks: [
        'Only when you do it yourself:',
        {
          list: [
            'Backups: an exported backup is encrypted (AES-256-GCM) with a passphrase you choose, and you decide where it goes, such as Files, a cloud drive or email. Once it’s there, that service’s privacy policy applies. Nobody, including me, can open a backup without its passphrase or recover a forgotten one.',
            'Sharing profiles: you choose which people and which details to share. Share files and QR codes are not encrypted, because they’re meant to be read by the person you send them to, so anyone who receives the file or scans the code can read it. Labels, notes, other photos, connections and calendars are never included.',
            'Actions: tapping a phone number, email address, street address or link hands it to another app (Phone, Mail, Maps or your browser), and that app’s privacy policy applies.',
          ],
        },
      ],
    },
    {
      heading: 'Apple, Google and app stores',
      blocks: [
        'Apple and Google run the app stores and operating systems PolyPocket runs on, and they may collect information under their own privacy policies, such as download counts. If you’ve chosen to share diagnostics with app developers, they may also send me technical crash reports. These don’t contain the information you’ve entered into PolyPocket.',
      ],
    },
    {
      heading: 'Children',
      blocks: ['PolyPocket collects no information from anyone, including children.'],
    },
    {
      heading: 'Open source',
      blocks: [
        `PolyPocket’s source code is public under the MIT License at ${REPO_URL}, so anyone can check that it works as described here.`,
      ],
    },
    {
      heading: 'Changes to this policy',
      blocks: [
        'If this policy changes, the new version will be posted here with a new effective date and will ship in the next app update. Every past version is visible in the repository’s history.',
      ],
    },
    {
      heading: 'Contact',
      blocks: [
        `For questions about this policy or PolyPocket, open an issue at ${ISSUES_URL}. Issues are public, so please don’t include personal information.`,
      ],
    },
  ] as PolicySection[],
};

function blockMarkdown(block: PolicyBlock): string {
  return typeof block === 'string' ? block : block.list.map((item) => `- ${item}`).join('\n');
}

/** The policy as Markdown, exactly as PRIVACY.md should read. */
export function privacyPolicyMarkdown(): string {
  const parts = [
    `# ${privacyPolicy.title}`,
    `_Effective ${privacyPolicy.effective}_`,
    ...privacyPolicy.intro.map(blockMarkdown),
    ...privacyPolicy.sections.flatMap((s) => [`## ${s.heading}`, ...s.blocks.map(blockMarkdown)]),
  ];
  return `${parts.join('\n\n')}\n`;
}
