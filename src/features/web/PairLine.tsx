/**
 * One line of the web, in world coordinates: the pair's primary connection, drawn like the
 * editor's glyph (one line + label when mutual; two half-arrows with a label on each outer
 * side otherwise). Dashed when tentative; a count badge when the pair has more connections.
 */
import { Circle, G, Line, Path, Text as SvgText } from 'react-native-svg';

import type { Point, WebPair } from '@/lib/web/graph';

export const NODE_RADIUS = 26;
const GAP = 10; // distance between the two half-arrows
const HEAD = 8;
const LABEL_OFFSET = 14;
const STROKE = 2.5;
const DASH = '6 5';

interface Geo {
  s: Point; // start (A side), trimmed to the node edge
  e: Point; // end (B side)
  u: Point; // unit vector A→B
  n: Point; // normal
  mid: Point;
  angle: number; // text angle, kept upright
}

function geometry(a: Point, b: Point): Geo | null {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (len < NODE_RADIUS * 2 + 8) return null;
  const u = { x: dx / len, y: dy / len };
  const n = { x: -u.y, y: u.x };
  const trim = NODE_RADIUS + 6;
  const s = { x: a.x + u.x * trim, y: a.y + u.y * trim };
  const e = { x: b.x - u.x * trim, y: b.y - u.y * trim };
  let angle = (Math.atan2(dy, dx) * 180) / Math.PI;
  if (angle > 90) angle -= 180;
  if (angle < -90) angle += 180;
  return { s, e, u, n, mid: { x: (s.x + e.x) / 2, y: (s.y + e.y) / 2 }, angle };
}

function EdgeLabel({ at, angle, text, color, halo }: { at: Point; angle: number; text: string; color: string; halo: string }) {
  const common = {
    x: at.x,
    y: at.y,
    fontSize: 12,
    fontWeight: '600' as const,
    textAnchor: 'middle' as const,
    alignmentBaseline: 'middle' as const,
    transform: `rotate(${angle} ${at.x} ${at.y})`,
  };
  return (
    <>
      <SvgText {...common} stroke={halo} strokeWidth={4} strokeLinejoin="round" fill={halo}>
        {text}
      </SvgText>
      <SvgText {...common} fill={color}>
        {text}
      </SvgText>
    </>
  );
}

const shift = (p: Point, n: Point, d: number): Point => ({ x: p.x + n.x * d, y: p.y + n.y * d });

export function PairLine({
  pair,
  a,
  b,
  dim,
  selected,
  colors,
}: {
  pair: WebPair;
  a: Point;
  b: Point;
  dim: boolean;
  selected: boolean;
  colors: { fallback: string; halo: string; badgeBg: string; badgeFg: string; highlight: string };
}) {
  const g = geometry(a, b);
  if (!g) return null;
  const { s, e, u, n, mid, angle } = g;
  const edge = pair.primary;
  const dash = edge.tentative ? DASH : undefined;
  const width = selected ? STROKE + 1.5 : STROKE;
  const extra = pair.edges.length - 1;
  const badge = extra > 0 && (
    <G>
      <Circle cx={mid.x} cy={mid.y} r={9} fill={colors.badgeBg} stroke={colors.highlight} strokeWidth={1.5} />
      <SvgText
        x={mid.x}
        y={mid.y}
        fontSize={10}
        fontWeight="700"
        textAnchor="middle"
        alignmentBaseline="central"
        fill={colors.badgeFg}>
        {`+${extra}`}
      </SvgText>
    </G>
  );

  if (edge.mutual) {
    const c = edge.ab?.color ?? colors.fallback;
    return (
      <G opacity={dim ? 0.12 : 1}>
        <Line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke={c} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" />
        {edge.ab && <EdgeLabel at={shift(mid, n, -LABEL_OFFSET)} angle={angle} text={edge.ab.name} color={c} halo={colors.halo} />}
        {badge}
      </G>
    );
  }

  // Top half-arrow A → B on the -n side, barb pointing further out; bottom B → A on the +n side.
  const top = { s: shift(s, n, -GAP / 2), e: shift(e, n, -GAP / 2) };
  const bot = { s: shift(s, n, GAP / 2), e: shift(e, n, GAP / 2) };
  const topBarb = { x: top.e.x - u.x * HEAD - n.x * HEAD * 0.8, y: top.e.y - u.y * HEAD - n.y * HEAD * 0.8 };
  const botBarb = { x: bot.s.x + u.x * HEAD + n.x * HEAD * 0.8, y: bot.s.y + u.y * HEAD + n.y * HEAD * 0.8 };
  const ct = edge.ab?.color ?? colors.fallback;
  const cb = edge.ba?.color ?? colors.fallback;
  const barb = { strokeWidth: width, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const };
  return (
    <G opacity={dim ? 0.12 : 1}>
      <Line x1={top.s.x} y1={top.s.y} x2={top.e.x} y2={top.e.y} stroke={ct} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" />
      <Path d={`M ${top.e.x} ${top.e.y} L ${topBarb.x} ${topBarb.y}`} stroke={ct} {...barb} />
      <Line x1={bot.e.x} y1={bot.e.y} x2={bot.s.x} y2={bot.s.y} stroke={cb} strokeWidth={width} strokeDasharray={dash} strokeLinecap="round" />
      <Path d={`M ${bot.s.x} ${bot.s.y} L ${botBarb.x} ${botBarb.y}`} stroke={cb} {...barb} />
      {edge.ab && (
        <EdgeLabel at={shift(mid, n, -(GAP / 2 + LABEL_OFFSET))} angle={angle} text={edge.ab.name} color={ct} halo={colors.halo} />
      )}
      {edge.ba && (
        <EdgeLabel at={shift(mid, n, GAP / 2 + LABEL_OFFSET)} angle={angle} text={edge.ba.name} color={cb} halo={colors.halo} />
      )}
      {badge}
    </G>
  );
}
