/**
 * Profile sharing (docs/SPEC.md §8.2): reads a profile as shareable data and writes a received
 * one, as a new person or merged into someone (including you). Writes go through the same
 * save functions as the editors, so everything stays consistent; labels, notes, photos other
 * than the picture, connections and calendars are never shared or touched.
 */
import { File, Paths } from 'expo-file-system';

import type { ProfileData } from '@/lib/share/profile';

import { newId } from '../util';
import { getDiet, saveDiet } from './diet';
import { getInfo, infoToDraft, listMembers, saveMember, savePersonInfo } from './people';
import { addPhotos, getPhoto, setAvatar } from './photos';

/** A profile's shareable contents, with this phone's ids (used as share-item keys). */
export function getProfileData(profileId: string): ProfileData | undefined {
  const info = getInfo(profileId);
  if (!info) return undefined;
  const p = info.profile;
  const diet = getDiet(profileId);
  const avatar = p.avatarPhotoId ? getPhoto(p.avatarPhotoId) : undefined;
  return {
    name: p.name,
    ...(p.pronouns ? { pronouns: p.pronouns } : {}),
    ...(p.emoji ? { emoji: p.emoji } : {}),
    ...(avatar
      ? { picture: { photoId: avatar.id, width: avatar.width, height: avatar.height, focusX: p.avatarFocusX, focusY: p.avatarFocusY } }
      : {}),
    ...(p.isPlural ? { plural: { membersTerm: p.membersTerm ?? '' } } : {}),
    ...(info.birthday ? { birthday: info.birthday.value } : {}),
    ...(info.homeAddress ? { homeAddress: info.homeAddress.value } : {}),
    ...(p.spiceTolerance != null ? { spiceTolerance: p.spiceTolerance } : {}),
    fields: info.fields.map((f) => ({ id: f.id, type: f.type, label: f.label, value: f.value })),
    diet: diet.items.map((i) => ({ id: i.id, category: i.category, level: i.level, name: i.name, note: i.note })),
    orders: diet.orders.map((o) => ({ id: o.id, label: o.label, orderText: o.orderText })),
    members: listMembers(profileId).map((m) => ({
      id: m.id,
      name: m.name,
      pronouns: m.pronouns ?? '',
      emoji: m.emoji,
      description: m.description ?? '',
    })),
  };
}

/**
 * Saves received data as a new person (`targetId` null) or over an existing profile (the
 * result of resolveMerge, so it already contains everything that was there). A picture that
 * came in the share file (`picture.file`) is added to their photos and made their picture.
 * Returns the profile id.
 */
export async function saveProfileData(
  targetId: string | null,
  data: ProfileData,
  photos: ReadonlyMap<string, Uint8Array>,
): Promise<string> {
  const base = infoToDraft(targetId ? getInfo(targetId) : undefined);
  const id = savePersonInfo(targetId, {
    ...base,
    name: data.name.trim(),
    emoji: data.emoji ?? null,
    pronouns: data.pronouns ?? '',
    isPlural: !!data.plural,
    membersTerm: data.plural?.membersTerm ?? base.membersTerm,
    birthday: { ...base.birthday, value: data.birthday ?? null },
    homeAddress: { ...base.homeAddress, value: data.homeAddress ?? '' },
    fields: data.fields.map((f) => ({ id: f.id ?? newId(), type: f.type, label: f.label, value: f.value })),
  });

  saveDiet(id, {
    spiceTolerance: data.spiceTolerance ?? null,
    items: data.diet.map((d, position) => ({ id: d.id ?? newId(), category: d.category, level: d.level, name: d.name, note: d.note, position })),
    orders: data.orders.map((o) => ({ id: o.id ?? newId(), label: o.label, orderText: o.orderText })),
  });

  const existing = new Map(listMembers(id).map((m) => [m.id, m]));
  for (const m of data.members) {
    const draft = { name: m.name, emoji: m.emoji, pronouns: m.pronouns, description: m.description };
    const before = m.id ? existing.get(m.id) : undefined;
    const unchanged =
      before &&
      before.name === m.name &&
      (before.emoji ?? null) === m.emoji &&
      (before.pronouns ?? '') === m.pronouns &&
      (before.description ?? '') === m.description;
    if (!unchanged) saveMember(id, before ? before.id : null, draft);
  }

  const pic = data.picture;
  const bytes = pic?.file ? photos.get(pic.file) : undefined;
  if (pic && bytes) {
    const tmp = new File(Paths.cache, `share-${newId()}.jpg`);
    tmp.create();
    tmp.write(bytes);
    try {
      const [photoId] = await addPhotos(id, [{ uri: tmp.uri, width: pic.width, height: pic.height }]);
      setAvatar(id, photoId, pic.focusX != null && pic.focusY != null ? { x: pic.focusX, y: pic.focusY } : null);
    } finally {
      if (tmp.exists) tmp.delete();
    }
  }
  return id;
}
