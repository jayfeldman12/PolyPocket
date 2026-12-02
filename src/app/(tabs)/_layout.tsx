import { NativeTabs } from 'expo-router/native-tabs';
import { useState } from 'react';

import { TabBarVisibility } from '@/components/TabStack';
import { useTheme } from '@/theme';

/**
 * Bottom tabs. Each tab is a group with its own stack (see TabStack), and a person's profile
 * lives in every tab's stack (`(group)/person/[id]`), so opening someone keeps the tab bar
 * and stays in the tab you were in.
 */
export const unstable_settings = { anchor: '(people)' };

export default function TabsLayout() {
  const t = useTheme();
  const [hidden, setHidden] = useState(false);
  return (
    <TabBarVisibility value={setHidden}>
      <NativeTabs hidden={hidden} labelVisibilityMode="labeled" backgroundColor={t.background} indicatorColor={t.accentSoft} tintColor={t.accent}>
        <NativeTabs.Trigger name="(people)">
          <NativeTabs.Trigger.Label>People</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="person.2.fill" md="group" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(web)">
          <NativeTabs.Trigger.Label>Web</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="circle.hexagongrid.fill" md="hub" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(table)">
          <NativeTabs.Trigger.Label>Table</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="tablecells" md="table_chart" />
        </NativeTabs.Trigger>
        <NativeTabs.Trigger name="(me)">
          <NativeTabs.Trigger.Label>Me</NativeTabs.Trigger.Label>
          <NativeTabs.Trigger.Icon sf="person.crop.circle.fill" md="account_circle" />
        </NativeTabs.Trigger>
      </NativeTabs>
    </TabBarVisibility>
  );
}
