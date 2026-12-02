import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { FormScroll } from '@/components/FormScroll';
import { Avatar } from '@/components/Avatar';
import { EmojiField } from '@/components/EmojiField';
import { AppText, Button, Card, HeaderTextButton, IconButton, TextField } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { deleteProfile, getProfile, type MemberDraft, saveMember } from '@/db/repo/people';
import { type EditorHandle, type EditorRef, guardDiscard, useEditorHandle, useUnsavedChangesGuard } from '@/features/editing';
import { space } from '@/theme';

function MemberEditor({
  personId,
  memberId,
  editorRef,
  onSaved,
  onDeleted,
}: {
  personId: string;
  memberId: string | null;
  editorRef: EditorRef;
  onSaved: (id: string) => void;
  onDeleted: () => void;
}) {
  const [initial] = useState<MemberDraft>(() => {
    const m = memberId ? getProfile(memberId) : undefined;
    return { name: m?.name ?? '', emoji: m?.emoji ?? null, pronouns: m?.pronouns ?? '', description: m?.description ?? '' };
  });
  const [draft, setDraft] = useState(initial);

  useEditorHandle(editorRef, {
    isDirty: () => JSON.stringify(draft) !== JSON.stringify(initial),
    save: () => {
      if (!draft.name.trim()) {
        Alert.alert('Name needed', 'Add a name before saving.');
        return false;
      }
      onSaved(saveMember(personId, memberId, draft));
      return true;
    },
  });

  return (
    <FormScroll contentContainerStyle={styles.content}>
      <Card>
        <TextField
          label="Name"
          value={draft.name}
          onChangeText={(name) => setDraft((d) => ({ ...d, name }))}
          autoFocus={!memberId}
          autoCapitalize="words"
        />
        <EmojiField value={draft.emoji} onChange={(emoji) => setDraft((d) => ({ ...d, emoji }))} />
        <TextField
          label="Pronouns"
          value={draft.pronouns}
          onChangeText={(pronouns) => setDraft((d) => ({ ...d, pronouns }))}
          placeholder="e.g. he/they"
          autoCapitalize="none"
        />
        <TextField
          label="Description"
          value={draft.description}
          onChangeText={(description) => setDraft((d) => ({ ...d, description }))}
          placeholder="Anything that helps you know them"
          multiline
        />
      </Card>
      {memberId && (
        <Button
          title="Delete"
          kind="destructive"
          icon="delete"
          onPress={() =>
            Alert.alert(`Delete ${initial.name}?`, "This can't be undone.", [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete',
                style: 'destructive',
                onPress: () => {
                  deleteProfile(memberId);
                  onDeleted();
                },
              },
            ])
          }
        />
      )}
    </FormScroll>
  );
}

export default function MemberScreen() {
  const { id: personId, memberId: param } = useLocalSearchParams<{ id: string; memberId: string }>();
  const isNew = param === 'new';
  const [memberId, setMemberId] = useState<string | null>(isNew ? null : param);
  const [editing, setEditing] = useState(isNew);
  const [leave, setLeave] = useState(false);
  const editor = useRef<EditorHandle>(null);
  const member = useDbQuery(() => (memberId ? getProfile(memberId) : undefined), memberId);

  useUnsavedChangesGuard(editing && !leave, editor);
  useEffect(() => {
    if (leave) router.back();
  }, [leave]);

  const cancel = () =>
    guardDiscard(editor, () => {
      if (isNew && !memberId) setLeave(true);
      else setEditing(false);
    });

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: editing ? (memberId ? 'Edit' : 'New member') : '',
          headerLeft: editing ? () => <HeaderTextButton title="Cancel" onPress={cancel} /> : undefined,
          headerRight: () =>
            editing ? (
              <HeaderTextButton
                title="Save"
                strong
                onPress={() => {
                  void Promise.resolve(editor.current?.save()).then((ok) => {
                    if (ok) setEditing(false);
                  });
                }}
              />
            ) : (
              <IconButton icon="edit" label="Edit" onPress={() => setEditing(true)} />
            ),
          gestureEnabled: !editing,
        }}
      />
      {editing ? (
        <MemberEditor
          personId={personId}
          memberId={memberId}
          editorRef={editor}
          onSaved={setMemberId}
          onDeleted={() => setLeave(true)}
        />
      ) : member ? (
        <ScrollView contentContainerStyle={styles.content}>
          <View style={styles.header}>
            <Avatar name={member.name} emoji={member.emoji} size={72} />
            <View style={{ flex: 1, gap: space.xs }}>
              <AppText variant="heading">{member.name}</AppText>
              {member.pronouns && <AppText color="secondary">{member.pronouns}</AppText>}
            </View>
          </View>
          {member.description ? (
            <Card>
              <AppText selectable>{member.description}</AppText>
            </Card>
          ) : (
            <AppText color="muted">No description yet. Tap the pencil to add one.</AppText>
          )}
        </ScrollView>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg },
});
