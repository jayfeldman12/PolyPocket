/** Small shared building blocks. Kept deliberately plain so screens stay readable. */
import type { ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  type PressableProps,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  type TextInputProps,
  type TextProps,
  type TextStyle,
  View,
  type ViewStyle,
  type StyleProp,
} from 'react-native';

import { chipBackground, readableChipText, textOnSolid } from '@/lib/labelColors';
import { font, radius, space, type Tone, useTheme } from '@/theme';

import { Icon, type IconKey } from './Icon';

export function AppText({
  variant = 'body',
  color,
  style,
  ...props
}: TextProps & { variant?: keyof typeof font; color?: 'primary' | 'secondary' | 'muted' | 'accent' | 'destructive' }) {
  const t = useTheme();
  const c =
    color === 'secondary'
      ? t.textSecondary
      : color === 'muted'
        ? t.textMuted
        : color === 'accent'
          ? t.accent
          : color === 'destructive'
            ? t.destructive
            : t.text;
  return <Text {...props} style={[font[variant], { color: c }, style]} />;
}

type ButtonKind = 'primary' | 'secondary' | 'destructive' | 'plain';

export function Button({
  title,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  loading,
  style,
  accessibilityLabel,
}: {
  title: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: IconKey;
  disabled?: boolean;
  loading?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const t = useTheme();
  const bg =
    kind === 'primary' ? t.accent : kind === 'secondary' ? t.accentSoft : kind === 'destructive' ? t.tones.danger.bg : 'transparent';
  const fg =
    kind === 'primary' ? t.onAccent : kind === 'destructive' ? t.destructive : t.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? title}
      accessibilityState={{ disabled: disabled || loading }}
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: bg, opacity: disabled ? 0.45 : pressed ? 0.75 : 1 },
        style,
      ]}>
      {loading ? (
        <ActivityIndicator color={fg} />
      ) : (
        <>
          {icon && <Icon name={icon} size={18} color={fg} />}
          <Text style={[font.bodyStrong, { color: fg }]}>{title}</Text>
        </>
      )}
    </Pressable>
  );
}

export function IconButton({
  icon,
  onPress,
  label,
  color,
  size = 22,
  style,
  disabled,
}: {
  icon: IconKey;
  onPress: () => void;
  label: string;
  color?: string;
  size?: number;
  style?: StyleProp<ViewStyle>;
  disabled?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      hitSlop={10}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.iconButton, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }, style]}>
      <Icon name={icon} size={size} color={color ?? t.accent} />
    </Pressable>
  );
}

/** Text button for navigation headers (Cancel / Save). */
export function HeaderTextButton({
  title,
  onPress,
  strong,
  disabled,
}: {
  title: string;
  onPress: () => void;
  strong?: boolean;
  disabled?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={12}
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => ({
        opacity: disabled ? 0.4 : pressed ? 0.6 : 1,
        paddingHorizontal: space.sm,
        minHeight: 44,
        justifyContent: 'center',
      })}>
      <Text style={[strong ? font.bodyStrong : font.body, { color: t.accent }]}>{title}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  return <View style={[styles.card, { backgroundColor: t.surface, borderColor: t.border }, style]}>{children}</View>;
}

export function Section({
  title,
  children,
  right,
  style,
}: {
  title?: string;
  children: ReactNode;
  right?: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[{ gap: space.sm }, style]}>
      {(title || right) && (
        <View style={styles.sectionHeader}>
          {title ? (
            <AppText variant="section" color="secondary" accessibilityRole="header">
              {title}
            </AppText>
          ) : (
            <View />
          )}
          {right}
        </View>
      )}
      {children}
    </View>
  );
}

export function Divider() {
  const t = useTheme();
  return <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: t.border }} />;
}

export function TextField({
  label,
  style,
  inputStyle,
  ...props
}: TextInputProps & { label?: string; inputStyle?: StyleProp<TextStyle> }) {
  const t = useTheme();
  return (
    <View style={[{ gap: space.xs }, style as StyleProp<ViewStyle>]}>
      {label && (
        <AppText variant="small" color="secondary">
          {label}
        </AppText>
      )}
      <TextInput
        placeholderTextColor={t.textMuted}
        accessibilityLabel={label}
        {...props}
        style={[
          styles.input,
          font.body,
          { color: t.text, backgroundColor: t.surfaceAlt },
          props.multiline && { minHeight: 80, textAlignVertical: 'top', paddingTop: space.md },
          inputStyle,
        ]}
      />
    </View>
  );
}

export function Chip({
  label,
  tone,
  color,
  onPress,
  onLongPress,
  selected,
  leading,
  trailing,
  accessibilityLabel,
  small,
}: {
  label: string;
  tone?: Tone;
  /** Custom #RRGGBB color (labels). */
  color?: string | null;
  onPress?: PressableProps['onPress'];
  onLongPress?: PressableProps['onLongPress'];
  selected?: boolean;
  leading?: ReactNode;
  trailing?: ReactNode;
  accessibilityLabel?: string;
  small?: boolean;
}) {
  const t = useTheme();
  let bg = t.surfaceAlt;
  let fg = t.textSecondary;
  if (tone) {
    bg = t.tones[tone].bg;
    fg = t.tones[tone].fg;
  } else if (color) {
    bg = chipBackground(color, t.surface);
    fg = readableChipText(color, t.surface, t.dark);
  }
  if (selected) {
    bg = color ?? t.accent;
    fg = color ? textOnSolid(color) : t.onAccent;
  }
  const content = (
    <>
      {leading}
      <Text
        numberOfLines={1}
        style={[small ? font.small : { fontSize: 14 }, { color: fg, fontWeight: '600' }]}>
        {label}
      </Text>
      {trailing}
    </>
  );
  const style = [styles.chip, small && styles.chipSmall, { backgroundColor: bg }];
  if (!onPress && !onLongPress) {
    return (
      <View style={style} accessibilityLabel={accessibilityLabel}>
        {content}
      </View>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected }}
      onPress={onPress}
      onLongPress={onLongPress}
      style={({ pressed }) => [style, { opacity: pressed ? 0.7 : 1 }]}>
      {content}
    </Pressable>
  );
}

export function ToggleRow({
  label,
  description,
  value,
  onValueChange,
}: {
  label: string;
  description?: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
}) {
  const t = useTheme();
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1, gap: 2 }}>
        <AppText>{label}</AppText>
        {description && (
          <AppText variant="small" color="secondary">
            {description}
          </AppText>
        )}
      </View>
      <Switch
        accessibilityLabel={label}
        value={value}
        onValueChange={onValueChange}
        trackColor={{ true: t.accent, false: t.border }}
        thumbColor={Platform.OS === 'android' ? (value ? t.accentSoft : t.surface) : undefined}
      />
    </View>
  );
}

export function ListRow({
  title,
  subtitle,
  icon,
  onPress,
  right,
  destructive,
}: {
  title: string;
  subtitle?: string;
  icon?: IconKey;
  onPress?: () => void;
  right?: ReactNode;
  destructive?: boolean;
}) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole={onPress ? 'button' : undefined}
      onPress={onPress}
      disabled={!onPress}
      style={({ pressed }) => [styles.listRow, { opacity: pressed ? 0.6 : 1 }]}>
      {icon && <Icon name={icon} size={20} color={destructive ? t.destructive : t.accent} />}
      <View style={{ flex: 1, gap: 2 }}>
        <AppText color={destructive ? 'destructive' : 'primary'}>{title}</AppText>
        {subtitle && (
          <AppText variant="small" color="secondary">
            {subtitle}
          </AppText>
        )}
      </View>
      {right ?? (onPress && !destructive ? <Icon name="chevron" size={16} color={t.textMuted} /> : null)}
    </Pressable>
  );
}

export function EmptyState({ emoji, title, body, action }: { emoji: string; title: string; body?: string; action?: ReactNode }) {
  return (
    <View style={styles.empty}>
      <Text style={{ fontSize: 48 }}>{emoji}</Text>
      <AppText variant="heading" style={{ textAlign: 'center' }}>
        {title}
      </AppText>
      {body && (
        <AppText color="secondary" style={{ textAlign: 'center' }}>
          {body}
        </AppText>
      )}
      {action}
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 48,
    borderRadius: radius.md,
    paddingHorizontal: space.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: space.sm,
  },
  // At least 44pt square (the platform minimum touch target), plus hitSlop around it.
  iconButton: { minWidth: 44, minHeight: 44, padding: space.xs, alignItems: 'center', justifyContent: 'center' },
  card: {
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    padding: space.lg,
    gap: space.md,
  },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: space.xs },
  input: {
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    minHeight: 48,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.xs,
    paddingHorizontal: space.md,
    paddingVertical: 6,
    borderRadius: radius.pill,
    maxWidth: '100%',
  },
  chipSmall: { paddingHorizontal: space.sm, paddingVertical: 2 },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 48, paddingVertical: space.sm },
  empty: { alignItems: 'center', gap: space.md, padding: space.xxl },
});
