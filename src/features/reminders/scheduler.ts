/**
 * Keeps the phone's scheduled notifications in step with people's dates (docs/SPEC.md §8.1).
 * Local notifications only: the phone fires them itself, nothing goes through a server.
 *
 * The whole schedule is rebuilt (it's at most MAX_SCHEDULED items) whenever data changes, the
 * app comes to the foreground, or reminder settings change, so it stays a rolling window.
 */
import * as Notifications from 'expo-notifications';
import { AndroidImportance, IosAuthorizationStatus } from 'expo-notifications';
import { Alert, AppState, Linking, Platform } from 'react-native';

import { onDataChanged } from '@/db/live';
import { listPersonDates } from '@/db/repo/calendars';
import { getSetting, setSetting } from '@/db/repo/settings';
import { planReminders, type ReminderSettings } from '@/lib/reminders';

const CHANNEL = 'reminders';
const ID_PREFIX = 'polypocket-reminder:';

export function reminderSettings(): ReminderSettings {
  const time = getSetting('reminderTime');
  return {
    enabled: getSetting('remindersEnabled'),
    hour: time.hour,
    minute: time.minute,
    showNames: getSetting('reminderShowNames'),
  };
}

async function ensureChannel() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(CHANNEL, {
    name: 'Birthdays & dates',
    description: 'Reminders for birthdays, anniversaries and other dates you turn reminders on for.',
    importance: AndroidImportance.HIGH,
  });
}

export type NotificationAccess = 'granted' | 'undetermined' | 'denied' | 'blocked';

export async function getNotificationAccess(): Promise<NotificationAccess> {
  const p = await Notifications.getPermissionsAsync();
  const granted = Platform.OS === 'ios' ? (p.ios?.status ?? 0) >= IosAuthorizationStatus.AUTHORIZED : p.granted;
  if (granted) return 'granted';
  if (p.status === 'undetermined') return 'undetermined';
  return p.canAskAgain ? 'denied' : 'blocked';
}

/** Asks to show notifications (Android needs the channel first). Opens Settings when it can't ask. */
export async function requestNotificationAccess(): Promise<NotificationAccess> {
  await ensureChannel();
  const current = await getNotificationAccess();
  if (current === 'granted') return current;
  if (current === 'blocked') {
    await Linking.openSettings();
    return current;
  }
  await Notifications.requestPermissionsAsync({ ios: { allowAlert: true, allowSound: true, allowBadge: false } });
  const after = await getNotificationAccess();
  void rescheduleReminders();
  return after;
}

/** Turns date reminders on or off (and reschedules). Any explicit choice counts as having been asked. */
export function setRemindersEnabled(on: boolean) {
  setSetting('remindersEnabled', on);
  setSetting('remindersAsked', true);
  void rescheduleReminders();
}

function askInApp(): Promise<boolean> {
  return new Promise((resolve) =>
    Alert.alert(
      'Get reminders?',
      'PolyPocket can send a notification on birthdays and anniversaries. You can change which dates remind you, or turn this off, in Settings → Reminders.',
      [
        { text: 'No thanks', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Turn on', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

/**
 * After a date with a reminder is saved, the first time: asks whether to have reminders at all.
 * "Turn on" goes on to the system's notification permission; "No thanks" (or refusing that
 * permission) turns reminders off. Asked once; never again after any choice.
 */
export async function askForRemindersIfNeeded(): Promise<void> {
  if (getSetting('remindersAsked') || !getSetting('remindersEnabled')) return;
  const access = await getNotificationAccess();
  if (access === 'granted') {
    // Already allowed (e.g. from the Reminders screen): nothing to ask.
    setSetting('remindersAsked', true, { notify: false });
    return;
  }
  const yes = await askInApp();
  if (!yes) {
    setRemindersEnabled(false);
    return;
  }
  setSetting('remindersAsked', true, { notify: false });
  if ((await requestNotificationAccess()) !== 'granted') setRemindersEnabled(false);
}

let running: Promise<void> | null = null;
let again = false;

/** Rebuilds the schedule. Calls while one is running are folded into one more run. */
export function rescheduleReminders(): Promise<void> {
  if (running) {
    again = true;
    return running;
  }
  running = (async () => {
    try {
      do {
        again = false;
        await rebuild();
      } while (again);
    } catch (e) {
      console.warn('[PolyPocket] scheduling reminders failed', e);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function rebuild() {
  const existing = (await Notifications.getAllScheduledNotificationsAsync()).filter((n) => n.identifier.startsWith(ID_PREFIX));
  const access = await getNotificationAccess();
  const plan = access === 'granted' ? planReminders(listPersonDates(), new Date(), reminderSettings()) : [];
  if (plan.length > 0) await ensureChannel();

  // Only touch what changed: same id, time and text are left alone.
  const wanted = new Map(plan.map((p) => [ID_PREFIX + p.key, p]));
  for (const n of existing) {
    const p = wanted.get(n.identifier);
    const same =
      p &&
      n.content.title === p.title &&
      n.content.body === p.body &&
      (n.content.data as { fireAt?: number } | null)?.fireAt === p.fireAt;
    if (same) wanted.delete(n.identifier);
    else await Notifications.cancelScheduledNotificationAsync(n.identifier);
  }
  for (const [identifier, p] of wanted) {
    await Notifications.scheduleNotificationAsync({
      identifier,
      content: { title: p.title, body: p.body, data: { profileId: p.profileId, fireAt: p.fireAt } },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: p.fireAt, channelId: CHANNEL },
    });
  }
}

let started = false;

/** Call once the database is open: schedules now and keeps the schedule current. */
export function startReminders() {
  if (started) return;
  started = true;
  Notifications.setNotificationHandler({
    // Shown even while the app is open.
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
  void rescheduleReminders();
  let timer: ReturnType<typeof setTimeout> | null = null;
  onDataChanged(() => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => void rescheduleReminders(), 1500);
  });
  AppState.addEventListener('change', (s) => {
    if (s === 'active') void rescheduleReminders();
  });
}
