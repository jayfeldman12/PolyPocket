import * as ImagePicker from 'expo-image-picker';
import { Alert, Linking } from 'react-native';

import type { PickedImage } from '@/db/repo/photos';

const BASE: ImagePicker.ImagePickerOptions = {
  mediaTypes: ['images'],
  // Don't hand us EXIF (location etc.). We re-encode anyway, which strips it from the file.
  exif: false,
  quality: 1,
};

function toPicked(result: ImagePicker.ImagePickerResult): PickedImage[] | null {
  if (result.canceled) return null;
  return result.assets.map((a) => ({ uri: a.uri, width: a.width, height: a.height }));
}

/** Uses the system photo picker, which doesn't need full library permission. */
export async function pickFromLibrary(multiple: boolean): Promise<PickedImage[] | null> {
  const result = await ImagePicker.launchImageLibraryAsync({
    ...BASE,
    allowsMultipleSelection: multiple,
    selectionLimit: multiple ? 20 : 1,
  });
  return toPicked(result);
}

export async function takePhoto(): Promise<PickedImage[] | null> {
  const perm = await ImagePicker.requestCameraPermissionsAsync();
  if (!perm.granted) {
    Alert.alert('Camera access needed', 'Allow camera access in Settings to take photos in PolyPocket.', [
      { text: 'Not now', style: 'cancel' },
      { text: 'Open Settings', onPress: () => Linking.openSettings() },
    ]);
    return null;
  }
  return toPicked(await ImagePicker.launchCameraAsync(BASE));
}
