import { segmentsCross } from '@/lib/web/geometry';
import { buildWebGraph, neighbors, type WebConnectionRow, type WebInput, type WebProfile } from '@/lib/web/graph';
import { layoutWeb, scoreLayout } from '@/lib/web/layout';

const person = (id: string, kind: WebProfile['kind'] = 'person'): WebProfile => ({
  id,
  kind,
  name: id,
  emoji: null,
  avatarThumb: null,
  avatarFocus: null,
});

const partner = { id: 'l-partner', name: 'Partner', color: '#7C5CFA', isRelationship: true };
const gameNight = { id: 'l-game', name: 'Game night', color: '#3B82F6', isRelationship: false };
const wife = { id: 'l-wife', name: 'Wife', color: '#EC4899', isRelationship: true };
const spouse = { id: 'l-spouse', name: 'Spouse', color: '#14B8A6', isRelationship: true };

const conn = (id: string, a: string, b: string, extra: Partial<WebConnectionRow> = {}): WebConnectionRow => ({
  id,
  aProfileId: a,
  bProfileId: b,
  mutual: true,
  tentative: false,
  aToBLabelId: null,
  bToALabelId: null,
  ...extra,
});

function input(overrides: Partial<WebInput> = {}): WebInput {
  return {
    selfId: 'me',
    nodes: [person('me', 'self'), person('sam'), person('riley'), person('alex')],
    personLabels: new Map([
      ['sam', [partner, gameNight]],
      ['riley', [gameNight]],
      ['alex', [partner]],
    ]),
    labels: new Map([partner, gameNight, wife, spouse].map((l) => [l.id, l])),
    connections: [],
    positions: new Map(),
    ...overrides,
  };
}

describe('web graph', () => {
  it('draws Me lines from relationship labels only', () => {
    const g = buildWebGraph(input());
    expect(g.edges.map((e) => [e.b, e.ab?.name, e.implied])).toEqual([
      ['sam', 'Partner', true],
      ['alex', 'Partner', true],
    ]);
    expect(g.nodes.find((n) => n.id === 'me')?.isSelf).toBe(true);
  });

  it('lets an explicit Me connection replace the implied line', () => {
    const g = buildWebGraph(
      input({
        connections: [
          conn('c1', 'sam', 'me', { mutual: false, aToBLabelId: 'l-wife', bToALabelId: 'l-spouse' }),
        ],
      }),
    );
    const samEdges = g.edges.filter((e) => e.a === 'sam' || e.b === 'sam');
    expect(samEdges).toEqual([
      {
        id: 'c1',
        a: 'sam',
        b: 'me',
        mutual: false,
        ab: { name: 'Wife', color: '#EC4899' },
        ba: { name: 'Spouse', color: '#14B8A6' },
        tentative: false,
        implied: false,
      },
    ]);
  });

  it('groups several connections per pair into one line, drawing the oldest settled one', () => {
    const g = buildWebGraph(
      input({
        selfId: null,
        connections: [
          conn('c1', 'sam', 'riley', { tentative: true, aToBLabelId: 'l-partner' }),
          conn('c2', 'riley', 'sam'),
          conn('c3', 'sam', 'alex'),
        ],
      }),
    );
    expect(g.edges).toHaveLength(3);
    expect(g.pairs.map((p) => [p.primary.id, p.edges.map((e) => e.id)])).toEqual([
      ['c2', ['c1', 'c2']],
      ['c3', ['c3']],
    ]);
    // Oriented like the drawn connection.
    expect([g.pairs[0].a, g.pairs[0].b]).toEqual(['riley', 'sam']);
    expect(g.edges[0].tentative).toBe(true);
    expect(neighbors(g.edges, 'sam')).toEqual(new Set(['sam', 'riley', 'alex']));
  });

  it('carries saved positions onto nodes', () => {
    const g = buildWebGraph(input({ positions: new Map([['sam', { x: 10, y: 20 }]]) }));
    expect(g.nodes.find((n) => n.id === 'sam')?.saved).toEqual({ x: 10, y: 20 });
    expect(g.nodes.find((n) => n.id === 'alex')?.saved).toBeNull();
  });

  it('leaves out people with no lines, and you when you have none', () => {
    // Riley only has a non-relationship label, so no line.
    expect(buildWebGraph(input()).nodes.map((n) => n.id)).toEqual(['me', 'sam', 'alex']);
    const lonely = buildWebGraph(input({ personLabels: new Map() }));
    expect(lonely.nodes).toEqual([]);
    const withoutMe = buildWebGraph(input({ personLabels: new Map(), connections: [conn('c1', 'sam', 'riley')] }));
    expect(withoutMe.nodes.map((n) => n.id)).toEqual(['sam', 'riley']);
  });

  it('ignores connections to profiles that are not nodes (e.g. system members)', () => {
    const g = buildWebGraph(
      input({
        connections: [
          conn('c1', 'sam', 'member-1'),
        ],
      }),
    );
    expect(g.edges.find((e) => e.id === 'c1')).toBeUndefined();
  });
});

describe('web layout', () => {
  // d3 schedules (and we immediately cancel) an animation timer; keep it off the real clock.
  beforeAll(() => jest.useFakeTimers());
  afterAll(() => jest.useRealTimers());
  const R = 26;
  const many = (n: number) => Array.from({ length: n }, (_, i) => person(`p${String(i).padStart(2, '0')}`));

  it('segment crossing ignores shared endpoints', () => {
    expect(segmentsCross({ x: 0, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }, { x: 10, y: 0 })).toBe(true);
    expect(segmentsCross({ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 })).toBe(false);
  });

  it('is deterministic and keeps Me at the origin', () => {
    const g = buildWebGraph(input({ connections: [conn('c1', 'sam', 'riley'), conn('c2', 'riley', 'alex')] }));
    const first = layoutWeb(g, R);
    expect(layoutWeb(g, R)).toEqual(first);
    expect(first.get('me')).toEqual({ x: 0, y: 0 });
  });

  it('keeps placed people exactly where they were put', () => {
    const g = buildWebGraph(
      input({
        connections: [conn('c1', 'sam', 'riley')],
        positions: new Map([
          ['me', { x: 50, y: 50 }],
          ['sam', { x: -300, y: 120 }],
        ]),
      }),
    );
    const out = layoutWeb(g, R);
    expect(out.get('me')).toEqual({ x: 50, y: 50 });
    expect(out.get('sam')).toEqual({ x: -300, y: 120 });
    expect(out.get('riley')).toBeDefined();
  });

  it('untangles a web with no crossings or lines through people', () => {
    // A ring of 8 people around Me, each also linked to the next: planar, so a good layout exists.
    const people = many(8);
    const g = buildWebGraph({
      selfId: 'me',
      nodes: [person('me', 'self'), ...people],
      personLabels: new Map(people.map((p) => [p.id, [partner]])),
      labels: new Map([[partner.id, partner]]),
      connections: people.map((p, i) => conn(`c${i}`, p.id, people[(i + 1) % people.length].id)),
      positions: new Map(),
    });
    const score = scoreLayout(g, layoutWeb(g, R), R);
    expect(score).toEqual({ crossings: 0, throughPeople: 0, overlaps: 0 });
  });
});
