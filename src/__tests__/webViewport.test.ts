import type { SharedValue } from 'react-native-reanimated';

import { WebViewport } from '@/features/web/WebViewport';

function shared(v: number) {
  let value = v;
  return { get: () => value, set: (n: number) => (value = n) } as unknown as SharedValue<number>;
}

function setup() {
  const out = { s: shared(1), tx: shared(0), ty: shared(0) };
  const view = new WebViewport(out);
  view.fit(400, 800, { minX: -100, minY: -100, maxX: 100, maxY: 100 }, 0); // scale 1, origin at (200, 400)
  const screenOf = (wx: number, wy: number) => ({ x: out.tx.get() + out.s.get() * wx, y: out.ty.get() + out.s.get() * wy });
  return { view, out, screenOf };
}

describe('web viewport', () => {
  it('starts a pinch without jumping, even though the gesture reports a scale already past 1', () => {
    const { view, out, screenOf } = setup();
    const before = screenOf(50, 50);
    view.beginPinch(250, 450, 1.08); // activation: fingers have already spread 8%
    view.pinchTo(1.08, 250, 450); // first update, nothing changed since
    expect(out.s.get()).toBeCloseTo(1);
    expect(screenOf(50, 50).x).toBeCloseTo(before.x);
    expect(screenOf(50, 50).y).toBeCloseTo(before.y);
  });

  it('zooms around the point under the fingers', () => {
    const { view, out } = setup();
    const under = view.toWorld(250, 450);
    view.beginPinch(250, 450, 1);
    view.pinchTo(2, 250, 450);
    expect(out.s.get()).toBeCloseTo(2);
    const after = view.toWorld(250, 450);
    expect(after.x).toBeCloseTo(under.x);
    expect(after.y).toBeCloseTo(under.y);
  });

  it('does not jump when one finger lifts during a pinch (focal point snaps to the other finger)', () => {
    const { view, out } = setup();
    view.beginPinch(200, 400, 1, 2);
    view.pinchTo(1.5, 210, 400, 2);
    const settled = { s: out.s.get(), tx: out.tx.get(), ty: out.ty.get() };
    // One finger lifts: still the same pinch, but the focal point is now the remaining finger.
    view.pinchTo(1.5, 320, 470, 1);
    view.pinchTo(1.5, 330, 480, 1);
    expect({ s: out.s.get(), tx: out.tx.get(), ty: out.ty.get() }).toEqual(settled);
  });

  it('restarts the pinch from the current view when a finger comes back down', () => {
    const { view, out } = setup();
    view.beginPinch(200, 400, 1, 2);
    view.pinchTo(2, 200, 400, 2);
    view.pinchTo(2, 300, 400, 1); // lift
    view.pinchTo(2, 260, 420, 2); // second finger lands again (scale and focal are stale)
    expect(out.s.get()).toBeCloseTo(2);
    const under = view.toWorld(260, 420);
    view.pinchTo(2.4, 260, 420, 2); // zooming continues smoothly around the new focal point
    expect(out.s.get()).toBeCloseTo(2.4);
    expect(view.toWorld(260, 420).x).toBeCloseTo(under.x);
    expect(view.toWorld(260, 420).y).toBeCloseTo(under.y);
  });

  it('ignores pan movement while two fingers are down and when one lifts', () => {
    const { view, out } = setup();
    view.startPan();
    view.panBy(10, 0, 1);
    expect(out.tx.get()).toBe(210);
    view.panBy(30, 30, 2); // second finger lands: average jumps
    view.panBy(5, 5, 2);
    view.panBy(-40, 25, 1); // a finger lifts: average jumps back
    expect(out.tx.get()).toBe(210);
    expect(out.ty.get()).toBe(400);
    view.panBy(4, 0, 1); // steady one-finger movement resumes
    expect(out.tx.get()).toBe(214);
  });

  it('a second finger turns a drag into a pinch', () => {
    const { view } = setup();
    view.beginDrag('p', { x: 0, y: 0 });
    expect(view.dragTo(10, 0)).toEqual({ id: 'p', at: { x: 10, y: 0 } });
    expect(view.beginPinch(200, 400, 1)).toBe(true);
    expect(view.dragTo(50, 0)).toBeNull();
    view.endPinch();
    expect(view.endDrag()).toBeNull();
  });
});
