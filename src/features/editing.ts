/**
 * Contract between a screen's header (Edit / Cancel / Save) and the editor it hosts.
 * The editor fills in the ref; the screen calls it. Keeps drafts local to the editor.
 */
import { usePreventRemove } from 'expo-router';
import { type RefObject, useImperativeHandle } from 'react';
import { Alert } from 'react-native';

export interface EditorHandle {
  isDirty(): boolean;
  /**
   * Persists the draft. Resolves false (after telling the user why) if it can't be saved.
   * May be async (e.g. storing a newly picked photo).
   */
  save(): boolean | Promise<boolean>;
}

export type EditorRef = RefObject<EditorHandle | null>;

export function useEditorHandle(ref: EditorRef | undefined, handle: EditorHandle) {
  // No deps: the handle closes over the latest draft, so refresh it every render.
  useImperativeHandle(ref, () => handle);
}

export function confirmDiscard(onDiscard: () => void) {
  Alert.alert('Discard changes?', "Your edits haven't been saved.", [
    { text: 'Keep editing', style: 'cancel' },
    { text: 'Discard', style: 'destructive', onPress: onDiscard },
  ]);
}

/** Runs `then` immediately if nothing changed, otherwise after the user confirms discarding. */
export function guardDiscard(ref: EditorRef, then: () => void) {
  if (ref.current?.isDirty()) confirmDiscard(then);
  else then();
}

/** Blocks back navigation (button, swipe, hardware back) while there are unsaved edits. */
export function useUnsavedChangesGuard(active: boolean, ref: EditorRef) {
  // `repeat()` turns the guard off and then replays the navigation. Re-dispatching the action
  // ourselves would hit the still-active guard again and loop ("Maximum update depth exceeded").
  usePreventRemove(active, ({ repeat }) => guardDiscard(ref, repeat));
}
