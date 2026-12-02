import { emojisIn, hasNonEmoji, pickEmoji } from '@/lib/emoji';

describe('emoji input', () => {
  it('treats multi-part emoji as one', () => {
    expect(emojisIn('🌻👍🏽🇯🇵1️⃣👩‍👩‍👧🏴󠁧󠁢󠁳󠁣󠁴󠁿❤️')).toEqual(['🌻', '👍🏽', '🇯🇵', '1️⃣', '👩‍👩‍👧', '🏴󠁧󠁢󠁳󠁣󠁴󠁿', '❤️']);
  });

  it('spots letters and numbers', () => {
    expect(hasNonEmoji('🌻')).toBe(false);
    expect(hasNonEmoji(' 🌻 ')).toBe(false);
    expect(hasNonEmoji('🌻a')).toBe(true);
    expect(hasNonEmoji('7')).toBe(true);
    expect(hasNonEmoji('1️⃣')).toBe(false);
  });

  it('keeps one emoji: the newly entered one', () => {
    expect(pickEmoji(null, '🦊')).toEqual({ value: '🦊', rejected: false });
    expect(pickEmoji('🌻', '🌻🦊')).toEqual({ value: '🦊', rejected: false });
    expect(pickEmoji('🌻', '🦊🌻')).toEqual({ value: '🦊', rejected: false });
    expect(pickEmoji('🌻', '🌻🌻')).toEqual({ value: '🌻', rejected: false });
  });

  it('rejects letters and numbers, and clears when emptied', () => {
    expect(pickEmoji('🌻', '🌻a')).toEqual({ value: '🌻', rejected: true });
    expect(pickEmoji(null, 'S')).toEqual({ value: null, rejected: true });
    expect(pickEmoji('🌻', '')).toEqual({ value: null, rejected: false });
  });
});
