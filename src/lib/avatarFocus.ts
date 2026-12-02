/**
 * Profile-picture focal point. Stored as fractions (0–1) from the left/top, matching CSS
 * `object-position` percentages, which expo-image's `contentPosition` follows: the point at
 * p% of the image lines up with p% of the frame. Null means centered.
 */
import type { ImageContentPosition } from 'expo-image';

export interface Focus {
  x: number;
  y: number;
}

export const CENTER: Focus = { x: 0.5, y: 0.5 };

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

export function focusFrom(x: number | null | undefined, y: number | null | undefined): Focus | null {
  return x == null || y == null ? null : { x: clamp01(x), y: clamp01(y) };
}

export function contentPositionFor(focus: Focus | null | undefined): ImageContentPosition {
  const f = focus ?? CENTER;
  return { left: `${Math.round(f.x * 1000) / 10}%`, top: `${Math.round(f.y * 1000) / 10}%` };
}

/** Size of an image scaled to just cover a `frame`×`frame` square (like contentFit="cover"). */
export function coverSize(width: number, height: number, frame: number): { width: number; height: number } {
  const scale = Math.max(frame / width, frame / height);
  return { width: width * scale, height: height * scale };
}

/** How far the image can move from centered along one axis while still covering the frame. */
export function maxOffset(displayed: number, frame: number): number {
  return Math.max(0, (displayed - frame) / 2);
}

/**
 * Converts a drag offset (image moved by `offset` px from centered) to a focus fraction.
 * Dragging the image right/down reveals more of its left/top, i.e. a smaller fraction.
 */
export function offsetToFocus(offset: number, displayed: number, frame: number): number {
  const slack = displayed - frame;
  if (slack <= 0) return 0.5;
  return clamp01(0.5 - offset / slack);
}

export function focusToOffset(focus: number, displayed: number, frame: number): number {
  const slack = displayed - frame;
  if (slack <= 0) return 0;
  return (0.5 - clamp01(focus)) * slack;
}
