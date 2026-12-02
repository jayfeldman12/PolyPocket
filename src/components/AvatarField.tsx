import { Alert, Pressable, StyleSheet, View } from 'react-native';

import type { AvatarDraft } from '@/db/repo/people';
import { pickFromLibrary, takePhoto } from '@/lib/photos/pick';
import { photoUri } from '@/lib/photos/storage';
import { space, useTheme } from '@/theme';

import { Avatar } from './Avatar';
import { positionAvatar } from './AvatarPositioner';
import { Icon } from './Icon';
import { showOptions } from './OptionSheet';
import { AppText } from './ui';

/** URI to preview the draft's picture: the newly picked image, else the stored full-size file. */
export function avatarDraftUri(a: AvatarDraft): string | null {
  if (a.pending) return a.pending.uri;
  return a.file ? photoUri(a.file) : null;
}

/**
 * Profile picture in the Info editor. Changes stay in the draft until Save, so Cancel
 * leaves the person's photos untouched.
 */
export function AvatarField({
  name,
  emoji,
  value,
  onChange,
}: {
  name: string;
  emoji: string | null;
  value: AvatarDraft;
  onChange: (a: AvatarDraft) => void;
}) {
  const t = useTheme();
  const uri = avatarDraftUri(value);

  const pick = async (source: 'library' | 'camera') => {
    try {
      const picked = source === 'camera' ? await takePhoto() : await pickFromLibrary(false);
      const image = picked?.[0];
      if (!image) return;
      const focus = await positionAvatar(image.uri);
      if (focus) onChange({ ...value, pending: image, focus });
    } catch (e) {
      Alert.alert("Couldn't open photos", e instanceof Error ? e.message : String(e));
    }
  };

  const adjust = async () => {
    if (!uri) return;
    const focus = await positionAvatar(uri, value.focus);
    if (focus) onChange({ ...value, focus });
  };

  const open = () =>
    showOptions({
      title: 'Profile picture',
      options: [
        { label: 'Choose from library', onPress: () => void pick('library') },
        { label: 'Take photo', onPress: () => void pick('camera') },
        ...(uri ? [{ label: 'Adjust position', onPress: () => void adjust() }] : []),
        ...(uri
          ? [
              {
                label: 'Remove profile picture',
                destructive: true,
                onPress: () => onChange({ photoId: null, file: null, pending: null, focus: null }),
              },
            ]
          : []),
      ],
    });

  return (
    <View style={{ gap: space.xs }}>
      <AppText variant="small" color="secondary">
        Profile picture
      </AppText>
      <Pressable
        onPress={open}
        accessibilityRole="button"
        accessibilityLabel={uri ? 'Change profile picture' : 'Add a profile picture'}
        style={styles.row}>
        <View>
          <Avatar name={name || '?'} emoji={emoji} photoUri={uri} focus={value.focus} size={88} />
          <View style={[styles.badge, { backgroundColor: t.accent, borderColor: t.surface }]}>
            <Icon name={uri ? 'edit' : 'camera'} size={14} color={t.onAccent} />
          </View>
        </View>
        <AppText color="accent" variant="bodyStrong">
          {uri ? 'Change' : 'Add photo'}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.lg, alignSelf: 'flex-start' },
  badge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 30,
    height: 30,
    borderRadius: 15,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
