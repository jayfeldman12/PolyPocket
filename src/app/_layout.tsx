import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, useColorScheme, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { KeyboardProvider } from 'react-native-keyboard-controller';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AvatarPositionerHost } from '@/components/AvatarPositioner';
import { OptionSheetHost } from '@/components/OptionSheet';
import { ToastHost } from '@/components/Toast';
import { type DbOpenResult, openAppDatabase } from '@/db/client';
import { onDataChanged } from '@/db/live';
import { ensureSelfId } from '@/db/repo/connections';
import { sweepOrphanPhotoFiles } from '@/db/repo/photos';
import { setSetting } from '@/db/repo/settings';
import { DatabaseProblemScreen } from '@/features/DatabaseProblemScreen';
import { ReminderTaps } from '@/features/reminders/ReminderTaps';
import { startReminders } from '@/features/reminders/scheduler';
import { cleanUpExportedBackups } from '@/lib/backup/service';
import { selfCheckNativeKdf } from '@/lib/native';
import { useTheme } from '@/theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

function afterOpen() {
  // Your own profile backs the Me tab and the center of the web; make sure it exists.
  ensureSelfId();
  try {
    sweepOrphanPhotoFiles();
    cleanUpExportedBackups();
  } catch {
    // Housekeeping only.
  }
  startReminders();
  if (__DEV__) {
    selfCheckNativeKdf().then((r) => console.log(`[PolyPocket] native KDF self-check: ${r}`));
  }
}

/** Links (like a scanned share QR code) can open a screen directly; the tabs stay underneath it. */
export const unstable_settings = { anchor: '(tabs)' };

export default function RootLayout() {
  const scheme = useColorScheme();
  const t = useTheme();
  const [result, setResult] = useState<DbOpenResult | null>(null);

  const load = useCallback(() => {
    openAppDatabase()
      .then((r) => {
        if (r.status === 'ready') afterOpen();
        setResult(r);
      })
      .catch((e) => setResult({ status: 'error', message: String(e), restoredSnapshot: false }))
      .finally(() => SplashScreen.hideAsync().catch(() => {}));
  }, []);

  useEffect(load, [load]);

  const retry = () => {
    setResult(null);
    load();
  };

  useEffect(
    () => onDataChanged(() => setSetting('lastDataChangeAt', new Date().toISOString(), { notify: false })),
    [],
  );

  const navTheme = scheme === 'dark' ? DarkTheme : DefaultTheme;
  const theme = {
    ...navTheme,
    colors: { ...navTheme.colors, primary: t.accent, background: t.background, card: t.background, text: t.text, border: t.border },
  };

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <KeyboardProvider>
      <SafeAreaProvider>
        <ThemeProvider value={theme}>
          <StatusBar style="auto" />
          {!result ? (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: t.background }}>
              <ActivityIndicator />
            </View>
          ) : result.status === 'ready' ? (
            <Stack
              screenOptions={{
                headerTintColor: t.accent,
                headerTitleStyle: { color: t.text },
                headerShadowVisible: false,
                headerTitleAlign: 'center',
                // iOS 26+ makes the native header transparent by default, which puts screen
                // content (e.g. the person header and tabs) underneath it. Keep it opaque.
                headerTransparent: false,
                headerStyle: { backgroundColor: t.background },
                headerBackButtonDisplayMode: 'minimal',
                contentStyle: { backgroundColor: t.background },
              }}>
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="person/new" options={{ presentation: 'modal', title: 'New person' }} />
              <Stack.Screen name="person/[id]/member/[memberId]" options={{ title: '' }} />
              <Stack.Screen name="person/[id]/note/[noteId]" options={{ title: '' }} />
              <Stack.Screen
                name="person/[id]/photo/[photoId]"
                options={{ presentation: 'fullScreenModal', headerShown: false, contentStyle: { backgroundColor: '#000' } }}
              />
              <Stack.Screen name="settings/index" options={{ title: 'Settings' }} />
              <Stack.Screen name="settings/labels" options={{ title: 'Labels' }} />
              <Stack.Screen name="settings/reminders" options={{ title: 'Reminders' }} />
              <Stack.Screen name="settings/privacy" options={{ title: 'Privacy policy' }} />
              <Stack.Screen name="connection/edit" options={{ presentation: 'modal', title: 'Connection' }} />
              <Stack.Screen name="backup/export" options={{ presentation: 'modal', title: 'Back up' }} />
              <Stack.Screen name="backup/restore" options={{ presentation: 'modal', title: 'Restore' }} />
              <Stack.Screen name="share/send" options={{ presentation: 'modal', title: 'Share profiles' }} />
              <Stack.Screen name="share/receive" options={{ presentation: 'modal', title: 'Import profiles' }} />
            </Stack>
          ) : (
            <DatabaseProblemScreen result={result} onRetry={retry} />
          )}
          <OptionSheetHost />
          <AvatarPositionerHost />
          <ToastHost />
          {result?.status === 'ready' && <ReminderTaps />}
        </ThemeProvider>
      </SafeAreaProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}
