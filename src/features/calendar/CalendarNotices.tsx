/** Why some calendar events might be missing: no access, a calendar not on this phone, or an error. */
import { ActivityIndicator, Platform, View } from 'react-native';

import { AppText, Button, Card } from '@/components/ui';
import { GOOGLE_SHARING_SETTING } from '@/lib/deviceCalendar';
import { space, useTheme } from '@/theme';

import { turnOnSync } from './turnOnSync';
import type { CalendarData } from './useCalendarEvents';

export function CalendarNotices({ data }: { data: CalendarData }) {
  const t = useTheme();
  const needsAccess = data.access === 'undetermined' || data.access === 'denied' || data.access === 'blocked';
  if (!data.waiting && !needsAccess && data.missing.length === 0 && data.unsynced.length === 0 && !data.error) {
    return null;
  }
  return (
    <View style={{ gap: space.sm }}>
      {data.waiting && (
        <View
          style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm, paddingVertical: space.xs }}
          accessibilityLiveRegion="polite">
          <ActivityIndicator color={t.accent} />
          <AppText color="secondary">Loading calendars…</AppText>
        </View>
      )}
      {needsAccess && (
        <Card>
          <AppText>📅 PolyPocket needs access to your calendars to show connected ones here.</AppText>
          <AppText variant="small" color="secondary">
            It only reads them, and nothing is copied or sent anywhere.
            {data.access === 'blocked' ? ' Turn on Calendars in PolyPocket’s settings.' : ''}
          </AppText>
          <Button title={data.access === 'blocked' ? 'Open Settings' : 'Allow access'} onPress={data.requestAccess} />
        </Card>
      )}
      {data.missing.length > 0 && (
        <Card>
          <AppText>
            ⚠️ Not on this phone:{' '}
            {data.missing.map((l) => (l.account ? `${l.title} (${l.account})` : l.title)).join(', ')}
          </AppText>
          <AppText variant="small" color="secondary">
            Check that the account is added and the calendar is syncing in your calendar app, or connect a different one
            in Info.
            {Platform.OS === 'android' ? ` Using Google Calendar? ${GOOGLE_SHARING_SETTING}` : ''}
          </AppText>
        </Card>
      )}
      {data.unsynced.length > 0 && (
        <Card>
          <AppText>⚠️ Not syncing to this phone: {data.unsynced.map((c) => c.title).join(', ')}</AppText>
          <AppText variant="small" color="secondary">
            {Platform.OS === 'android'
              ? 'Its events aren’t downloaded, so they can’t show here. Turn on syncing and they’ll arrive in a minute or two (pull down to refresh).'
              : 'Its events aren’t downloaded, so they can’t show here.'}
          </AppText>
          {Platform.OS === 'android' && (
            <Button
              title="Turn on syncing"
              kind="secondary"
              onPress={() => void turnOnSync(data.unsynced).then((ok) => ok && data.refresh())}
            />
          )}
        </Card>
      )}
      {data.error && (
        <Card>
          <AppText>Couldn’t read calendars: {data.error}</AppText>
          <Button title="Try again" kind="secondary" onPress={data.refresh} />
        </Card>
      )}
    </View>
  );
}
