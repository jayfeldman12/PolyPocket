import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/Avatar';
import { AppText, Chip } from '@/components/ui';
import type { ProfileHeader as HeaderData } from '@/db/repo/people';
import { focusFrom } from '@/lib/avatarFocus';
import { space } from '@/theme';

export function ProfileHeader({ data, onAvatarPress }: { data: HeaderData; onAvatarPress: () => void }) {
  const p = data.profile;
  return (
    <View style={styles.header}>
      <Pressable
        onPress={onAvatarPress}
        accessibilityRole="button"
        accessibilityLabel="Change profile picture">
        <Avatar
          name={p.name}
          emoji={p.emoji}
          photoFile={data.avatarThumb}
          focus={focusFrom(p.avatarFocusX, p.avatarFocusY)}
          size={72}
        />
      </Pressable>
      <View style={{ flex: 1, gap: space.xs }}>
        <AppText variant="heading" numberOfLines={2}>
          {p.name}
          {data.avatarThumb && p.emoji ? ` ${p.emoji}` : ''}
        </AppText>
        {p.pronouns && <AppText color="secondary">{p.pronouns}</AppText>}
        {data.labels.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.labels}>
            {data.labels.map((l) => (
              <Chip key={l.id} small label={l.name} color={l.color} />
            ))}
          </ScrollView>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: space.lg, paddingHorizontal: space.lg, paddingVertical: space.md },
  labels: { gap: space.xs },
});
