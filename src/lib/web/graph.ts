/**
 * Turns people, labels and connections into the web's nodes and edges. Pure, so it's tested.
 *
 * Edges come from two places:
 *  - explicit connections (any two profiles, including Me);
 *  - implied Me ↔ person lines from that person's labels marked "describes a relationship",
 *    unless there's an explicit connection between Me and them (which replaces it).
 *
 * The web draws one line per pair of people (`pairs`); tapping it lists all of that pair's
 * connections.
 */
import type { Focus } from '@/lib/avatarFocus';

export interface Point {
  x: number;
  y: number;
}

export interface WebLabel {
  id: string;
  name: string;
  color: string | null;
  isRelationship: boolean;
}

export interface WebProfile {
  id: string;
  kind: 'person' | 'member' | 'self';
  name: string;
  emoji: string | null;
  avatarThumb: string | null;
  avatarFocus: Focus | null;
}

export interface WebConnectionRow {
  id: string;
  aProfileId: string;
  bProfileId: string;
  mutual: boolean;
  tentative: boolean;
  aToBLabelId: string | null;
  bToALabelId: string | null;
}

export interface WebInput {
  selfId: string | null;
  nodes: WebProfile[];
  /** Each person's labels, in their order. */
  personLabels: Map<string, WebLabel[]>;
  labels: Map<string, WebLabel>;
  /** Oldest first: the first connection of a pair is the one drawn. */
  connections: WebConnectionRow[];
  /** Where the user has placed nodes in the web. Missing = not placed yet. */
  positions: Map<string, Point>;
}

export interface EdgeLabel {
  name: string;
  color: string | null;
}

export interface WebEdge {
  id: string;
  a: string;
  b: string;
  /** Same label both ways: one line, label in the middle (`ab`). */
  mutual: boolean;
  /** A→B label (top half-arrow), or the shared label when mutual. */
  ab: EdgeLabel | null;
  /** B→A label (bottom half-arrow). */
  ba: EdgeLabel | null;
  /** Not settled yet: drawn dashed. */
  tentative: boolean;
  /** Drawn from a person's relationship labels rather than an explicit connection. */
  implied: boolean;
}

/** Everything joining two people. The web draws `primary` and shows the rest on tap. */
export interface WebPair {
  key: string;
  /** Oriented like `primary`. */
  a: string;
  b: string;
  primary: WebEdge;
  edges: WebEdge[];
}

export type WebNode = WebProfile & { isSelf: boolean; saved: Point | null };

export interface WebGraph {
  nodes: WebNode[];
  edges: WebEdge[];
  pairs: WebPair[];
}

export const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

export function buildWebGraph(input: WebInput): WebGraph {
  const ids = new Set(input.nodes.map((n) => n.id));
  const toLabel = (id: string | null): EdgeLabel | null => {
    const l = id ? input.labels.get(id) : undefined;
    return l ? { name: l.name, color: l.color } : null;
  };

  const edges: WebEdge[] = input.connections
    .filter((c) => ids.has(c.aProfileId) && ids.has(c.bProfileId))
    .map((c) => ({
      id: c.id,
      a: c.aProfileId,
      b: c.bProfileId,
      mutual: c.mutual,
      ab: toLabel(c.aToBLabelId),
      ba: c.mutual ? null : toLabel(c.bToALabelId),
      tentative: c.tentative,
      implied: false,
    }));

  if (input.selfId && ids.has(input.selfId)) {
    const explicit = new Set(edges.map((e) => pairKey(e.a, e.b)));
    for (const node of input.nodes) {
      if (node.kind !== 'person') continue;
      if (explicit.has(pairKey(input.selfId, node.id))) continue;
      const rel = (input.personLabels.get(node.id) ?? []).filter((l) => l.isRelationship);
      if (rel.length === 0) continue;
      edges.push({
        id: `implied:${node.id}`,
        a: input.selfId,
        b: node.id,
        mutual: true,
        ab: { name: rel.map((l) => l.name).join(' · '), color: rel[0].color },
        ba: null,
        tentative: false,
        implied: true,
      });
    }
  }

  // Only people (and you) with at least one line; someone unconnected would just float alone.
  const connected = new Set(edges.flatMap((e) => [e.a, e.b]));
  return {
    nodes: input.nodes
      .filter((n) => connected.has(n.id))
      .map((n) => ({ ...n, isSelf: n.id === input.selfId, saved: input.positions.get(n.id) ?? null })),
    edges,
    pairs: groupPairs(edges),
  };
}

/**
 * Groups edges by the two people they join. The drawn (`primary`) edge is the oldest settled
 * connection, else the oldest tentative one; `edges` keeps their original order.
 */
export function groupPairs(edges: WebEdge[]): WebPair[] {
  const groups = new Map<string, WebEdge[]>();
  for (const e of edges) {
    const k = pairKey(e.a, e.b);
    const list = groups.get(k);
    if (list) list.push(e);
    else groups.set(k, [e]);
  }
  return [...groups].map(([key, list]) => {
    const primary = list.find((e) => !e.tentative) ?? list[0];
    return { key, a: primary.a, b: primary.b, primary, edges: list };
  });
}

/** Ids directly connected to `id` (for highlighting). */
export function neighbors(edges: WebEdge[], id: string): Set<string> {
  const out = new Set<string>([id]);
  for (const e of edges) {
    if (e.a === id) out.add(e.b);
    if (e.b === id) out.add(e.a);
  }
  return out;
}
