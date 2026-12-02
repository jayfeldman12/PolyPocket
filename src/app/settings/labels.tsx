import { Stack } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, StyleSheet, View } from 'react-native';
import ReorderableList, { reorderItems, useReorderableDrag } from 'react-native-reorderable-list';

import { FormScroll } from '@/components/FormScroll';
import { Icon } from '@/components/Icon';
import { ColorSwatches } from '@/components/LabelColors';
import { AppText, Button, Card, Chip, EmptyState, HeaderTextButton, IconButton, TextField, ToggleRow } from '@/components/ui';
import { countConnectionsUsingLabel, setLabelIsRelationship } from '@/db/repo/connections';
import { useDbQuery } from '@/db/live';
import { deleteLabel, type LabelWithCount, listLabels, renameLabel, reorderLabels, setLabelColor } from '@/db/repo/labels';
import { space, useTheme } from '@/theme';

function usage(people: number, connections: number): string {
  const parts = [
    people > 0 ? `${people} ${people === 1 ? 'person' : 'people'}` : null,
    connections > 0 ? `${connections} ${connections === 1 ? 'connection' : 'connections'}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(' · ') : 'Not used';
}

function LabelRow({ label }: { label: LabelWithCount }) {
  const t = useTheme();
  const connections = useDbQuery(() => countConnectionsUsingLabel(label.id), label.id);
  const [expanded, setExpanded] = useState(false);
  const [name, setName] = useState(label.name);

  const saveName = () => {
    if (name.trim() === label.name) return;
    try {
      renameLabel(label.id, name);
    } catch (e) {
      Alert.alert("Couldn't rename", e instanceof Error ? e.message : String(e));
      setName(label.name);
    }
  };

  return (
    <Card style={{ gap: space.md }}>
      <Pressable
        onPress={() => setExpanded((x) => !x)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.header}>
        <View style={[styles.swatch, { backgroundColor: label.color ?? t.accent }]} />
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{label.name}</AppText>
          <AppText variant="small" color="secondary">
            {usage(label.usageCount, connections)}
          </AppText>
        </View>
        <IconButton icon={expanded ? 'close' : 'edit'} label={expanded ? 'Close' : `Edit ${label.name}`} onPress={() => setExpanded((x) => !x)} />
      </Pressable>
      {expanded && (
        <>
          <TextField label="Name" value={name} onChangeText={setName} onBlur={saveName} onSubmitEditing={saveName} returnKeyType="done" />
          <ToggleRow
            label="Describes a relationship"
            description="People with this label get a line to you in the web."
            value={label.isRelationship}
            onValueChange={(v) => setLabelIsRelationship(label.id, v)}
          />
          <View style={{ gap: space.xs }}>
            <AppText variant="small" color="secondary">
              Color
            </AppText>
            <ColorSwatches value={label.color} onChange={(hex) => setLabelColor(label.id, hex)} />
          </View>
          <Button
            title="Delete label"
            kind="destructive"
            icon="delete"
            onPress={() =>
              Alert.alert(
                `Delete “${label.name}”?`,
                label.usageCount + connections > 0
                  ? `It will be removed from ${usage(label.usageCount, connections)}. Connections stay, just unlabeled.`
                  : undefined,
                [
                  { text: 'Cancel', style: 'cancel' },
                  { text: 'Delete', style: 'destructive', onPress: () => deleteLabel(label.id) },
                ],
              )
            }
          />
        </>
      )}
    </Card>
  );
}

/** A label in reorder mode: drag the handle (or long-press the row) to move it. */
function ReorderLabelRow({ label }: { label: LabelWithCount }) {
  const t = useTheme();
  const drag = useReorderableDrag();
  return (
    <Pressable
      onLongPress={drag}
      delayLongPress={200}
      accessible={false}
      style={[styles.reorderRow, { backgroundColor: t.surface, borderColor: t.border }]}>
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        <Chip label={label.name} color={label.color} />
      </View>
      <Pressable
        onPressIn={drag}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`Move ${label.name}`}
        accessibilityHint="Drag up or down to reorder"
        style={{ padding: space.sm }}>
        <Icon name="drag" size={22} color={t.textMuted} />
      </Pressable>
    </Pressable>
  );
}

/**
 * All labels, in their saved order (used everywhere labels are listed: filters, suggestions,
 * here). Reorder mode from the header button.
 */
export default function LabelsScreen() {
  const labels = useDbQuery(() => listLabels());
  const [reordering, setReordering] = useState(false);
  if (labels.length === 0) {
    return <EmptyState emoji="🏷️" title="No labels yet" body="Add labels like Partner or Friend when editing a person's info." />;
  }
  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () =>
            reordering ? (
              <HeaderTextButton title="Done" strong onPress={() => setReordering(false)} />
            ) : labels.length > 1 ? (
              <IconButton icon="reorder" label="Reorder labels" onPress={() => setReordering(true)} />
            ) : undefined,
        }}
      />
      {reordering ? (
        <ReorderableList
          data={labels}
          keyExtractor={(l) => l.id}
          contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl * 2 }}
          ListHeaderComponent={
            <AppText color="secondary" style={{ paddingBottom: space.md }}>
              Drag labels to change the order they’re listed in, such as the filters on the People screen.
            </AppText>
          }
          ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
          onReorder={({ from, to }) => reorderLabels(reorderItems(labels, from, to).map((l) => l.id))}
          renderItem={({ item }) => <ReorderLabelRow label={item} />}
        />
      ) : (
        <FormScroll contentContainerStyle={{ padding: space.lg, gap: space.md, paddingBottom: space.xxl * 2 }}>
          {labels.map((l) => (
            <LabelRow key={l.id} label={l} />
          ))}
        </FormScroll>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  swatch: { width: 20, height: 20, borderRadius: 10 },
  reorderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.sm,
    paddingLeft: space.md,
    paddingRight: space.xs,
    paddingVertical: space.sm,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
