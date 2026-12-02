/** Opens the person a tapped reminder is about (yourself: the Me tab). */
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useEffect } from 'react';

import { getSelfId } from '@/db/repo/connections';
import { getProfile } from '@/db/repo/people';

export function ReminderTaps() {
  const response = Notifications.useLastNotificationResponse();
  useEffect(() => {
    if (!response || response.actionIdentifier !== Notifications.DEFAULT_ACTION_IDENTIFIER) return;
    const id = (response.notification.request.content.data as { profileId?: string } | null)?.profileId;
    // Handle it once: a remembered response would otherwise reopen the profile on every launch.
    void Notifications.clearLastNotificationResponseAsync();
    if (!id || !getProfile(id)) return;
    if (id === getSelfId()) router.navigate('/me');
    else {
      // Over the People list (like tapping them there), so there's a way back.
      router.navigate('/(tabs)/(people)');
      router.push({ pathname: '/(tabs)/(people)/person/[id]', params: { id } });
    }
  }, [response]);
  return null;
}
