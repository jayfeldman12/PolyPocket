/**
 * Full-screen note editor. Notes autosave (docs/SPEC.md §5.7): losing a long note is worse
 * than any Save/Cancel consistency. Empty notes are deleted when you leave.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet, TextInput } from 'react-native';

import { FormScroll } from '@/components/FormScroll';
import { IconButton } from '@/components/ui';
import { deleteNote, getNote, updateNote } from '@/db/repo/notes';
import { relativeTime } from '@/lib/text';
import { font, space, useTheme } from '@/theme';

const SAVE_DELAY_MS = 500;

export default function NoteScreen() {
  const { noteId } = useLocalSearchParams<{ id: string; noteId: string }>();
  const t = useTheme();
  const [initial] = useState(() => getNote(noteId));
  const [title, setTitle] = useState(initial?.title ?? '');
  const [body, setBody] = useState(initial?.body ?? '');
  const [savedAt, setSavedAt] = useState(initial?.updatedAt);
  const latest = useRef({ title, body, dirty: false, deleted: false });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const flush = () => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
    const l = latest.current;
    if (!l.dirty || l.deleted) return;
    updateNote(noteId, { title: l.title, body: l.body });
    l.dirty = false;
    setSavedAt(new Date().toISOString());
  };

  const onChange = (patch: Partial<{ title: string; body: string }>) => {
    Object.assign(latest.current, patch, { dirty: true });
    if (patch.title !== undefined) setTitle(patch.title);
    if (patch.body !== undefined) setBody(patch.body);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(flush, SAVE_DELAY_MS);
  };

  // Save on leave; drop the note if it's still empty.
  useEffect(
    () => () => {
      flush();
      const l = latest.current;
      if (!l.deleted && !l.title.trim() && !l.body.trim()) deleteNote(noteId);
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [noteId],
  );

  if (!initial) return null;

  return (
    <>
      <Stack.Screen
        options={{
          title: savedAt ? `Edited ${relativeTime(savedAt)}` : '',
          headerTitleStyle: { ...font.small, color: t.textMuted },
          headerRight: () => (
            <IconButton
              icon="delete"
              label="Delete note"
              color={t.destructive}
              onPress={() =>
                Alert.alert('Delete this note?', undefined, [
                  { text: 'Cancel', style: 'cancel' },
                  {
                    text: 'Delete',
                    style: 'destructive',
                    onPress: () => {
                      latest.current.deleted = true;
                      deleteNote(noteId);
                      router.back();
                    },
                  },
                ])
              }
            />
          ),
        }}
      />
      <FormScroll contentContainerStyle={styles.content}>
        <TextInput
          value={title}
          onChangeText={(v) => onChange({ title: v })}
          placeholder="Title"
          placeholderTextColor={t.textMuted}
          style={[font.heading, { color: t.text }]}
          accessibilityLabel="Note title"
          returnKeyType="next"
          autoFocus={!initial.title && !initial.body}
        />
        <TextInput
          value={body}
          onChangeText={(v) => onChange({ body: v })}
          placeholder="Start writing…"
          placeholderTextColor={t.textMuted}
          multiline
          scrollEnabled={false}
          style={[font.body, styles.body, { color: t.text }]}
          accessibilityLabel="Note text"
          textAlignVertical="top"
        />
      </FormScroll>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.md, flexGrow: 1 },
  body: { flexGrow: 1, minHeight: 300, lineHeight: 22 },
});
