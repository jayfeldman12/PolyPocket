import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { HeaderTextButton } from '@/components/ui';
import { type EditorHandle, useUnsavedChangesGuard } from '@/features/editing';
import { InfoEditor } from '@/features/person/InfoTab';

export default function NewPersonScreen() {
  const editor = useRef<EditorHandle>(null);
  const [savedId, setSavedId] = useState<string | null>(null);
  useUnsavedChangesGuard(savedId === null, editor);

  // Navigate only after the guard above has been released by the re-render. Every tab has its
  // own copy of the profile screen, and this screen sits above the tabs, so name the People
  // tab's copy: a bare /person/[id] would land in whichever tab's copy the router finds first.
  useEffect(() => {
    if (!savedId) return;
    // Close this sheet, then open them like tapping them in the list (so People is underneath).
    router.dismiss();
    router.push({ pathname: '/(tabs)/(people)/person/[id]', params: { id: savedId } });
  }, [savedId]);

  return (
    <>
      <Stack.Screen
        options={{
          // iOS can't intercept the swipe-to-dismiss gesture, so disable it; Cancel asks first.
          gestureEnabled: false,
          headerLeft: () => <HeaderTextButton title="Cancel" onPress={() => router.back()} />,
          headerRight: () => <HeaderTextButton title="Save" strong onPress={() => editor.current?.save()} />,
        }}
      />
      <InfoEditor personId={null} editorRef={editor} onSaved={setSavedId} />
    </>
  );
}
