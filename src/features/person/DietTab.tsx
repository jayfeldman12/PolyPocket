import { useMemo, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { FormScroll } from '@/components/FormScroll';
import { ReorderRows } from '@/components/ReorderRows';
import { AppText, Button, Card, Chip, Divider, EmptyState, IconButton, Section, TextField } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { type DietDraft, type DietItemDraft, dietSuggestions, getDiet, orderLabelSuggestions, saveDiet } from '@/db/repo/diet';
import { newId } from '@/db/util';
import { type EditorRef, useEditorHandle } from '@/features/editing';
import {
  DIET_LEVEL_META,
  DIET_SECTIONS,
  type DietLevel,
  type DietSection,
  itemsInSection,
  levelsFor,
  sectionKey,
  SPICE_LEVELS,
  withPendingItems,
} from '@/lib/diet';
import { normalizeForSearch } from '@/lib/text';
import { radius, space, useTheme } from '@/theme';

const FOOD_SECTIONS = DIET_SECTIONS.filter((s) => s.category === 'food');
const CUISINE_SECTIONS = DIET_SECTIONS.filter((s) => s.category === 'cuisine');

export function ItemChip({ item, onPress, selected }: { item: DietItemDraft; onPress?: () => void; selected?: boolean }) {
  return (
    <Chip
      label={item.note ? `${item.name} •` : item.name}
      tone={DIET_LEVEL_META[item.level].tone}
      onPress={onPress}
      selected={selected}
      accessibilityLabel={`${item.name}${item.note ? `. Note: ${item.note}` : ''}`}
    />
  );
}

export function Chilis({ value, size = 18 }: { value: number; size?: number }) {
  return (
    <Text style={{ fontSize: size }} accessible={false}>
      {value === 0 ? '🥛' : '🌶️'.repeat(value)}
    </Text>
  );
}

function SectionTitle({ section }: { section: Pick<DietSection, 'level' | 'title'> }) {
  return (
    <AppText variant="small" color="secondary">
      {DIET_LEVEL_META[section.level].emoji} {section.title}
    </AppText>
  );
}

// ---------------------------------------------------------------------------
// Display

export function DietDisplay({ profileId, onEdit }: { profileId: string; onEdit: () => void }) {
  const diet = useDbQuery(() => getDiet(profileId), profileId);
  const empty = diet.items.length === 0 && diet.orders.length === 0 && diet.spiceTolerance == null;
  if (empty) {
    return (
      <EmptyState
        emoji="🍽️"
        title="No food notes yet"
        body="Add intolerances, likes and dislikes, cuisines, spice tolerance, and drink orders."
        action={<Button title="Add food notes" icon="edit" onPress={onEdit} />}
      />
    );
  }

  const showNote = (i: DietItemDraft) => (i.note ? () => Alert.alert(i.name, i.note) : undefined);
  const withItems = (sections: DietSection[]) =>
    sections.map((s) => ({ s, items: itemsInSection(diet.items, s) })).filter((x) => x.items.length > 0);
  const foodSections = withItems(FOOD_SECTIONS);
  const cuisineSections = withItems(CUISINE_SECTIONS);

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {foodSections.map(({ s, items }) => (
        <Section key={sectionKey(s)} title={`${DIET_LEVEL_META[s.level].emoji} ${s.title}`}>
          <Card>
            <View style={styles.wrap}>
              {items.map((i) => (
                <ItemChip key={i.id} item={i} onPress={showNote(i)} />
              ))}
            </View>
          </Card>
        </Section>
      ))}

      {cuisineSections.length > 0 && (
        <Section title="Cuisines">
          <Card>
            {cuisineSections.map(({ s, items }) => (
              <View key={sectionKey(s)} style={{ gap: space.sm }}>
                <SectionTitle section={s} />
                <View style={styles.wrap}>
                  {items.map((i) => (
                    <ItemChip key={i.id} item={i} onPress={showNote(i)} />
                  ))}
                </View>
              </View>
            ))}
          </Card>
        </Section>
      )}

      {diet.spiceTolerance != null && (
        <Section title="Spice tolerance">
          <Card style={styles.spiceRow}>
            <Chilis value={diet.spiceTolerance} />
            <AppText>{SPICE_LEVELS[diet.spiceTolerance].caption}</AppText>
          </Card>
        </Section>
      )}

      {diet.orders.length > 0 && (
        <Section title="Orders">
          <Card style={{ gap: 0, paddingVertical: space.sm }}>
            {diet.orders.map((o, i) => (
              <View key={o.id}>
                {i > 0 && <Divider />}
                <View style={styles.orderRow}>
                  <AppText variant="small" color="secondary">
                    {o.label}
                  </AppText>
                  <AppText selectable>{o.orderText}</AppText>
                </View>
              </View>
            ))}
          </Card>
        </Section>
      )}
    </ScrollView>
  );
}

// ---------------------------------------------------------------------------
// Editor

function SectionEditor({
  section,
  items,
  allItems,
  text,
  onTextChange,
  suggestions: allSuggestions,
  onChange,
  showTitle,
}: {
  section: DietSection;
  /** Items in this section. */
  items: DietItemDraft[];
  /** Every item in the draft (for duplicate checks and moves between sections). */
  allItems: DietItemDraft[];
  /** Contents of this section's add box. Owned by the editor so Save can include it. */
  text: string;
  onTextChange: (s: string) => void;
  suggestions: string[];
  onChange: (all: DietItemDraft[]) => void;
  showTitle: boolean;
}) {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = items.find((i) => i.id === selectedId);
  const taken = new Set(allItems.filter((i) => i.category === section.category).map((i) => i.name.toLowerCase()));
  const q = normalizeForSearch(text);
  const suggestions = q
    ? allSuggestions.filter((s) => !taken.has(s.toLowerCase()) && normalizeForSearch(s).includes(q)).slice(0, 8)
    : [];

  const add = (name: string) => {
    const trimmed = name.trim();
    onTextChange('');
    if (!trimmed || taken.has(trimmed.toLowerCase())) return;
    onChange([
      ...allItems,
      { id: newId(), category: section.category, level: section.level, name: trimmed, note: '', position: allItems.length },
    ]);
  };
  const update = (id: string, patch: Partial<DietItemDraft>) =>
    onChange(allItems.map((i) => (i.id === id ? { ...i, ...patch } : i)));

  return (
    <View style={{ gap: space.sm }}>
      {showTitle && <SectionTitle section={section} />}
      {items.length > 0 && (
        <View style={styles.wrap}>
          {items.map((i) => (
            <ItemChip
              key={i.id}
              item={i}
              selected={i.id === selectedId}
              onPress={() => setSelectedId(i.id === selectedId ? null : i.id)}
            />
          ))}
        </View>
      )}
      {selected && (
        <View style={styles.inlineEditor}>
          <AppText variant="bodyStrong">{selected.name}</AppText>
          <View style={styles.wrap} accessibilityRole="radiogroup">
            {levelsFor(section.category).map((l: DietLevel) => (
              <Chip
                key={l}
                small
                label={
                  selected.level === l ? DIET_LEVEL_META[l].title : `Move to ${DIET_LEVEL_META[l].title.toLowerCase()}`
                }
                tone={DIET_LEVEL_META[l].tone}
                selected={selected.level === l}
                onPress={() => {
                  update(selected.id, { level: l });
                  if (l !== section.level) setSelectedId(null);
                }}
              />
            ))}
          </View>
          <TextField
            value={selected.note}
            onChangeText={(note) => update(selected.id, { note })}
            placeholder={section.level === 'intolerance' ? 'Note, e.g. anaphylactic, carries an EpiPen' : 'Note (optional)'}
          />
          <View style={styles.inlineActions}>
            <Button
              title="Remove"
              kind="destructive"
              icon="delete"
              onPress={() => {
                onChange(allItems.filter((i) => i.id !== selected.id));
                setSelectedId(null);
              }}
              style={{ flex: 1 }}
            />
            <Button title="Done" kind="secondary" onPress={() => setSelectedId(null)} style={{ flex: 1 }} />
          </View>
        </View>
      )}
      <View style={styles.inlineActions}>
        <TextField
          value={text}
          onChangeText={onTextChange}
          placeholder={section.placeholder}
          onSubmitEditing={() => add(text)}
          submitBehavior="submit"
          returnKeyType="done"
          accessibilityLabel={`Add to ${section.category === 'cuisine' ? 'cuisine ' : ''}${section.title.toLowerCase()}`}
          autoCapitalize="sentences"
          style={{ flex: 1 }}
        />
        <IconButton icon="add" label="Add" onPress={() => add(text)} disabled={!text.trim()} />
      </View>
      {suggestions.length > 0 && (
        <View style={styles.wrap}>
          {suggestions.map((s) => (
            <Chip key={s} label={s} small onPress={() => add(s)} />
          ))}
        </View>
      )}
    </View>
  );
}

export function DietEditor({ profileId, editorRef }: { profileId: string; editorRef: EditorRef }) {
  const t = useTheme();
  const [initial] = useState<DietDraft>(() => getDiet(profileId));
  const [draft, setDraft] = useState<DietDraft>(initial);
  const [pending, setPending] = useState<Record<string, string>>({});
  const labelSuggestions = useMemo(() => orderLabelSuggestions(), []);
  const foodSuggestions = useMemo(() => dietSuggestions('food', profileId), [profileId]);
  const cuisineSuggestions = useMemo(() => dietSuggestions('cuisine', profileId), [profileId]);

  useEditorHandle(editorRef, {
    isDirty: () =>
      JSON.stringify(draft) !== JSON.stringify(initial) || Object.values(pending).some((v) => v.trim() !== ''),
    save: () => {
      try {
        saveDiet(profileId, { ...draft, items: withPendingItems(draft.items, pending, newId) });
        return true;
      } catch (e) {
        Alert.alert("Couldn't save", e instanceof Error ? e.message : String(e));
        return false;
      }
    },
  });

  const setItems = (items: DietItemDraft[]) => setDraft((d) => ({ ...d, items }));
  const sectionProps = (s: DietSection) => ({
    section: s,
    items: itemsInSection(draft.items, s),
    allItems: draft.items,
    text: pending[sectionKey(s)] ?? '',
    onTextChange: (v: string) => setPending((p) => ({ ...p, [sectionKey(s)]: v })),
    suggestions: s.category === 'cuisine' ? cuisineSuggestions : foodSuggestions,
    onChange: setItems,
  });

  return (
    <FormScroll reorderable contentContainerStyle={styles.content}>
      {FOOD_SECTIONS.map((s) => (
        <Section key={sectionKey(s)} title={`${DIET_LEVEL_META[s.level].emoji} ${s.title}`}>
          <Card>
            <SectionEditor {...sectionProps(s)} showTitle={false} />
          </Card>
        </Section>
      ))}

      <Section title="Cuisines">
        <Card>
          {CUISINE_SECTIONS.map((s, i) => (
            <View key={sectionKey(s)} style={{ gap: space.md }}>
              {i > 0 && <Divider />}
              <SectionEditor {...sectionProps(s)} showTitle />
            </View>
          ))}
        </Card>
      </Section>

      <Section title="Spice tolerance">
        <Card>
          <View style={styles.wrap}>
            {SPICE_LEVELS.map((s) => {
              const on = draft.spiceTolerance === s.value;
              return (
                <Pressable
                  key={s.value}
                  accessibilityRole="radio"
                  accessibilityState={{ selected: on }}
                  accessibilityLabel={`${s.value}: ${s.caption}`}
                  onPress={() => setDraft((d) => ({ ...d, spiceTolerance: s.value }))}
                  style={[
                    styles.spiceOption,
                    { backgroundColor: on ? t.accentSoft : t.surfaceAlt, borderColor: on ? t.accent : 'transparent' },
                  ]}>
                  <Chilis value={s.value} size={14} />
                  <AppText variant="small" color={on ? 'accent' : 'secondary'}>
                    {s.caption}
                  </AppText>
                </Pressable>
              );
            })}
            <Chip
              label="Unknown"
              selected={draft.spiceTolerance == null}
              onPress={() => setDraft((d) => ({ ...d, spiceTolerance: null }))}
            />
          </View>
        </Card>
      </Section>

      <Section title="Orders">
        {draft.orders.length > 0 && (
          <ReorderRows
            items={draft.orders}
            keyOf={(o) => o.id}
            onChange={(orders) => setDraft((d) => ({ ...d, orders }))}
            renderRow={(o) => (
              <View style={[styles.orderEdit, { backgroundColor: t.surface, borderColor: t.border }]}>
                <View style={styles.inlineActions}>
                  <TextField
                    value={o.label}
                    onChangeText={(label) =>
                      setDraft((d) => ({ ...d, orders: d.orders.map((x) => (x.id === o.id ? { ...x, label } : x)) }))
                    }
                    placeholder="Coffee"
                    style={{ flex: 1 }}
                    accessibilityLabel="Order type"
                  />
                  <IconButton
                    icon="delete"
                    label={`Remove ${o.label || 'order'}`}
                    color={t.destructive}
                    onPress={() => setDraft((d) => ({ ...d, orders: d.orders.filter((x) => x.id !== o.id) }))}
                  />
                </View>
                {!o.label && (
                  <View style={styles.wrap}>
                    {labelSuggestions.map((s) => (
                      <Chip
                        key={s}
                        label={s}
                        small
                        onPress={() =>
                          setDraft((d) => ({ ...d, orders: d.orders.map((x) => (x.id === o.id ? { ...x, label: s } : x)) }))
                        }
                      />
                    ))}
                  </View>
                )}
                <TextField
                  value={o.orderText}
                  onChangeText={(orderText) =>
                    setDraft((d) => ({ ...d, orders: d.orders.map((x) => (x.id === o.id ? { ...x, orderText } : x)) }))
                  }
                  placeholder="Iced oat latte, extra shot"
                  accessibilityLabel="Order"
                />
              </View>
            )}
          />
        )}
        <Button
          title="Add order"
          kind="secondary"
          icon="cup"
          onPress={() => setDraft((d) => ({ ...d, orders: [...d.orders, { id: newId(), label: '', orderText: '' }] }))}
        />
      </Section>
    </FormScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.sm },
  spiceRow: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  orderRow: { paddingVertical: space.sm, gap: 2 },
  inlineEditor: { gap: space.sm },
  inlineActions: { flexDirection: 'row', gap: space.sm, alignItems: 'center' },
  spiceOption: {
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: space.sm,
    paddingVertical: space.sm,
    borderRadius: radius.md,
    borderWidth: 1.5,
    minWidth: 72,
  },
  orderEdit: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space.md, gap: space.sm },
});
