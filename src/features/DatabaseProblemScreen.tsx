import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { Icon } from '@/components/Icon';
import { AppText, Button, Card } from '@/components/ui';
import { type DbOpenResult, destroyAllData } from '@/db/client';
import { space, useTheme } from '@/theme';

/** Set when the user chose "Restore from a backup" here; the home screen opens the restore flow. */
export const usePendingRestore = create<{ pending: boolean }>(() => ({ pending: false }));

/**
 * Shown instead of the app when the database can't be opened (docs/SPEC.md §3.2).
 * Never deletes anything without an explicit, confirmed choice.
 */
export function DatabaseProblemScreen({
  result,
  onRetry,
}: {
  result: Exclude<DbOpenResult, { status: 'ready' }>;
  onRetry: () => void;
}) {
  const t = useTheme();

  const startOver = (thenRestore: boolean) => {
    Alert.alert(
      'Delete the locked data?',
      "The data on this phone can't be unlocked, so it will be permanently deleted. This can't be undone.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete and continue',
          style: 'destructive',
          onPress: async () => {
            await destroyAllData();
            usePendingRestore.setState({ pending: thenRestore });
            onRetry();
          },
        },
      ],
    );
  };

  if (result.status === 'error') {
    return (
      <SafeAreaView style={[styles.screen, { backgroundColor: t.background }]}>
        <ScrollView contentContainerStyle={styles.content}>
          <Icon name="warning" size={44} color={t.destructive} />
          <AppText variant="title">Something went wrong</AppText>
          <AppText color="secondary">
            PolyPocket couldn&apos;t finish updating its database.
            {result.restoredSnapshot ? ' Your data was put back the way it was before the update, so nothing is lost.' : ''}
          </AppText>
          <Card>
            <AppText variant="small" color="muted" selectable>
              {result.message}
            </AppText>
          </Card>
          <Button title="Try again" onPress={onRetry} />
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: t.background }]}>
      <ScrollView contentContainerStyle={styles.content}>
        <Icon name="lock" size={44} color={t.accent} />
        <AppText variant="title">Can&apos;t unlock your data</AppText>
        <AppText color="secondary">
          PolyPocket found saved data on this phone, but the key that unlocks it is missing. This can happen after
          restoring a phone backup or moving to a new phone, because the key never leaves the original device.
        </AppText>
        <AppText color="secondary">
          If you have a PolyPocket backup file, you can restore from it. Otherwise you can start fresh.
        </AppText>
        <View style={{ gap: space.md, marginTop: space.lg }}>
          <Button title="Restore from a backup" icon="download" onPress={() => startOver(true)} />
          <Button title="Start fresh" kind="secondary" onPress={() => startOver(false)} />
          <Button title="Try again" kind="plain" onPress={onRetry} />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: { padding: space.xl, gap: space.lg },
});
