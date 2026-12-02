/**
 * The web's view transform (screen = t + s · world) and in-progress drag/pinch, for gesture
 * callbacks running on the JS thread.
 *
 * Kept in plain fields and only *pushed* to the shared values that drive rendering: reading a
 * shared value back on the JS thread right after writing it there can return an older value,
 * which made drags fall short and pans drift.
 */
import type { SharedValue } from 'react-native-reanimated';

import type { Point } from '@/lib/web/graph';

const MIN_SCALE = 0.25;
const MAX_SCALE = 3;

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export interface Bounds {
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export class WebViewport {
  private s = 1;
  private tx = 0;
  private ty = 0;
  private drag: { id: string; start: Point; at: Point | null } | null = null;
  private pinch: { s0: number; tx0: number; ty0: number; fx: number; fy: number; k0: number; pointers: number } | null = null;
  /** Fingers down at the previous pan event; panning only happens with one finger. */
  private panPointers = 1;

  constructor(private readonly out: { s: SharedValue<number>; tx: SharedValue<number>; ty: SharedValue<number> }) {}

  get scale(): number {
    return this.s;
  }

  get pinching(): boolean {
    return this.pinch !== null;
  }

  toWorld(x: number, y: number): Point {
    return { x: (x - this.tx) / this.s, y: (y - this.ty) / this.s };
  }

  /** Centers `bounds` (plus `pad` world units around it) in a w×h viewport, zooming out if needed. */
  fit(w: number, h: number, bounds: Bounds, pad: number) {
    const bw = bounds.maxX - bounds.minX + pad * 2;
    const bh = bounds.maxY - bounds.minY + pad * 2;
    this.s = clamp(Math.min(w / bw, h / bh), MIN_SCALE, 1);
    this.tx = w / 2 - this.s * ((bounds.minX + bounds.maxX) / 2);
    this.ty = h / 2 - this.s * ((bounds.minY + bounds.maxY) / 2);
    this.push();
  }

  startPan() {
    this.panPointers = 1;
  }

  /**
   * One-finger pan by the change since the last event. Ignored while more fingers are down,
   * and for the event where the count changes: the pan's position is the average of all
   * fingers, so it jumps when one lands or lifts (e.g. at the end of a pinch).
   */
  panBy(dx: number, dy: number, pointers = 1) {
    const steady = pointers === 1 && this.panPointers === 1;
    this.panPointers = pointers;
    if (!steady || this.pinch) return;
    this.tx += dx;
    this.ty += dy;
    this.push();
  }

  /**
   * Starts a pinch. `scale` is the gesture's scale at this moment (on some platforms it's
   * reported relative to when the fingers first touched, so zoom is measured from here).
   * Cancels any drag in progress (returns true if it did).
   */
  beginPinch(fx: number, fy: number, scale: number, pointers = 2): boolean {
    this.pinch = { s0: this.s, tx0: this.tx, ty0: this.ty, fx, fy, k0: scale || 1, pointers };
    const cancelled = this.drag !== null;
    this.drag = null;
    return cancelled;
  }

  /**
   * Zooms around the point under the fingers and follows them as they move.
   *
   * A pinch keeps running until the *last* finger lifts, and once one finger is up its focal
   * point is the remaining finger, so following it would jump the view by half the distance
   * between the fingers. So: updates with fewer than two fingers are ignored, and when the
   * number of fingers changes the pinch starts over from the current view.
   */
  pinchTo(scale: number, fx: number, fy: number, pointers = 2) {
    const p = this.pinch;
    if (!p) return;
    if (pointers < 2) {
      p.pointers = pointers;
      return;
    }
    if (pointers !== p.pointers) {
      this.pinch = { s0: this.s, tx0: this.tx, ty0: this.ty, fx, fy, k0: scale || 1, pointers };
      return;
    }
    this.s = clamp((p.s0 * scale) / p.k0, MIN_SCALE, MAX_SCALE);
    // The world point that was under the fingers at the start stays under them.
    this.tx = fx - (p.fx - p.tx0) * (this.s / p.s0);
    this.ty = fy - (p.fy - p.ty0) * (this.s / p.s0);
    this.push();
  }

  endPinch() {
    this.pinch = null;
  }

  beginDrag(id: string, start: Point) {
    this.drag = { id, start, at: null };
  }

  get dragging(): boolean {
    return this.drag !== null;
  }

  /** Moves the dragged person by the finger's total translation; returns where they are now. */
  dragTo(translationX: number, translationY: number): { id: string; at: Point } | null {
    const d = this.drag;
    if (!d || this.pinch) return null;
    d.at = { x: d.start.x + translationX / this.s, y: d.start.y + translationY / this.s };
    return { id: d.id, at: d.at };
  }

  /** Ends the drag; returns the final spot if the person actually moved. */
  endDrag(): { id: string; at: Point } | null {
    const d = this.drag;
    this.drag = null;
    return d?.at ? { id: d.id, at: d.at } : null;
  }

  private push() {
    this.out.s.set(this.s);
    this.out.tx.set(this.tx);
    this.out.ty.set(this.ty);
  }
}
