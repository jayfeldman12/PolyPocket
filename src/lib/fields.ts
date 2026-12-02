/**
 * Typed fields shown on the Info tab (docs/SPEC.md §4.2).
 * Pure helpers: no React, no database, so they're easy to unit test.
 */
import { z } from 'zod';

export const FIELD_TYPES = [
  'text',
  'long_text',
  'number',
  'date',
  'phone',
  'address',
  'email',
  'url',
] as const;
export type FieldType = (typeof FIELD_TYPES)[number];

export type BuiltinKey = 'birthday' | 'home_address';

export const dateValueSchema = z.object({
  month: z.number().int().min(1).max(12),
  day: z.number().int().min(1).max(31),
  year: z.number().int().min(1).max(9999).optional(),
});
export type DateValue = z.infer<typeof dateValueSchema>;

export const fieldValueSchemas = {
  text: z.object({ text: z.string() }),
  long_text: z.object({ text: z.string() }),
  number: z.object({ number: z.number() }),
  date: dateValueSchema,
  phone: z.object({ phone: z.string() }),
  address: z.object({ address: z.string() }),
  email: z.object({ email: z.string() }),
  url: z.object({ url: z.string() }),
} satisfies Record<FieldType, z.ZodType>;

export type FieldValueMap = { [K in FieldType]: z.infer<(typeof fieldValueSchemas)[K]> };
export type FieldValue = FieldValueMap[FieldType];

export interface FieldTypeMeta {
  type: FieldType;
  name: string;
  icon: IconName;
  labelSuggestions: string[];
  keyboard: 'default' | 'phone-pad' | 'email-address' | 'url' | 'decimal-pad';
  multiline: boolean;
}

/** Icon keys understood by src/components/Icon.tsx. */
export type IconName =
  | 'text'
  | 'longText'
  | 'number'
  | 'date'
  | 'phone'
  | 'address'
  | 'email'
  | 'url';

export const FIELD_TYPE_META: Record<FieldType, FieldTypeMeta> = {
  text: {
    type: 'text',
    name: 'Text',
    icon: 'text',
    labelSuggestions: ['Ring size', 'Shoe size', 'Shirt size', 'Nickname', 'Favorite color'],
    keyboard: 'default',
    multiline: false,
  },
  long_text: {
    type: 'long_text',
    name: 'Long text',
    icon: 'longText',
    labelSuggestions: ['About', 'Gift ideas', 'Things to remember'],
    keyboard: 'default',
    multiline: true,
  },
  number: {
    type: 'number',
    name: 'Number',
    icon: 'number',
    labelSuggestions: ['Shoe size', 'Height (cm)'],
    keyboard: 'decimal-pad',
    multiline: false,
  },
  date: {
    type: 'date',
    name: 'Date',
    icon: 'date',
    labelSuggestions: ['Anniversary', 'Gender', 'First met', 'Gotcha day', 'Sobriety date'],
    keyboard: 'default',
    multiline: false,
  },
  phone: {
    type: 'phone',
    name: 'Phone',
    icon: 'phone',
    labelSuggestions: ['Mobile', 'Home', 'Work'],
    keyboard: 'phone-pad',
    multiline: false,
  },
  address: {
    type: 'address',
    name: 'Address',
    icon: 'address',
    labelSuggestions: ['Work', 'Parents', 'Vacation home'],
    keyboard: 'default',
    multiline: true,
  },
  email: {
    type: 'email',
    name: 'Email',
    icon: 'email',
    labelSuggestions: ['Personal', 'Work'],
    keyboard: 'email-address',
    multiline: false,
  },
  url: {
    type: 'url',
    name: 'Link',
    icon: 'url',
    labelSuggestions: ['Website', 'Wishlist', 'Instagram'],
    keyboard: 'url',
    multiline: false,
  },
};

export const BUILTIN_FIELDS: Record<BuiltinKey, { type: FieldType; label: string }> = {
  birthday: { type: 'date', label: 'Birthday' },
  home_address: { type: 'address', label: 'Home' },
};

/**
 * Date reminders: days before each yearly occurrence (0 = on the day), or null for none.
 * Stored per field, so renaming a field doesn't change it.
 */
export type Reminder = number | null;
export const REMINDER_CHOICES: { value: Reminder; title: string }[] = [
  { value: null, title: 'No reminder' },
  { value: 0, title: 'On the day' },
  { value: 1, title: '1 day before' },
  { value: 7, title: '1 week before' },
];
export const reminderTitle = (r: Reminder) => REMINDER_CHOICES.find((c) => c.value === r)?.title ?? `${r} days before`;

/** The reminder a new date field starts with: anniversaries on the day, other dates none. */
export function defaultReminder(label: string): Reminder {
  return /anniversar/i.test(label) ? 0 : null;
}

export function emptyValue(type: FieldType): FieldValue {
  switch (type) {
    case 'text':
    case 'long_text':
      return { text: '' };
    case 'number':
      return { number: NaN };
    case 'date':
      // A "blank" date is represented by month 0 in drafts; never persisted.
      return { month: 0, day: 0 } as unknown as DateValue;
    case 'phone':
      return { phone: '' };
    case 'address':
      return { address: '' };
    case 'email':
      return { email: '' };
    case 'url':
      return { url: '' };
  }
}

/** True when a value has nothing worth saving. Empty fields are dropped on save. */
export function isEmptyValue(type: FieldType, value: unknown): boolean {
  const parsed = fieldValueSchemas[type].safeParse(value);
  if (!parsed.success) return true;
  const v = parsed.data as Record<string, unknown>;
  switch (type) {
    case 'number':
      return !Number.isFinite(v.number);
    case 'date':
      return false;
    default: {
      const s = Object.values(v)[0];
      return typeof s !== 'string' || s.trim() === '';
    }
  }
}

/** Parse a stored JSON value; returns null if it's malformed. */
export function parseFieldValue<T extends FieldType>(type: T, json: string): FieldValueMap[T] | null {
  try {
    const parsed = fieldValueSchemas[type].safeParse(JSON.parse(json));
    return parsed.success ? (parsed.data as FieldValueMap[T]) : null;
  } catch {
    return null;
  }
}

export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

export function daysInMonth(month: number, year?: number): number {
  if (month === 2) {
    if (year === undefined) return 29; // Allow Feb 29 when the year is unknown.
    const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    return leap ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

export function isValidDate(v: DateValue): boolean {
  return (
    dateValueSchema.safeParse(v).success && v.day <= daysInMonth(v.month, v.year)
  );
}

/** Whole years between `v` and `today`; undefined when the year is unknown or in the future. */
export function ageOn(v: DateValue, today: Date): number | undefined {
  if (v.year === undefined) return undefined;
  let age = today.getFullYear() - v.year;
  const m = today.getMonth() + 1;
  if (m < v.month || (m === v.month && today.getDate() < v.day)) age -= 1;
  return age >= 0 ? age : undefined;
}

/** "March 4" or "March 4, 1995". */
export function formatDate(v: DateValue): string {
  const base = `${MONTH_NAMES[v.month - 1]} ${v.day}`;
  return v.year === undefined ? base : `${base}, ${v.year}`;
}

/** Display string for any field value. */
export function formatFieldValue(type: FieldType, value: FieldValue): string {
  switch (type) {
    case 'text':
    case 'long_text':
      return (value as FieldValueMap['text']).text;
    case 'number':
      return String((value as FieldValueMap['number']).number);
    case 'date':
      // No "(age)" suffix: many people don't want their age spelled out.
      return formatDate(value as DateValue);
    case 'phone':
      return (value as FieldValueMap['phone']).phone;
    case 'address':
      return (value as FieldValueMap['address']).address;
    case 'email':
      return (value as FieldValueMap['email']).email;
    case 'url': {
      const url = (value as FieldValueMap['url']).url;
      return prettyHost(url);
    }
  }
}

export function prettyHost(url: string): string {
  const withScheme = /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`;
  const match = /^[a-z][a-z0-9+.-]*:\/\/([^/?#]+)(.*)$/i.exec(withScheme);
  if (!match) return url;
  const host = match[1].replace(/^www\./i, '');
  const rest = match[2] && match[2] !== '/' ? match[2] : '';
  return host + rest;
}

/** The plain text a "Copy" action should put on the clipboard. */
export function copyText(type: FieldType, value: FieldValue): string {
  if (type === 'url') return normalizeUrl((value as FieldValueMap['url']).url);
  if (type === 'date') return formatDate(value as DateValue);
  return formatFieldValue(type, value);
}

export function normalizeUrl(url: string): string {
  const trimmed = url.trim();
  return /^[a-z][a-z0-9+.-]*:/i.test(trimmed) ? trimmed : `https://${trimmed}`;
}

export type FieldActionKind = 'call' | 'text' | 'map' | 'email' | 'open';

export interface FieldAction {
  kind: FieldActionKind;
  /** URL to hand to Linking.openURL. For `map`, the caller picks the maps app. */
  url: string;
}

/** Quick actions for a field, e.g. Call/Text for phone numbers. Copy is always available separately. */
export function fieldActions(type: FieldType, value: FieldValue): FieldAction[] {
  switch (type) {
    case 'phone': {
      const digits = (value as FieldValueMap['phone']).phone.replace(/[^\d+*#,;]/g, '');
      if (!digits) return [];
      return [
        { kind: 'call', url: `tel:${digits}` },
        { kind: 'text', url: `sms:${digits}` },
      ];
    }
    case 'address': {
      const q = encodeURIComponent((value as FieldValueMap['address']).address.trim());
      return q ? [{ kind: 'map', url: q }] : [];
    }
    case 'email': {
      const email = (value as FieldValueMap['email']).email.trim();
      return email ? [{ kind: 'email', url: `mailto:${email}` }] : [];
    }
    case 'url': {
      const url = (value as FieldValueMap['url']).url.trim();
      return url ? [{ kind: 'open', url: normalizeUrl(url) }] : [];
    }
    default:
      return [];
  }
}

/** Map URLs for an encoded address query. */
export const mapUrls = {
  apple: (q: string) => `maps://?q=${q}`,
  google: (q: string) => `comgooglemaps://?q=${q}`,
  androidGeo: (q: string) => `geo:0,0?q=${q}`,
};
