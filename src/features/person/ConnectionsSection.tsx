import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { ConnectionGlyph } from '@/components/HalfArrows';
import { AppText, Button, Card, Divider, Section } from '@/components/ui';
import { type ConnectionView, listConnectionsFor } from '@/db/repo/connections';
import { useDbQuery } from '@/db/live';
import { space } from '@/theme';

export function connectionA11yLabel(c: ConnectionView): string {
  const state = c.tentative ? ', tentative' : '';
  return c.mutual
    ? `${c.other.name}: ${c.outLabel?.name ?? 'connected'}${state}`
    : `${c.other.name}: to them ${c.outLabel?.name ?? 'unlabeled'}, from them ${c.inLabel?.name ?? 'unlabeled'}${state}`;
}

export function openConnection(fromId: string, connectionId: string) {
  router.push({ pathname: '/connection/edit', params: { from: fromId, id: connectionId } });
}

/** Opens the other person's profile (yours is the Me tab). */
function openPerson(other: ConnectionView['other']) {
  if (other.kind === 'self') router.navigate('/me');
  else router.push({ pathname: '/person/[id]', params: { id: other.id } });
}

/** The line opens the connection; the picture and name open the other person. */
function ConnectionRow({ c, fromId }: { c: ConnectionView; fromId: string }) {
  const name = c.other.kind === 'self' ? 'You' : c.other.name;
  return (
    <View style={styles.row}>
      <Pressable
        onPress={() => openConnection(fromId, c.id)}
        accessibilityRole="button"
        accessibilityLabel={`${connectionA11yLabel(c)}. Edit connection`}
        hitSlop={{ top: 8, bottom: 8 }}
        style={({ pressed }) => [styles.glyph, { opacity: pressed ? 0.6 : 1 }]}>
        <ConnectionGlyph mutual={c.mutual} tentative={c.tentative} top={c.outLabel} bottom={c.mutual ? null : c.inLabel} />
      </Pressable>
      <Pressable
        onPress={() => openPerson(c.other)}
        accessibilityRole="button"
        accessibilityLabel={`Open ${name}`}
        style={({ pressed }) => [styles.person, { opacity: pressed ? 0.6 : 1 }]}>
        <Avatar name={c.other.name} emoji={c.other.emoji} photoFile={c.other.avatarThumb} focus={c.other.avatarFocus} size={40} />
        <AppText variant="bodyStrong" style={{ flex: 1 }} numberOfLines={1}>
          {name}
        </AppText>
      </Pressable>
    </View>
  );
}

/** Connections to other people, shown on the Info tab. Edited in place (not part of Edit mode). */
export function ConnectionsSection({ profileId }: { profileId: string }) {
  const connections = useDbQuery(() => listConnectionsFor(profileId), profileId);
  return (
    <Section title="Connections">
      {connections.length > 0 && (
        <Card style={{ gap: 0, paddingVertical: space.sm }}>
          {connections.map((c, i) => (
            <View key={c.id}>
              {i > 0 && <Divider />}
              <ConnectionRow c={c} fromId={profileId} />
            </View>
          ))}
        </Card>
      )}
      <Button
        title="Add connection"
        kind="secondary"
        icon="people"
        onPress={() => router.push({ pathname: '/connection/edit', params: { from: profileId } })}
      />
    </Section>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  glyph: { paddingVertical: space.sm, minHeight: 56, justifyContent: 'center' },
  person: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm, minHeight: 56 },
});
