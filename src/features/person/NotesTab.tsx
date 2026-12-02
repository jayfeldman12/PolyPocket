import { router } from 'expo-router';
import { Alert, FlatList, Pressable, StyleSheet, View } from 'react-native';

import { AppText, Button, EmptyState, IconButton } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { createNote, deleteNote, listNotes } from '@/db/repo/notes';
import { firstLine, relativeTime } from '@/lib/text';
import { radius, space, useTheme } from '@/theme';

export function NotesTab({ profileId }: { profileId: string }) {
  const t = useTheme();
  const notes = useDbQuery(() => listNotes(profileId), profileId);
  const open = (noteId: string) => router.push({ pathname: '/person/[id]/note/[noteId]', params: { id: profileId, noteId } });
  const add = () => open(createNote(profileId));

  if (notes.length === 0) {
    return (
      <EmptyState
        emoji="🗒️"
        title="No notes yet"
        body="Jot down anything worth remembering: things they mentioned, gift ideas, inside jokes."
        action={<Button title="New note" icon="add" onPress={add} />}
      />
    );
  }

  return (
    <FlatList
      data={notes}
      keyExtractor={(n) => n.id}
      contentContainerStyle={styles.content}
      ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
      ListHeaderComponent={
        <View style={{ marginBottom: space.md }}>
          <Button title="New note" kind="secondary" icon="add" onPress={add} />
        </View>
      }
      renderItem={({ item }) => {
        const title = item.title.trim() || firstLine(item.body) || 'Untitled note';
        const preview = item.title.trim() ? item.body.trim() : item.body.split('\n').slice(1).join(' ').trim();
        return (
          <Pressable
            onPress={() => open(item.id)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.note, { backgroundColor: t.surface, borderColor: t.border, opacity: pressed ? 0.8 : 1 }]}>
            <View style={{ flex: 1, gap: 4 }}>
              <AppText variant="bodyStrong" numberOfLines={1}>
                {title}
              </AppText>
              {preview ? (
                <AppText variant="small" color="secondary" numberOfLines={2}>
                  {preview}
                </AppText>
              ) : null}
              <AppText variant="small" color="muted">
                Edited {relativeTime(item.updatedAt)}
              </AppText>
            </View>
            <IconButton
              icon="delete"
              label={`Delete note ${title}`}
              color={t.textMuted}
              size={18}
              onPress={() =>
                Alert.alert('Delete this note?', title, [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => deleteNote(item.id) },
                ])
              }
            />
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xxl * 2 },
  note: {
    flexDirection: 'row',
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
