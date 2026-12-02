/**
 * Share profiles (docs/SPEC.md §8.2): pick people (you included), everything of theirs is
 * included by default, and any item can be left out. Makes a .polypocket-share file and opens
 * the share sheet.
 */
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { AppText, Button, Card, Divider } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { listTablePeople, type TablePersonRow } from '@/db/repo/diet';
import { getProfileData } from '@/db/repo/share';
import { type ShareItem, shareItems } from '@/lib/share/profile';
import { QrSheet } from '@/features/share/QrSheet';
import { createShareFile, createShareLink, sendShareFile } from '@/lib/share/service';
import { space, useTheme } from '@/theme';

export default function ShareScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { ids } = useLocalSearchParams<{ ids?: string }>();
  const people = useDbQuery(() => listTablePeople());
  const items = useDbQuery(
    () => new Map(listTablePeople().map((p) => [p.id, shareItems(getProfileData(p.id) ?? emptyData(p.name))])),
  );
  // Person id → the item keys they'll share. Being in the map means they're included.
  const [chosen, setChosen] = useState<Map<string, Set<string>>>(() => {
    const start = new Map<string, Set<string>>();
    for (const id of ids?.split(',') ?? []) {
      const list = items.get(id);
      if (list) start.set(id, new Set(list.map((i) => i.key)));
    }
    return start;
  });
  const [open, setOpen] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [qr, setQr] = useState<{
    link: string;
    leftOutPicture: boolean;
  } | null>(null);

  const togglePerson = (id: string) =>
    setChosen((cur) => {
      const next = new Map(cur);
      if (next.has(id)) next.delete(id);
      else next.set(id, new Set((items.get(id) ?? []).map((i) => i.key)));
      return next;
    });
  const setKeys = (id: string, keys: Set<string>) => setChosen((cur) => new Map(cur).set(id, keys));
  const toggleOpen = (id: string) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  const included = people.filter((p) => chosen.has(p.id));
  const self = people.find((p) => p.isSelf);
  const selfUnnamed = !!self && chosen.has(self.id) && self.name.trim().toLowerCase() === 'me';

  const share = async () => {
    setBusy(true);
    try {
      const file = await createShareFile(included.map((p) => ({ profileId: p.id, keys: chosen.get(p.id)! })));
      await sendShareFile(file);
      router.back();
    } catch (e) {
      Alert.alert('Couldn’t share', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const showQr = async () => {
    try {
      setQr(await createShareLink(included.map((p) => ({ profileId: p.id, keys: chosen.get(p.id)! }))));
    } catch (e) {
      Alert.alert('Couldn’t make a QR code', e instanceof Error ? e.message : String(e));
    }
  };
  const what =
    included.length === 1 ? (included[0].isSelf ? 'your profile' : included[0].name) : `${included.length} profiles`;

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText color="secondary">
          Choose who to share. Everything about them is included; open someone to leave things out.
        </AppText>
        <Card style={{ gap: 0, paddingVertical: space.xs }}>
          {people.map((p, i) => (
            <View key={p.id}>
              {i > 0 && <Divider />}
              <PersonRow
                person={p}
                items={items.get(p.id) ?? []}
                keys={chosen.get(p.id)}
                open={open.has(p.id)}
                onToggle={() => togglePerson(p.id)}
                onToggleOpen={() => toggleOpen(p.id)}
                onKeys={(k) => setKeys(p.id, k)}
              />
            </View>
          ))}
        </Card>
        {selfUnnamed && (
          <AppText variant="small" color="secondary">
            ⚠️ Your profile is named “Me”. Add your name in Me → Info so they know who it’s from.
          </AppText>
        )}
        <AppText variant="small" color="secondary">
          Labels, notes, other photos, connections and calendars are never shared. Files and QR codes aren’t encrypted,
          so share them only with people you trust.
        </AppText>
      </ScrollView>
      <View
        style={[
          styles.footer,
          {
            paddingBottom: insets.bottom + space.md,
            borderTopColor: t.border,
            backgroundColor: t.background,
          },
        ]}>
        {included.length === 0 ? (
          <Button title="Choose someone to share" disabled onPress={() => {}} />
        ) : (
          <View style={styles.actions}>
            <Button title="QR code" kind="secondary" onPress={showQr} style={{ flex: 1 }} />
            <Button title="Send file" icon="share" loading={busy} onPress={share} style={{ flex: 1.4 }} />
          </View>
        )}
      </View>
      <QrSheet share={qr} title={`Share ${what}`} onClose={() => setQr(null)} />
    </View>
  );
}

function emptyData(name: string) {
  return { name, fields: [], diet: [], orders: [], members: [] };
}

function Check({ on }: { on: boolean }) {
  const t = useTheme();
  return (
    <View
      style={[
        styles.check,
        {
          borderColor: on ? t.accent : t.border,
          backgroundColor: on ? t.accent : 'transparent',
        },
      ]}>
      {on && <Icon name="check" size={16} color={t.onAccent} />}
    </View>
  );
}

function PersonRow({
  person,
  items,
  keys,
  open,
  onToggle,
  onToggleOpen,
  onKeys,
}: {
  person: TablePersonRow;
  items: ShareItem[];
  keys: Set<string> | undefined;
  open: boolean;
  onToggle: () => void;
  onToggleOpen: () => void;
  onKeys: (k: Set<string>) => void;
}) {
  const t = useTheme();
  const name = person.isSelf ? `${person.name} (you)` : person.name;
  const included = !!keys;
  const count = keys?.size ?? 0;
  const summary = !included
    ? ''
    : items.length === 0
      ? 'Just their name'
      : count === items.length
        ? `Everything (${items.length})`
        : `${count} of ${items.length}`;
  const sections = [...new Set(items.map((i) => i.section))];
  const toggleKey = (k: string) => {
    const next = new Set(keys);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    onKeys(next);
  };
  return (
    <View>
      <View style={styles.personRow}>
        <Pressable
          onPress={onToggle}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: included }}
          accessibilityLabel={`Share ${name}`}
          style={({ pressed }) => [styles.personMain, { opacity: pressed ? 0.6 : 1 }]}>
          <Check on={included} />
          <Avatar
            name={person.name}
            emoji={person.emoji}
            photoFile={person.avatarThumb}
            focus={person.avatarFocus}
            size={36}
          />
          <View style={{ flex: 1 }}>
            <AppText>{name}</AppText>
            {summary ? (
              <AppText variant="small" color="secondary">
                {summary}
              </AppText>
            ) : null}
          </View>
        </Pressable>
        {included && items.length > 0 && (
          <Pressable
            onPress={onToggleOpen}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityState={{ expanded: open }}
            accessibilityLabel={`Choose what to share of ${name}`}
            style={styles.expand}>
            <AppText variant="small" color="accent">
              {open ? 'Done' : 'Choose'}
            </AppText>
          </Pressable>
        )}
      </View>
      {included && open && (
        <View style={[styles.items, { borderLeftColor: t.border }]}>
          <View style={styles.allRow}>
            <Button title="All" kind="plain" onPress={() => onKeys(new Set(items.map((i) => i.key)))} />
            <Button title="None" kind="plain" onPress={() => onKeys(new Set())} />
          </View>
          {sections.map((section) => (
            <View key={section} style={{ gap: 2 }}>
              <AppText variant="section" color="secondary">
                {section}
              </AppText>
              {items
                .filter((i) => i.section === section)
                .map((i) => (
                  <Pressable
                    key={i.key}
                    onPress={() => toggleKey(i.key)}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: keys.has(i.key) }}
                    style={({ pressed }) => [styles.itemRow, { opacity: pressed ? 0.6 : 1 }]}>
                    <Check on={keys.has(i.key)} />
                    <View style={{ flex: 1 }}>
                      <AppText>{i.label}</AppText>
                      {i.detail ? (
                        <AppText variant="small" color="secondary" numberOfLines={1}>
                          {i.detail}
                        </AppText>
                      ) : null}
                    </View>
                  </Pressable>
                ))}
            </View>
          ))}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  actions: { flexDirection: 'row', gap: space.sm },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  personRow: { flexDirection: 'row', alignItems: 'center' },
  personMain: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    minHeight: 56,
  },
  expand: {
    minHeight: 44,
    minWidth: 64,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  items: {
    marginLeft: 12,
    paddingLeft: space.lg,
    borderLeftWidth: 2,
    gap: space.md,
    paddingBottom: space.md,
  },
  allRow: { flexDirection: 'row', gap: space.sm },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    minHeight: 44,
    paddingVertical: 2,
  },
  check: {
    width: 24,
    height: 24,
    borderRadius: 6,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
