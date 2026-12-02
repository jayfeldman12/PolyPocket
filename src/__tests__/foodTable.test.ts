import { type DietLevel } from '@/lib/diet';
import { itemsForPerson, rowsByItem, selectPeople, type TableItem, type TablePerson } from '@/lib/foodTable';

const people: TablePerson[] = [
  { id: 'me', isSelf: true, labelIds: [] },
  { id: 'sam', isSelf: false, labelIds: ['partner'] },
  { id: 'alex', isSelf: false, labelIds: ['game'] },
  { id: 'riley', isSelf: false, labelIds: ['game', 'partner'] },
];

const item = (profileId: string, name: string, level: DietLevel, category: 'food' | 'cuisine' = 'food', note = ''): TableItem => ({
  profileId,
  name,
  level,
  category,
  note,
});

const ALL = new Set<DietLevel>(['intolerance', 'dislike', 'like']);

describe('food table', () => {
  it('selects people by explicit pick, else by label, else everyone', () => {
    const none = new Set<string>();
    expect(selectPeople(people, { personIds: none, labelIds: none }).map((p) => p.id)).toEqual(['me', 'sam', 'alex', 'riley']);
    expect(selectPeople(people, { personIds: none, labelIds: new Set(['game']) }).map((p) => p.id)).toEqual(['alex', 'riley']);
    expect(selectPeople(people, { personIds: new Set(['sam']), labelIds: new Set(['game']) }).map((p) => p.id)).toEqual(['sam']);
  });

  it('groups items by name across people, worst first', () => {
    const items = [
      item('alex', 'Cilantro', 'dislike'),
      item('sam', 'peanuts', 'intolerance'),
      item('alex', 'Peanuts ', 'dislike'),
      item('riley', 'Pizza', 'like'),
      item('sam', 'Pizza', 'like'),
      item('me', 'Olives', 'dislike'),
      item('sam', 'Thai', 'like', 'cuisine'),
    ];
    const rows = rowsByItem(items, people, 'food', ALL);
    expect(rows.map((r) => [r.name, r.worst, r.entries.map((e) => `${e.profileId}:${e.level}`)])).toEqual([
      ['peanuts', 'intolerance', ['sam:intolerance', 'alex:dislike']],
      ['Cilantro', 'dislike', ['alex:dislike']],
      ['Olives', 'dislike', ['me:dislike']],
      ['Pizza', 'like', ['sam:like', 'riley:like']],
    ]);
  });

  it('only counts selected people, the chosen category and levels', () => {
    const items = [item('sam', 'Peanuts', 'intolerance'), item('alex', 'Peanuts', 'like'), item('sam', 'Thai', 'like', 'cuisine')];
    const onlyAlex = people.filter((p) => p.id === 'alex');
    expect(rowsByItem(items, onlyAlex, 'food', ALL).map((r) => [r.name, r.worst])).toEqual([['Peanuts', 'like']]);
    expect(rowsByItem(items, people, 'food', new Set<DietLevel>(['like'])).map((r) => r.entries.length)).toEqual([1]);
    expect(rowsByItem(items, people, 'cuisine', ALL).map((r) => r.name)).toEqual(['Thai']);
  });

  it('lists one person’s items by level', () => {
    const items = [item('sam', 'Pizza', 'like'), item('sam', 'Peanuts', 'intolerance'), item('alex', 'Olives', 'dislike')];
    expect(itemsForPerson(items, 'sam', 'food', ALL).map((g) => [g.level, g.items.map((i) => i.name)])).toEqual([
      ['intolerance', ['Peanuts']],
      ['like', ['Pizza']],
    ]);
  });
});
