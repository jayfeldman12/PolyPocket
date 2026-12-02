import { randomBytes } from '@noble/hashes/utils.js';

import { nobleCipher } from '@/lib/backup/cipher';
import {
  BackupFormatError,
  decodeContainer,
  openBackup,
  sealBackup,
  WrongPassphraseError,
} from '@/lib/backup/container';
import { BackupContentError, buildPayload, parsePayload, type BackupContents } from '@/lib/backup/payload';
import type { BackupData } from '@/lib/backup/rows';
import { CURRENT_SCHEMA_VERSION } from '@/lib/backup/upgrade';

// Low iteration count keeps tests fast; the count is stored in the header so any value round-trips.
const opts = { cipher: nobleCipher, randomBytes, iterations: 1000 };
const ts = '2026-11-27T00:00:00.000Z';

function sampleData(): BackupData {
  return {
    profile: [
      {
        id: 'p1',
        kind: 'person',
        parentId: null,
        name: 'Sam',
        emoji: '🌻',
        pronouns: 'they/them',
        description: null,
        isPlural: true,
        membersTerm: 'Headmates',
        avatarPhotoId: 'ph1',
        avatarFocusX: 0.5,
        avatarFocusY: 0.25,
        webX: 12.5,
        webY: -40,
        spiceTolerance: 3,
        sortOrder: 0,
        createdAt: ts,
        updatedAt: ts,
      },
      {
        id: 'm1',
        kind: 'member',
        parentId: 'p1',
        name: 'Ash',
        emoji: null,
        pronouns: 'she/her',
        description: 'Likes tea',
        isPlural: false,
        membersTerm: null,
        avatarPhotoId: null,
        avatarFocusX: null,
        avatarFocusY: null,
        webX: null,
        webY: null,
        spiceTolerance: null,
        sortOrder: 0,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    label: [{ id: 'l1', name: 'Partner', color: '#7C5CFA', isRelationship: true, sortOrder: 0, createdAt: ts, updatedAt: ts }],
    profileLabel: [{ profileId: 'p1', labelId: 'l1', position: 0 }],
    field: [
      {
        id: 'f1',
        profileId: 'p1',
        type: 'date',
        label: 'Birthday',
        value: '{"month":3,"day":4}',
        builtinKey: 'birthday',
        remindDaysBefore: 0,
        position: 0,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    dietItem: [
      {
        id: 'd1',
        profileId: 'p1',
        category: 'food',
        name: 'Peanuts',
        level: 'intolerance',
        note: 'EpiPen',
        position: 0,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    orderPreference: [],
    note: [{ id: 'n1', profileId: 'p1', title: 'Hi', body: 'Body', createdAt: ts, updatedAt: ts }],
    photo: [
      {
        id: 'ph1',
        profileId: 'p1',
        fileName: 'a.jpg',
        thumbFileName: 'a_thumb.jpg',
        width: 10,
        height: 10,
        position: 0,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    connection: [
      {
        id: 'c1',
        aProfileId: 'p1',
        bProfileId: 'm1',
        mutual: false,
        tentative: true,
        aToBLabelId: 'l1',
        bToALabelId: null,
        createdAt: ts,
        updatedAt: ts,
      },
    ],
    calendarLink: [
      { id: 'cal1', profileId: 'p1', calendarId: '7', title: 'Sam', account: 'sam@example.com', position: 0, createdAt: ts, updatedAt: ts },
    ],
    setting: [{ key: 'backupReminderEnabled', value: 'true' }],
  };
}

function sampleContents(): BackupContents {
  return {
    manifest: {
      formatVersion: 1,
      schemaVersion: CURRENT_SCHEMA_VERSION,
      appVersion: '1.0.0',
      exportedAt: ts,
      counts: { people: 1, members: 1, photos: 1, notes: 1 },
    },
    data: sampleData(),
    photos: new Map([
      ['a.jpg', new Uint8Array([1, 2, 3])],
      ['a_thumb.jpg', new Uint8Array([4, 5])],
    ]),
  };
}

describe('backup container', () => {
  it('round-trips with the right passphrase', async () => {
    const plain = new TextEncoder().encode('hello backup');
    const sealed = await sealBackup(plain, 'correct horse', opts);
    expect(Array.from(sealed.slice(0, 4))).toEqual([0x50, 0x50, 0x4b, 0x54]);
    expect(decodeContainer(sealed).iterations).toBe(1000);
    const opened = await openBackup(sealed, 'correct horse', nobleCipher);
    expect(new TextDecoder().decode(opened)).toBe('hello backup');
  });

  it('rejects a wrong passphrase', async () => {
    const sealed = await sealBackup(new Uint8Array([1, 2, 3]), 'right', opts);
    await expect(openBackup(sealed, 'wrong', nobleCipher)).rejects.toBeInstanceOf(WrongPassphraseError);
  });

  it('detects tampering with the header (iterations are authenticated)', async () => {
    const sealed = await sealBackup(new Uint8Array([1, 2, 3]), 'pw', opts);
    const tampered = sealed.slice();
    tampered[24] ^= 1; // last byte of the iteration count
    await expect(openBackup(tampered, 'pw', nobleCipher)).rejects.toBeInstanceOf(WrongPassphraseError);
  });

  it('rejects files that are not backups', () => {
    expect(() => decodeContainer(new TextEncoder().encode('PK zip file'))).toThrow(BackupFormatError);
    const future = new Uint8Array(100);
    future.set([0x50, 0x50, 0x4b, 0x54, 99]);
    expect(() => decodeContainer(future)).toThrow(/newer version/);
  });

  it('normalizes the passphrase so composed/decomposed accents match', async () => {
    const sealed = await sealBackup(new Uint8Array([9]), 'café', opts);
    const opened = await openBackup(sealed, 'café', nobleCipher);
    expect(Array.from(opened)).toEqual([9]);
  });
});

describe('backup payload', () => {
  it('round-trips data and photos', () => {
    const contents = sampleContents();
    const parsed = parsePayload(buildPayload(contents), CURRENT_SCHEMA_VERSION);
    expect(parsed.manifest).toEqual(contents.manifest);
    expect(parsed.data).toEqual(contents.data);
    expect(Array.from(parsed.photos.get('a.jpg')!)).toEqual([1, 2, 3]);
    expect(parsed.photos.size).toBe(2);
  });

  it('end to end: payload inside an encrypted container', async () => {
    const zip = buildPayload(sampleContents());
    const sealed = await sealBackup(zip, 'pw', opts);
    const parsed = parsePayload(await openBackup(sealed, 'pw', nobleCipher), CURRENT_SCHEMA_VERSION);
    expect(parsed.data.profile.map((p) => p.name)).toEqual(['Sam', 'Ash']);
  });

  it('refuses backups from a newer schema', () => {
    const contents = sampleContents();
    contents.manifest.schemaVersion = CURRENT_SCHEMA_VERSION + 1;
    expect(() => parsePayload(buildPayload(contents), CURRENT_SCHEMA_VERSION)).toThrow(BackupContentError);
  });

  it('rejects invalid rows', () => {
    const contents = sampleContents();
    (contents.data.dietItem[0] as { level: string }).level = 'extremely';
    expect(() => parsePayload(buildPayload(contents), CURRENT_SCHEMA_VERSION)).toThrow(/validation/);
  });

  it('upgrades schema-1 backups: adds avatar focus, converts old diet levels', () => {
    const contents = sampleContents();
    contents.manifest.schemaVersion = 1;
    for (const p of contents.data.profile) {
      delete (p as Partial<typeof p>).avatarFocusX;
      delete (p as Partial<typeof p>).avatarFocusY;
    }
    Object.assign(contents.data.dietItem[0], { category: 'drink', level: 'allergy' });
    delete (contents.data.label[0] as Partial<(typeof contents.data.label)[0]>).isRelationship;
    delete (contents.data as Partial<typeof contents.data>).connection;
    delete (contents.data as Partial<typeof contents.data>).calendarLink;
    const parsed = parsePayload(buildPayload(contents), CURRENT_SCHEMA_VERSION);
    expect(parsed.data.profile[0]).toMatchObject({ name: 'Sam', avatarFocusX: null, avatarFocusY: null });
    expect(parsed.data.dietItem[0]).toMatchObject({ category: 'food', level: 'intolerance', note: 'EpiPen' });
    expect(parsed.data.label[0].isRelationship).toBe(true);
    expect(parsed.data.connection).toEqual([]);
    expect(parsed.data.calendarLink).toEqual([]);
  });

  it('upgrades schema-4 backups: adds web positions and tentative', () => {
    const contents = sampleContents();
    contents.manifest.schemaVersion = 4;
    for (const p of contents.data.profile) {
      delete (p as Partial<typeof p>).webX;
      delete (p as Partial<typeof p>).webY;
    }
    delete (contents.data.connection[0] as Partial<(typeof contents.data.connection)[0]>).tentative;
    const parsed = parsePayload(buildPayload(contents), CURRENT_SCHEMA_VERSION);
    expect(parsed.data.profile[0]).toMatchObject({ webX: null, webY: null });
    expect(parsed.data.connection[0]).toMatchObject({ id: 'c1', tentative: false });
  });

  it('upgrades schema-8 backups: birthday and anniversary reminders on', () => {
    const contents = sampleContents();
    contents.manifest.schemaVersion = 8;
    const base = contents.data.field[0];
    contents.data.field = [
      { ...base, id: 'b', type: 'date', label: 'Birthday', builtinKey: 'birthday', value: '{"month":1,"day":2}' },
      { ...base, id: 'a', type: 'date', label: 'Our anniversary', builtinKey: null, value: '{"month":1,"day":2}' },
      { ...base, id: 'o', type: 'date', label: 'First met', builtinKey: null, value: '{"month":1,"day":2}' },
    ];
    for (const f of contents.data.field) delete (f as Partial<typeof f>).remindDaysBefore;
    const parsed = parsePayload(buildPayload(contents), CURRENT_SCHEMA_VERSION);
    expect(parsed.data.field.map((f) => [f.id, f.remindDaysBefore])).toEqual([
      ['b', 0],
      ['a', 0],
      ['o', null],
    ]);
  });

  it('upgrades schema-5 backups: people ordered oldest first', () => {
    const contents = sampleContents();
    contents.manifest.schemaVersion = 5;
    const sam = contents.data.profile[0];
    contents.data.profile.push(
      { ...sam, id: 'p0', name: 'Older', createdAt: '2020-01-01T00:00:00.000Z', sortOrder: 5 },
      { ...sam, id: 'p2', name: 'Newer', createdAt: '2030-01-01T00:00:00.000Z', sortOrder: -3 },
    );
    const parsed = parsePayload(buildPayload(contents), CURRENT_SCHEMA_VERSION);
    const people = parsed.data.profile.filter((p) => p.kind === 'person').sort((a, b) => a.sortOrder - b.sortOrder);
    expect(people.map((p) => p.id)).toEqual(['p0', 'p1', 'p2']);
    expect(parsed.data.profile.find((p) => p.id === 'm1')?.sortOrder).toBe(0);
  });

  it('upgrades schema-6 backups: labels ordered by creation', () => {
    const contents = sampleContents();
    contents.manifest.schemaVersion = 6;
    const base = contents.data.label[0];
    delete (base as Partial<typeof base>).sortOrder;
    contents.data.label.push({ ...base, id: 'l0', name: 'Older', createdAt: '2020-01-01T00:00:00.000Z' });
    const parsed = parsePayload(buildPayload(contents), CURRENT_SCHEMA_VERSION);
    expect(Object.fromEntries(parsed.data.label.map((l) => [l.id, l.sortOrder]))).toEqual({ l0: 0, l1: 1 });
  });

  it('refuses unsafe photo names when building', () => {
    const contents = sampleContents();
    contents.photos.set('../escape.jpg', new Uint8Array([0]));
    expect(() => buildPayload(contents)).toThrow(/Unsafe/);
  });
});
