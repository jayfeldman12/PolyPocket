import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';

import { positionAvatar } from '@/components/AvatarPositioner';
import { Icon } from '@/components/Icon';
import { showOptions } from '@/components/OptionSheet';
import { Button, EmptyState } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { getProfile } from '@/db/repo/people';
import { addPhotos, listPhotos, setAvatar, type PickedImage } from '@/db/repo/photos';
import type { Focus } from '@/lib/avatarFocus';
import { pickFromLibrary, takePhoto } from '@/lib/photos/pick';
import { photoUri } from '@/lib/photos/storage';
import { space, useTheme } from '@/theme';

const COLUMNS = 3;
const GAP = 4;

/** Picks photos, stores them, and returns the new ids (or null if cancelled). */
export async function addPhotosFlow(
  profileId: string,
  source: 'library' | 'camera',
  multiple: boolean,
  setBusy?: (b: boolean) => void,
): Promise<string[] | null> {
  let picked: PickedImage[] | null;
  try {
    picked = source === 'camera' ? await takePhoto() : await pickFromLibrary(multiple);
  } catch (e) {
    Alert.alert("Couldn't open photos", e instanceof Error ? e.message : String(e));
    return null;
  }
  if (!picked?.length) return null;
  setBusy?.(true);
  try {
    return await addPhotos(profileId, picked);
  } catch (e) {
    Alert.alert("Couldn't add photo", e instanceof Error ? e.message : String(e));
    return null;
  } finally {
    setBusy?.(false);
  }
}

/** Current profile picture, for "Adjust position". */
export interface CurrentAvatar {
  photoId: string | null;
  file: string | null;
  focus: Focus | null;
}

/**
 * Action sheet for the profile picture on the person header (outside edit mode). New pictures
 * go through the positioner before anything is stored, so cancelling leaves no stray photo.
 */
export function changeAvatar(profileId: string, current: CurrentAvatar, hasPhotos: boolean, onPickExisting: () => void) {
  const setFrom = async (source: 'library' | 'camera') => {
    let image: PickedImage | undefined;
    try {
      image = (source === 'camera' ? await takePhoto() : await pickFromLibrary(false))?.[0];
    } catch (e) {
      Alert.alert("Couldn't open photos", e instanceof Error ? e.message : String(e));
      return;
    }
    if (!image) return;
    const focus = await positionAvatar(image.uri);
    if (!focus) return;
    try {
      const [photoId] = await addPhotos(profileId, [image]);
      setAvatar(profileId, photoId, focus);
    } catch (e) {
      Alert.alert("Couldn't add photo", e instanceof Error ? e.message : String(e));
    }
  };
  const adjust = async () => {
    if (!current.photoId || !current.file) return;
    const focus = await positionAvatar(photoUri(current.file), current.focus);
    if (focus) setAvatar(profileId, current.photoId, focus);
  };
  const hasAvatar = !!current.photoId;
  showOptions({
    title: 'Profile picture',
    options: [
      { label: 'Choose from library', onPress: () => void setFrom('library') },
      { label: 'Take photo', onPress: () => void setFrom('camera') },
      ...(hasPhotos ? [{ label: 'Pick from their photos', onPress: onPickExisting }] : []),
      ...(hasAvatar ? [{ label: 'Adjust position', onPress: () => void adjust() }] : []),
      ...(hasAvatar ? [{ label: 'Remove profile picture', destructive: true, onPress: () => setAvatar(profileId, null) }] : []),
    ],
  });
}

export function PhotosTab({ profileId }: { profileId: string }) {
  const t = useTheme();
  const { width } = useWindowDimensions();
  const photos = useDbQuery(() => listPhotos(profileId), profileId);
  const avatarId = useDbQuery(() => getProfile(profileId)?.avatarPhotoId ?? null, profileId);
  const [busy, setBusy] = useState(false);
  const size = (width - space.lg * 2 - GAP * (COLUMNS - 1)) / COLUMNS;

  const add = () =>
    showOptions({
      title: 'Add photos',
      options: [
        { label: 'Choose from library', onPress: () => addPhotosFlow(profileId, 'library', true, setBusy) },
        { label: 'Take photo', onPress: () => addPhotosFlow(profileId, 'camera', false, setBusy) },
      ],
    });

  if (photos.length === 0) {
    return (
      <EmptyState
        emoji="📷"
        title="No photos yet"
        body="Photos stay on this device. Location and other metadata are removed when you add them."
        action={<Button title="Add photos" icon="photos" onPress={add} loading={busy} />}
      />
    );
  }

  return (
    <FlatList
      data={photos}
      keyExtractor={(p) => p.id}
      numColumns={COLUMNS}
      contentContainerStyle={styles.content}
      columnWrapperStyle={{ gap: GAP }}
      ItemSeparatorComponent={() => <View style={{ height: GAP }} />}
      ListHeaderComponent={
        <View style={{ marginBottom: space.md }}>
          <Button title="Add photos" kind="secondary" icon="photos" onPress={add} loading={busy} />
        </View>
      }
      renderItem={({ item }) => (
        <Pressable
          accessibilityRole="imagebutton"
          accessibilityLabel={item.id === avatarId ? 'Profile picture. Open photo' : 'Open photo'}
          onPress={() => router.push({ pathname: '/person/[id]/photo/[photoId]', params: { id: profileId, photoId: item.id } })}>
          <Image
            source={{ uri: photoUri(item.thumbFileName) }}
            cachePolicy="memory"
            style={{ width: size, height: size, borderRadius: 6, backgroundColor: t.surfaceAlt }}
          />
          {item.id === avatarId && (
            <View style={[styles.badge, { backgroundColor: t.accent }]}>
              <Icon name="star" size={12} color={t.onAccent} />
            </View>
          )}
        </Pressable>
      )}
      ListFooterComponent={busy ? <ActivityIndicator style={{ marginTop: space.lg }} /> : undefined}
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xxl * 2 },
  badge: {
    position: 'absolute',
    top: 6,
    right: 6,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
