/**
 * Table tab, food view (docs/SPEC.md §8.5): everyone's food notes at once.
 *  - Who: everyone, people with chosen labels, or hand-picked people.
 *  - By item ("Peanuts: ⚠️ Sam, 👎 Alex") or by person (columns side by side).
 *  - Food or cuisines, and which levels (intolerances / dislikes / likes).
 */
import { router } from 'expo-router';
import { type ReactNode, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { Segmented } from '@/components/Segmented';
import { AppText, Card, Chip, Divider, EmptyState } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { listTableDietItems, type TablePersonRow } from '@/db/repo/diet';
import { Chilis } from '@/features/person/DietTab';
import { DIET_LEVEL_META, type DietCategory, type DietLevel, levelsFor, SPICE_LEVELS } from '@/lib/diet';
import { itemsForPerson, rowsByItem, type TableItem } from '@/lib/foodTable';
import { space, useTheme } from '@/theme';

type Layout = 'item' | 'person';

export const displayName = (p: TablePersonRow) => (p.isSelf ? 'You' : p.name);

export function openPerson(p: TablePersonRow) {
  if (p.isSelf) router.navigate('/me');
  else router.push({ pathname: '/person/[id]', params: { id: p.id } });
}

function showNote(title: string, note: string) {
  Alert.alert(title, note);
}

/** One person at one level for an item, e.g. "⚠️ Sam •" (• = has a note). */
function EntryChip({ person, level, note, item }: { person: TablePersonRow; level: DietLevel; note: string; item: string }) {
  const meta = DIET_LEVEL_META[level];
  return (
    <Chip
      small
      tone={meta.tone}
      label={`${meta.emoji} ${displayName(person)}${note ? ' •' : ''}`}
      onPress={note ? () => showNote(`${item}: ${displayName(person)}`, note) : undefined}
      accessibilityLabel={`${displayName(person)}: ${meta.title.toLowerCase()}${note ? `. Note: ${note}` : ''}`}
    />
  );
}

function ByItem({ items, people, category, levels }: { items: TableItem[]; people: TablePersonRow[]; category: DietCategory; levels: Set<DietLevel> }) {
  const byId = new Map(people.map((p) => [p.id, p]));
  const rows = rowsByItem(items, people, category, levels);
  if (rows.length === 0) return <NothingMatches />;
  return (
    <Card style={{ gap: 0, paddingVertical: space.xs }}>
      {rows.map((row, i) => (
        <View key={row.key}>
          {i > 0 && <Divider />}
          <View style={styles.itemRow}>
            <AppText variant="bodyStrong" style={styles.itemName}>
              {row.name}
            </AppText>
            <View style={[styles.wrap, { flex: 1 }]}>
              {row.entries.map((e) => (
                <EntryChip key={e.profileId} person={byId.get(e.profileId)!} level={e.level} note={e.note} item={row.name} />
              ))}
            </View>
          </View>
        </View>
      ))}
    </Card>
  );
}

function ByPerson({ items, people, category, levels }: { items: TableItem[]; people: TablePersonRow[]; category: DietCategory; levels: Set<DietLevel> }) {
  const t = useTheme();
  if (people.length === 0) return <NothingMatches />;
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.columns}>
      {people.map((p) => {
        const groups = itemsForPerson(items, p.id, category, levels);
        return (
          <Card key={p.id} style={styles.column}>
            <Pressable
              onPress={() => openPerson(p)}
              accessibilityRole="button"
              accessibilityLabel={`Open ${displayName(p)}`}
              style={styles.columnHeader}>
              <Avatar name={p.name} emoji={p.emoji} photoFile={p.avatarThumb} focus={p.avatarFocus} size={36} />
              <AppText variant="bodyStrong" numberOfLines={1} style={{ flex: 1 }}>
                {displayName(p)}
              </AppText>
            </Pressable>
            {category === 'food' && p.spiceTolerance != null && (
              <View style={styles.spice} accessible accessibilityLabel={`Spice: ${SPICE_LEVELS[p.spiceTolerance].caption}`}>
                <Chilis value={p.spiceTolerance} size={14} />
                <AppText variant="small" color="secondary">
                  {SPICE_LEVELS[p.spiceTolerance].caption}
                </AppText>
              </View>
            )}
            {groups.length === 0 ? (
              <AppText variant="small" color="muted">
                Nothing here yet
              </AppText>
            ) : (
              groups.map((g) => (
                <View key={g.level} style={{ gap: space.xs }}>
                  <AppText variant="small" color="secondary">
                    {DIET_LEVEL_META[g.level].emoji} {DIET_LEVEL_META[g.level].title}
                  </AppText>
                  <View style={styles.wrap}>
                    {g.items.map((i) => (
                      <Chip
                        key={`${i.name}:${i.level}`}
                        small
                        tone={DIET_LEVEL_META[i.level].tone}
                        label={i.note ? `${i.name} •` : i.name}
                        onPress={i.note ? () => showNote(i.name, i.note) : undefined}
                        accessibilityLabel={`${i.name}${i.note ? `. Note: ${i.note}` : ''}`}
                      />
                    ))}
                  </View>
                </View>
              ))
            )}
          </Card>
        );
      })}
      <View style={{ width: space.lg - space.sm, backgroundColor: t.background }} />
    </ScrollView>
  );
}

function NothingMatches() {
  return <EmptyState emoji="🔍" title="Nothing matches" body="Try other people, levels, or switching between food and cuisines." />;
}

/**
 * `heading` (title or view switcher) and `filters` (the shared "who" chips) come from the
 * Table screen; `people` is who they select.
 */
export function FoodTable({
  heading,
  filters,
  allPeople,
  people,
  topInset,
}: {
  heading: ReactNode;
  filters: ReactNode;
  allPeople: TablePersonRow[];
  people: TablePersonRow[];
  topInset: number;
}) {
  const items = useDbQuery(() => listTableDietItems());
  const [layout, setLayout] = useState<Layout>('item');
  const [category, setCategory] = useState<DietCategory>('food');
  const [levels, setLevels] = useState<Set<DietLevel>>(new Set(['intolerance', 'dislike', 'like']));
  const available = levelsFor(category);
  const shownLevels = new Set([...levels].filter((l) => available.includes(l)));

  const toggleLevel = (l: DietLevel) =>
    setLevels((cur) => {
      const next = new Set(cur);
      if (next.has(l)) next.delete(l);
      else next.add(l);
      return next;
    });

  const nobodyHasNotes = items.length === 0 && allPeople.every((p) => p.spiceTolerance == null);

  return (
    <ScrollView contentContainerStyle={[styles.content, { paddingTop: topInset }]}>
      {heading}

      {nobodyHasNotes ? (
        <EmptyState
          emoji="🍽️"
          title="No food notes yet"
          body="Add intolerances, likes and dislikes on people’s Food tabs, and they’ll all show up here together."
        />
      ) : (
        <>
          {filters}

          <View style={styles.controls}>
            <Segmented
              accessibilityLabel="Layout"
              options={[
                { key: 'item', title: 'By item' },
                { key: 'person', title: 'By person' },
              ]}
              value={layout}
              onChange={setLayout}
            />
            <Segmented
              accessibilityLabel="Category"
              options={[
                { key: 'food', title: 'Food & drink' },
                { key: 'cuisine', title: 'Cuisines' },
              ]}
              value={category}
              onChange={setCategory}
            />
            <View style={styles.wrap}>
              {available.map((l) => (
                <Chip
                  key={l}
                  small
                  tone={shownLevels.has(l) ? DIET_LEVEL_META[l].tone : undefined}
                  label={`${DIET_LEVEL_META[l].emoji} ${DIET_LEVEL_META[l].title}`}
                  onPress={() => toggleLevel(l)}
                  accessibilityLabel={`${shownLevels.has(l) ? 'Hide' : 'Show'} ${DIET_LEVEL_META[l].title.toLowerCase()}`}
                />
              ))}
            </View>
          </View>

          {layout === 'item' ? (
            <ByItem items={items} people={people} category={category} levels={shownLevels} />
          ) : (
            <View style={{ marginHorizontal: -space.lg }}>
              <ByPerson items={items} people={people} category={category} levels={shownLevels} />
            </View>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: space.lg, paddingBottom: space.xxl * 2, gap: space.md },
  itemRow: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md, paddingVertical: space.sm },
  itemName: { width: '32%', paddingTop: 2 },
  controls: { gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  columns: { gap: space.sm, paddingLeft: space.lg, alignItems: 'flex-start' },
  column: { width: 230, gap: space.sm },
  columnHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  spice: { flexDirection: 'row', alignItems: 'center', gap: space.xs },
});
