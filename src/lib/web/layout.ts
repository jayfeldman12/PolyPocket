/**
 * Automatic placement for the web (docs/SPEC.md §8.3).
 *
 * People the user has placed stay where they are; everyone else is placed by a force
 * simulation run to completion up front (personal webs are small), followed by a clean-up
 * pass that swaps or mirrors people whenever that removes lines crossing each other or
 * passing through someone. A few starting arrangements are tried and the tidiest wins.
 * Deterministic for the same input.
 */
import { forceCollide, forceLink, forceManyBody, forceSimulation, forceX, forceY, type SimulationNodeDatum } from 'd3-force';

import { segmentDistance, segmentsCrossXY } from './geometry';
import type { Point, WebGraph } from './graph';

interface SimNode extends SimulationNodeDatum {
  id: string;
}

interface SimLink {
  source: SimNode;
  target: SimNode;
}

/** Cooling rate: ~110 ticks to settle (d3's default 300 adds little here). */
const ALPHA_DECAY = 0.04;
const UNTANGLE_ROUNDS = 6;

/** Small seeded PRNG (mulberry32), so layouts don't change between renders. */
export function seededRandom(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------------------------------------------------------------------------------------------
// Scoring

export interface LayoutScore {
  /** Pairs of lines that cross. */
  crossings: number;
  /** Lines passing through (or very near) someone they don't join. */
  throughPeople: number;
  /** Pairs of people sitting on top of each other. */
  overlaps: number;
}

const WEIGHT = { crossings: 1, throughPeople: 3, overlaps: 5 };

const total = (s: LayoutScore) =>
  s.crossings * WEIGHT.crossings + s.throughPeople * WEIGHT.throughPeople + s.overlaps * WEIGHT.overlaps;

/**
 * Scores a layout, and re-scores just the part touched by moving a few people (so the
 * clean-up pass stays fast). Works on index arrays; `xs`/`ys` are edited in place.
 */
class Scorer {
  readonly ids: string[];
  readonly xs: Float64Array;
  readonly ys: Float64Array;
  private readonly segA: number[] = [];
  private readonly segB: number[] = [];
  private readonly segsOf: number[][];
  private readonly through2: number;
  private readonly overlap2: number;

  constructor(graph: WebGraph, positions: Map<string, Point>, nodeRadius: number) {
    this.ids = graph.nodes.map((n) => n.id).filter((id) => positions.has(id));
    const index = new Map(this.ids.map((id, i) => [id, i]));
    this.xs = Float64Array.from(this.ids, (id) => positions.get(id)!.x);
    this.ys = Float64Array.from(this.ids, (id) => positions.get(id)!.y);
    this.segsOf = this.ids.map(() => []);
    for (const p of graph.pairs) {
      const a = index.get(p.a);
      const b = index.get(p.b);
      if (a === undefined || b === undefined) continue;
      this.segsOf[a].push(this.segA.length);
      this.segsOf[b].push(this.segA.length);
      this.segA.push(a);
      this.segB.push(b);
    }
    this.through2 = nodeRadius * 1.6;
    this.overlap2 = nodeRadius * 2.5;
  }

  indexOf(id: string): number {
    return this.ids.indexOf(id);
  }

  toMap(): Map<string, Point> {
    return new Map(this.ids.map((id, i) => [id, { x: this.xs[i], y: this.ys[i] }]));
  }

  private crosses(i: number, j: number): boolean {
    const { segA, segB, xs, ys } = this;
    const a1 = segA[i];
    const b1 = segB[i];
    const a2 = segA[j];
    const b2 = segB[j];
    if (a1 === a2 || a1 === b2 || b1 === a2 || b1 === b2) return false;
    return segmentsCrossXY(xs[a1], ys[a1], xs[b1], ys[b1], xs[a2], ys[a2], xs[b2], ys[b2]);
  }

  private through(seg: number, n: number): boolean {
    const a = this.segA[seg];
    const b = this.segB[seg];
    if (a === n || b === n) return false;
    const { xs, ys } = this;
    return segmentDistance(xs[n], ys[n], xs[a], ys[a], xs[b], ys[b]) < this.through2;
  }

  private overlap(m: number, n: number): boolean {
    return Math.hypot(this.xs[m] - this.xs[n], this.ys[m] - this.ys[n]) < this.overlap2;
  }

  /** Everything, broken down. */
  score(): LayoutScore {
    const out = { crossings: 0, throughPeople: 0, overlaps: 0 };
    const segs = this.segA.length;
    const n = this.ids.length;
    for (let i = 0; i < segs; i++) {
      for (let j = i + 1; j < segs; j++) if (this.crosses(i, j)) out.crossings++;
      for (let k = 0; k < n; k++) if (this.through(i, k)) out.throughPeople++;
    }
    for (let i = 0; i < n; i++) for (let j = i + 1; j < n; j++) if (this.overlap(i, j)) out.overlaps++;
    return out;
  }

  /** People involved in any crossing, line-through-person or overlap: worth moving. */
  troubled(): Set<number> {
    const out = new Set<number>();
    const segs = this.segA.length;
    const n = this.ids.length;
    const addSeg = (i: number) => {
      out.add(this.segA[i]);
      out.add(this.segB[i]);
    };
    for (let i = 0; i < segs; i++) {
      for (let j = i + 1; j < segs; j++) {
        if (this.crosses(i, j)) {
          addSeg(i);
          addSeg(j);
        }
      }
      for (let k = 0; k < n; k++) {
        if (this.through(i, k)) {
          addSeg(i);
          out.add(k);
        }
      }
    }
    for (let i = 0; i < n; i++) {
      for (let j = i + 1; j < n; j++) {
        if (this.overlap(i, j)) {
          out.add(i);
          out.add(j);
        }
      }
    }
    return out;
  }

  /** Weighted cost of just the terms involving person `m` and/or person `n` (each counted once). */
  local(m: number, n = -1): number {
    const segs = this.segA.length;
    const count = this.ids.length;
    const own = n < 0 ? this.segsOf[m] : [...this.segsOf[m], ...this.segsOf[n]];
    const mine = (s: number) => this.segA[s] === m || this.segB[s] === m || this.segA[s] === n || this.segB[s] === n;
    let c = 0;
    for (const i of own) {
      for (let j = 0; j < segs; j++) {
        if (j === i || (mine(j) && j < i)) continue;
        if (this.crosses(i, j)) c += WEIGHT.crossings;
      }
      for (let k = 0; k < count; k++) if (this.through(i, k)) c += WEIGHT.throughPeople;
    }
    for (const p of n < 0 ? [m] : [m, n]) {
      for (let i = 0; i < segs; i++) if (!mine(i) && this.through(i, p)) c += WEIGHT.throughPeople;
      for (let k = 0; k < count; k++) {
        if (k === p || ((k === m || k === n) && k < p)) continue;
        if (this.overlap(p, k)) c += WEIGHT.overlaps;
      }
    }
    return c;
  }
}

export function scoreLayout(graph: WebGraph, positions: Map<string, Point>, nodeRadius: number): LayoutScore {
  return new Scorer(graph, positions, nodeRadius).score();
}

// ---------------------------------------------------------------------------------------------
// Simulation

/** Pushes people off lines they aren't part of (and the line the other way). */
function forceAvoidLines(links: SimLink[], nodes: SimNode[], clearance: number) {
  return (alpha: number) => {
    for (const { source: s, target: t } of links) {
      const ax = s.x ?? 0;
      const ay = s.y ?? 0;
      const bx = t.x ?? 0;
      const by = t.y ?? 0;
      const len = Math.hypot(bx - ax, by - ay) || 1;
      for (const n of nodes) {
        if (n === s || n === t) continue;
        const px = n.x ?? 0;
        const py = n.y ?? 0;
        const d = segmentDistance(px, py, ax, ay, bx, by);
        if (d >= clearance) continue;
        // Away from the line along its normal, on the side the person is on.
        let nx = -(by - ay) / len;
        let ny = (bx - ax) / len;
        if ((px - ax) * nx + (py - ay) * ny < 0) {
          nx = -nx;
          ny = -ny;
        }
        const k = ((clearance - d) / clearance) * alpha * 6;
        n.vx = (n.vx ?? 0) + nx * k;
        n.vy = (n.vy ?? 0) + ny * k;
        s.vx = (s.vx ?? 0) - (nx * k) / 2;
        s.vy = (s.vy ?? 0) - (ny * k) / 2;
        t.vx = (t.vx ?? 0) - (nx * k) / 2;
        t.vy = (t.vy ?? 0) - (ny * k) / 2;
      }
    }
  };
}

/**
 * Unplaced people in an order where connected people are next to each other (depth-first
 * through connections other than Me's), for a ring start that's already mostly untangled.
 */
function ringOrder(graph: WebGraph, unplaced: string[]): string[] {
  const self = graph.nodes.find((n) => n.isSelf)?.id;
  const adj = new Map<string, string[]>(unplaced.map((id) => [id, []]));
  for (const p of graph.pairs) {
    if (p.a === self || p.b === self) continue;
    adj.get(p.a)?.push(p.b);
    adj.get(p.b)?.push(p.a);
  }
  const seen = new Set<string>();
  const out: string[] = [];
  const visit = (id: string) => {
    if (seen.has(id) || !adj.has(id)) return;
    seen.add(id);
    out.push(id);
    for (const next of [...adj.get(id)!].sort()) visit(next);
  };
  for (const id of unplaced) visit(id);
  return out;
}

function simulate(graph: WebGraph, nodeRadius: number, attempt: number): Map<string, Point> {
  const random = seededRandom(1 + attempt * 7919);
  const linkDistance = nodeRadius * 6;

  const nodes: SimNode[] = [...graph.nodes]
    .sort((a, b) => (a.id < b.id ? -1 : 1))
    .map((n) => {
      const fixed = n.saved ?? (n.isSelf ? { x: 0, y: 0 } : null);
      return fixed ? { id: n.id, x: fixed.x, y: fixed.y, fx: fixed.x, fy: fixed.y } : { id: n.id };
    });
  const byId = new Map(nodes.map((n) => [n.id, n]));
  const links: SimLink[] = graph.pairs.map((p) => ({ source: byId.get(p.a)!, target: byId.get(p.b)! }));
  const unplaced = nodes.filter((n) => n.fx == null);
  const degrees = new Map<SimNode, number>();
  for (const l of links) {
    degrees.set(l.source, (degrees.get(l.source) ?? 0) + 1);
    degrees.set(l.target, (degrees.get(l.target) ?? 0) + 1);
  }
  const degree = (n: SimNode) => degrees.get(n) ?? 0;

  // Starting positions. Anyone connected to a placed person starts near them. Everyone else
  // goes on a ring around the middle: in connection order on the first attempt, shuffled after.
  const ring = attempt === 0 ? ringOrder(graph, unplaced.map((n) => n.id)) : unplaced.map((n) => n.id);
  if (attempt > 0) {
    for (let i = ring.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [ring[i], ring[j]] = [ring[j], ring[i]];
    }
  }
  const placedCenter = (() => {
    const placed = nodes.filter((n) => n.fx != null);
    if (placed.length === 0) return { x: 0, y: 0 };
    return {
      x: placed.reduce((s, n) => s + (n.fx ?? 0), 0) / placed.length,
      y: placed.reduce((s, n) => s + (n.fy ?? 0), 0) / placed.length,
    };
  })();
  const ringRadius = Math.max(linkDistance, (ring.length * linkDistance) / (2 * Math.PI));
  ring.forEach((id, i) => {
    const n = byId.get(id)!;
    const anchors = links
      .map((l) => (l.source === n ? l.target : l.target === n ? l.source : null))
      .filter((m): m is SimNode => !!m && m.fx != null && !(m.fx === 0 && m.fy === 0 && graph.nodes.find((g) => g.id === m.id)?.isSelf));
    const angle = (i / ring.length) * Math.PI * 2 + random() * 0.1;
    if (anchors.length > 0) {
      const cx = anchors.reduce((s, m) => s + (m.fx ?? 0), 0) / anchors.length;
      const cy = anchors.reduce((s, m) => s + (m.fy ?? 0), 0) / anchors.length;
      n.x = cx + Math.cos(angle) * linkDistance;
      n.y = cy + Math.sin(angle) * linkDistance;
    } else {
      n.x = placedCenter.x + Math.cos(angle) * ringRadius;
      n.y = placedCenter.y + Math.sin(angle) * ringRadius;
    }
  });

  const sim = forceSimulation(nodes)
    .stop()
    .randomSource(random)
    .alphaDecay(ALPHA_DECAY)
    .force(
      'link',
      forceLink<SimNode, SimLink>(links)
        // Busy people need longer lines so everyone around them fits without overlapping.
        .distance((l) => Math.max(linkDistance, (Math.max(degree(l.source), degree(l.target)) * nodeRadius * 5) / (2 * Math.PI)))
        .strength(0.5),
    )
    .force('charge', forceManyBody().strength(-nodeRadius * 40))
    .force('collide', forceCollide(nodeRadius * 2.4))
    .force('avoid', forceAvoidLines(links, nodes, nodeRadius * 2.2))
    // Gentle pull to the middle keeps unconnected people from drifting off.
    .force('x', forceX(placedCenter.x).strength(0.04))
    .force('y', forceY(placedCenter.y).strength(0.04));
  while (sim.alpha() > sim.alphaMin()) sim.tick();

  return new Map(nodes.map((n) => [n.id, { x: n.x ?? 0, y: n.y ?? 0 }]));
}

// ---------------------------------------------------------------------------------------------
// Clean-up

/**
 * Swap pairs of unplaced people, or mirror one across the people they're connected to,
 * whenever that makes the web tidier. Repeats until nothing helps. Returns the final cost.
 */
function untangle(graph: WebGraph, scorer: Scorer): number {
  const { xs, ys } = scorer;
  const movable = graph.nodes.filter((n) => !n.saved && !n.isSelf).map((n) => scorer.indexOf(n.id));
  const linked = new Map<number, number[]>(movable.map((i) => [i, []]));
  for (const p of graph.pairs) {
    const a = scorer.indexOf(p.a);
    const b = scorer.indexOf(p.b);
    linked.get(a)?.push(b);
    linked.get(b)?.push(a);
  }
  let cost = total(scorer.score());

  const swap = (a: number, b: number) => {
    const x = xs[a];
    const y = ys[a];
    xs[a] = xs[b];
    ys[a] = ys[b];
    xs[b] = x;
    ys[b] = y;
  };

  for (let round = 0; round < UNTANGLE_ROUNDS && cost > 0; round++) {
    let improved = false;
    const troubled = scorer.troubled();
    for (let i = 0; i < movable.length; i++) {
      const a = movable[i];
      for (let j = i + 1; j < movable.length; j++) {
        const b = movable[j];
        // Only moves that involve someone in a problem spot can help.
        if (!troubled.has(a) && !troubled.has(b)) continue;
        const before = scorer.local(a, b);
        swap(a, b);
        const after = scorer.local(a, b);
        if (after < before) {
          cost += after - before;
          improved = true;
        } else swap(a, b);
      }
      const others = linked.get(a) ?? [];
      if (others.length > 0 && troubled.has(a)) {
        const x = xs[a];
        const y = ys[a];
        let cx = 0;
        let cy = 0;
        for (const o of others) {
          cx += xs[o] / others.length;
          cy += ys[o] / others.length;
        }
        const before = scorer.local(a);
        xs[a] = 2 * cx - x;
        ys[a] = 2 * cy - y;
        const after = scorer.local(a);
        if (after < before) {
          cost += after - before;
          improved = true;
        } else {
          xs[a] = x;
          ys[a] = y;
        }
      }
    }
    if (!improved) break;
  }
  return cost;
}

/** How many starting arrangements to try: fewer for big webs, where each one costs more. */
const attemptsFor = (unplaced: number) => (unplaced <= 16 ? 4 : unplaced <= 30 ? 2 : 1);

/**
 * Positions for every node. Placed nodes (`saved`) keep their spot; Me sits at the origin
 * until moved.
 */
export function layoutWeb(graph: WebGraph, nodeRadius: number): Map<string, Point> {
  const unplaced = graph.nodes.filter((n) => !n.saved && !n.isSelf).length;
  if (unplaced === 0) {
    return new Map(graph.nodes.map((n) => [n.id, n.saved ?? { x: 0, y: 0 }]));
  }
  let best: Map<string, Point> | null = null;
  let bestCost = Infinity;
  for (let attempt = 0; attempt < attemptsFor(unplaced) && bestCost > 0; attempt++) {
    const scorer = new Scorer(graph, simulate(graph, nodeRadius, attempt), nodeRadius);
    const cost = untangle(graph, scorer);
    if (cost < bestCost) {
      best = scorer.toMap();
      bestCost = cost;
    }
  }
  return best!;
}
