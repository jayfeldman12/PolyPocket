/** Full-screen photo viewer: swipe between photos, set as profile picture, delete. */
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useRef, useState } from 'react';
import { Alert, FlatList, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { positionAvatar } from '@/components/AvatarPositioner';
import { Button, IconButton } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { getProfile } from '@/db/repo/people';
import { deletePhoto, listPhotos, setAvatar } from '@/db/repo/photos';
import type { Photo } from '@/db/schema';
import { photoUri } from '@/lib/photos/storage';
import { space } from '@/theme';

function ZoomablePhoto({ photo, width, height }: { photo: Photo; width: number; height: number }) {
  const image = (
    <Image
      source={{ uri: photoUri(photo.fileName) }}
      placeholder={{ uri: photoUri(photo.thumbFileName) }}
      cachePolicy="memory"
      contentFit="contain"
      style={{ width, height }}
      accessibilityIgnoresInvertColors
    />
  );
  // iOS ScrollView supports pinch-to-zoom natively. Android zoom is a follow-up.
  if (Platform.OS !== 'ios') return image;
  return (
    <ScrollView
      style={{ width, height }}
      maximumZoomScale={4}
      minimumZoomScale={1}
      centerContent
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}>
      {image}
    </ScrollView>
  );
}

export default function PhotoViewer() {
  const { id: profileId, photoId } = useLocalSearchParams<{ id: string; photoId: string }>();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const photos = useDbQuery(() => listPhotos(profileId), profileId);
  const avatarId = useDbQuery(() => getProfile(profileId)?.avatarPhotoId ?? null, profileId);
  const initialIndex = useMemo(() => Math.max(0, photos.findIndex((p) => p.id === photoId)), [photos, photoId]);
  const [index, setIndex] = useState(initialIndex);
  const list = useRef<FlatList<Photo>>(null);
  const current = photos[Math.min(index, photos.length - 1)];

  if (!current) return null;
  const isAvatar = current.id === avatarId;

  const remove = () =>
    Alert.alert('Delete this photo?', isAvatar ? 'It is also their profile picture.' : undefined, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () => {
          if (photos.length === 1) router.back();
          deletePhoto(current.id);
          setIndex((i) => Math.max(0, Math.min(i, photos.length - 2)));
        },
      },
    ]);

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
      <FlatList
        ref={list}
        data={photos}
        horizontal
        pagingEnabled
        initialScrollIndex={initialIndex}
        getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
        keyExtractor={(p) => p.id}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={(e) => setIndex(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => <ZoomablePhoto photo={item} width={width} height={height} />}
      />
      <View style={[styles.top, { paddingTop: insets.top + space.sm }]}>
        <IconButton icon="close" label="Close" color="#fff" size={26} onPress={() => router.back()} />
      </View>
      <View style={[styles.bottom, { paddingBottom: insets.bottom + space.md }]}>
        <Button
          title={isAvatar ? 'Profile picture' : 'Set as profile picture'}
          icon={isAvatar ? 'check' : 'star'}
          kind="secondary"
          disabled={isAvatar}
          onPress={async () => {
            const focus = await positionAvatar(photoUri(current.fileName));
            if (focus) setAvatar(profileId, current.id, focus);
          }}
          style={{ flex: 1 }}
        />
        <IconButton icon="delete" label="Delete photo" color="#fff" size={24} onPress={remove} style={styles.deleteButton} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0, paddingHorizontal: space.lg, flexDirection: 'row' },
  bottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    gap: space.md,
    alignItems: 'center',
    paddingHorizontal: space.lg,
  },
  deleteButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: 'rgba(255,255,255,0.15)' },
});
