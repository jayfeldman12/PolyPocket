import { type ComponentRef, useRef } from 'react';
import { StyleSheet, Text, TextInput, View } from 'react-native';

import { pickEmoji } from '@/lib/emoji';
import { radius, space, useTheme } from '@/theme';

import { AppText, HeaderTextButton } from './ui';

/**
 * One emoji, typed with the system keyboard's emoji panel. Anything that isn't an emoji is
 * ignored; entering another emoji replaces the current one. Backspace or "Clear" removes it.
 *
 * The text box only *captures* typing and is always empty; the chosen emoji is drawn on top.
 * Keyboards like Gboard remember where they put typed letters, so if the emoji lived in the
 * box, dropping the letters would make the keyboard's next key delete the emoji instead.
 * With nothing in the box there's nothing for it to delete, and letters never show.
 */
export function EmojiField({
  value,
  onChange,
  hint = 'Pick one from your keyboard’s emoji panel.',
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  hint?: string;
}) {
  const t = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  const onChangeText = (raw: string) => {
    const next = pickEmoji(value, raw);
    if (next.value && next.value !== value) {
      onChange(next.value);
      input.current?.blur();
    }
  };

  return (
    <View style={{ gap: space.xs }}>
      <AppText variant="small" color="secondary">
        Emoji
      </AppText>
      <View style={styles.row}>
        <View style={[styles.box, { backgroundColor: t.surfaceAlt }]}>
          <TextInput
            ref={input}
            value=""
            onChangeText={onChangeText}
            onKeyPress={(e) => {
              if (e.nativeEvent.key === 'Backspace' && value) onChange(null);
            }}
            caretHidden
            contextMenuHidden
            autoCorrect={false}
            autoCapitalize="none"
            spellCheck={false}
            accessibilityLabel={value ? `Emoji ${value}. Type a different emoji to change it` : 'Emoji. Type an emoji'}
            style={[StyleSheet.absoluteFill, styles.capture]}
          />
          <Text style={[styles.shown, { color: value ? t.text : t.textMuted }]} pointerEvents="none">
            {value ?? '+'}
          </Text>
        </View>
        {value && <HeaderTextButton title="Clear" onPress={() => onChange(null)} />}
      </View>
      <AppText variant="small" color="muted">
        {hint}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  box: { width: 80, height: 56, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  // Typed text is never shown (it's cleared straight away).
  capture: { color: 'transparent', fontSize: 28, textAlign: 'center' },
  shown: { fontSize: 28 },
});
