import * as DocumentPicker from 'expo-document-picker';
import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, StyleSheet, View } from 'react-native';

import { FormScroll } from '@/components/FormScroll';
import { showToast } from '@/components/Toast';
import { AppText, Button, Card, TextField } from '@/components/ui';
import { type BackupContents } from '@/lib/backup/payload';
import { readBackupFile, restoreBackup } from '@/lib/backup/service';
import { space, useTheme } from '@/theme';

type Step =
  | { kind: 'pick' }
  | { kind: 'unlock'; uri: string; name: string }
  | { kind: 'confirm'; contents: BackupContents; name: string };

function plural(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}

export default function RestoreScreen() {
  const t = useTheme();
  const [step, setStep] = useState<Step>({ kind: 'pick' });
  const [pass, setPass] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const pick = async () => {
    const res = await DocumentPicker.getDocumentAsync({ type: '*/*', copyToCacheDirectory: true, multiple: false });
    if (res.canceled || !res.assets[0]) return;
    setError(null);
    setStep({ kind: 'unlock', uri: res.assets[0].uri, name: res.assets[0].name });
  };

  const unlock = async () => {
    if (step.kind !== 'unlock') return;
    setBusy(true);
    setError(null);
    try {
      const contents = await readBackupFile(step.uri, pass);
      setStep({ kind: 'confirm', contents, name: step.name });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const restore = () => {
    if (step.kind !== 'confirm') return;
    Alert.alert('Replace everything?', 'All people and data currently on this phone will be replaced by the backup.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Replace',
        style: 'destructive',
        onPress: async () => {
          setBusy(true);
          try {
            await restoreBackup(step.contents);
            showToast('Backup restored');
            router.dismissAll();
          } catch (e) {
            Alert.alert("Couldn't restore", `Nothing was changed. ${e instanceof Error ? e.message : String(e)}`);
          } finally {
            setBusy(false);
          }
        },
      },
    ]);
  };

  return (
    <FormScroll contentContainerStyle={styles.content}>
      {step.kind === 'pick' && (
        <>
          <AppText color="secondary">
            Choose a PolyPocket backup file (it ends in .polypocket). You&apos;ll need the passphrase you set when you made
            it.
          </AppText>
          <Button title="Choose backup file" icon="download" onPress={pick} />
        </>
      )}

      {step.kind === 'unlock' && (
        <>
          <Card>
            <AppText variant="small" color="secondary">
              File
            </AppText>
            <AppText numberOfLines={1}>{step.name}</AppText>
          </Card>
          <TextField
            label="Passphrase"
            value={pass}
            onChangeText={setPass}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            autoFocus
            onSubmitEditing={unlock}
          />
          {error && <AppText color="destructive">{error}</AppText>}
          <Button title={busy ? 'Unlocking…' : 'Unlock backup'} onPress={unlock} disabled={!pass || busy} loading={busy} />
          <Button title="Choose a different file" kind="plain" onPress={pick} />
        </>
      )}

      {step.kind === 'confirm' && (
        <>
          <Card>
            <AppText variant="bodyStrong">Backup from {new Date(step.contents.manifest.exportedAt).toLocaleString()}</AppText>
            <AppText color="secondary">
              {[
                plural(step.contents.manifest.counts.people, 'person', 'people'),
                plural(step.contents.manifest.counts.members, 'system member'),
                plural(step.contents.manifest.counts.notes, 'note'),
                plural(step.contents.manifest.counts.photos, 'photo'),
              ].join(' · ')}
            </AppText>
          </Card>
          <Card style={{ backgroundColor: t.tones.danger.bg, borderColor: t.tones.danger.bg }}>
            <AppText style={{ color: t.tones.danger.fg }}>
              Restoring replaces everything currently in PolyPocket on this phone. If you might want what&apos;s here now,
              back it up first.
            </AppText>
          </Card>
          <View style={{ gap: space.md }}>
            <Button title="Back up current data first" kind="secondary" icon="upload" onPress={() => router.push('/backup/export')} />
            <Button title="Replace with this backup" kind="destructive" onPress={restore} loading={busy} />
          </View>
        </>
      )}
    </FormScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
});
