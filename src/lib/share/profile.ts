/**
 * Profile sharing (docs/SPEC.md §8.2): what a shared profile contains, choosing which parts
 * to send, and merging a received profile into an existing one. Pure, so it's unit tested;
 * reading and writing the database is src/db/repo/share.ts.
 *
 * Merging never removes anything: items the sender didn't include (or doesn't have) stay.
 * Items are matched by meaning (a field's type and label, a food's name, an order's label, a
 * member's name), not by id, so it works however the two copies were made. When both sides
 * have a different value, it's a conflict and the person receiving picks one.
 */
import { z } from 'zod';

import { DIET_CATEGORIES, DIET_LEVEL_META, DIET_LEVELS, SPICE_LEVELS } from '../diet';
import { type DateValue, dateValueSchema, FIELD_TYPE_META, FIELD_TYPES, type FieldType, type FieldValue, fieldValueSchemas, formatDate, formatFieldValue } from '../fields';

// ---------------------------------------------------------------------------
// Shape

const pictureSchema = z.object({
  /** In a share file: the image's name under photos/. */
  file: z.string().optional(),
  /** On this phone: the stored photo. */
  photoId: z.string().optional(),
  width: z.number().positive(),
  height: z.number().positive(),
  focusX: z.number().min(0).max(1).nullable(),
  focusY: z.number().min(0).max(1).nullable(),
});
export type Picture = z.infer<typeof pictureSchema>;

const fieldSchema = z
  .object({ id: z.string().optional(), type: z.enum(FIELD_TYPES), label: z.string(), value: z.unknown() })
  .refine((f) => fieldValueSchemas[f.type].safeParse(f.value).success, 'Invalid field value');
export type SharedField = { id?: string; type: FieldType; label: string; value: FieldValue };

const dietSchema = z.object({
  id: z.string().optional(),
  category: z.enum(DIET_CATEGORIES),
  level: z.enum(DIET_LEVELS),
  name: z.string().min(1),
  note: z.string(),
});
export type SharedDietItem = z.infer<typeof dietSchema>;

const orderSchema = z.object({ id: z.string().optional(), label: z.string(), orderText: z.string() });
export type SharedOrder = z.infer<typeof orderSchema>;

const memberSchema = z.object({
  id: z.string().optional(),
  name: z.string().min(1),
  pronouns: z.string(),
  emoji: z.string().nullable(),
  description: z.string(),
});
export type SharedMember = z.infer<typeof memberSchema>;

/** A profile's shareable contents. Optional parts are absent when empty or not shared. */
export const profileDataSchema = z.object({
  name: z.string().trim().min(1),
  pronouns: z.string().optional(),
  emoji: z.string().optional(),
  picture: pictureSchema.optional(),
  /** Present when they're a plural system. */
  plural: z.object({ membersTerm: z.string() }).optional(),
  birthday: dateValueSchema.optional(),
  homeAddress: z.string().optional(),
  spiceTolerance: z.number().int().min(0).max(5).optional(),
  fields: z.array(fieldSchema),
  diet: z.array(dietSchema),
  orders: z.array(orderSchema),
  members: z.array(memberSchema),
});
export type ProfileData = Omit<z.infer<typeof profileDataSchema>, 'fields'> & { fields: SharedField[] };

export const sharedProfileSchema = profileDataSchema.extend({
  /** The sender's id for this profile (informational). */
  id: z.string(),
  /** The sender's own profile. */
  isSelf: z.boolean(),
});
export type SharedProfile = ProfileData & { id: string; isSelf: boolean };

// ---------------------------------------------------------------------------
// Choosing what to send

export interface ShareItem {
  /** Stable within one profile: "pronouns", "field:<id>", "diet:<id>"… */
  key: string;
  section: 'About' | 'Info' | 'Food' | 'Members';
  label: string;
  detail: string;
}

const levelText = (d: SharedDietItem) => `${DIET_LEVEL_META[d.level].emoji} ${DIET_LEVEL_META[d.level].title}${d.category === 'cuisine' ? ' (cuisine)' : ''}`;

/** Everything in a profile that can be shared, each separately (the name always goes). */
export function shareItems(p: ProfileData): ShareItem[] {
  const out: ShareItem[] = [];
  if (p.picture) out.push({ key: 'picture', section: 'About', label: 'Profile picture', detail: '' });
  if (p.pronouns) out.push({ key: 'pronouns', section: 'About', label: 'Pronouns', detail: p.pronouns });
  if (p.emoji) out.push({ key: 'emoji', section: 'About', label: 'Emoji', detail: p.emoji });
  if (p.birthday) out.push({ key: 'birthday', section: 'Info', label: 'Birthday', detail: formatDate(p.birthday) });
  if (p.homeAddress) out.push({ key: 'homeAddress', section: 'Info', label: 'Home address', detail: p.homeAddress });
  for (const f of p.fields) {
    out.push({ key: `field:${f.id}`, section: 'Info', label: f.label || FIELD_TYPE_META[f.type].name, detail: formatFieldValue(f.type, f.value) });
  }
  if (p.spiceTolerance !== undefined) {
    out.push({ key: 'spice', section: 'Food', label: 'Spice tolerance', detail: SPICE_LEVELS[p.spiceTolerance].caption });
  }
  for (const d of p.diet) out.push({ key: `diet:${d.id}`, section: 'Food', label: d.name, detail: levelText(d) });
  for (const o of p.orders) out.push({ key: `order:${o.id}`, section: 'Food', label: o.label, detail: o.orderText });
  if (p.plural) {
    out.push({ key: 'plural', section: 'Members', label: 'Plural system', detail: `Called “${p.plural.membersTerm || 'Members'}”` });
  }
  for (const m of p.members) out.push({ key: `member:${m.id}`, section: 'Members', label: m.name, detail: m.pronouns });
  return out;
}

/** The profile with only the chosen items, and without this phone's ids. */
export function selectItems(p: ProfileData, keys: ReadonlySet<string>): ProfileData {
  const has = (k: string) => keys.has(k);
  const strip = <T extends { id?: string }>({ id: _id, ...rest }: T) => rest;
  return {
    name: p.name,
    ...(p.pronouns && has('pronouns') ? { pronouns: p.pronouns } : {}),
    ...(p.emoji && has('emoji') ? { emoji: p.emoji } : {}),
    ...(p.picture && has('picture') ? { picture: p.picture } : {}),
    ...(p.plural && has('plural') ? { plural: p.plural } : {}),
    ...(p.birthday && has('birthday') ? { birthday: p.birthday } : {}),
    ...(p.homeAddress && has('homeAddress') ? { homeAddress: p.homeAddress } : {}),
    ...(p.spiceTolerance !== undefined && has('spice') ? { spiceTolerance: p.spiceTolerance } : {}),
    fields: p.fields.filter((f) => has(`field:${f.id}`)).map(strip),
    diet: p.diet.filter((d) => has(`diet:${d.id}`)).map(strip),
    orders: p.orders.filter((o) => has(`order:${o.id}`)).map(strip),
    members: p.members.filter((m) => has(`member:${m.id}`)).map(strip),
  };
}

// ---------------------------------------------------------------------------
// Merging

export type MergeStatus = 'add' | 'same' | 'conflict';

export interface MergeEntry {
  key: string;
  section: ShareItem['section'];
  label: string;
  status: MergeStatus;
  /** What's here now (conflicts only). */
  mine?: string;
  /** What they sent. */
  theirs: string;
}

/** For each conflict, which side to keep. Conflicts not listed keep yours. */
export type MergeChoices = Readonly<Record<string, 'mine' | 'theirs'>>;

const norm = (s: string) => s.trim().toLowerCase();
const fieldKey = (f: SharedField) => `field:${f.type}:${norm(f.label)}`;
const dietKey = (d: SharedDietItem) => `diet:${d.category}:${norm(d.name)}`;
const orderKey = (o: SharedOrder) => `order:${norm(o.label)}`;
const memberKey = (m: SharedMember) => `member:${norm(m.name)}`;
const sameDate = (a: DateValue, b: DateValue) => a.month === b.month && a.day === b.day && a.year === b.year;
const dietText = (d: SharedDietItem) => `${levelText(d)}${d.note ? ` · ${d.note}` : ''}`;
const memberText = (m: SharedMember) => [m.emoji, m.name, m.pronouns && `(${m.pronouns})`, m.description].filter(Boolean).join(' ');
const sameMember = (a: SharedMember, b: SharedMember) =>
  a.pronouns.trim() === b.pronouns.trim() && (a.emoji ?? '') === (b.emoji ?? '') && a.description.trim() === b.description.trim();

/** Incoming items with duplicate keys keep the first. */
function firstByKey<T>(items: readonly T[], key: (t: T) => string): Map<string, T> {
  const m = new Map<string, T>();
  for (const i of items) if (!m.has(key(i))) m.set(key(i), i);
  return m;
}

function scalar<T>(
  out: MergeEntry[],
  key: string,
  section: MergeEntry['section'],
  label: string,
  mine: T | undefined,
  theirs: T | undefined,
  same: (a: T, b: T) => boolean,
  show: (v: T) => string,
) {
  if (theirs === undefined) return;
  if (mine === undefined) out.push({ key, section, label, status: 'add', theirs: show(theirs) });
  else if (same(mine, theirs)) out.push({ key, section, label, status: 'same', theirs: show(theirs) });
  else out.push({ key, section, label, status: 'conflict', mine: show(mine), theirs: show(theirs) });
}

/** What merging `incoming` into `local` would add, leave as is, or need a choice for. */
export function planMerge(local: ProfileData, incoming: ProfileData): MergeEntry[] {
  const out: MergeEntry[] = [];
  const text = (a: string, b: string) => a.trim() === b.trim();
  scalar(out, 'name', 'About', 'Name', local.name, incoming.name, (a, b) => norm(a) === norm(b), (v) => v);
  // Pictures can't be compared (each phone re-encodes them), so a second one is always a choice.
  scalar(out, 'picture', 'About', 'Profile picture', local.picture, incoming.picture, () => false, (v) => (v.photoId ? 'Your current picture' : 'The picture they sent'));
  scalar(out, 'pronouns', 'About', 'Pronouns', local.pronouns, incoming.pronouns, text, (v) => v);
  scalar(out, 'emoji', 'About', 'Emoji', local.emoji, incoming.emoji, text, (v) => v);
  scalar(out, 'birthday', 'Info', 'Birthday', local.birthday, incoming.birthday, sameDate, formatDate);
  scalar(out, 'homeAddress', 'Info', 'Home address', local.homeAddress, incoming.homeAddress, text, (v) => v);

  const localFields = firstByKey(local.fields, fieldKey);
  for (const [key, f] of firstByKey(incoming.fields, fieldKey)) {
    const label = f.label || FIELD_TYPE_META[f.type].name;
    const mine = localFields.get(key);
    const show = (x: SharedField) => formatFieldValue(x.type, x.value);
    scalar(out, key, 'Info', label, mine, f, (a, b) => JSON.stringify(a.value) === JSON.stringify(b.value), show);
  }

  scalar(out, 'spice', 'Food', 'Spice tolerance', local.spiceTolerance, incoming.spiceTolerance, (a, b) => a === b, (v) => SPICE_LEVELS[v].caption);
  const localDiet = firstByKey(local.diet, dietKey);
  for (const [key, d] of firstByKey(incoming.diet, dietKey)) {
    scalar(out, key, 'Food', d.name, localDiet.get(key), d, (a, b) => a.level === b.level && text(a.note, b.note), dietText);
  }
  const localOrders = firstByKey(local.orders, orderKey);
  for (const [key, o] of firstByKey(incoming.orders, orderKey)) {
    scalar(out, key, 'Food', o.label || 'Order', localOrders.get(key), o, (a, b) => text(a.orderText, b.orderText), (v) => v.orderText);
  }

  scalar(out, 'plural', 'Members', 'Plural system', local.plural, incoming.plural, (a, b) => text(a.membersTerm, b.membersTerm), (v) => `Called “${v.membersTerm || 'Members'}”`);
  const localMembers = firstByKey(local.members, memberKey);
  for (const [key, m] of firstByKey(incoming.members, memberKey)) {
    scalar(out, key, 'Members', m.name, localMembers.get(key), m, sameMember, memberText);
  }
  return out;
}

/**
 * The merged profile: what's here, plus additions, with conflicts resolved by `choices`.
 * Existing items keep their ids (so they update in place); added ones have none.
 */
export function resolveMerge(local: ProfileData, incoming: ProfileData, choices: MergeChoices): ProfileData {
  const plan = new Map(planMerge(local, incoming).map((e) => [e.key, e]));
  const take = (key: string) => {
    const e = plan.get(key);
    return e?.status === 'add' || (e?.status === 'conflict' && choices[key] === 'theirs');
  };
  const out: ProfileData = { ...local, fields: [...local.fields], diet: [...local.diet], orders: [...local.orders], members: [...local.members] };
  if (take('name')) out.name = incoming.name;
  if (take('picture')) out.picture = incoming.picture;
  if (take('pronouns')) out.pronouns = incoming.pronouns;
  if (take('emoji')) out.emoji = incoming.emoji;
  if (take('birthday')) out.birthday = incoming.birthday;
  if (take('homeAddress')) out.homeAddress = incoming.homeAddress;
  if (take('spice')) out.spiceTolerance = incoming.spiceTolerance;
  if (take('plural')) out.plural = incoming.plural;

  const mergeList = <T extends { id?: string }>(mine: T[], theirs: readonly T[], key: (t: T) => string): T[] => {
    const result = [...mine];
    for (const [k, item] of firstByKey(theirs, key)) {
      if (!take(k)) continue;
      const i = result.findIndex((x) => key(x) === k);
      if (i >= 0) result[i] = { ...item, id: result[i].id };
      else result.push({ ...item, id: undefined });
    }
    return result;
  };
  out.fields = mergeList(local.fields, incoming.fields, fieldKey);
  out.diet = mergeList(local.diet, incoming.diet, dietKey);
  out.orders = mergeList(local.orders, incoming.orders, orderKey);
  out.members = mergeList(local.members, incoming.members, memberKey);
  return out;
}

/** Counts for a summary line ("3 new, 1 to choose"). */
export function summarize(plan: readonly MergeEntry[]): Record<MergeStatus, number> {
  const c = { add: 0, same: 0, conflict: 0 };
  for (const e of plan) c[e.status]++;
  return c;
}
