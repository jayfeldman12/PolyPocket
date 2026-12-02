import { and, asc, eq, inArray, max, or } from 'drizzle-orm';

import {
  type BuiltinKey,
  type DateValue,
  defaultReminder,
  type Reminder,
  type FieldType,
  type FieldValue,
  BUILTIN_FIELDS,
  isEmptyValue,
  isValidDate,
  parseFieldValue,
} from '@/lib/fields';
import { type Focus, focusFrom } from '@/lib/avatarFocus';
import { deletePhotoFiles } from '@/lib/photos/storage';

import { getDb } from '../client';
import { notifyDataChanged } from '../live';
import { type Label, type Profile, field, photo, profile } from '../schema';
import { newId, nowIso, removedIds } from '../util';
import { type CalendarDraft, listCalendarLinks, setProfileCalendars } from './calendars';
import { labelsByProfile, setProfileLabels } from './labels';
import { addPhotos, type PickedImage, setAvatar } from './photos';

export interface PersonListItem {
  id: string;
  name: string;
  emoji: string | null;
  pronouns: string | null;
  avatarThumb: string | null;
  avatarFocus: Focus | null;
  labels: Label[];
}

export function listPeople(): PersonListItem[] {
  const db = getDb();
  const rows = db
    .select({ p: profile, thumb: photo.thumbFileName })
    .from(profile)
    .leftJoin(photo, eq(photo.id, profile.avatarPhotoId))
    .where(eq(profile.kind, 'person'))
    .orderBy(asc(profile.sortOrder), asc(profile.createdAt))
    .all();
  const labels = labelsByProfile();
  return rows.map(({ p, thumb }) => ({
    id: p.id,
    name: p.name,
    emoji: p.emoji,
    pronouns: p.pronouns,
    avatarThumb: thumb,
    avatarFocus: focusFrom(p.avatarFocusX, p.avatarFocusY),
    labels: labels.get(p.id) ?? [],
  }));
}

export function getProfile(id: string): Profile | undefined {
  return getDb().select().from(profile).where(eq(profile.id, id)).get();
}

export interface ProfileHeader {
  profile: Profile;
  labels: Label[];
  avatarFile: string | null;
  avatarThumb: string | null;
}

export function getProfileHeader(id: string): ProfileHeader | undefined {
  const db = getDb();
  const row = db
    .select({ p: profile, file: photo.fileName, thumb: photo.thumbFileName })
    .from(profile)
    .leftJoin(photo, eq(photo.id, profile.avatarPhotoId))
    .where(eq(profile.id, id))
    .get();
  if (!row) return undefined;
  return {
    profile: row.p,
    labels: labelsByProfile([id]).get(id) ?? [],
    avatarFile: row.file,
    avatarThumb: row.thumb,
  };
}

// ---------------------------------------------------------------------------
// Info tab

export interface FieldDraft {
  id: string;
  type: FieldType;
  label: string;
  value: FieldValue;
  /**
   * Date fields. Undefined = not chosen: a new field gets defaultReminder(label) when saved, and
   * an existing one keeps what it has (e.g. when a shared profile is merged in).
   */
  remind?: Reminder;
}

/** Profile picture as edited in the Info editor. Applied on Save (see saveAvatarDraft). */
export interface AvatarDraft {
  /** Stored photo currently used as the picture, if any. */
  photoId: string | null;
  /** Its file name, for previews. */
  file: string | null;
  /** A newly picked image, stored (and added to the person's photos) only when saved. */
  pending: PickedImage | null;
  focus: Focus | null;
}

export interface InfoDraft {
  name: string;
  emoji: string | null;
  avatar: AvatarDraft;
  pronouns: string;
  labels: string[];
  /** Text still in the "Add a label" box. Saved as a label too, so typing and tapping Save works. */
  labelInput: string;
  /** Label colors picked while editing (lowercase name → #RRGGBB). Apply everywhere on save. */
  labelColors: Record<string, string>;
  isPlural: boolean;
  membersTerm: string;
  birthday: { id: string; value: DateValue | null; remind?: Reminder };
  homeAddress: { id: string; value: string };
  /** Custom fields, in display order. */
  fields: FieldDraft[];
  /** Phone calendars that are theirs, in display order. */
  calendars: CalendarDraft[];
}

export interface InfoView {
  profile: Profile;
  avatarFile: string | null;
  labels: Label[];
  birthday: { id: string; value: DateValue; remind: Reminder } | null;
  homeAddress: { id: string; value: string } | null;
  fields: FieldDraft[];
  calendars: CalendarDraft[];
}

export function getInfo(profileId: string): InfoView | undefined {
  const p = getProfile(profileId);
  if (!p) return undefined;
  const rows = getDb()
    .select()
    .from(field)
    .where(eq(field.profileId, profileId))
    .orderBy(asc(field.position))
    .all();

  let birthday: InfoView['birthday'] = null;
  let homeAddress: InfoView['homeAddress'] = null;
  const fields: FieldDraft[] = [];
  for (const r of rows) {
    const value = parseFieldValue(r.type, r.value);
    if (!value) continue;
    if (r.builtinKey === 'birthday') birthday = { id: r.id, value: value as DateValue, remind: r.remindDaysBefore };
    else if (r.builtinKey === 'home_address')
      homeAddress = { id: r.id, value: (value as { address: string }).address };
    else fields.push({ id: r.id, type: r.type, label: r.label, value, ...(r.type === 'date' ? { remind: r.remindDaysBefore } : {}) });
  }
  const avatarFile = p.avatarPhotoId
    ? (getDb().select({ f: photo.fileName }).from(photo).where(eq(photo.id, p.avatarPhotoId)).get()?.f ?? null)
    : null;
  return {
    profile: p,
    avatarFile,
    labels: labelsByProfile([profileId]).get(profileId) ?? [],
    birthday,
    homeAddress,
    fields,
    calendars: listCalendarLinks(profileId).map(({ calendarId, title, account }) => ({ calendarId, title, account })),
  };
}

export function infoToDraft(view: InfoView | undefined): InfoDraft {
  const p = view?.profile;
  return {
    name: p?.name ?? '',
    emoji: p?.emoji ?? null,
    avatar: {
      photoId: p?.avatarPhotoId ?? null,
      file: view?.avatarFile ?? null,
      pending: null,
      focus: focusFrom(p?.avatarFocusX, p?.avatarFocusY),
    },
    pronouns: p?.pronouns ?? '',
    labels: view?.labels.map((l) => l.name) ?? [],
    labelInput: '',
    labelColors: {},
    isPlural: p?.isPlural ?? false,
    membersTerm: p?.membersTerm ?? '',
    // A new birthday reminds on the day.
    birthday: view?.birthday ?? { id: newId(), value: null, remind: 0 },
    homeAddress: view?.homeAddress ?? { id: newId(), value: '' },
    fields: view?.fields ?? [],
    calendars: view?.calendars ?? [],
  };
}

/**
 * Field rows to persist for a draft: built-ins first, then custom fields. Empty values are
 * dropped. `existing` is each field's saved reminder, kept when the draft doesn't choose one.
 */
function draftFieldRows(draft: InfoDraft, existing: ReadonlyMap<string, Reminder>) {
  const remind = (id: string, label: string, chosen: Reminder | undefined): Reminder =>
    chosen !== undefined ? chosen : existing.has(id) ? existing.get(id)! : defaultReminder(label);
  const rows: {
    id: string;
    type: FieldType;
    label: string;
    value: string;
    builtinKey: BuiltinKey | null;
    remindDaysBefore: Reminder;
  }[] = [];
  if (draft.birthday.value && isValidDate(draft.birthday.value)) {
    rows.push({
      id: draft.birthday.id,
      type: 'date',
      label: BUILTIN_FIELDS.birthday.label,
      value: JSON.stringify(draft.birthday.value),
      builtinKey: 'birthday',
      // A new birthday reminds on the day unless chosen otherwise.
      remindDaysBefore:
        draft.birthday.remind !== undefined
          ? draft.birthday.remind
          : existing.has(draft.birthday.id)
            ? existing.get(draft.birthday.id)!
            : 0,
    });
  }
  if (draft.homeAddress.value.trim()) {
    rows.push({
      id: draft.homeAddress.id,
      type: 'address',
      label: BUILTIN_FIELDS.home_address.label,
      value: JSON.stringify({ address: draft.homeAddress.value.trim() }),
      builtinKey: 'home_address',
      remindDaysBefore: null,
    });
  }
  for (const f of draft.fields) {
    if (isEmptyValue(f.type, f.value)) continue;
    if (f.type === 'date' && !isValidDate(f.value as DateValue)) continue;
    rows.push({
      id: f.id,
      type: f.type,
      label: f.label.trim(),
      value: JSON.stringify(f.value),
      builtinKey: null,
      remindDaysBefore: f.type === 'date' ? remind(f.id, f.label, f.remind) : null,
    });
  }
  return rows;
}

/** Creates (id = null) or updates a person from the Info editor. Returns the person's id. */
export function savePersonInfo(id: string | null, draft: InfoDraft): string {
  const db = getDb();
  const name = draft.name.trim();
  if (!name) throw new Error('Name is required.');
  const profileId = id ?? newId();
  const now = nowIso();

  db.transaction((tx) => {
    const values = {
      name,
      emoji: draft.emoji || null,
      pronouns: draft.pronouns.trim() || null,
      isPlural: draft.isPlural,
      membersTerm: draft.membersTerm.trim() || null,
      updatedAt: now,
    };
    if (id) {
      tx.update(profile).set(values).where(eq(profile.id, id)).run();
    } else {
      // New people go to the bottom of the list (oldest first).
      const last = tx.select({ v: max(profile.sortOrder) }).from(profile).where(eq(profile.kind, 'person')).get();
      tx.insert(profile)
        .values({ id: profileId, kind: 'person', sortOrder: (last?.v ?? -1) + 1, ...values })
        .run();
    }

    setProfileLabels(tx, profileId, withPendingLabel(draft.labels, draft.labelInput), draft.labelColors);
    setProfileCalendars(tx, profileId, draft.calendars);

    const before = tx
      .select({ id: field.id, remind: field.remindDaysBefore })
      .from(field)
      .where(eq(field.profileId, profileId))
      .all();
    const rows = draftFieldRows(draft, new Map(before.map((b) => [b.id, b.remind])));
    const removed = removedIds(before, rows);
    if (removed.length) tx.delete(field).where(inArray(field.id, removed)).run();
    rows.forEach((r, position) => {
      tx.insert(field)
        .values({ ...r, profileId, position, updatedAt: now })
        .onConflictDoUpdate({
          target: field.id,
          set: {
            type: r.type,
            label: r.label,
            value: r.value,
            builtinKey: r.builtinKey,
            remindDaysBefore: r.remindDaysBefore,
            position,
            updatedAt: now,
          },
        })
        .run();
    });
  });

  notifyDataChanged();
  return profileId;
}

export function reorderPeople(orderedIds: string[]) {
  const db = getDb();
  db.transaction((tx) => {
    orderedIds.forEach((id, i) => {
      tx.update(profile).set({ sortOrder: i }).where(eq(profile.id, id)).run();
    });
  });
  notifyDataChanged();
}

/** Deletes a person or member and everything attached (members, fields, notes, photos…). */
export function deleteProfile(id: string) {
  const db = getDb();
  const owned = db
    .select({ id: profile.id })
    .from(profile)
    .where(or(eq(profile.id, id), eq(profile.parentId, id)))
    .all()
    .map((r) => r.id);
  const files = db
    .select({ f: photo.fileName, t: photo.thumbFileName })
    .from(photo)
    .where(inArray(photo.profileId, owned))
    .all();
  db.delete(profile).where(eq(profile.id, id)).run();
  deletePhotoFiles(...files.flatMap((r) => [r.f, r.t]));
  notifyDataChanged();
}

// ---------------------------------------------------------------------------
// Members (plural systems)

export interface MemberDraft {
  name: string;
  emoji: string | null;
  pronouns: string;
  description: string;
}

export function listMembers(personId: string): Profile[] {
  return getDb()
    .select()
    .from(profile)
    .where(and(eq(profile.parentId, personId), eq(profile.kind, 'member')))
    .orderBy(asc(profile.sortOrder), asc(profile.createdAt))
    .all();
}

export function countMembers(personId: string): number {
  return listMembers(personId).length;
}

export function saveMember(personId: string, memberId: string | null, draft: MemberDraft): string {
  const db = getDb();
  const name = draft.name.trim();
  if (!name) throw new Error('Name is required.');
  const id = memberId ?? newId();
  const values = {
    name,
    emoji: draft.emoji || null,
    pronouns: draft.pronouns.trim() || null,
    description: draft.description.trim() || null,
    updatedAt: nowIso(),
  };
  if (memberId) {
    db.update(profile).set(values).where(eq(profile.id, memberId)).run();
  } else {
    const last = db.select({ v: max(profile.sortOrder) }).from(profile).where(eq(profile.parentId, personId)).get();
    db.insert(profile)
      .values({ id, kind: 'member', parentId: personId, sortOrder: (last?.v ?? -1) + 1, ...values })
      .run();
  }
  notifyDataChanged();
  return id;
}

export function reorderMembers(orderedIds: string[]) {
  reorderPeople(orderedIds); // Same column; ordering is scoped by parent when read.
}

/** Applies an edited profile picture after savePersonInfo. Stores a newly picked image first. */
export async function saveAvatarDraft(profileId: string, before: AvatarDraft, after: AvatarDraft): Promise<void> {
  if (after.pending) {
    const [photoId] = await addPhotos(profileId, [after.pending]);
    setAvatar(profileId, photoId, after.focus);
    return;
  }
  const changed =
    before.photoId !== after.photoId ||
    before.focus?.x !== after.focus?.x ||
    before.focus?.y !== after.focus?.y;
  if (changed) setAvatar(profileId, after.photoId, after.focus);
}

/** Adds a typed-but-not-confirmed label to the list, unless it's blank or already there. */
export function withPendingLabel(labels: string[], input: string): string[] {
  const name = input.trim();
  if (!name || labels.some((l) => l.toLowerCase() === name.toLowerCase())) return labels;
  return [...labels, name];
}
