import { router, Stack } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';

import { type TabDef, TabBar } from '@/components/TabBar';
import { useHideTabBar } from '@/components/TabStack';
import { HeaderTextButton, IconButton } from '@/components/ui';
import { useDbQuery } from '@/db/live';
import { hasCalendarLinks } from '@/db/repo/calendars';
import { getProfileHeader } from '@/db/repo/people';
import { listPhotos } from '@/db/repo/photos';
import { type EditorHandle, guardDiscard, useUnsavedChangesGuard } from '@/features/editing';
import { CalendarTab } from '@/features/person/CalendarTab';
import { DietDisplay, DietEditor } from '@/features/person/DietTab';
import { InfoDisplay, InfoEditor } from '@/features/person/InfoTab';
import { MembersTab } from '@/features/person/MembersTab';
import { NotesTab } from '@/features/person/NotesTab';
import { changeAvatar, PhotosTab } from '@/features/person/PhotosTab';
import { ProfileHeader } from '@/features/person/ProfileHeader';
import { focusFrom } from '@/lib/avatarFocus';

type TabKey = 'info' | 'diet' | 'members' | 'calendar' | 'notes' | 'photos';
const EDITABLE: TabKey[] = ['info', 'diet'];

/**
 * A person's (or your own) profile: header, tabs, and Edit/Save + Settings in the navigation
 * bar. Used by /person/[id] (in each tab's stack) and the Me tab. `isSelf` hides "Delete".
 * The bottom tab bar is hidden while editing.
 */
export function PersonView({ id, isSelf = false }: { id: string; isSelf?: boolean }) {
  const header = useDbQuery(() => getProfileHeader(id), id);
  const hasPhotos = useDbQuery(() => listPhotos(id).length > 0, id);
  const hasCalendar = useDbQuery(() => hasCalendarLinks(id), id);
  const [tab, setTab] = useState<TabKey>('info');
  const [editing, setEditing] = useState(false);
  const [deleted, setDeleted] = useState(false);
  const editor = useRef<EditorHandle>(null);

  useUnsavedChangesGuard(editing && !deleted, editor);
  useHideTabBar(editing);

  useEffect(() => {
    if (deleted) router.back();
  }, [deleted]);

  const isPlural = header?.profile.isPlural ?? false;
  const term = header?.profile.membersTerm || 'Members';
  const tabs: TabDef<TabKey>[] = [
    { key: 'info', title: 'Info' },
    { key: 'diet', title: 'Food' },
    ...(isPlural ? [{ key: 'members' as const, title: term }] : []),
    // Only once a calendar is connected (in Info).
    ...(hasCalendar ? [{ key: 'calendar' as const, title: 'Calendar' }] : []),
    { key: 'notes', title: 'Notes' },
    { key: 'photos', title: 'Photos' },
  ];
  // If the members or calendar tab disappears, fall back to Info.
  const activeTab = tabs.some((x) => x.key === tab) ? tab : 'info';

  if (!header) return null;

  const switchTab = (k: TabKey) => {
    if (k === activeTab) return;
    if (editing) {
      guardDiscard(editor, () => {
        setEditing(false);
        setTab(k);
      });
    } else setTab(k);
  };

  const save = () => {
    void Promise.resolve(editor.current?.save()).then((ok) => {
      if (ok) setEditing(false);
    });
  };

  const onAvatarPress = () =>
    changeAvatar(
      id,
      {
        photoId: header.profile.avatarPhotoId,
        file: header.avatarFile,
        focus: focusFrom(header.profile.avatarFocusX, header.profile.avatarFocusY),
      },
      hasPhotos,
      () => switchTab('photos'),
    );

  return (
    <View style={{ flex: 1 }}>
      <Stack.Screen
        options={{
          title: editing ? `Edit ${tabs.find((x) => x.key === activeTab)?.title.toLowerCase()}` : '',
          headerLeft: editing
            ? () => <HeaderTextButton title="Cancel" onPress={() => guardDiscard(editor, () => setEditing(false))} />
            : undefined,
          headerRight: () =>
            editing ? (
              <HeaderTextButton title="Save" strong onPress={save} />
            ) : (
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {EDITABLE.includes(activeTab) && (
                  <IconButton
                    icon="edit"
                    label={`Edit ${tabs.find((x) => x.key === activeTab)?.title.toLowerCase()}`}
                    onPress={() => setEditing(true)}
                  />
                )}
                <IconButton
                  icon="share"
                  label={isSelf ? 'Share your profile' : `Share ${header.profile.name}`}
                  onPress={() => router.push({ pathname: '/share/send', params: { ids: id } })}
                />
                <IconButton icon="settings" label="Settings" onPress={() => router.push('/settings')} />
              </View>
            ),
          gestureEnabled: !editing,
        }}
      />
      {!editing && (
        <>
          <ProfileHeader data={header} onAvatarPress={onAvatarPress} />
          <TabBar tabs={tabs} active={activeTab} onChange={switchTab} />
        </>
      )}
      <View style={{ flex: 1 }}>
        {activeTab === 'info' &&
          (editing ? (
            <InfoEditor
              personId={id}
              editorRef={editor}
              onSaved={() => {}}
              onDeleted={isSelf ? undefined : () => setDeleted(true)}
            />
          ) : (
            <InfoDisplay personId={id} onEdit={() => setEditing(true)} />
          ))}
        {activeTab === 'diet' && (editing ? <DietEditor profileId={id} editorRef={editor} /> : <DietDisplay profileId={id} onEdit={() => setEditing(true)} />)}
        {activeTab === 'members' && <MembersTab personId={id} term={term} />}
        {activeTab === 'calendar' && <CalendarTab profileId={id} />}
        {activeTab === 'notes' && <NotesTab profileId={id} />}
        {activeTab === 'photos' && <PhotosTab profileId={id} />}
      </View>
    </View>
  );
}
