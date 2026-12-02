import { useState } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Segmented } from '@/components/Segmented';
import { AppText } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { hasCalendarLinks } from '@/db/repo/calendars';
import { listTablePeople } from '@/db/repo/diet';
import { listLabels } from '@/db/repo/labels';
import { CalendarTable } from '@/features/calendar/CalendarTable';
import { FoodTable } from '@/features/table/FoodTable';
import { usePeopleFilter } from '@/features/table/PeopleFilter';
import { space, useTheme } from '@/theme';

type View_ = 'food' | 'calendar';

/**
 * The Table tab (docs/SPEC.md §8.5): everyone's food notes, and once anyone has a calendar
 * connected, everyone's calendars. The "who" filter is shared between them.
 */
export default function TableScreen() {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const allPeople = useDbQuery(() => listTablePeople());
  const labels = useDbQuery(() => listLabels().filter((l) => l.usageCount > 0));
  const hasCalendars = useDbQuery(() => hasCalendarLinks());
  const [view, setView] = useState<View_>('food');
  const filter = usePeopleFilter(allPeople, labels);
  const active = hasCalendars ? view : 'food';

  const heading = hasCalendars ? (
    <Segmented
      accessibilityLabel="View"
      options={[
        { key: 'food', title: 'Food' },
        { key: 'calendar', title: 'Calendar' },
      ]}
      value={active}
      onChange={setView}
    />
  ) : (
    <AppText variant="title" accessibilityRole="header">
      Food
    </AppText>
  );

  const props = { heading, filters: filter.chips, allPeople, people: filter.selected, topInset: insets.top + space.sm };
  return (
    <View style={{ flex: 1, backgroundColor: t.background }}>
      {active === 'food' ? <FoodTable {...props} /> : <CalendarTable {...props} />}
      {filter.picker}
    </View>
  );
}
