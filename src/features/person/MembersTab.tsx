import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import ReorderableList, { reorderItems, useReorderableDrag } from 'react-native-reorderable-list';

import { Avatar } from '@/components/Avatar';
import { Icon } from '@/components/Icon';
import { AppText, Button, EmptyState } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { listMembers, reorderMembers } from '@/db/repo/people';
import type { Profile } from '@/db/schema';
import { firstLine } from '@/lib/text';
import { radius, space, useTheme } from '@/theme';

function MemberRow({ member, personId }: { member: Profile; personId: string }) {
  const t = useTheme();
  const drag = useReorderableDrag();
  return (
    <Pressable
      onPress={() => router.push({ pathname: '/person/[id]/member/[memberId]', params: { id: personId, memberId: member.id } })}
      onLongPress={drag}
      delayLongPress={250}
      accessibilityRole="button"
      accessibilityHint="Long press to reorder"
      style={({ pressed }) => [styles.row, { backgroundColor: t.surface, borderColor: t.border, opacity: pressed ? 0.8 : 1 }]}>
      <Avatar name={member.name} emoji={member.emoji} size={40} />
      <View style={{ flex: 1, gap: 2 }}>
        <AppText variant="bodyStrong" numberOfLines={1}>
          {member.name}
          {member.pronouns ? (
            <AppText variant="small" color="secondary">
              {'  '}
              {member.pronouns}
            </AppText>
          ) : null}
        </AppText>
        {member.description && (
          <AppText variant="small" color="secondary" numberOfLines={1}>
            {firstLine(member.description)}
          </AppText>
        )}
      </View>
      <Icon name="chevron" size={16} color={t.textMuted} />
    </Pressable>
  );
}

export function MembersTab({ personId, term }: { personId: string; term: string }) {
  const members = useDbQuery(() => listMembers(personId), personId);
  const add = () => router.push({ pathname: '/person/[id]/member/[memberId]', params: { id: personId, memberId: 'new' } });

  if (members.length === 0) {
    return (
      <EmptyState
        emoji="🫂"
        title={`No ${term.toLowerCase()} yet`}
        body="Add each member with their name, pronouns, and a description."
        action={<Button title={`Add to ${term.toLowerCase()}`} icon="add" onPress={add} />}
      />
    );
  }

  return (
    <ReorderableList
      data={members}
      keyExtractor={(m) => m.id}
      onReorder={({ from, to }) => reorderMembers(reorderItems(members, from, to).map((m) => m.id))}
      renderItem={({ item }) => <MemberRow member={item} personId={personId} />}
      contentContainerStyle={styles.content}
      ItemSeparatorComponent={() => <View style={{ height: space.sm }} />}
      ListHeaderComponent={
        <View style={{ marginBottom: space.md }}>
          <Button title={`Add to ${term.toLowerCase()}`} kind="secondary" icon="add" onPress={add} />
        </View>
      }
      ListFooterComponent={
        <AppText variant="small" color="muted" style={{ textAlign: 'center', marginTop: space.lg }}>
          Long press and drag to reorder.
        </AppText>
      }
    />
  );
}

const styles = StyleSheet.create({
  content: { padding: space.lg, paddingBottom: space.xxl * 2 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    padding: space.md,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
  },
});
