/**
 * The navigation stack inside each bottom tab, so screens pushed from a tab (like a person's
 * profile) keep the tab bar. Every tab gets the same look as the root stack.
 */
import { Stack, useFocusEffect } from 'expo-router';
import { createContext, useCallback, useContext } from 'react';

import { useTheme } from '@/theme';

export function TabStack({ root, rootHeader = false }: { root: string; rootHeader?: boolean }) {
  const t = useTheme();
  return (
    <Stack
      screenOptions={{
        headerTintColor: t.accent,
        headerTitleStyle: { color: t.text },
        headerShadowVisible: false,
        headerTitleAlign: 'center',
        headerTransparent: false,
        headerStyle: { backgroundColor: t.background },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: t.background },
      }}>
      <Stack.Screen name={root} options={rootHeader ? { title: '' } : { headerShown: false }} />
      <Stack.Screen name="person/[id]/index" options={{ title: '' }} />
    </Stack>
  );
}

/** Lets a screen hide the bottom tab bar (e.g. while editing). */
export const TabBarVisibility = createContext<(hidden: boolean) => void>(() => {});

/** Hides the tab bar while `hide` is true and this screen is focused. */
export function useHideTabBar(hide: boolean) {
  const setHidden = useContext(TabBarVisibility);
  useFocusEffect(
    useCallback(() => {
      if (!hide) return;
      setHidden(true);
      return () => setHidden(false);
    }, [hide, setHidden]),
  );
}
