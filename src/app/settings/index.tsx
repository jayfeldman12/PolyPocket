import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { FormScroll } from '@/components/FormScroll';
import { AppText, Button, Card, Divider, ListRow, Section, TextField, ToggleRow } from '@/components/ui';
import { destroyAllData, openAppDatabase } from '@/db/client';
import { notifyDataChanged, useDbQuery } from '@/db/live';
import { listLabels } from '@/db/repo/labels';
import { getSetting, setSetting } from '@/db/repo/settings';
import { formatTime } from '@/lib/calendar';
import { relativeTime } from '@/lib/text';
import { space, useTheme } from '@/theme';

function DeleteAllData() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  if (!open) return <ListRow title="Delete all data" icon="delete" destructive onPress={() => setOpen(true)} />;
  const confirmed = text.trim().toUpperCase() === 'DELETE';
  return (
    <View style={{ gap: space.md, paddingVertical: space.sm }}>
      <AppText color="secondary">
        This permanently deletes everyone and everything in PolyPocket on this phone. Back up first if you might want it
        later. Type DELETE to confirm.
      </AppText>
      <TextField value={text} onChangeText={setText} placeholder="DELETE" autoCapitalize="characters" autoCorrect={false} />
      <View style={{ flexDirection: 'row', gap: space.sm }}>
        <Button title="Cancel" kind="secondary" onPress={() => setOpen(false)} style={{ flex: 1 }} />
        <Button
          title="Delete everything"
          kind="destructive"
          disabled={!confirmed}
          loading={busy}
          style={{ flex: 1 }}
          onPress={async () => {
            setBusy(true);
            try {
              await destroyAllData();
              await openAppDatabase();
              notifyDataChanged('settings');
              setOpen(false);
              setText('');
              router.replace('/');
            } catch (e) {
              Alert.alert('Something went wrong', String(e));
            } finally {
              setBusy(false);
            }
          }}
        />
      </View>
    </View>
  );
}

export default function SettingsScreen() {
  const t = useTheme();
  const lastBackupAt = useDbQuery(() => getSetting('lastBackupAt'));
  const reminderEnabled = useDbQuery(() => getSetting('backupReminderEnabled'));
  const labelCount = useDbQuery(() => listLabels().length);
  const remindersOn = useDbQuery(() => getSetting('remindersEnabled'));
  const reminderTime = useDbQuery(() => getSetting('reminderTime'));

  return (
    <FormScroll
      style={{ backgroundColor: t.background }}
      contentContainerStyle={styles.content}>

      <Section title="Backup & restore">
        <Card style={{ gap: space.sm }}>
          <AppText color="secondary">
            Your data only lives on this phone. Uninstalling the app or losing your phone deletes it unless you have a
            backup.
          </AppText>
          <AppText variant="small" color="muted">
            Last backup: {lastBackupAt ? relativeTime(lastBackupAt) : 'Never'}
          </AppText>
          <Divider />
          <ListRow title="Back up now" subtitle="Encrypted with a passphrase you choose" icon="upload" onPress={() => router.push('/backup/export')} />
          <Divider />
          <ListRow title="Restore from backup" subtitle="Replaces everything on this phone" icon="download" onPress={() => router.push('/backup/restore')} />
          <Divider />
          <ToggleRow
            label="Backup reminders"
            description="A gentle nudge on the home screen when it's been a while."
            value={reminderEnabled}
            onValueChange={(v) => setSetting('backupReminderEnabled', v)}
          />
        </Card>
      </Section>

      <Section title="Reminders">
        <Card style={{ gap: 0 }}>
          <ListRow
            title="Date reminders"
            subtitle={
              remindersOn
                ? `On · ${formatTime(new Date(2000, 0, 1, reminderTime.hour, reminderTime.minute))}`
                : 'Off'
            }
            icon="bell"
            onPress={() => router.push('/settings/reminders')}
          />
        </Card>
      </Section>

      <Section title="Sharing">
        <Card style={{ gap: 0 }}>
          <ListRow
            title="Share profiles"
            subtitle="Send people’s details (or your own) to someone"
            icon="share"
            onPress={() => router.push('/share/send')}
          />
          <Divider />
          <ListRow
            title="Import shared profiles"
            subtitle="Add or merge profiles someone sent you"
            icon="download"
            onPress={() => router.push('/share/receive')}
          />
        </Card>
      </Section>

      <Section title="Organize">
        <Card style={{ gap: 0 }}>
          <ListRow
            title="Labels"
            subtitle={labelCount === 0 ? 'None yet' : `${labelCount} label${labelCount === 1 ? '' : 's'}`}
            icon="label"
            onPress={() => router.push('/settings/labels')}
          />
        </Card>
      </Section>

      <Section title="Privacy">
        <Card style={{ gap: space.sm }}>
          <AppText>
            PolyPocket never connects to the internet. Your data is encrypted on this phone, and nothing leaves it unless
            you export a backup or share profiles yourself.
          </AppText>
          <AppText variant="small" color="muted">
            Version {Constants.expoConfig?.version ?? '?'}
          </AppText>
          <Divider />
          <ListRow title="Privacy policy" icon="lock" onPress={() => router.push('/settings/privacy')} />
        </Card>
      </Section>

      <Section title="Danger zone">
        <Card style={{ gap: 0 }}>
          <DeleteAllData />
        </Card>
      </Section>
    </FormScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.xl, paddingBottom: space.xxl * 3 },
});
