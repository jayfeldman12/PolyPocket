/**
 * "Turn on" for calendars that aren't syncing to this phone (Android). Explains the permission
 * before Android asks for it, then flips the calendars' sync flags (enableCalendarSync).
 */
import { Alert, PermissionsAndroid } from 'react-native';

import { showToast } from '@/components/Toast';
import { enableCalendarSync } from '@/lib/deviceCalendar';

function confirmPermission(): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(
      'Turn on syncing?',
      'Android will ask to let PolyPocket change calendar settings. It only uses that to switch on syncing for calendars you choose here; it never adds, changes or deletes events.',
      [
        { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Continue', onPress: () => resolve(true) },
      ],
      { onDismiss: () => resolve(false) },
    ),
  );
}

/** Returns true if syncing was turned on for all of them. */
export async function turnOnSync(calendars: readonly { id: string; title: string }[]): Promise<boolean> {
  if (calendars.length === 0) return true;
  const granted = await PermissionsAndroid.check(PermissionsAndroid.PERMISSIONS.WRITE_CALENDAR);
  if (!granted && !(await confirmPermission())) return false;
  try {
    for (const c of calendars) {
      if (!(await enableCalendarSync(c.id))) return false;
    }
  } catch (e) {
    Alert.alert('Couldn’t turn on syncing', e instanceof Error ? e.message : String(e));
    return false;
  }
  showToast(calendars.length === 1 ? `Syncing ${calendars[0].title}` : `Syncing ${calendars.length} calendars`);
  return true;
}
