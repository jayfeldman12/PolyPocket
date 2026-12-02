import { buildShareFile, parseShareFile, ShareFileError } from '@/lib/share/format';
import { decodeShareLink, encodeShareLink, MAX_SHARE_LINK_LENGTH, SHARE_LINK_BASE } from '@/lib/share/link';
import { planMerge, type ProfileData, resolveMerge, selectItems, shareItems, summarize } from '@/lib/share/profile';

function sam(): ProfileData {
  return {
    name: 'Sam',
    pronouns: 'they/them',
    emoji: '🌻',
    picture: { photoId: 'ph1', width: 100, height: 100, focusX: null, focusY: null },
    birthday: { month: 3, day: 4 },
    homeAddress: '1 Main St',
    spiceTolerance: 2,
    fields: [
      { id: 'f1', type: 'text', label: 'Ring size', value: { text: '7' } },
      { id: 'f2', type: 'phone', label: 'Mobile', value: { phone: '555' } },
    ],
    diet: [
      { id: 'd1', category: 'food', level: 'intolerance', name: 'Peanuts', note: 'EpiPen' },
      { id: 'd2', category: 'food', level: 'like', name: 'Pizza', note: '' },
    ],
    orders: [{ id: 'o1', label: 'Coffee', orderText: 'Oat latte' }],
    members: [],
  };
}

describe('choosing what to share', () => {
  it('lists every item and keeps only the chosen ones, without ids', () => {
    const p = sam();
    const keys = shareItems(p).map((i) => i.key);
    expect(keys).toEqual(['picture', 'pronouns', 'emoji', 'birthday', 'homeAddress', 'field:f1', 'field:f2', 'spice', 'diet:d1', 'diet:d2', 'order:o1']);
    const picked = selectItems(p, new Set(keys.filter((k) => k !== 'homeAddress' && k !== 'field:f2' && k !== 'diet:d2')));
    expect(picked.name).toBe('Sam');
    expect(picked.homeAddress).toBeUndefined();
    expect(picked.fields).toEqual([{ type: 'text', label: 'Ring size', value: { text: '7' } }]);
    expect(picked.diet.map((d) => d.name)).toEqual(['Peanuts']);
    expect(JSON.stringify(picked)).not.toContain('"id"');
  });

  it('always includes the name', () => {
    expect(selectItems(sam(), new Set()).name).toBe('Sam');
    expect(selectItems(sam(), new Set()).diet).toEqual([]);
  });
});

describe('merging a received profile', () => {
  const theirs = (): ProfileData => ({
    name: 'sam',
    pronouns: 'she/her',
    birthday: { month: 3, day: 4 },
    picture: { file: '0.jpg', width: 50, height: 50, focusX: 0.5, focusY: 0.2 },
    fields: [
      { type: 'text', label: 'ring size', value: { text: '7' } },
      { type: 'text', label: 'Shoe size', value: { text: '9' } },
    ],
    diet: [
      { category: 'food', level: 'dislike', name: 'peanuts', note: '' },
      { category: 'food', level: 'like', name: 'Sushi', note: '' },
    ],
    orders: [{ label: 'coffee', orderText: 'Black' }],
    members: [],
  });

  it('flags differences, adds what’s new, and matches by meaning (case-insensitive)', () => {
    const plan = planMerge(sam(), theirs());
    const by = Object.fromEntries(plan.map((e) => [e.key, e.status]));
    expect(by).toEqual({
      name: 'same',
      picture: 'conflict',
      pronouns: 'conflict',
      birthday: 'same',
      'field:text:ring size': 'same',
      'field:text:shoe size': 'add',
      'diet:food:peanuts': 'conflict',
      'diet:food:sushi': 'add',
      'order:coffee': 'conflict',
    });
    expect(summarize(plan)).toEqual({ add: 2, same: 3, conflict: 4 });
    expect(plan.find((e) => e.key === 'pronouns')).toMatchObject({ mine: 'they/them', theirs: 'she/her' });
  });

  it('keeps yours by default, takes theirs where chosen, and never removes anything', () => {
    const merged = resolveMerge(sam(), theirs(), { 'diet:food:peanuts': 'theirs', picture: 'theirs' });
    expect(merged.pronouns).toBe('they/them');
    expect(merged.picture?.file).toBe('0.jpg');
    expect(merged.homeAddress).toBe('1 Main St');
    expect(merged.orders).toEqual([{ id: 'o1', label: 'Coffee', orderText: 'Oat latte' }]);
    // Updated in place (same id), plus the additions at the end.
    expect(merged.diet.map((d) => [d.id, d.name, d.level])).toEqual([
      ['d1', 'peanuts', 'dislike'],
      ['d2', 'Pizza', 'like'],
      [undefined, 'Sushi', 'like'],
    ]);
    expect(merged.fields.map((f) => [f.id, f.label])).toEqual([
      ['f1', 'Ring size'],
      ['f2', 'Mobile'],
      [undefined, 'Shoe size'],
    ]);
  });

  it('fills in everything when merging into an empty profile', () => {
    const empty: ProfileData = { name: 'Sam', fields: [], diet: [], orders: [], members: [] };
    const plan = planMerge(empty, theirs());
    expect(plan.filter((e) => e.status === 'conflict')).toEqual([]);
    expect(resolveMerge(empty, theirs(), {}).diet).toHaveLength(2);
  });

  it('compares members by name', () => {
    const local: ProfileData = { ...sam(), plural: { membersTerm: 'Headmates' }, members: [{ id: 'm1', name: 'Ash', pronouns: 'he', emoji: null, description: '' }] };
    const incoming: ProfileData = {
      ...theirs(),
      plural: { membersTerm: 'Headmates' },
      members: [
        { name: 'ash', pronouns: 'he', emoji: null, description: '' },
        { name: 'Bee', pronouns: 'she', emoji: '🐝', description: 'Likes tea' },
      ],
    };
    const by = Object.fromEntries(planMerge(local, incoming).map((e) => [e.key, e.status]));
    expect(by).toMatchObject({ plural: 'same', 'member:ash': 'same', 'member:bee': 'add' });
  });
});

describe('share file', () => {
  it('round-trips profiles and pictures, and drops a picture whose image is missing', () => {
    const p = { ...selectItems(sam(), new Set(['pronouns', 'diet:d1'])), id: 'p1', isSelf: true };
    const withPic = { ...p, id: 'p2', isSelf: false, picture: { file: '0.jpg', width: 10, height: 10, focusX: null, focusY: null } };
    const lost = { ...p, id: 'p3', isSelf: false, picture: { file: 'gone.jpg', width: 10, height: 10, focusX: null, focusY: null } };
    const bytes = buildShareFile({ createdAt: '2026-12-02T00:00:00.000Z', profiles: [p, withPic, lost], photos: new Map([['0.jpg', new Uint8Array([1, 2, 3])]]) }, '1.0.0');
    const back = parseShareFile(bytes);
    expect(back.profiles[0]).toEqual(p);
    expect(back.profiles[1].picture?.file).toBe('0.jpg');
    expect(back.profiles[2].picture).toBeUndefined();
    expect([...back.photos.get('0.jpg')!]).toEqual([1, 2, 3]);
  });

  it('rejects other files', () => {
    expect(() => parseShareFile(new Uint8Array([1, 2, 3]))).toThrow(ShareFileError);
  });
});

describe('share links (QR codes)', () => {
  it('round-trips profiles without pictures, in a URL-safe link', () => {
    const p = { ...selectItems(sam(), new Set(shareItems(sam()).map((i) => i.key))), id: 'p1', isSelf: false };
    const link = encodeShareLink([p], '2026-12-02T00:00:00.000Z');
    expect(link.startsWith(SHARE_LINK_BASE)).toBe(true);
    const d = link.slice(SHARE_LINK_BASE.length);
    expect(d).toMatch(/^[A-Za-z0-9_-]+$/);
    const back = decodeShareLink(d);
    expect(back.profiles[0]).toEqual({ ...p, picture: undefined });
    expect(back.profiles[0].picture).toBeUndefined();
    // A typical profile fits comfortably in a QR code.
    expect(link.length).toBeLessThan(MAX_SHARE_LINK_LENGTH / 2);
  });

  it('uses the app’s own scheme, so the dev build’s codes open the dev build', () => {
    const p = { ...selectItems(sam(), new Set()), id: 'p1', isSelf: false };
    const link = encodeShareLink([p], '2026-12-02T00:00:00.000Z', 'polypocket-dev');
    expect(link.startsWith('polypocket-dev://share/receive?d=')).toBe(true);
    expect(decodeShareLink(link.split('d=')[1]).profiles[0].name).toBe('Sam');
  });

  it('rejects damaged data', () => {
    expect(() => decodeShareLink('not-a-share')).toThrow(ShareFileError);
  });
});
