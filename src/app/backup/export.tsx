import { router } from 'expo-router';
import { useState } from 'react';
import type { File } from 'expo-file-system';
import { Alert, Platform, StyleSheet } from 'react-native';

import { FormScroll } from '@/components/FormScroll';
import { showToast } from '@/components/Toast';
import { AppText, Button, Card, TextField } from '@/components/ui';
import { createBackupFile, saveBackupToPhone, shareBackupFile } from '@/lib/backup/service';
import { MIN_PASSPHRASE_LENGTH, passphraseStrength } from '@/lib/passphrase';
import { space, useTheme } from '@/theme';

export default function ExportScreen() {
  const t = useTheme();
  const [pass, setPass] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  // Android: the encrypted file, waiting for "Save to this phone" or "Send to an app".
  const [ready, setReady] = useState<File | null>(null);
  const strength = passphraseStrength(pass);
  const mismatch = confirm.length > 0 && confirm !== pass;
  const canSubmit = strength.acceptable && pass === confirm && !busy;

  const run = async () => {
    setBusy(true);
    try {
      const file = await createBackupFile(pass);
      // iOS's share sheet has "Save to Files"; Android's only lists apps, so offer both there.
      if (Platform.OS === 'android') {
        setReady(file);
        return;
      }
      await shareBackupFile(file);
      router.back();
    } catch (e) {
      Alert.alert("Couldn't create the backup", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!ready) return;
    try {
      // Backed out of the save screen: stay here to try again or send it instead.
      if (!(await saveBackupToPhone(ready))) return;
      showToast('Backup saved');
      router.back();
    } catch (e) {
      Alert.alert("Couldn't save the backup", e instanceof Error ? e.message : String(e));
    }
  };
  const send = async () => {
    if (!ready) return;
    await shareBackupFile(ready);
    router.back();
  };

  if (ready) {
    return (
      <FormScroll contentContainerStyle={styles.content}>
        <AppText variant="heading">Backup ready</AppText>
        <AppText color="secondary">
          Save it on this phone (for example in Downloads), or send it somewhere else, like a cloud drive or another
          device. Keeping a copy off this phone protects you if the phone is lost.
        </AppText>
        <Button title="Save to this phone" icon="download" onPress={() => void save()} />
        <Button title="Send to an app…" icon="share" kind="secondary" onPress={() => void send()} />
      </FormScroll>
    );
  }

  return (
    <FormScroll contentContainerStyle={styles.content}>
      <AppText color="secondary">
        Your backup includes everyone, their details, notes and photos. It&apos;s encrypted with a passphrase you choose,
        then you can save it anywhere: Files, a cloud drive, or another device.
      </AppText>
      <Card>
        <TextField
          label="Passphrase"
          value={pass}
          onChangeText={setPass}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="newPassword"
          placeholder={`At least ${MIN_PASSPHRASE_LENGTH} characters`}
        />
        {pass.length > 0 && (
          <AppText variant="small" style={{ color: t.tones[strength.tone].fg }}>
            {strength.message}
          </AppText>
        )}
        <TextField
          label="Confirm passphrase"
          value={confirm}
          onChangeText={setConfirm}
          secureTextEntry
          autoCapitalize="none"
          autoCorrect={false}
          textContentType="newPassword"
        />
        {mismatch && (
          <AppText variant="small" color="destructive">
            Passphrases don&apos;t match.
          </AppText>
        )}
      </Card>
      <Card style={{ backgroundColor: t.tones.caution.bg, borderColor: t.tones.caution.bg }}>
        <AppText style={{ color: t.tones.caution.fg }}>
          If you forget this passphrase, this backup can&apos;t be opened. Not by you, and not by anyone else.
        </AppText>
      </Card>
      <Button title={busy ? 'Encrypting…' : 'Create backup'} icon="upload" onPress={run} disabled={!canSubmit} loading={busy} />
      {busy && (
        <AppText variant="small" color="muted" style={{ textAlign: 'center' }}>
          This can take a few seconds.
        </AppText>
      )}
    </FormScroll>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl * 2 },
});
