import { contentPositionFor, coverSize, focusFrom, focusToOffset, maxOffset, offsetToFocus } from '@/lib/avatarFocus';

describe('avatar focus', () => {
  it('covers the frame by scaling the short side to fit', () => {
    expect(coverSize(2000, 1500, 300)).toEqual({ width: 400, height: 300 });
    expect(coverSize(1000, 3000, 300)).toEqual({ width: 300, height: 900 });
  });

  it('limits dragging so the frame stays covered', () => {
    expect(maxOffset(900, 300)).toBe(300);
    expect(maxOffset(300, 300)).toBe(0);
  });

  it('maps drag offsets to object-position fractions and back', () => {
    // Portrait photo 300×900 in a 300 frame: 600px of vertical slack.
    expect(offsetToFocus(0, 900, 300)).toBe(0.5);
    expect(offsetToFocus(300, 900, 300)).toBe(0); // dragged fully down → showing the top
    expect(offsetToFocus(-300, 900, 300)).toBe(1); // dragged fully up → showing the bottom
    expect(offsetToFocus(150, 900, 300)).toBe(0.25);
    for (const f of [0, 0.1, 0.25, 0.5, 0.9, 1]) {
      expect(offsetToFocus(focusToOffset(f, 900, 300), 900, 300)).toBeCloseTo(f);
    }
  });

  it('ignores the axis with no slack', () => {
    expect(offsetToFocus(40, 300, 300)).toBe(0.5);
    expect(focusToOffset(0.1, 300, 300)).toBe(0);
  });

  it('builds content positions and treats missing values as centered', () => {
    expect(contentPositionFor({ x: 0.5, y: 0.25 })).toEqual({ left: '50%', top: '25%' });
    expect(contentPositionFor(null)).toEqual({ left: '50%', top: '50%' });
    expect(focusFrom(null, 0.3)).toBeNull();
    expect(focusFrom(1.4, -2)).toEqual({ x: 1, y: 0 });
  });
});
