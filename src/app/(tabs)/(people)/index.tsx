import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { FlatList, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import ReorderableList, { reorderItems, useReorderableDrag } from 'react-native-reorderable-list';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { AppText, Button, Card, Chip, EmptyState, IconButton } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { listLabels } from '@/db/repo/labels';
import { listPeople, type PersonListItem, reorderPeople } from '@/db/repo/people';
import { getSetting, setSetting } from '@/db/repo/settings';
import { usePendingRestore } from '@/features/DatabaseProblemScreen';
import { shouldShowBackupReminder, snoozeUntil } from '@/lib/backupReminder';
import { matchesSearch } from '@/lib/text';
import { font, radius, space, useTheme } from '@/theme';

function PersonRowContent({ person, showChevron = true }: { person: PersonListItem; showChevron?: boolean }) {
  const t = useTheme();
  const first = person.labels[0];
  const extra = person.labels.length - 1;
  return (
    <View style={[styles.row, { backgroundColor: t.surface, borderColor: t.border }]}>
      <Avatar name={person.name} emoji={person.emoji} photoFile={person.avatarThumb} focus={person.avatarFocus} size={48} />
      <View style={{ flex: 1, gap: 4 }}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {person.name}
          {person.avatarThumb && person.emoji ? ` ${person.emoji}` : ''}
        </AppText>
        {first && (
          <View style={styles.labelLine}>
            <Chip small label={first.name} color={first.color} />
            {extra > 0 && (
              <AppText variant="small" color="muted">
                +{extra}
              </AppText>
            )}
          </View>
        )}
      </View>
      {showChevron && <Icon name="chevron" size={16} color={t.textMuted} />}
    </View>
  );
}

const openPerson = (id: string) => router.push({ pathname: '/person/[id]', params: { id } });

/** A row in reorder mode: drag the handle (or long-press anywhere) to move it. */
function ReorderPersonRow({ person }: { person: PersonListItem }) {
  const t = useTheme();
  const drag = useReorderableDrag();
  return (
    <Pressable onLongPress={drag} delayLongPress={200} accessible={false} style={styles.reorderRow}>
      <View style={{ flex: 1 }}>
        <PersonRowContent person={person} showChevron={false} />
      </View>
      <Pressable
        onPressIn={drag}
        hitSlop={12}
        accessibilityRole="button"
        accessibilityLabel={`Move ${person.name}`}
        accessibilityHint="Drag up or down to reorder"
        style={styles.handle}>
        <Icon name="drag" size={22} color={t.textMuted} />
      </Pressable>
    </Pressable>
  );
}

function BackupBanner({ onDismiss }: { onDismiss: () => void }) {
  const t = useTheme();
  return (
    <Card style={{ backgroundColor: t.accentSoft, borderColor: t.accentSoft, marginBottom: space.md }}>
      <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center' }}>
        <Icon name="upload" size={20} color={t.accent} />
        <AppText variant="bodyStrong" style={{ flex: 1 }}>
          Back up your data
        </AppText>
      </View>
      <AppText variant="small" color="secondary">
        Everything lives only on this phone. An encrypted backup protects you if it&apos;s lost or the app is deleted.
      </AppText>
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button title="Back up now" onPress={() => router.push('/backup/export')} style={{ flex: 1 }} />
        <Button title="Not now" kind="plain" onPress={onDismiss} />
      </View>
    </Card>
  );
}

export default function PeopleScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const people = useDbQuery(() => listPeople());
  const labels = useDbQuery(() => listLabels().filter((l) => l.usageCount > 0));
  const reminder = useDbQuery(
    () => ({
      enabled: getSetting('backupReminderEnabled'),
      lastBackupAt: getSetting('lastBackupAt'),
      lastDataChangeAt: getSetting('lastDataChangeAt'),
      snoozedUntil: getSetting('backupReminderSnoozedUntil'),
    }),
  );
  const [query, setQuery] = useState('');
  const [reordering, setReordering] = useState(false);
  const [filter, setFilter] = useState<Set<string>>(new Set());
  const pendingRestore = usePendingRestore((s) => s.pending);

  useEffect(() => {
    if (pendingRestore) {
      usePendingRestore.setState({ pending: false });
      router.push('/backup/restore');
    }
  }, [pendingRestore]);

  // Drop filters for labels that no longer exist.
  const activeFilter = useMemo(() => new Set([...filter].filter((id) => labels.some((l) => l.id === id))), [filter, labels]);
  const filtering = !reordering && (query.trim() !== '' || activeFilter.size > 0);
  const visible = useMemo(
    () =>
      people.filter(
        (p) =>
          matchesSearch(query, p.name, ...p.labels.map((l) => l.name)) &&
          (activeFilter.size === 0 || p.labels.some((l) => activeFilter.has(l.id))),
      ),
    [people, query, activeFilter],
  );
  const showReminder = shouldShowBackupReminder({ ...reminder, hasAnyPeople: people.length > 0 });

  const toggleLabel = (id: string) =>
    setFilter((f) => {
      const next = new Set(f);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const header = (
    <View>
      {showReminder && <BackupBanner onDismiss={() => setSetting('backupReminderSnoozedUntil', snoozeUntil())} />}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <View style={styles.titleRow}>
          <AppText variant="title" accessibilityRole="header">
            People
          </AppText>
          <View style={styles.actions}>
            <IconButton icon="add" label="Add person" size={26} onPress={() => router.push('/person/new')} />
            <IconButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
          </View>
        </View>
        {reordering ? (
          <View style={styles.searchRow}>
            <AppText color="secondary" style={{ flex: 1 }}>
              Drag people to change the order.
            </AppText>
            <Button title="Done" kind="secondary" onPress={() => setReordering(false)} />
          </View>
        ) : (
          people.length > 0 && (
            <View style={styles.searchRow}>
              <View style={[styles.search, { backgroundColor: t.surfaceAlt }]}>
                <Icon name="search" size={16} color={t.textMuted} />
                <TextInput
                  value={query}
                  onChangeText={setQuery}
                  placeholder="Search names and labels"
                  placeholderTextColor={t.textMuted}
                  style={[font.body, { flex: 1, color: t.text, paddingVertical: space.sm }]}
                  autoCorrect={false}
                  clearButtonMode="while-editing"
                  accessibilityLabel="Search people"
                  returnKeyType="search"
                />
              </View>
              {people.length > 1 && (
                <IconButton icon="reorder" label="Reorder people" onPress={() => setReordering(true)} />
              )}
            </View>
          )
        )}
        {!reordering && labels.length > 0 && people.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            {labels.map((l) => (
              <Chip
                key={l.id}
                label={l.name}
                color={l.color}
                selected={activeFilter.has(l.id)}
                onPress={() => toggleLabel(l.id)}
                accessibilityLabel={`Filter by ${l.name}`}
              />
            ))}
            {activeFilter.size > 0 && <Chip label="Clear" onPress={() => setFilter(new Set())} />}
          </ScrollView>
        )}
      </View>

      {people.length === 0 ? (
        <EmptyState
          emoji="🫶"
          title="Add your first person"
          body="Keep track of the people you love: their pronouns, birthdays, what they eat, and more. Everything stays on this phone."
          action={<Button title="Add person" icon="add" onPress={() => router.push('/person/new')} />}
        />
      ) : reordering ? (
        <ReorderableList
          data={people}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          contentInsetAdjustmentBehavior="automatic"
          ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
          onReorder={({ from, to }) => reorderPeople(reorderItems(people, from, to).map((p) => p.id))}
          renderItem={({ item }) => <ReorderPersonRow person={item} />}
        />
      ) : (
        <FlatList
          data={visible}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
          ListHeaderComponent={header}
          ListEmptyComponent={
            filtering ? <EmptyState emoji="🔍" title="No matches" body="Try a different name or label." /> : undefined
          }
          renderItem={({ item }) => (
            <Pressable
              onPress={() => openPerson(item.id)}
              accessibilityRole="button"
              accessibilityLabel={`${item.name}${item.labels[0] ? `, ${item.labels[0].name}` : ''}`}>
              <PersonRowContent person={item} />
            </Pressable>
          )}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  top: { paddingHorizontal: space.lg, gap: space.md, paddingBottom: space.md },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', alignItems: 'center' },
  searchRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs, minHeight: 44 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.sm, borderRadius: radius.md, paddingHorizontal: space.md },
  reorderRow: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
  handle: { padding: space.sm },
  filters: { gap: space.sm },
  list: { paddingHorizontal: space.lg, paddingBottom: space.xxl * 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
  },
  labelLine: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
