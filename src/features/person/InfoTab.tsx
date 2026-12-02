import { useRef, useState } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';

import { AvatarField } from '@/components/AvatarField';
import { DateField } from '@/components/DateField';
import { EmojiField } from '@/components/EmojiField';
import { FormScroll } from '@/components/FormScroll';
import { FieldDisplayRow, FieldEditRow, newFieldDraft, pickFieldType } from '@/components/fields';
import { LabelEditor } from '@/components/LabelEditor';
import { ReminderField } from '@/components/ReminderField';
import { ReorderRows } from '@/components/ReorderRows';
import { Icon } from '@/components/Icon';
import { AppText, Button, Card, Divider, IconButton, Section, TextField, ToggleRow } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { listLabels } from '@/db/repo/labels';
import {
  countMembers,
  deleteProfile,
  getInfo,
  type InfoDraft,
  infoToDraft,
  saveAvatarDraft,
  savePersonInfo,
} from '@/db/repo/people';
import { newId } from '@/db/util';
import { type EditorRef, useEditorHandle } from '@/features/editing';
import { CalendarPicker } from '@/features/calendar/CalendarPicker';
import { ConnectionsSection } from '@/features/person/ConnectionsSection';
import { askForRemindersIfNeeded } from '@/features/reminders/scheduler';
import { defaultReminder } from '@/lib/fields';
import type { CalendarDraft } from '@/db/repo/calendars';
import { space, useTheme } from '@/theme';

export function InfoDisplay({ personId, onEdit }: { personId: string; onEdit: () => void }) {
  const info = useDbQuery(() => getInfo(personId), personId);
  const memberCount = useDbQuery(() => countMembers(personId), personId);
  if (!info) return null;
  const p = info.profile;
  const hasAnything =
    p.pronouns || info.birthday || info.homeAddress || info.fields.length > 0 || p.isPlural || info.calendars.length > 0;

  const hasCore = p.pronouns || info.birthday || info.homeAddress || p.isPlural || info.calendars.length > 0;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {!hasAnything && (
        <View style={{ alignItems: 'center', gap: space.md, paddingVertical: space.md }}>
          <AppText color="secondary" style={{ textAlign: 'center' }}>
            📝 No details yet. Add pronouns, a birthday, an address, a calendar, or your own fields.
          </AppText>
          <Button title="Add details" icon="edit" kind="secondary" onPress={onEdit} />
        </View>
      )}
      {hasCore && (
      <Card style={{ gap: 0, paddingVertical: space.sm }}>
        {p.pronouns && <FieldDisplayRow type="text" label="Pronouns" value={{ text: p.pronouns }} icon="person" />}
        {info.birthday && (
          <FieldDisplayRow type="date" label="Birthday" value={info.birthday.value} icon="cake" remind={info.birthday.remind} />
        )}
        {info.homeAddress && (
          <FieldDisplayRow type="address" label="Home" value={{ address: info.homeAddress.value }} icon="home" />
        )}
        {info.calendars.length > 0 && (
          <FieldDisplayRow
            type="text"
            label={info.calendars.length === 1 ? 'Calendar' : 'Calendars'}
            icon="calendar"
            copyable={false}
            value={{ text: info.calendars.map((c) => c.title).join(', ') }}
          />
        )}
        {p.isPlural && (
          <FieldDisplayRow
            type="text"
            label="Plural system"
            icon="people"
            copyable={false}
            value={{
              text: `${memberCount} ${(p.membersTerm || 'Members').toLowerCase()}`,
            }}
          />
        )}
      </Card>
      )}
      {info.fields.length > 0 && (
        <Card style={{ gap: 0, paddingVertical: space.sm }}>
          {info.fields.map((f, i) => (
            <View key={f.id}>
              {i > 0 && <Divider />}
              <FieldDisplayRow type={f.type} label={f.label} value={f.value} remind={f.remind} />
            </View>
          ))}
        </Card>
      )}
      <ConnectionsSection profileId={personId} />
    </ScrollView>
  );
}

/**
 * Info editor, used both for editing a person and for creating one (`personId = null`).
 */
export function InfoEditor({
  personId,
  editorRef,
  onSaved,
  onDeleted,
}: {
  personId: string | null;
  editorRef: EditorRef;
  onSaved: (id: string) => void;
  onDeleted?: () => void;
}) {
  const [initial] = useState<InfoDraft>(() => infoToDraft(personId ? getInfo(personId) : undefined));
  const [draft, setDraft] = useState<InfoDraft>(initial);
  const saving = useRef(false);
  const allLabels = useDbQuery(() => listLabels());
  const memberCount = useDbQuery(() => (personId ? countMembers(personId) : 0), personId);
  const set = <K extends keyof InfoDraft>(k: K, v: InfoDraft[K]) => setDraft((d) => ({ ...d, [k]: v }));

  useEditorHandle(editorRef, {
    isDirty: () => JSON.stringify(draft) !== JSON.stringify(initial),
    save: async () => {
      if (!draft.name.trim()) {
        Alert.alert('Name needed', 'Add a name before saving.');
        return false;
      }
      if (saving.current) return false;
      saving.current = true;
      let id: string;
      try {
        id = savePersonInfo(personId, draft);
      } catch (e) {
        saving.current = false;
        Alert.alert("Couldn't save", e instanceof Error ? e.message : String(e));
        return false;
      }
      try {
        await saveAvatarDraft(id, initial.avatar, draft.avatar);
      } catch (e) {
        Alert.alert('Saved, but the picture couldn’t be added', e instanceof Error ? e.message : String(e));
      } finally {
        saving.current = false;
      }
      // The first date with a reminder is the moment to ask for notifications.
      const reminds =
        (draft.birthday.value && draft.birthday.remind !== null) ||
        draft.fields.some((f) => f.type === 'date' && (f.remind !== undefined ? f.remind : defaultReminder(f.label)) !== null);
      if (reminds) void askForRemindersIfNeeded();
      onSaved(id);
      return true;
    },
  });

  const confirmDelete = () => {
    if (!personId) return;
    Alert.alert(`Delete ${initial.name || 'this person'}?`, 'This removes all of their details, notes and photos. This cannot be undone.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          deleteProfile(personId);
          onDeleted?.();
        },
      },
    ]);
  };

  const term = draft.membersTerm.trim() || 'members';

  return (
    <FormScroll reorderable contentContainerStyle={styles.content}>
      <Card>
        <TextField
          label="Name"
          value={draft.name}
          onChangeText={(v) => set('name', v)}
          autoFocus={!personId}
          autoCapitalize="words"
          returnKeyType="done"
        />
        <AvatarField name={draft.name} emoji={draft.emoji} value={draft.avatar} onChange={(v) => set('avatar', v)} />
        <TextField
          label="Pronouns"
          value={draft.pronouns}
          onChangeText={(v) => set('pronouns', v)}
          placeholder="e.g. she/they"
          autoCapitalize="none"
        />
      </Card>

      <Card>
        <LabelEditor
          value={draft.labels}
          onChange={(v) => set('labels', v)}
          text={draft.labelInput}
          onTextChange={(v) => set('labelInput', v)}
          allLabels={allLabels}
          colors={draft.labelColors}
          onColorsChange={(v) => set('labelColors', v)}
        />
      </Card>

      <Card>
        <EmojiField
          value={draft.emoji}
          onChange={(v) => set('emoji', v)}
          hint="Pick one from your keyboard’s emoji panel. Shown next to their name, and in place of a picture if there isn’t one."
        />
      </Card>

      <Card>
        <DateField
          label="Birthday"
          value={draft.birthday.value}
          onChange={(value) => set('birthday', { ...draft.birthday, value })}
        />
        {draft.birthday.value && (
          <ReminderField
            value={draft.birthday.remind === undefined ? 0 : draft.birthday.remind}
            onChange={(remind) => set('birthday', { ...draft.birthday, remind })}
            what="their birthday"
          />
        )}
        <TextField
          label="Home address"
          value={draft.homeAddress.value}
          onChangeText={(value) => set('homeAddress', { ...draft.homeAddress, value })}
          placeholder="Street, city"
          multiline
        />
      </Card>

      <Card>
        <CalendarsField
          profileId={personId}
          personName={draft.name}
          value={draft.calendars}
          onChange={(v) => set('calendars', v)}
        />
      </Card>

      <Section title="More fields">
        {draft.fields.length > 0 && (
          <ReorderRows
            items={draft.fields}
            keyOf={(f) => f.id}
            onChange={(fields) => set('fields', fields)}
            renderRow={(f) => (
              <FieldEditRow
                draft={f}
                onChange={(nf) => set('fields', draft.fields.map((x) => (x.id === f.id ? nf : x)))}
                onRemove={() => set('fields', draft.fields.filter((x) => x.id !== f.id))}
              />
            )}
          />
        )}
        <Button
          title="Add field"
          kind="secondary"
          icon="add"
          onPress={() => pickFieldType((type) => set('fields', [...draft.fields, newFieldDraft(newId(), type)]))}
        />
      </Section>

      <Card>
        <ToggleRow
          label="This is a plural system"
          description="Adds a tab for system members."
          value={draft.isPlural}
          onValueChange={(v) => set('isPlural', v)}
        />
        {draft.isPlural && (
          <TextField
            label="What should the members tab be called?"
            value={draft.membersTerm}
            onChangeText={(v) => set('membersTerm', v)}
            placeholder="Members"
            autoCapitalize="words"
          />
        )}
        {!draft.isPlural && initial.isPlural && memberCount > 0 && (
          <AppText variant="small" color="secondary">
            {memberCount} {term} will be hidden, not deleted. Turn this back on to see them again.
          </AppText>
        )}
      </Card>

      {personId && onDeleted && <Button title="Delete person" kind="destructive" icon="delete" onPress={confirmDelete} />}
    </FormScroll>
  );
}

/** The person's phone calendars: shown on their Calendar tab and in the Table tab's calendar view. */
function CalendarsField({
  profileId,
  personName,
  value,
  onChange,
}: {
  profileId: string | null;
  personName: string;
  value: CalendarDraft[];
  onChange: (v: CalendarDraft[]) => void;
}) {
  const t = useTheme();
  const [picking, setPicking] = useState(false);
  return (
    <View style={{ gap: space.sm }}>
      <AppText variant="small" color="secondary">
        Calendars
      </AppText>
      {value.map((c) => (
        <View key={c.calendarId} style={styles.calendarRow}>
          <Icon name="calendar" size={18} color={t.accent} />
          <View style={{ flex: 1 }}>
            <AppText>{c.title}</AppText>
            {c.account ? (
              <AppText variant="small" color="secondary">
                {c.account}
              </AppText>
            ) : null}
          </View>
          <IconButton
            icon="close"
            label={`Disconnect ${c.title}`}
            onPress={() => onChange(value.filter((x) => x.calendarId !== c.calendarId))}
          />
        </View>
      ))}
      <Button
        title={value.length ? 'Change calendars' : 'Connect a calendar'}
        kind="secondary"
        icon="calendar"
        onPress={() => setPicking(true)}
      />
      {value.length === 0 && (
        <AppText variant="small" color="secondary">
          Adds a Calendar tab here, and shows their events in the Table tab. PolyPocket never changes their events.
        </AppText>
      )}
      <CalendarPicker
        visible={picking}
        profileId={profileId}
        personName={personName}
        value={value}
        onChange={onChange}
        onClose={() => setPicking(false)}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
  calendarRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 44 },
});
