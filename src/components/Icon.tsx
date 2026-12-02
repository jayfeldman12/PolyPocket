import { type AndroidSymbol, type SFSymbol, SymbolView } from 'expo-symbols';
import type { ColorValue, StyleProp, ViewStyle } from 'react-native';

const ICONS = {
  add: { ios: 'plus', android: 'add' },
  edit: { ios: 'pencil', android: 'edit' },
  delete: { ios: 'trash', android: 'delete' },
  close: { ios: 'xmark', android: 'close' },
  check: { ios: 'checkmark', android: 'check' },
  chevron: { ios: 'chevron.right', android: 'chevron_right' },
  drag: { ios: 'line.3.horizontal', android: 'drag_indicator' },
  search: { ios: 'magnifyingglass', android: 'search' },
  people: { ios: 'person.2.fill', android: 'group' },
  person: { ios: 'person.fill', android: 'person' },
  settings: { ios: 'gearshape.fill', android: 'settings' },
  camera: { ios: 'camera.fill', android: 'photo_camera' },
  photos: { ios: 'photo.on.rectangle', android: 'photo_library' },
  copy: { ios: 'doc.on.doc', android: 'content_copy' },
  warning: { ios: 'exclamationmark.triangle.fill', android: 'warning' },
  lock: { ios: 'lock.fill', android: 'lock' },
  info: { ios: 'info.circle', android: 'info' },
  more: { ios: 'ellipsis', android: 'more_horiz' },
  upload: { ios: 'square.and.arrow.up', android: 'upload' },
  download: { ios: 'square.and.arrow.down', android: 'download' },
  label: { ios: 'tag.fill', android: 'sell' },
  palette: { ios: 'paintpalette.fill', android: 'palette' },
  star: { ios: 'star.fill', android: 'star' },
  rearrange: { ios: 'wand.and.stars', android: 'auto_fix_high' },
  reorder: { ios: 'arrow.up.arrow.down', android: 'swap_vert' },
  calendar: { ios: 'calendar', android: 'calendar_month' },
  share: { ios: 'square.and.arrow.up', android: 'share' },
  bell: { ios: 'bell.fill', android: 'notifications' },
  bellOff: { ios: 'bell.slash', android: 'notifications_off' },
  back: { ios: 'chevron.left', android: 'chevron_left' },
  // Field types
  text: { ios: 'textformat', android: 'badge' },
  longText: { ios: 'text.alignleft', android: 'description' },
  number: { ios: 'number', android: '123' },
  date: { ios: 'calendar', android: 'cake' },
  phone: { ios: 'phone.fill', android: 'call' },
  message: { ios: 'message.fill', android: 'sms' },
  address: { ios: 'map.fill', android: 'map' },
  email: { ios: 'envelope.fill', android: 'mail' },
  url: { ios: 'link', android: 'link' },
  home: { ios: 'house.fill', android: 'home' },
  cake: { ios: 'birthday.cake.fill', android: 'cake' },
  food: { ios: 'fork.knife', android: 'restaurant' },
  cup: { ios: 'cup.and.saucer.fill', android: 'local_cafe' },
} satisfies Record<string, { ios: SFSymbol; android: AndroidSymbol }>;

export type IconKey = keyof typeof ICONS;

export function Icon({
  name,
  size = 20,
  color,
  style,
}: {
  name: IconKey;
  size?: number;
  color: ColorValue;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <SymbolView
      name={ICONS[name]}
      size={size}
      tintColor={color}
      style={[{ width: size, height: size }, style]}
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
