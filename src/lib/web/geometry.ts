/**
 * Small 2D helpers shared by the web layout and the web's hit testing. The numeric versions
 * take plain coordinates so the layout's hot loops don't allocate.
 */
import type { Point } from './graph';

/** Distance from (px, py) to segment (ax, ay)–(bx, by). */
export function segmentDistance(px: number, py: number, ax: number, ay: number, bx: number, by: number): number {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len2));
  return Math.hypot(px - (ax + t * dx), py - (ay + t * dy));
}

export function distanceToSegment(p: Point, a: Point, b: Point): number {
  return segmentDistance(p.x, p.y, a.x, a.y, b.x, b.y);
}

/** Whether segments p1–p2 and q1–q2 properly cross (touching at an end doesn't count). */
export function segmentsCrossXY(
  p1x: number,
  p1y: number,
  p2x: number,
  p2y: number,
  q1x: number,
  q1y: number,
  q2x: number,
  q2y: number,
): boolean {
  const d1 = (q2x - q1x) * (p1y - q1y) - (q2y - q1y) * (p1x - q1x);
  const d2 = (q2x - q1x) * (p2y - q1y) - (q2y - q1y) * (p2x - q1x);
  if ((d1 > 0 && d2 > 0) || (d1 < 0 && d2 < 0) || d1 === 0 || d2 === 0) return false;
  const d3 = (p2x - p1x) * (q1y - p1y) - (p2y - p1y) * (q1x - p1x);
  const d4 = (p2x - p1x) * (q2y - p1y) - (p2y - p1y) * (q2x - p1x);
  return (d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0);
}

export function segmentsCross(p1: Point, p2: Point, q1: Point, q2: Point): boolean {
  return segmentsCrossXY(p1.x, p1.y, p2.x, p2.y, q1.x, q1.y, q2.x, q2.y);
}
