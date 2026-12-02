/** Display and edit rows for typed Info fields (docs/SPEC.md §4.2). */
import * as Clipboard from 'expo-clipboard';
import { Alert, Linking, Platform, Pressable, StyleSheet, View } from 'react-native';

import type { FieldDraft } from '@/db/repo/people';
import {
  copyText,
  type DateValue,
  emptyValue,
  type FieldAction,
  fieldActions,
  type FieldType,
  FIELD_TYPE_META,
  FIELD_TYPES,
  type FieldValue,
  type FieldValueMap,
  formatFieldValue,
  mapUrls,
  defaultReminder,
  type Reminder,
  reminderTitle,
} from '@/lib/fields';
import { radius, space, useTheme } from '@/theme';

import { DateField } from './DateField';
import { ReminderField } from './ReminderField';
import { Icon, type IconKey } from './Icon';
import { showOptions } from './OptionSheet';
import { AppText, Chip, IconButton, TextField } from './ui';

async function openUrl(url: string) {
  try {
    await Linking.openURL(url);
  } catch {
    Alert.alert("Couldn't open that", 'No app on this device can handle it.');
  }
}

async function openMaps(query: string) {
  if (Platform.OS === 'android') return openUrl(mapUrls.androidGeo(query));
  const hasGoogle = await Linking.canOpenURL(mapUrls.google(query)).catch(() => false);
  if (!hasGoogle) return openUrl(mapUrls.apple(query));
  showOptions({
    title: 'Open in',
    options: [
      { label: 'Apple Maps', onPress: () => openUrl(mapUrls.apple(query)) },
      { label: 'Google Maps', onPress: () => openUrl(mapUrls.google(query)) },
    ],
  });
}

const ACTION_META: Record<FieldAction['kind'], { icon: IconKey; label: string }> = {
  call: { icon: 'phone', label: 'Call' },
  text: { icon: 'message', label: 'Text' },
  map: { icon: 'address', label: 'Open in Maps' },
  email: { icon: 'email', label: 'Email' },
  open: { icon: 'url', label: 'Open link' },
};

function runAction(a: FieldAction) {
  if (a.kind === 'map') return openMaps(a.url);
  return openUrl(a.url);
}

export function FieldDisplayRow({
  type,
  label,
  value,
  icon,
  copyable = true,
  remind,
}: {
  type: FieldType;
  label: string;
  value: FieldValue;
  icon?: IconKey;
  copyable?: boolean;
  /** Date fields with a reminder show when it is. */
  remind?: Reminder;
}) {
  const t = useTheme();
  const text = formatFieldValue(type, value);
  const actions = fieldActions(type, value);
  const copy = async () => {
    await Clipboard.setStringAsync(copyText(type, value));
  };
  return (
    <Pressable
      onLongPress={copyable ? copy : undefined}
      accessibilityHint="Long press to copy"
      accessibilityLabel={`${label || FIELD_TYPE_META[type].name}: ${text}${remind != null ? `. Reminder: ${reminderTitle(remind).toLowerCase()}` : ''}`}
      style={styles.displayRow}>
      <View style={[styles.iconBubble, { backgroundColor: t.accentSoft }]}>
        <Icon name={icon ?? FIELD_TYPE_META[type].icon} size={16} color={t.accent} />
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="small" color="secondary">
          {label || FIELD_TYPE_META[type].name}
        </AppText>
        <AppText selectable>{text}</AppText>
        {remind != null && (
          <View style={styles.remind}>
            <Icon name="bell" size={12} color={t.textMuted} />
            <AppText variant="small" color="muted">
              {reminderTitle(remind)}
            </AppText>
          </View>
        )}
      </View>
      {actions.map((a) => (
        <IconButton
          key={a.kind}
          icon={ACTION_META[a.kind].icon}
          label={ACTION_META[a.kind].label}
          onPress={() => runAction(a)}
          style={[styles.action, { backgroundColor: t.accentSoft }]}
          size={18}
        />
      ))}
      {copyable && <IconButton icon="copy" label="Copy" color={t.textMuted} size={16} onPress={copy} />}
    </Pressable>
  );
}

/** Asks which type of field to add. */
export function pickFieldType(onPick: (type: FieldType) => void) {
  showOptions({
    title: 'Add a field',
    options: FIELD_TYPES.map((type) => ({ label: FIELD_TYPE_META[type].name, onPress: () => onPick(type) })),
  });
}

export function newFieldDraft(id: string, type: FieldType): FieldDraft {
  return { id, type, label: '', value: emptyValue(type) };
}

function ValueInput({ draft, onChange }: { draft: FieldDraft; onChange: (v: FieldValue) => void }) {
  const meta = FIELD_TYPE_META[draft.type];
  switch (draft.type) {
    case 'date': {
      const v = draft.value as DateValue;
      return <DateField value={v.month ? v : null} onChange={(d) => onChange(d ?? emptyValue('date'))} />;
    }
    case 'number': {
      const n = (draft.value as FieldValueMap['number']).number;
      return (
        <NumberInput
          value={n}
          onChange={(num) => onChange({ number: num })}
          placeholder={meta.name}
        />
      );
    }
    default: {
      const key = Object.keys(emptyValue(draft.type))[0] as 'text';
      const current = (draft.value as Record<string, string>)[key] ?? '';
      return (
        <TextField
          value={current}
          onChangeText={(s) => onChange({ [key]: s } as FieldValue)}
          placeholder={meta.name}
          keyboardType={meta.keyboard}
          multiline={meta.multiline}
          autoCapitalize={draft.type === 'email' || draft.type === 'url' ? 'none' : 'sentences'}
          autoCorrect={draft.type !== 'email' && draft.type !== 'url'}
          accessibilityLabel={`${draft.label || meta.name} value`}
        />
      );
    }
  }
}

function NumberInput({
  value,
  onChange,
  placeholder,
}: {
  value: number;
  onChange: (n: number) => void;
  placeholder: string;
}) {
  return (
    <TextField
      defaultValue={Number.isFinite(value) ? String(value) : ''}
      onChangeText={(s) => {
        const cleaned = s.replace(',', '.').trim();
        onChange(cleaned === '' ? NaN : Number(cleaned));
      }}
      placeholder={placeholder}
      keyboardType="decimal-pad"
    />
  );
}

export function FieldEditRow({
  draft,
  onChange,
  onRemove,
}: {
  draft: FieldDraft;
  onChange: (d: FieldDraft) => void;
  onRemove: () => void;
}) {
  const t = useTheme();
  const meta = FIELD_TYPE_META[draft.type];
  return (
    <View style={[styles.editCard, { backgroundColor: t.surface, borderColor: t.border }]}>
      <View style={styles.editHeader}>
        <Icon name={meta.icon} size={16} color={t.accent} />
        <AppText variant="small" color="secondary" style={{ flex: 1 }}>
          {meta.name}
        </AppText>
        <IconButton icon="delete" label={`Remove ${draft.label || meta.name} field`} color={t.destructive} size={18} onPress={onRemove} />
      </View>
      <TextField
        value={draft.label}
        onChangeText={(label) => onChange({ ...draft, label })}
        placeholder="Label (e.g. Mobile)"
        accessibilityLabel={`${meta.name} field label`}
        autoCapitalize="sentences"
      />
      {!draft.label && (
        <View style={styles.wrap}>
          {meta.labelSuggestions.map((s) => (
            <Chip key={s} label={s} small onPress={() => onChange({ ...draft, label: s })} />
          ))}
        </View>
      )}
      <ValueInput draft={draft} onChange={(value) => onChange({ ...draft, value })} />
      {draft.type === 'date' && (
        <ReminderField
          // Until chosen, a new date follows its label (anniversaries remind on the day).
          value={draft.remind !== undefined ? draft.remind : defaultReminder(draft.label)}
          onChange={(remind) => onChange({ ...draft, remind })}
          what={draft.label || 'this date'}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  displayRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  iconBubble: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  action: { borderRadius: 18, width: 36, height: 36 },
  editCard: { borderWidth: StyleSheet.hairlineWidth, borderRadius: radius.md, padding: space.md, gap: space.sm },
  editHeader: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: space.xs },
  remind: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
