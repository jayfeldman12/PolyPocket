/**
 * Import shared profiles (docs/SPEC.md §8.2). Each received profile is added as a new person
 * by default; tap it to merge into someone instead (you included) or skip it. Merging lists
 * what's new and flags conflicts, where you choose which version to keep.
 */
import * as DocumentPicker from 'expo-document-picker';
import { Image } from 'expo-image';
import { Directory, File, Paths } from 'expo-file-system';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { showToast } from '@/components/Toast';
import { AppText, Button, Card, Chip, Divider } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { listTablePeople, type TablePersonRow } from '@/db/repo/diet';
import { getProfileData, saveProfileData } from '@/db/repo/share';
import { type Target, TargetPicker } from '@/features/share/TargetPicker';
import type { ShareContents } from '@/lib/share/format';
import {
  type MergeChoices,
  type MergeEntry,
  planMerge,
  resolveMerge,
  type SharedProfile,
  shareItems,
  summarize,
} from '@/lib/share/profile';
import { photoUri } from '@/lib/photos/storage';
import { getSetting, setSetting } from '@/db/repo/settings';
import { decodeShareLink, shareFingerprint } from '@/lib/share/link';
import { readShareFile } from '@/lib/share/service';
import { space, useTheme } from '@/theme';

interface Loaded {
  contents: ShareContents;
  /** Picture previews: profile index → file URI. */
  previews: Map<number, string>;
  /** From a QR link (remembered once imported, so the same link coming back is skipped). */
  fromLink: boolean;
}

/** Back to wherever the import was opened from (the tabs, when a link opened the app). */
function leave() {
  if (router.canGoBack()) router.back();
  else router.replace('/(tabs)/(people)');
}

export default function ImportScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const people = useDbQuery(() => listTablePeople());
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [targets, setTargets] = useState<Target[]>([]);
  const [choices, setChoices] = useState<Record<number, MergeChoices>>({});
  const [picking, setPicking] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  // Opened from a QR code: polypocket://share/receive?d=…
  const { d } = useLocalSearchParams<{ d?: string }>();
  const [linkError, setLinkError] = useState<string | null>(null);

  const open = (contents: ShareContents, previews = new Map<number, string>(), fromLink = false) => {
    setLoaded({ contents, previews, fromLink });
    setTargets(contents.profiles.map(() => ({ kind: 'new' })));
    setChoices({});
  };

  // A new link (links carry no pictures, so there's nothing to preview). Android can hand the
  // app the link that opened it again when it recreates the app later, so one that was already
  // imported is skipped instead of offered again.
  const [seenLink, setSeenLink] = useState<string | undefined>(undefined);
  const [alreadyImported, setAlreadyImported] = useState(false);
  if (d && d !== seenLink) {
    setSeenLink(d);
    try {
      const contents = decodeShareLink(d);
      if (getSetting('importedShares').includes(shareFingerprint(contents))) setAlreadyImported(true);
      else open(contents, undefined, true);
      setLinkError(null);
    } catch (e) {
      setLinkError(e instanceof Error ? e.message : String(e));
    }
  }
  useEffect(() => {
    if (!alreadyImported) return;
    showToast('Already imported');
    leave();
  }, [alreadyImported]);

  const choose = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: '*/*',
      copyToCacheDirectory: true,
      multiple: false,
    });
    if (res.canceled || !res.assets[0]) return;
    try {
      const contents = await readShareFile(res.assets[0].uri);
      open(contents, writePreviews(contents));
    } catch (e) {
      Alert.alert('Couldn’t open that file', e instanceof Error ? e.message : String(e));
    }
  };

  const doImport = async () => {
    if (!loaded) return;
    setBusy(true);
    let added = 0;
    let merged = 0;
    const names: string[] = [];
    try {
      for (const [i, p] of loaded.contents.profiles.entries()) {
        const target = targets[i];
        if (target.kind === 'skip') continue;
        if (target.kind === 'new') {
          await saveProfileData(null, p, loaded.contents.photos);
          added++;
          names.push(`Added ${p.name}`);
        } else {
          // Read fresh, in case an earlier profile in this file merged into the same person.
          const local = getProfileData(target.id);
          if (!local) continue;
          await saveProfileData(target.id, resolveMerge(local, p, choices[i] ?? {}), loaded.contents.photos);
          merged++;
          const into = people.find((x) => x.id === target.id);
          names.push(into?.isSelf ? 'Updated your profile' : `Updated ${into?.name ?? p.name}`);
        }
      }
      if (loaded.fromLink) {
        const seen = getSetting('importedShares');
        setSetting('importedShares', [...seen, shareFingerprint(loaded.contents)].slice(-50), { notify: false });
      }
      // "Added Jordan", or "Added 2 people and updated 1" for several.
      const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
      showToast(
        names.length === 1
          ? names[0]
          : [added && `added ${count(added, 'person', 'people')}`, merged && `updated ${merged}`]
              .filter(Boolean)
              .join(' and ')
              .replace(/^./, (c) => c.toUpperCase()),
      );
      leave();
    } catch (e) {
      Alert.alert(
        'Import stopped',
        `${e instanceof Error ? e.message : String(e)}${added + merged ? `\n\n${added + merged} were already imported.` : ''}`,
      );
    } finally {
      setBusy(false);
    }
  };

  if (!loaded) {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        {linkError && <AppText color="destructive">{linkError}</AppText>}
        <AppText>Open a .polypocket-share file someone sent you.</AppText>
        <AppText color="secondary">
          Save it from the message or email first, then choose it here. (For a QR code, scan it with your camera
          instead.) You’ll see who’s in it and decide, for each person, whether to add them or merge into someone you
          have.
        </AppText>
        <Button title="Choose file" icon="download" onPress={choose} />
      </ScrollView>
    );
  }

  const profiles = loaded.contents.profiles;
  const importing = targets.filter((x) => x.kind !== 'skip').length;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={styles.content}>
        <AppText color="secondary">
          {profiles.length === 1 ? 'One profile' : `${profiles.length} profiles`} shared with you. Tap one to merge it
          into someone instead of adding a new person.
        </AppText>
        {profiles.map((p, i) => (
          <IncomingCard
            key={i}
            profile={p}
            preview={loaded.previews.get(i) ?? null}
            target={targets[i]}
            people={people}
            choices={choices[i] ?? {}}
            onPick={() => setPicking(i)}
            onTarget={(target) => setTargets((cur) => cur.map((x, j) => (j === i ? target : x)))}
            onChoice={(key, side) => setChoices((cur) => ({ ...cur, [i]: { ...cur[i], [key]: side } }))}
          />
        ))}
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
        <Button
          title={
            importing === 0 ? 'Nothing to import' : `Import ${importing === 1 ? '1 profile' : `${importing} profiles`}`
          }
          icon="download"
          disabled={importing === 0}
          loading={busy}
          onPress={doImport}
        />
      </View>
      {picking !== null && (
        <TargetPicker
          visible
          incomingName={profiles[picking].name}
          people={people}
          value={targets[picking]}
          onChange={(target) => setTargets((cur) => cur.map((x, j) => (j === picking ? target : x)))}
          onClose={() => setPicking(null)}
        />
      )}
    </View>
  );
}

/** Writes received pictures to the cache so they can be previewed. */
function writePreviews(contents: ShareContents): Map<number, string> {
  const dir = new Directory(Paths.cache, 'share-in');
  if (dir.exists) dir.delete();
  dir.create();
  const out = new Map<number, string>();
  contents.profiles.forEach((p, i) => {
    const bytes = p.picture?.file ? contents.photos.get(p.picture.file) : undefined;
    if (!bytes) return;
    const f = new File(dir, `${i}.jpg`);
    f.create();
    f.write(bytes);
    out.set(i, f.uri);
  });
  return out;
}

function IncomingCard({
  profile: p,
  preview,
  target,
  people,
  choices,
  onPick,
  onTarget,
  onChoice,
}: {
  profile: SharedProfile;
  preview: string | null;
  target: Target;
  people: TablePersonRow[];
  choices: MergeChoices;
  onPick: () => void;
  onTarget: (t: Target) => void;
  onChoice: (key: string, side: 'mine' | 'theirs') => void;
}) {
  const t = useTheme();
  const items = shareItems(withKeys(p));
  const mergeInto = target.kind === 'merge' ? people.find((x) => x.id === target.id) : undefined;
  const local = useDbQuery(() => (mergeInto ? getProfileData(mergeInto.id) : undefined), mergeInto?.id ?? null);
  const plan = local ? planMerge(local, p) : [];
  const counts = summarize(plan);
  const conflicts = plan.filter((e) => e.status === 'conflict');
  const additions = plan.filter((e) => e.status === 'add');
  // Someone here with the same name is probably the same person.
  const sameName =
    target.kind === 'new'
      ? people.find((x) => !x.isSelf && x.name.trim().toLowerCase() === p.name.trim().toLowerCase())
      : undefined;
  const destination =
    target.kind === 'new'
      ? 'Add as a new person'
      : target.kind === 'skip'
        ? 'Don’t import'
        : `Merge into ${mergeInto?.isSelf ? 'your profile' : (mergeInto?.name ?? '…')}`;

  return (
    <Card style={{ gap: space.md, opacity: target.kind === 'skip' ? 0.6 : 1 }}>
      <View style={styles.header}>
        <Avatar
          name={p.name}
          emoji={p.emoji}
          photoUri={preview}
          focus={
            p.picture?.focusX != null && p.picture.focusY != null ? { x: p.picture.focusX, y: p.picture.focusY } : null
          }
          size={44}
        />
        <View style={{ flex: 1 }}>
          <AppText variant="bodyStrong">{p.name}</AppText>
          <AppText variant="small" color="secondary">
            {p.isSelf ? 'Their own profile · ' : ''}
            {items.length === 1 ? '1 item' : `${items.length} items`}
          </AppText>
        </View>
      </View>
      <Pressable
        onPress={onPick}
        accessibilityRole="button"
        accessibilityLabel={`${p.name}: ${destination}. Change`}
        style={({ pressed }) => [styles.destination, { backgroundColor: t.surfaceAlt, opacity: pressed ? 0.7 : 1 }]}>
        <AppText style={{ flex: 1 }}>{destination}</AppText>
        <Icon name="chevron" size={16} color={t.textMuted} />
      </Pressable>
      {sameName && (
        <View style={{ alignItems: 'flex-start' }}>
          <Chip
            small
            label={`Merge into your ${sameName.name}?`}
            onPress={() => onTarget({ kind: 'merge', id: sameName.id })}
            accessibilityLabel={`Merge into ${sameName.name} instead`}
          />
        </View>
      )}
      {local && (
        <View style={{ gap: space.sm }}>
          <AppText variant="small" color="secondary">
            {[
              counts.add && `${counts.add} new`,
              counts.same && `${counts.same} already the same`,
              counts.conflict && `${counts.conflict} to choose`,
            ]
              .filter(Boolean)
              .join(' · ') || 'Nothing new'}
          </AppText>
          {additions.length > 0 && (
            <AppText variant="small" color="secondary">
              Adds: {additions.map((e) => e.label).join(', ')}
            </AppText>
          )}
          {conflicts.map((e) => (
            <ConflictRow
              key={e.key}
              entry={e}
              side={choices[e.key] ?? 'mine'}
              onChoose={(side) => onChoice(e.key, side)}
              // Pictures are chosen by looking at them.
              images={
                e.key === 'picture'
                  ? {
                      mine: mergeInto?.avatarThumb ? photoUri(mergeInto.avatarThumb) : null,
                      theirs: preview,
                    }
                  : undefined
              }
            />
          ))}
        </View>
      )}
    </Card>
  );
}

/** shareItems needs ids for its keys; received items don't have any. */
function withKeys(p: SharedProfile) {
  const keyed = <T,>(list: T[]) => list.map((x, i) => ({ ...x, id: String(i) }));
  return {
    ...p,
    fields: keyed(p.fields),
    diet: keyed(p.diet),
    orders: keyed(p.orders),
    members: keyed(p.members),
  };
}

function ConflictRow({
  entry,
  side,
  onChoose,
  images,
}: {
  entry: MergeEntry;
  side: 'mine' | 'theirs';
  onChoose: (s: 'mine' | 'theirs') => void;
  images?: { mine: string | null; theirs: string | null };
}) {
  const t = useTheme();
  const option = (which: 'mine' | 'theirs', title: string, value: string) => {
    const on = side === which;
    return (
      <Pressable
        onPress={() => onChoose(which)}
        accessibilityRole="radio"
        accessibilityState={{ selected: on }}
        accessibilityLabel={`${entry.label}: ${title}, ${value}`}
        style={({ pressed }) => [
          styles.option,
          {
            borderColor: on ? t.accent : t.border,
            backgroundColor: on ? t.accentSoft : 'transparent',
            opacity: pressed ? 0.7 : 1,
          },
        ]}>
        <View style={[styles.radio, { borderColor: on ? t.accent : t.border }]}>
          {on && <View style={[styles.radioDot, { backgroundColor: t.accent }]} />}
        </View>
        {images?.[which] && (
          <Image source={{ uri: images[which]! }} style={styles.thumb} contentFit="cover" cachePolicy="memory" />
        )}
        <View style={{ flex: 1 }}>
          <AppText variant="small" color="secondary">
            {title}
          </AppText>
          <AppText numberOfLines={3}>{value}</AppText>
        </View>
      </Pressable>
    );
  };
  return (
    <View style={{ gap: space.xs }}>
      <Divider />
      <AppText variant="bodyStrong">⚠️ {entry.label}</AppText>
      {option('mine', 'Keep yours', entry.mine ?? '')}
      {option('theirs', 'Use theirs', entry.theirs)}
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  footer: {
    paddingHorizontal: space.lg,
    paddingTop: space.md,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  destination: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 48,
    borderRadius: 12,
    paddingHorizontal: space.md,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    borderWidth: 1.5,
    borderRadius: 12,
    padding: space.sm,
  },
  radio: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioDot: { width: 10, height: 10, borderRadius: 5 },
  thumb: { width: 48, height: 48, borderRadius: 24 },
});
