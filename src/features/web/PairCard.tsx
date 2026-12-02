/** Bottom card for a tapped line: every connection between the two people. */
import { router } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { ConnectionGlyph } from '@/components/HalfArrows';
import { AppText, Button, Card, Divider, IconButton } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { listConnectionsBetween } from '@/db/repo/connections';
import { connectionA11yLabel, openConnection } from '@/features/person/ConnectionsSection';
import type { WebNode, WebPair } from '@/lib/web/graph';
import { space, useTheme } from '@/theme';

export function openProfile(node: WebNode) {
  if (node.isSelf) router.navigate('/me');
  else router.push({ pathname: '/person/[id]', params: { id: node.id } });
}

function Person({ node }: { node: WebNode }) {
  return (
    <View style={styles.person}>
      <Avatar name={node.name} emoji={node.emoji} photoFile={node.avatarThumb} focus={node.avatarFocus} size={36} />
      <AppText variant="small" numberOfLines={1} style={{ maxWidth: 90 }}>
        {node.isSelf ? 'You' : node.name}
      </AppText>
    </View>
  );
}

/** `a` is shown on the left (pass whichever of the pair is further left on screen). */
export function PairCard({ pair, a, b, onClose }: { pair: WebPair; a: WebNode; b: WebNode; onClose: () => void }) {
  const t = useTheme();
  const connections = useDbQuery(() => listConnectionsBetween(a.id, b.id), `${a.id}|${b.id}`);
  const implied = pair.edges.find((e) => e.implied);
  // An implied line always runs from Me to the person whose labels it comes from.
  const labelOwner = implied ? (a.isSelf ? b : a) : null;

  return (
    <Card style={styles.card}>
      <View style={styles.header}>
        <Person node={a} />
        <AppText color="muted" style={{ flex: 1, textAlign: 'center' }}>
          {connections.length === 1 ? '1 connection' : connections.length > 1 ? `${connections.length} connections` : ''}
        </AppText>
        <Person node={b} />
        <IconButton icon="close" label="Close" onPress={onClose} size={18} color={t.textSecondary} />
      </View>
      <ScrollView style={{ maxHeight: 220 }} contentContainerStyle={{ paddingVertical: space.xs }}>
        {connections.map((c, i) => (
          <View key={c.id}>
            {i > 0 && <Divider />}
            <Pressable
              onPress={() => openConnection(a.id, c.id)}
              accessibilityRole="button"
              accessibilityLabel={`${a.isSelf ? 'You' : a.name} and ${connectionA11yLabel(c)}`}
              style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
              <ConnectionGlyph
                mutual={c.mutual}
                tentative={c.tentative}
                top={c.outLabel}
                bottom={c.mutual ? null : c.inLabel}
                width={140}
              />
              <AppText color="muted" style={{ marginLeft: 'auto' }}>
                Edit
              </AppText>
            </Pressable>
          </View>
        ))}
        {implied && labelOwner && (
          <Pressable
            onPress={() => openProfile(labelOwner)}
            accessibilityRole="button"
            accessibilityLabel={`${implied.ab?.name}, from ${labelOwner.name}'s labels`}
            style={({ pressed }) => [styles.row, { opacity: pressed ? 0.6 : 1 }]}>
            <ConnectionGlyph mutual tentative={false} top={implied.ab} bottom={null} width={140} />
            <AppText variant="small" color="muted" style={{ flex: 1, textAlign: 'right' }} numberOfLines={2}>
              From {labelOwner.name}&apos;s labels
            </AppText>
          </Pressable>
        )}
      </ScrollView>
      <Button
        title="Add connection"
        kind="secondary"
        icon="add"
        onPress={() => router.push({ pathname: '/connection/edit', params: { from: a.id, to: b.id } })}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.sm },
  header: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  person: { alignItems: 'center', gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
});
