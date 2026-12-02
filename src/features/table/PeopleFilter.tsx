/**
 * "Who" filter shared by the Table tab's views: everyone, people with chosen labels, or
 * hand-picked people (src/lib/foodTable.ts selectPeople).
 */
import { useState } from 'react';
import { ScrollView, StyleSheet } from 'react-native';

import { Chip } from '@/components/ui';
import type { TablePersonRow } from '@/db/repo/diet';
import type { LabelWithCount } from '@/db/repo/labels';
import { selectPeople } from '@/lib/foodTable';
import { space } from '@/theme';

import { PeoplePicker } from './PeoplePicker';

export function usePeopleFilter(people: TablePersonRow[], labels: LabelWithCount[]) {
  const [labelIds, setLabelIds] = useState<Set<string>>(new Set());
  const [personIds, setPersonIds] = useState<Set<string>>(new Set());
  const [picking, setPicking] = useState(false);

  // Drop picks for people or labels that no longer exist.
  const picked = new Set([...personIds].filter((id) => people.some((p) => p.id === id)));
  const activeLabels = new Set([...labelIds].filter((id) => labels.some((l) => l.id === id)));
  const selected = selectPeople(people, { personIds: picked, labelIds: activeLabels });

  const toggleLabel = (id: string) => {
    setPersonIds(new Set());
    setLabelIds((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const chips = (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.bleed} contentContainerStyle={styles.chipRow}>
      <Chip
        label="Everyone"
        selected={picked.size === 0 && activeLabels.size === 0}
        onPress={() => {
          setPersonIds(new Set());
          setLabelIds(new Set());
        }}
      />
      <Chip
        label={picked.size > 0 ? `${picked.size} ${picked.size === 1 ? 'person' : 'people'}` : 'Choose people…'}
        selected={picked.size > 0}
        onPress={() => setPicking(true)}
      />
      {labels.map((l) => (
        <Chip
          key={l.id}
          label={l.name}
          color={l.color}
          selected={picked.size === 0 && activeLabels.has(l.id)}
          onPress={() => toggleLabel(l.id)}
          accessibilityLabel={`Show people labeled ${l.name}`}
        />
      ))}
    </ScrollView>
  );

  const picker = (
    <PeoplePicker
      visible={picking}
      people={people}
      selected={picked}
      onChange={(ids) => {
        setPersonIds(ids);
        if (ids.size > 0) setLabelIds(new Set());
      }}
      onClose={() => setPicking(false)}
    />
  );

  return { selected, chips, picker };
}

const styles = StyleSheet.create({
  // Full-width scroller inside a page padded by space.lg.
  bleed: { marginHorizontal: -space.lg, flexGrow: 0 },
  chipRow: { gap: space.sm, paddingHorizontal: space.lg },
});
