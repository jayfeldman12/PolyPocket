/**
 * Picking a single emoji from whatever the system keyboard typed (docs/SPEC.md §5.2).
 *
 * An "emoji" here is one visible symbol: a flag (two regional indicators), a keycap (1️⃣),
 * or a pictograph with an optional variation selector / skin tone, possibly several joined
 * with zero-width joiners (👩‍👩‍👧) and followed by tag characters (subdivision flags).
 */
const PICTO = '\\p{Extended_Pictographic}(?:\\uFE0F|[\\u{1F3FB}-\\u{1F3FF}])*';
const EMOJI = `\\p{Regional_Indicator}{2}|[0-9#*]\\uFE0F?\\u20E3|${PICTO}(?:\\u200D${PICTO})*[\\u{E0020}-\\u{E007F}]*`;

/** Every emoji in `text`, in order. */
export function emojisIn(text: string): string[] {
  return text.match(new RegExp(EMOJI, 'gu')) ?? [];
}

/** Whether `text` has anything besides emoji and spacing (letters, numbers, punctuation). */
export function hasNonEmoji(text: string): boolean {
  return text.replace(new RegExp(EMOJI, 'gu'), '').replace(/[\s️‍]/gu, '').length > 0;
}

/**
 * The emoji field's new value after the keyboard changed its text from `previous` to `text`:
 * the newly entered emoji (the field holds one), `null` if cleared, or `previous` unchanged
 * if only non-emoji was typed (`rejected` is then true).
 */
export function pickEmoji(previous: string | null, text: string): { value: string | null; rejected: boolean } {
  if (text.trim() === '') return { value: null, rejected: false };
  const found = emojisIn(text);
  const rejected = hasNonEmoji(text);
  if (found.length === 0) return { value: previous, rejected: true };
  const fresh = found.filter((e) => e !== previous);
  return { value: fresh.length > 0 ? fresh[fresh.length - 1] : previous, rejected };
}
