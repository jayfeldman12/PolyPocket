/**
 * Add or edit a connection between two people. Laid out like it's drawn in the web:
 * A on the left, B on the right; one label over a single double-headed line ("same both
 * ways"), or a label above the top half-arrow (A → B) and one below the bottom (B → A).
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { FormScroll } from '@/components/FormScroll';
import { HalfArrows } from '@/components/HalfArrows';
import { AppText, Button, Card, Chip, Divider, HeaderTextButton, TextField, ToggleRow } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { type EditorHandle, guardDiscard, useEditorHandle, useUnsavedChangesGuard } from '@/features/editing';
import {
  type ConnectionDraft,
  deleteConnection,
  getConnectionDraft,
  profileSummaries,
  type ProfileSummary,
  saveConnection,
} from '@/db/repo/connections';
import { listLabels } from '@/db/repo/labels';
import { normalizeForSearch } from '@/lib/text';
import { radius, space, useTheme } from '@/theme';

function PersonPill({ p, onPress }: { p: ProfileSummary | undefined; onPress?: () => void }) {
  const t = useTheme();
  const content = p ? (
    <>
      <Avatar name={p.name} emoji={p.emoji} photoFile={p.avatarThumb} focus={p.avatarFocus} size={56} />
      <AppText variant="small" numberOfLines={1} style={{ maxWidth: 90, textAlign: 'center' }}>
        {p.kind === 'self' ? `${p.name} (you)` : p.name}
      </AppText>
    </>
  ) : (
    <>
      <View style={[styles.empty, { borderColor: t.accent }]}>
        <AppText color="accent" variant="heading">
          +
        </AppText>
      </View>
      <AppText variant="small" color="accent">
        Choose
      </AppText>
    </>
  );
  if (!onPress) return <View style={styles.pill}>{content}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={p ? `Change ${p.name}` : 'Choose a person'} style={styles.pill}>
      {content}
    </Pressable>
  );
}

function LabelSuggestions({ text, onPick }: { text: string; onPick: (name: string) => void }) {
  const labels = useDbQuery(() => listLabels());
  const q = normalizeForSearch(text);
  const matches = labels
    .filter((l) => l.isRelationship)
    .filter((l) => !q || (normalizeForSearch(l.name).includes(q) && normalizeForSearch(l.name) !== q))
    .slice(0, 10);
  if (matches.length === 0) return null;
  return (
    <View style={styles.wrap}>
      {matches.map((l) => (
        <Chip key={l.id} small label={l.name} color={l.color} onPress={() => onPick(l.name)} />
      ))}
    </View>
  );
}

function initialDraft(from: string, to: string | undefined, id: string | undefined): ConnectionDraft {
  const existing = id ? getConnectionDraft(id) : undefined;
  if (!existing) return { aId: from, bId: to ?? '', mutual: true, tentative: false, aToB: '', bToA: '' };
  // Show `from` on the left. When the connection is stored the other way round, flip it.
  if (existing.aId === from || existing.bId !== from) return existing;
  return { ...existing, aId: existing.bId, bId: existing.aId, aToB: existing.bToA, bToA: existing.aToB };
}

const sameDraft = (x: ConnectionDraft, y: ConnectionDraft) =>
  x.aId === y.aId &&
  x.bId === y.bId &&
  x.mutual === y.mutual &&
  x.tentative === y.tentative &&
  x.aToB.trim() === y.aToB.trim() &&
  (x.mutual || x.bToA.trim() === y.bToA.trim());

/**
 * Params: `from` (shown on the left), and either `id` (edit) or optionally `to` (new
 * connection with the other person already chosen).
 */
export default function ConnectionEditor() {
  const { from, to, id } = useLocalSearchParams<{ from: string; to?: string; id?: string }>();
  const t = useTheme();
  const { width } = useWindowDimensions();
  const people = useDbQuery(() => profileSummaries());

  const [initial] = useState(() => initialDraft(from, to, id));
  const [draft, setDraft] = useState<ConnectionDraft>(initial);
  const [picking, setPicking] = useState(!initial.bId);
  const [focused, setFocused] = useState<'top' | 'bottom' | null>(null);
  const [leave, setLeave] = useState(false);
  const set = (patch: Partial<ConnectionDraft>) => setDraft((d) => ({ ...d, ...patch }));

  const editor = useRef<EditorHandle>(null);
  useEditorHandle(editor, { isDirty: () => !sameDraft(draft, initial), save: () => true });
  useUnsavedChangesGuard(!leave, editor);
  useEffect(() => {
    if (leave) router.back();
  }, [leave]);

  const a = people.get(draft.aId);
  const b = draft.bId ? people.get(draft.bId) : undefined;
  const choices = [...people.values()]
    .filter((p) => (p.kind === 'person' || p.kind === 'self') && p.id !== draft.aId)
    .sort((x, y) => (x.kind === 'self' ? -1 : y.kind === 'self' ? 1 : x.name.localeCompare(y.name)));

  const save = () => {
    if (!draft.bId) {
      Alert.alert('Choose a person', 'Pick who this connection is with.');
      return;
    }
    try {
      saveConnection(id ?? null, draft);
      setLeave(true);
    } catch (e) {
      Alert.alert("Couldn't save", e instanceof Error ? e.message : String(e));
    }
  };

  const arrowWidth = Math.min(width - space.lg * 4, 320);

  return (
    <>
      <Stack.Screen
        options={{
          headerLeft: () => <HeaderTextButton title="Cancel" onPress={() => guardDiscard(editor, () => setLeave(true))} />,
          headerRight: () => <HeaderTextButton title="Save" strong onPress={save} />,
        }}
      />
      <FormScroll contentContainerStyle={styles.content}>
        <Card>
          <View style={styles.people}>
            <PersonPill p={a} />
            <View style={{ flex: 1 }} />
            <PersonPill p={b} onPress={() => setPicking((x) => !x)} />
          </View>

          <View style={{ alignItems: 'center', gap: space.xs }}>
            <TextField
              value={draft.aToB}
              onChangeText={(v) => set({ aToB: v })}
              onFocus={() => setFocused('top')}
              placeholder={draft.mutual ? 'Label, e.g. Partner' : 'Label →'}
              accessibilityLabel={draft.mutual ? 'Label' : `Label from ${a?.name ?? 'left'} to ${b?.name ?? 'right'}`}
              style={{ width: arrowWidth }}
              inputStyle={{ textAlign: 'center' }}
            />
            <HalfArrows
              width={arrowWidth}
              mutual={draft.mutual}
              tentative={draft.tentative}
              topColor={t.accent}
              bottomColor={t.textSecondary}
            />
            {!draft.mutual && (
              <TextField
                value={draft.bToA}
                onChangeText={(v) => set({ bToA: v })}
                onFocus={() => setFocused('bottom')}
                placeholder="← Label"
                accessibilityLabel={`Label from ${b?.name ?? 'right'} to ${a?.name ?? 'left'}`}
                style={{ width: arrowWidth }}
                inputStyle={{ textAlign: 'center' }}
              />
            )}
          </View>

          {focused && (
            <LabelSuggestions
              text={focused === 'top' ? draft.aToB : draft.bToA}
              onPick={(name) => set(focused === 'top' ? { aToB: name } : { bToA: name })}
            />
          )}

          <Divider />
          <ToggleRow
            label="Same both ways"
            description="One label in the middle instead of one per direction."
            value={draft.mutual}
            onValueChange={(mutual) => set({ mutual })}
          />
          <Divider />
          <ToggleRow
            label="Tentative"
            description="Not settled yet. Drawn as a dashed line."
            value={draft.tentative}
            onValueChange={(tentative) => set({ tentative })}
          />
        </Card>

        {picking && (
          <Card style={{ gap: 0, paddingVertical: space.sm }}>
            <AppText variant="small" color="secondary" style={{ paddingBottom: space.sm }}>
              Connect with
            </AppText>
            {choices.map((p, i) => (
              <View key={p.id}>
                {i > 0 && <Divider />}
                <Pressable
                  onPress={() => {
                    set({ bId: p.id });
                    setPicking(false);
                  }}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.choice, { opacity: pressed ? 0.6 : 1 }]}>
                  <Avatar name={p.name} emoji={p.emoji} photoFile={p.avatarThumb} focus={p.avatarFocus} size={36} />
                  <AppText style={{ flex: 1 }}>{p.kind === 'self' ? `${p.name} (you)` : p.name}</AppText>
                  {p.id === draft.bId && <AppText color="accent">✓</AppText>}
                </Pressable>
              </View>
            ))}
          </Card>
        )}

        {id && (
          <Button
            title="Delete connection"
            kind="destructive"
            icon="delete"
            onPress={() =>
              Alert.alert('Delete this connection?', undefined, [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Delete',
                  style: 'destructive',
                  onPress: () => {
                    deleteConnection(id);
                    setLeave(true);
                  },
                },
              ])
            }
          />
        )}
      </FormScroll>
    </>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  people: { flexDirection: 'row', alignItems: 'center' },
  pill: { alignItems: 'center', gap: space.xs, minWidth: 72 },
  empty: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 2,
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  choice: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, borderRadius: radius.md },
});
