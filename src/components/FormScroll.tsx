/**
 * Scroll view for screens with text fields. Keeps the focused field above the keyboard and
 * lets you scroll to the bottom while the keyboard is open, on both platforms.
 *
 * `reorderable` swaps in react-native-reorderable-list's ScrollViewContainer so nested
 * drag-to-reorder lists (labels, custom fields, orders) keep working inside the form.
 */
import type { ComponentProps } from 'react';
import { KeyboardAwareScrollView } from 'react-native-keyboard-controller';
import { ScrollViewContainer } from 'react-native-reorderable-list';

type Props = ComponentProps<typeof KeyboardAwareScrollView> & { reorderable?: boolean };

export function FormScroll({ reorderable, ...props }: Props) {
  return (
    <KeyboardAwareScrollView
      bottomOffset={24}
      keyboardShouldPersistTaps="handled"
      {...(reorderable
        ? { ScrollViewComponent: ScrollViewContainer as unknown as Props['ScrollViewComponent'] }
        : {})}
      {...props}
    />
  );
}
