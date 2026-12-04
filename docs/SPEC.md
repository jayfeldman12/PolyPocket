# PolyPocket — Product & Technical Spec

_Status: v0.2 · 2026-11-27 · MVP in development_

PolyPocket is a cross-platform (iOS + Android) React Native app for keeping track of the people in your life (friends, partners, metamours, family): who they are, what they eat, what they're called, and the things you want to remember about them.

---

## 1. Principles

1. **Local only.** All data lives on the device. The app makes no network requests and includes no analytics, crash reporting or other SDKs that phone home.
2. **Private at rest.** The database is encrypted. Its key lives in the platform's secure store (iOS Keychain, Android Keystore) and never leaves the device.
3. **Never lose data silently.** Since there is no server copy, every schema change goes through a tested migration, and users get an easy way to make encrypted backups.
4. **Respectful by default.** Names and pronouns are free text. Plural systems are first-class and use their own terminology.
5. **One profile model.** People, system members and (later) the user's own profile share the same underlying profile structure and UI components.

---

## 2. Tech stack

| Concern | Choice |
|---|---|
| Framework | Expo (latest stable SDK), development builds with prebuild (not Expo Go, because SQLCipher needs native code) |
| Language | TypeScript, `strict` mode |
| Navigation | Expo Router |
| Database | `expo-sqlite` with SQLCipher enabled (`useSQLCipher` config plugin) |
| ORM / migrations | Drizzle ORM + drizzle-kit generated migrations, applied with Drizzle's expo-sqlite migrator |
| Reactive data | `useDbQuery` (src/db/live.ts): synchronous queries that re-run after any write made through a repo function |
| UI state | Zustand (data version, action sheet, transient UI); edit drafts are local component state |
| Secure key storage | `expo-secure-store` |
| Gestures / animation | `react-native-gesture-handler`, `react-native-reanimated` |
| Drag to reorder | `react-native-reorderable-list` |
| Person tabs | Custom scrollable pill tab bar (src/components/TabBar.tsx) |
| Emoji input | The system keyboard's emoji panel, in a one-emoji text box (src/components/EmojiField.tsx, src/lib/emoji.ts) |
| Icons | `expo-symbols` (SF Symbols on iOS, Material Symbols on Android) |
| Photos | `expo-image-picker`, `expo-image-manipulator`, `expo-image`, `expo-file-system` |
| Export / import | `expo-sharing`, `expo-document-picker`, `expo-crypto` (native AES-256-GCM), `fflate` (zip) |
| Key derivation | Local native module `modules/polypocket-native` (CommonCrypto / `javax.crypto.Mac`), falling back to `@noble/hashes` |
| Validation | `zod` + `drizzle-zod` (import payloads) |
| Clipboard | `expo-clipboard` |

**Dependency rule:** before adding a library, check that it makes no network calls and has no telemetry. This matters most for anything touching images, fonts or crash handling.

---

## 3. Storage & security

### 3.1 Database encryption

- A single SQLCipher database, `polypocket.db`, lives in the app's private storage.
- The key is 32 random bytes from a secure RNG, stored hex-encoded in `expo-secure-store` with `keychainAccessible: AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY`. This keeps it off iCloud Keychain sync and out of device migration. It also leaves the key available to background tasks after the first unlock, which future features may need.
- The key is applied with `PRAGMA key` right after the database opens, before any other statement.

### 3.2 Key lifecycle on launch

| Key in secure store? | DB file exists? | Meaning | Action |
|---|---|---|---|
| Yes | Yes | Normal launch | Open DB with key |
| No | No | First install | Generate key → save → create DB → run migrations |
| Yes | No | iOS reinstall (Keychain items outlive the app) | Discard stale key → treat as first install |
| No | Yes | Should not happen (e.g. a restored backup without its key) | Show a **"Can't unlock your data"** screen with two choices: restore from a backup file, or start fresh. Never delete the file without explicit confirmation. |
| Yes | Yes, but key fails | Corruption or key mismatch | Same screen as above |

**Uninstalling deletes all data on both platforms.** The only protection is an exported backup (§7). The app says so in Settings and in the backup reminder.

### 3.3 OS backups

- **Android:** `android.allowBackup: false` in `app.json`. Auto Backup could otherwise restore the DB file without its key, leaving it unreadable.
- **iOS:** set `NSURLIsExcludedFromBackupKey` on the DB directory and the photos directory, using the local module `modules/polypocket-native`, because `expo-file-system` doesn't expose it. The DB would be useless ciphertext in a backup anyway, but photos would not be, and leaving both out keeps device backups smaller.

### 3.4 Photos

- Photos are stored as files under `<documentDirectory>/photos/`, **not** inside the encrypted database: large blobs in SQLite hurt performance and memory. They rely on the OS's file encryption (iOS Data Protection, Android file-based encryption). They are not encrypted with the DB key. This is a deliberate trade-off.
- **Import pipeline:**
  1. Pick with `expo-image-picker` (library, multi-select; or camera) with `exif: false`. iOS uses PHPicker, so no full photo-library permission is needed.
  2. Re-encode with `expo-image-manipulator`: resize so the long edge is at most 2000px, JPEG quality ~0.8. Re-encoding drops EXIF, including GPS. **Verify this in a test**: imported files must contain no GPS tags.
  3. Generate a thumbnail with a 256px long edge.
  4. Write both files with UUID filenames and insert a `photo` row.
- Deleting a photo or profile removes its files. A startup sweep removes orphan files with no matching row.

### 3.5 Other privacy

- No app lock and no app-switcher blur (decided against for MVP).
- Opening an address, phone number, email or URL hands that value to another app (Maps, Phone, Mail, browser). This happens only when the user taps the action icon.
- **Calendars** (§8.4) are read from the phone's own calendar store, which the OS keeps synced; PolyPocket itself makes no network requests. PolyPocket only reads events. Read access is requested when you first connect a calendar; Android's calendar write permission is used for one thing only, switching on sync for a calendar you choose (§8.4), and is asked for at that moment. Events are read live and never copied into the database or backups.

---

## 4. Data model

All IDs are UUID v4 strings, generated on device. Every table has `created_at` and `updated_at` (ISO-8601 UTC). These support merging (§8.2) and sorting.

### 4.1 Tables

#### `profile`
Represents a person, a system member, or (later) the user themself.

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | UUID; stable across exports and sharing |
| `kind` | text | `person` \| `member` \| `self` (the user; exactly one, created at startup) |
| `parent_id` | text FK → profile, nullable | Set for `member`: the system they belong to |
| `name` | text, required | Single free-text field |
| `emoji` | text, nullable | One emoji (may be a multi-codepoint grapheme) |
| `pronouns` | text, nullable | Free text |
| `description` | text, nullable | Used by members in MVP |
| `is_plural` | integer (bool) | Person only. When false, the members tab is hidden but members are **kept**. |
| `members_term` | text, nullable | Person only. Custom name for the members tab, e.g. "Headmates". Defaults to "Members". |
| `avatar_photo_id` | text FK → photo, nullable | Profile picture |
| `avatar_focus_x`, `avatar_focus_y` | real, nullable | Focal point of the profile picture, 0–1 from the left/top (CSS `object-position` semantics). Null = centered. |
| `spice_tolerance` | integer, nullable | 0–5; null = unknown |
| `web_x`, `web_y` | real, nullable | Where the node sits in the web (§8.3). Null = not placed yet. |
| `sort_order` | real | Manual order among siblings (home list, or the members list within a system). New people go to the end, so by default the oldest is first. |

#### `label` and `profile_label`
| `label` | |
|---|---|
| `id` | text PK |
| `name` | text, unique (case-insensitive) |
| `color` | text `#RRGGBB`, nullable; chosen by the user from a 25-color palette (src/lib/labelColors.ts). New labels get the least-used color from a default sequence where each color is far around the wheel from the previous one; labels created in the same save never share a color. A label's color can also be changed while editing a person's labels (tap the label). Chip text is darkened/lightened as needed to reach WCAG AA contrast in both themes. |
| `is_relationship` | integer (bool), default true; "Describes a relationship": a person's relationship labels draw a Me line in the web (§8.3) |
| `sort_order` | real; the order labels are listed everywhere (filters, suggestions, Settings). New labels go last (oldest first by default); reorderable in Settings → Labels |

| `profile_label` | |
|---|---|
| `profile_id` | FK → profile |
| `label_id` | FK → label |
| `position` | integer; the first one is shown on the home row |

#### `connection`
A link between two profiles (people or Me), drawn in the web. See §8.3.

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | UUID |
| `a_profile_id`, `b_profile_id` | text FK → profile (cascade) | The two people; A is drawn on the left |
| `mutual` | integer (bool), default true | Same both ways: one label (`a_to_b_label_id`) |
| `tentative` | integer (bool), default false | Not settled yet: drawn dashed |
| `a_to_b_label_id`, `b_to_a_label_id` | text FK → label, nullable (set null) | Label pointing each way; `b_to_a` unused when mutual |

#### `field`
Typed fields shown on the Info tab, both built-in and custom.

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | Stable, so fields merge correctly when shared |
| `profile_id` | FK → profile | |
| `type` | text | See §4.2 |
| `label` | text | e.g. "Mobile", "Work", "Ring size", "Anniversary" |
| `value` | text (JSON) | Shape depends on type |
| `builtin_key` | text, nullable | `birthday` \| `home_address`. Built-in fields always show in edit mode and can be cleared but not deleted. |
| `position` | integer | Order on the Info tab |

#### `diet_item`
| Column | Type | Notes |
|---|---|---|
| `id` | text PK | |
| `profile_id` | FK → profile | |
| `category` | text | `food` \| `cuisine` \| `drink` |
| `name` | text | e.g. "Peanuts", "Thai", "Oat milk" |
| `level` | text | See §4.3 |
| `note` | text, nullable | e.g. "carries an EpiPen" |
| `position` | integer | |

#### `order_preference`
Drink and coffee orders, e.g. "Coffee: iced oat latte, extra shot".

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | |
| `profile_id` | FK → profile | |
| `label` | text | "Coffee", "Boba", "Bar" |
| `order_text` | text | |
| `position` | integer | |

#### `note`
| Column | Type | Notes |
|---|---|---|
| `id` | text PK | |
| `profile_id` | FK → profile | |
| `title` | text | May be empty; the list falls back to the first line of the body |
| `body` | text | Plain text |

#### `photo`
| Column | Type | Notes |
|---|---|---|
| `id` | text PK | |
| `profile_id` | FK → profile | |
| `file_name` | text | Relative to `photos/` |
| `thumb_file_name` | text | |
| `width`, `height` | integer | |
| `position` | integer | Gallery order |

#### `calendar_link`
A calendar on this phone that belongs to a profile (§8.4). Only the link is stored, never events.

| Column | Type | Notes |
|---|---|---|
| `id` | text PK | UUID |
| `profile_id` | text FK → profile (cascade) | Whose calendar it is |
| `calendar_id` | text, unique | The phone's id for the calendar. A calendar belongs to one person |
| `title`, `account` | text | Kept up to date; used to find the calendar again on another phone, where ids differ |
| `position` | integer | Display order |

#### `setting`
Key-value store: `key` text PK, `value` text (JSON). Holds things like `last_backup_at`, `backup_reminder_enabled` and `last_data_change_at`.

Foreign keys use `ON DELETE CASCADE` from `profile`, and `PRAGMA foreign_keys = ON` is set at open. Deleting a person deletes their members, fields, diet items, notes and photos. Photo files are cleaned up in the same operation.

### 4.2 Field types

| `type` | `value` shape | Display | Actions |
|---|---|---|---|
| `text` | `{ "text": string }` | Single line | Copy |
| `long_text` | `{ "text": string }` | Multi-line | Copy |
| `number` | `{ "number": number }` | Formatted number | Copy |
| `date` | `{ "month": 1-12, "day": 1-31, "year"?: number }` | "March 4" or "March 4, 1995 (age 31)" | Copy |
| `phone` | `{ "phone": string }` | As entered | 📞 Call (`tel:`), 💬 Text (`sms:`), Copy |
| `address` | `{ "address": string }` | Multi-line | 🗺️ Open in Maps, Copy |
| `email` | `{ "email": string }` | | ✉️ Email (`mailto:`), Copy |
| `url` | `{ "url": string }` | Hostname | 🔗 Open, Copy |

- Any type can be added more than once (several phone numbers, several addresses, and so on).
- The label input suggests common values for each type: Phone → Mobile, Home, Work; Date → Anniversary, Gender, First met; Text → Ring size, Shoe size, Shirt size.
- **Open in Maps:** on iOS, an action sheet offers Apple Maps and Google Maps (if installed); on Android, a `geo:` intent.
- The date picker is custom, because platform pickers can't handle "month and day, no year." It's a bottom sheet with month and day chips plus an optional year; the sheet lifts above the keyboard while the year is typed.

### 4.3 Diet

Foods and drinks share one list (`category = 'food'`), organized by how the person feels about them. Cuisines are a separate list (`category = 'cuisine'`) with only likes and dislikes.

| Level | Section | Chip style | Used for |
|---|---|---|---|
| `intolerance` | ⚠️ Intolerances | Red | Allergies and anything that makes them sick. Food only. |
| `dislike` | 👎 Dislikes | Gray | Won't eat or doesn't like (any reason) |
| `like` | 👍 Likes | Green | Likes and favorites |

Severity details ("anaphylactic, carries an EpiPen") go in the item's note. Migration `0002_diet_sections` converted the original six levels: allergy/sick → intolerance, won't eat → dislike, love → like; drinks → food; cuisine intolerances → dislike.

---

## 5. Screens (MVP)

**Navigation:** bottom tabs **People · Web · Table · Me** (labels always shown), each with its own stack. A person's profile opens inside the current tab, so the tab bar stays visible (it hides while editing). Settings opens from a gear on the People screen and on every profile (including Me).

**Touch targets:** icon buttons are at least 44pt square with extra hit slop; header text buttons are at least 44pt tall.

**Confirmations** that need no answer ("Added Jordan", "Backup restored") are toasts: a pill that slides up above the tab bar, is announced to screen readers, and goes away after a few seconds (tap to dismiss). Questions and errors stay as alerts.

### 5.1 Home: people list

- Each row shows the avatar, name, emoji and first label. If there are more labels, a muted "+2" follows.
  - **Avatar:** the profile picture if set, otherwise the emoji in a colored circle, otherwise initials. When a photo is set, the emoji appears next to the name.
- **Order:** oldest first by default (new people go to the end). A reorder button next to the search box switches to **reorder mode**: search and filters are hidden, rows get drag handles (drag the handle, or long-press a row), and **Done** returns to the list.
- **Search:** a header field that matches name and label names, case- and accent-insensitive.
- **Label filter:** a horizontal chip row under the search bar, in the labels' saved order. Selecting several labels shows people with **any** of them. A "Clear" chip resets it.
- **Add person:** a "+" button (next to the Settings gear) opens a new person in Info edit mode. Name is required to save.
- **Backup reminder banner:** shown when the user has never backed up, or more than 30 days have passed since the last backup and data has changed since then. It has "Back up now" and "Not now" (snoozes 7 days). It can be turned off in Settings.
- **Empty state:** a friendly prompt to add your first person.

### 5.2 Person detail

- **Header:** avatar (tap for picture options), name, emoji, pronouns and labels. The navigation bar has ✏️ (edit this tab) and ⚙️ (Settings).
- **Tabs** (scrollable top tabs):
  1. **Info**
  2. **Food** (diet notes; called "diet" in code and the data model)
  3. **{members_term}**, only when `is_plural` is true
  4. **Calendar**, only when a calendar is connected (§8.4)
  5. **Notes**
  6. **Photos**

### 5.3 Edit mode (Info, Food, Members tabs)

- Tabs open in display mode. A ✏️ button in the header enters edit mode for the current tab.
- In edit mode the header shows **Cancel** and **Save**.
- Changes are held in a draft (Zustand) and written in one DB transaction on Save.
- **Unsaved-changes guard:** Cancel, back navigation (including the iOS swipe gesture) and switching tabs all prompt "Discard changes?" when the draft differs from saved data. This uses Expo Router's `usePreventRemove`.
- Empty fields are hidden in display mode and always shown in edit mode. An empty Info or Food tab shows a button that enters edit mode.

### 5.4 Info tab

**Display:** pronouns; birthday (date only, never the age); home address; then custom fields in order, each with its action icons (§4.2).

**Edit:**
- Name (required)
- Profile picture: large preview; tap for choose from library, take photo, adjust position, or remove. A newly picked picture goes straight to the **positioner** (below). Changes are part of Save/Cancel: a new picture is stored (and added to the person's photos) only on Save.
- Pronouns (free text)
- Labels: chip input with autocomplete from existing labels; create a new one inline; drag to reorder; × to remove. Rows are drawn in the label's color; tapping one picks its color from the palette (for an existing label this changes it everywhere, on Save).
- Emoji, below labels: a small box typed into with the keyboard's emoji panel (no cursor). Holds one emoji (flags, skin tones and joined emoji count as one); a new emoji replaces the old; anything that isn't an emoji is silently ignored and never shown; backspace or "Clear" removes it. The text box underneath only captures typing and stays empty, with the emoji drawn on top, because Android keyboards otherwise delete the emoji after dropped letters. Shown next to the name, and as the avatar when there's no picture.
- Birthday (built-in date field, year optional)
- Home address (built-in address field)
- **Calendars:** "Connect a calendar" opens a sheet listing the phone's calendars by account (asking for read access the first time). Check any number; × disconnects. A calendar connected to someone else says so, and choosing it moves it here (after confirming). Calendars that aren't syncing are marked. Display mode lists them as a "Calendars" row.
- Custom fields: "+ Add field" → choose type → label → value. Drag to reorder; swipe or × to delete.
- **"This is a plural system"** toggle
  - When on: a "What should the members tab be called?" text field (placeholder "Members").
  - Turning it off with members present shows: "{N} members will be hidden, not deleted. Turn this back on to see them again."
- **Delete person** (bottom, destructive, confirmed). Removes all of this person's data and photos.

**Positioner:** full-screen view of the whole photo under a circular frame, with the outside dimmed. Drag to choose what's centered (up/down for tall photos, left/right for wide ones); the image can't be dragged past its edges. Saved as the focal point and used by every avatar (list, header, editor). Also reachable from the header avatar menu ("Adjust position") and from the photo viewer's "Set as profile picture". Tapping the header avatar outside edit mode applies changes immediately.

### 5.5 Food tab

**Display:** ⚠️ Intolerances, 👎 Dislikes, 👍 Likes (foods and drinks), then **Cuisines** (likes, dislikes). Empty sections are hidden. Tapping a chip with a note shows the note. Then:
- **Spice tolerance:** 0–5 shown as 🌶️ icons, with a caption ("No spice" … "Bring it on"). Hidden if unknown.
- **Orders:** a list of "Coffee — iced oat latte, extra shot".

**Edit:**
- Each section has its own add box with autocomplete from item names used for other people. Text still in a box when you tap Save is saved too.
- Tap an existing chip to move it to another section, edit its note, or remove it.
- Spice tolerance: a 0–5 selector with an "Unknown" option.
- Orders: add, edit, reorder and delete rows (label + order text).

### 5.6 Members tab (plural systems)

- **List:** each member's emoji (if any), name, pronouns, and the first line of their description. Long-press and drag to reorder; the list itself has no edit mode. An "Add" button adds a member.
- **Member detail** (pushed screen): name, pronouns, description, with the same display/edit pattern and unsaved-changes guard.
- A member is a `profile` with `kind = member`, so diet, fields, photos and more can be enabled for members later without schema changes.
- Delete member: confirmed, from member edit mode.

### 5.7 Notes tab

- **List:** title (or the first line of the body), a two-line preview and a relative "edited" date. Sorted by `updated_at`, newest first.
- A "+" creates a note and opens the editor.
- **Editor:** full screen, with a title field and a multi-line body.
  - **Notes autosave** (debounced about 500ms, and again on leaving the screen) instead of using edit mode. Losing typed text in a long note is the worst failure here, so notes don't use the Save/Cancel pattern.
- Delete: swipe in the list or the editor menu, with confirmation.

### 5.8 Photos tab

- A grid of thumbnails in `position` order. The profile picture shows a small badge.
- "+" offers choosing from the library (multi-select) or taking a photo.
- Tapping a thumbnail opens a full-screen viewer: swipe between photos, pinch to zoom (iOS for now; Android zoom is a follow-up). Actions: **Set as profile picture** (opens the positioner), **Delete** (confirmed).
- Drag to reorder photos is a follow-up. For now photos appear in the order they were added.
- Setting a profile picture from the Info tab adds that photo to the gallery too. Removing the profile picture only clears `avatar_photo_id`. Deleting the photo that is the profile picture also clears it.

### 5.9 Settings

- **Backup & restore**
  - Export backup (§7)
  - Restore from backup (§7)
  - "Last backup: 12 days ago" / "Never"
  - Backup reminder toggle
  - Explainer: "Your data only lives on this phone. Uninstalling the app or losing your phone deletes it unless you have a backup."
- **Labels:** rename and delete. Deleting a label removes it from everyone, after confirmation.
- **About:** version, plus a privacy statement ("PolyPocket never connects to the internet. Nothing leaves your device unless you export it.") and **Privacy policy**, which shows the bundled policy (src/lib/privacyPolicy.ts) with links to its published copy (`PRIVACY.md` on GitHub, the URL given to the app stores) and the source code. Those links open the browser only when tapped, like other links (§3.5).
- **Delete all data** (destructive, with typed confirmation).

---

## 6. Migrations

- The schema is defined in Drizzle (`src/db/schema.ts`). Migrations are generated with drizzle-kit and committed to the repo.
- **Shipped migrations are never edited.** Every change is a new migration.
- Migrations run at startup, before any UI that reads data, inside a transaction.
- **Pre-migration snapshot:** when pending migrations exist, first copy the encrypted DB file to `polypocket.pre-migration.db`, keeping only the latest copy. If a migration fails, restore the snapshot and show an error screen instead of a half-migrated DB.
- **Tests:** fixture databases for each released schema version are migrated to the latest version and checked for data integrity.

---

## 7. Backup export & import

### 7.1 File format: `.polypocket`

```
[4 bytes]  magic "PPKT"
[1 byte]   container format version (1)
[16 bytes] salt
[4 bytes]  PBKDF2 iteration count (uint32 BE; default 600,000)
[12 bytes] AES-GCM nonce
[...]      ciphertext + 16-byte GCM tag
```

- **Key:** PBKDF2-HMAC-SHA256(passphrase, salt, iterations) → 32 bytes → AES-256-GCM.
- **Decrypted payload:** a zip containing:
  - `manifest.json`: `{ formatVersion, schemaVersion, appVersion, exportedAt, counts }`
  - `data.json`: all rows from every table, keyed by table name
  - `photos/`: all photo and thumbnail files
- **Filename:** `polypocket-backup-YYYY-MM-DD.polypocket`, saved through the system share sheet (Files, Drive, AirDrop, etc.).

### 7.2 Export flow

1. The user enters a passphrase twice (at least 6 characters, a deliberately low bar; longer is encouraged by a strength hint) and sees: "If you forget this passphrase, this backup can't be opened."
2. Build the payload → zip → encrypt → write to the cache dir. On iOS, open the share sheet (it includes "Save to Files"). On Android, whose share sheet only lists apps, show **Save to this phone** (the system "save as" screen, `ACTION_CREATE_DOCUMENT`, via `modules/polypocket-native` `saveFileAs`: name prefilled, Downloads or anywhere) and **Send to an app…** (share sheet). Earlier exports in the cache are cleaned up on the next launch.
3. Set `last_backup_at`.

### 7.3 Import (restore) flow

1. Pick the file (`expo-document-picker`) → enter passphrase → decrypt. A wrong passphrase fails the GCM tag check and shows a clear error.
2. Read `manifest.json`. If `schemaVersion` is newer than the app, refuse: "Update PolyPocket to restore this backup."
3. Upgrade `data.json` from older schema versions with versioned upgrader functions, then validate with zod.
4. Show a summary ("14 people, 3 systems, 52 photos") and a warning that restoring **replaces** all current data. Offer to export the current data first. **Replace with this backup** restores straight away (no second confirmation; the warning is on screen).
5. In one transaction: clear tables → insert rows. Then replace the photos directory. On any failure, roll back and leave existing data untouched.

**Note:** MVP builds the whole payload in memory. If galleries get large, move to streaming or chunked encryption (a future container version).

---

## 8. Roadmap (post-MVP)

Roughly in priority order.

### 8.1 Date reminders (built)
- **Per date, not per label:** every `date` field has `field.remind_days_before` (null = no reminder, 0 = on the day, 1, 7). Renaming a field doesn't change it. Defaults: a birthday reminds on the day; a new date field whose label contains "anniversary" reminds on the day (decided once, when it's first saved); other dates have none. Migration 0008 (and backup upgrader 8) turned reminders on for existing birthdays and anniversary-labeled dates. A shared profile merged in keeps each existing date's reminder.
- **Editing:** a "🔔 On the day ▾" pill under the birthday and under each custom date in the Info editor (No reminder / On the day / 1 day before / 1 week before); the Info display shows it under the date.
- **Settings → Reminders:** on/off (default on), time of day (default 9 AM; a few preset times), **Show names** (default on: "🎂 Sam's birthday" / "💞 Sam · Anniversary (5 years)"; off: "🎂 A birthday" / "🗓️ A date to remember", so nothing private shows on the lock screen), permission status with **Allow notifications** / **Open Settings**, and the next reminders ("Coming up").
- **Scheduling** (src/lib/reminders.ts, pure and tested; src/features/reminders/scheduler.ts): local notifications only (`expo-notifications`, `enableRemoteNotifications: false`; no server or push token). The next two occurrences of each reminded date, soonest first, at most 50 (iOS allows 64 pending). Rebuilt at launch, when the app returns to the foreground, after data changes (debounced) and when reminder settings change; only changed ones are cancelled or added. Android channel "Birthdays & dates" (high importance). No exact-alarm permission, so Android may deliver up to an hour after the set time to save battery (the screen says so). The first time a date with a reminder is saved, PolyPocket asks "Get reminders?" (once, never at launch): **Turn on** continues to the system's notification permission; **No thanks**, or refusing that permission, turns reminders off. Any choice on the Reminders screen counts as having been asked (`setting.remindersAsked`); if notifications are already allowed it doesn't ask.
- **Tapping** a reminder opens that person over the People list (you: the Me tab). The handled response is cleared so it can't reopen on a later launch.

### 8.2 My profile & sharing
- **Built:** a `self` profile (created at startup, named "Me") shown in the **Me** tab with the same screen and tabs as everyone else, plus a Settings gear. No Delete button.
- **Sharing (built):** profiles travel as a `.polypocket-share` file through the share sheet (any app: Messages, email, Quick Share, Drive…). It's a zip of `manifest.json`, `profiles.json` and `photos/` (profile pictures only), not encrypted, since it's meant to be sent. Logic: src/lib/share/ (pure, tested); database side: src/db/repo/share.ts.
  - **Sending** (Settings → Share profiles, or the share button on any profile, which pre-selects that person): check any number of people, you included. Everything of theirs is included by default; **Choose** lists each item (picture, pronouns, emoji, birthday, address, each field, spice, each food and order, plural system, each member) to uncheck. The name always goes. Never shared: labels, notes, other photos, connections, calendars. A warning shows if your own profile is still named "Me".
  - **Receiving** (Settings → Import shared profiles → choose the saved file): each profile defaults to **Add as a new person**. Tap its destination to **merge into** anyone instead (you included) or **Don't import**. If someone here has the same name, a "Merge into your Sam?" shortcut appears.
  - **Merging** matches by meaning, not id: a field by type and label, a food by category and name, an order by label, a member by name (all case-insensitive). Each item is new (added), already the same, or a **conflict** (both have it, differently), shown as "Keep yours / Use theirs" with yours selected by default; pictures always count as a conflict and show both images. Nothing is ever removed, and labels, notes, photos, connections and calendars aren't touched. A received picture is added to their photos.
  - Saves go through the same functions as the editors (one profile at a time; each merge re-reads the person, so two profiles merged into one both apply).
  - **QR code** (Share screen → **QR code**): the same profiles as a link, `polypocket://share/receive?d=…` (JSON, raw-deflated, base64url; src/lib/share/link.ts). Scanning it with the other phone's camera opens PolyPocket's Import screen through the app's URL scheme; the root layout anchors `(tabs)` so they're underneath. Text only: pictures are left out (with a note), and links over 1,800 characters are refused as too dense to scan ("send it as a file"). Not encrypted, like files. Android can hand the app the link that opened it again when it recreates the app (after a reinstall, or after closing it in the background), so imported links are remembered (`setting.importedShares`: creation time + profile ids, last 50) and a repeat goes back with an "Already imported" toast. Whether a camera app offers to open a `polypocket://` link depends on the phone (iOS Camera does; Android camera apps vary), so an in-app scanner may follow.
- **Later:** remembering which received profile maps to whom (to default to merging), an in-app QR scanner, opening a share file straight from another app.

### 8.3 Connections & the web (built)
- **Labels are shared** between people (tags) and connections. Each label has **"Describes a relationship"** (`label.is_relationship`, default on, including for labels that existed before).
- **`connection` table:** `a_profile_id`, `b_profile_id`, `mutual`, `tentative`, `a_to_b_label_id`, `b_to_a_label_id` (label FKs `ON DELETE SET NULL`, so deleting a label leaves the connection unlabeled). Several connections per pair are allowed.
  - **Same both ways (`mutual`):** one line with heads at both ends and one label in the middle.
  - **Different each way:** two half-arrows. Top one points A → B (barb above) with `a_to_b`; bottom one points B → A (barb below) with `b_to_a`. Drawn by `HalfArrows`/`ConnectionGlyph` in the editor and lists, and the same way in the web.
  - **Tentative:** not settled yet; the lines are dashed (arrowheads stay solid) everywhere the connection is drawn.
- **Me lines:** a person's relationship labels draw a solid Me ↔ person line labelled with those labels. An explicit connection between Me and that person replaces it.
- **Where:** a **Connections** section on every Info tab (rows show the half-arrows toward the other person; tap the line to edit the connection, or the picture/name to open that person), and the connection editor (people left/right, label boxes above/below the arrows, label suggestions, "Same both ways" and "Tentative" switches, unsaved-changes prompt). The editor takes `from` (left) and either `id` or an optional `to` (right).
- **Systems** are a single node (the profile's name and avatar); connections to individual members are out of scope for now.
- **Web tab** (no title; a hint line and a **Rearrange** button float at the top). Only people with at least one line appear (you too); someone with no connections or relationship labels isn't drawn.
  - **One line per pair.** The drawn connection is the oldest settled one (else the oldest tentative one); a `+N` badge shows how many more there are. Tapping a line opens a card listing every connection between the two (tap one to edit), any label-implied Me line, and **Add connection**.
  - **Tap a person** to highlight their lines and get a card with **Open**.
  - **Drag a person** to move them; **drag empty space** to pan; **pinch** to zoom around the fingers (a second finger turns a drag into a pinch; a pinch lasts until the last finger lifts, so it only moves the view while two fingers are down and restarts from the current view when the finger count changes; one-finger panning pauses during the pinch and skips the moment a finger lands or lifts, so nothing jumps). One gesture layer does hit testing in world coordinates (src/app/(tabs)/web.tsx); the view transform lives in `WebViewport` (src/features/web/WebViewport.ts).
  - **Positions are saved** in `profile.web_x/web_y`. The automatic layout is recorded the first time someone appears (without counting as a data change for the backup reminder), so adding people never reshuffles the rest. **Rearrange** clears every position and lays the web out again.
  - **Automatic layout** (src/lib/web/layout.ts): placed people stay fixed; Me starts at the origin. A `d3-force` simulation (links, repulsion, collision and a force pushing people off lines that aren't theirs) runs to completion from a few seeded starts: the first puts connected people next to each other on a ring, the rest are shuffled. Each result is cleaned up by swapping or mirroring people whenever that reduces line crossings, lines through people, or overlaps; the tidiest wins. Deterministic for the same data.
- **Not yet:** filters, metamour (second-hand) lines.

### 8.4 Calendars (built)
- **Source:** calendars already on the phone (Google, iCloud, Exchange…), read with `expo-calendar`. Someone else's calendar is available once they share it with one of your accounts and it syncs. Read-only; see §3.5. On Android, read permission is requested directly (`PermissionsAndroid`), because `expo-calendar`'s own request also asks for write access.
- **Google Calendar's sharing switch (Android):** since May 2025 the Google Calendar app has Menu → Settings → General → **"Share Google Calendar data with other apps"**, which decides whether Google calendars reach the system calendar storage other apps read. When it's off, those calendars are invisible to PolyPocket even with Calendar permission (seen 2026-12-02 on a Pixel 7: the platform sync showed "not syncable" for every Google account). On Android, the picker's "No calendars found" state and the "Not on this phone" notice point to this setting, and the picker has **Check again**.
- **Connecting:** in a person's (or your own) Info editor (§5.4), stored in `calendar_link`. The picker lists accounts you've already connected a calendar from first (expanded) and the rest collapsed (tap to open; all are open until the first connection), with calendars that sync before those that don't.
- **Finding linked calendars again:** ids differ between phones and Android can reuse one for a different calendar, so a link matches (1) same id, title and account; else (2) the one unclaimed calendar with the same title and account; else (3) the same id in the same account (renamed). Otherwise it's reported missing; it never guesses between several or crosses accounts.
- **Not syncing:** Android lists every calendar an account can see, but only downloads events for calendars with `SYNC_EVENTS` on, and only hands other apps (through expo-calendar, which filters on it) the events of calendars with `VISIBLE` on. Google leaves both off for many shared and subscribed calendars, and Google Calendar's own per-calendar Sync switch doesn't change them (seen 2026-12-02). The picker marks such calendars, and a connected one shows a "Not syncing to this phone" notice. On Android both offer **Turn on syncing**: after a short explanation (and Android's permission prompt, if it's needed), PolyPocket sets those two flags on that calendar, the account downloads its events within a few minutes, and pull-to-refresh shows them. That's the only change PolyPocket makes to calendars.
- **Dates:** every `date` field (birthdays 🎂, anniversaries 💞, others 🗓️) appears yearly as an all-day item; Feb 29 falls on Feb 28 in other years. Birthdays never show an age; other dates show years since ("Anniversary (5 years)").
- **Profile Calendar tab:** shown when the person has a calendar. Upcoming events and dates by day (Today, Tomorrow, …) for 4 weeks, with **Show more**. Tap an event for details and **Open in Calendar** (the phone's calendar app).
- **Table → Calendar** (§8.5): the people filter's calendars together.
  - **List:** upcoming, merged, each with the person's avatar.
  - **Week** (Sunday start): a row per day with dates and all-day events as chips, and a thin lane per person showing busy times from 6 AM to midnight. Tap a day to open it.
  - **Day:** a column per person on a 24-hour timeline (scrolls sideways when there are many), overlapping events side by side, a "now" line, opening at 8 AM or the first event.
  - **Free together** (toggle, on by default): shaded whenever no one shown is busy, at any time of day and however short. Timed events count unless marked free; all-day events only when marked busy (trips do, holidays don't).
  - **With you** (on by default): your own calendar stays in the view whatever the filter, since finding time with someone is the point.
- While the phone's calendars are first read for a view, a "Loading calendars…" spinner shows (not on background refreshes, which keep the current events). Events are read when the view appears, when the app returns to the foreground, and on pull to refresh. No access, missing calendars and errors are explained in place, with **Allow access** / **Open Settings**.
- Logic is pure and tested in src/lib/calendar.ts; the phone side is src/lib/deviceCalendar.ts.
- **Reminders** for dates: §8.1.

### 8.5 Table tab (built: food and calendar views)
- A bottom tab (**Table**, after Web) that shows one kind of information across many people at once. It uses only existing tables.
- A **Food | Calendar** switch at the top once anyone has a calendar connected (otherwise the title "Food"). The **Who** filter is shared by both views.
- **Food view** (src/features/table/FoodTable.tsx, logic in src/lib/foodTable.ts). You appear as "You", first.
  - **Who:** **Everyone**, people with any of the chosen labels (label chips, in saved order), or hand-picked people (**Choose people…** sheet). Picking people overrides labels.
  - **By item:** one row per item name (case-insensitive) with a chip per person, e.g. "Peanuts: ⚠️ Sam •, 👎 Alex". Rows with intolerances come first, then dislikes, then likes; within a level, items more people share come first. "•" marks a note; tap to read it.
  - **By person:** a card per person, side by side (swipe horizontally): spice tolerance, then their items by level. Tap the name to open their profile (inside the Table tab).
  - **Food & drink / Cuisines** switch, and level chips (⚠️ Intolerances, 👎 Dislikes, 👍 Likes) to show or hide levels.
- **Calendar view:** see §8.4.
- **Later views:** custom fields by label (everyone's "Ring size"), drink orders, system members.

### 8.6 Ideas parked for later
- Field templates ("add 'Ring size' to everyone")
- Tracking which system member is fronting
- More tab modules (gift ideas, and so on) through a per-person tab on/off system
- Encrypting photo files with the DB key
- Search across all field values, not just names and labels
- Allergy badge on home rows
- Merge-style backup restore (instead of replace)

---

## 9. Non-functional requirements

- **Accessibility:** support Dynamic Type and font scaling; screen-reader labels on all icon buttons and chips; diet levels never shown by color alone (emoji and text accompany every color).
- **Theming:** light and dark mode, following the system setting.
- **Performance:** home list virtualized (FlashList if needed); thumbnails used in every list and grid; cold start under 1.5s on mid-range devices including DB open.
- **Testing:**
  - Unit: field value schemas, diet sorting, export→import round trip (including photos), import upgraders, key lifecycle table (§3.2), EXIF stripping.
  - Migration fixtures (§6).
  - Manual QA on a physical iOS and Android device before each release.

---

## 10. Decisions log

Resolved 2026-11-27:

1. **Profile picture in exports:** backups include every photo. Shared profiles (§8.2) can include the profile picture through file sharing, not QR.
2. **Home avatar:** the profile picture if set, with the emoji next to the name; otherwise the emoji.
3. **Label colors:** chosen by the user (Settings → Labels).
4. **Minimum OS versions:** the Expo SDK minimums.
5. **Bundle identifier:** `com.lexfuller.polypocket` (iOS and Android). Development builds are `com.lexfuller.polypocket.dev` ("PolyPocket Dev", scheme `polypocket-dev`) via `APP_VARIANT` in `app.config.ts`, so they install next to the release app; share QR codes use the scheme of the app that made them.
6. **Backup key derivation runs natively.** Pure-JS PBKDF2 at 600k iterations takes tens of seconds under Hermes, so `modules/polypocket-native` implements it, with a JS fallback that produces identical output.
7. **Web layout is saved, not regenerated** (2026-12-01). Positions are stored per profile so the web stays familiar; new people are fitted in around everyone else, and **Rearrange** starts over.
8. **One line per pair in the web** (2026-12-01). Several side-by-side lines got crowded; extra connections are listed when the line is tapped.
9. **Emoji come from the system keyboard** (2026-12-01). The `rn-emoji-keyboard` picker was unmaintained, missing newer emoji, and covered by the keyboard; the system emoji panel is always complete and familiar.
10. **People are oldest first by default** (2026-12-01), with an explicit reorder mode instead of long-press-to-drag on the normal list. Migration 0005 renumbered existing people by when they were added.
11. **Profiles live inside each tab** (2026-12-01), so the tab bar stays visible; it hides while editing. No intolerance badge in the profile header: the Food tab already leads with intolerances.
12. **Labels have their own order** (2026-12-01), oldest first by default and reorderable in Settings → Labels, used everywhere labels are listed (they were alphabetical). A person's own labels keep their per-person order.
13. **Table tab built with a food view first** (2026-12-01), filtered by everyone / labels / hand-picked people.
14. **Calendars come from the phone, read-only** (2026-12-01), instead of busy times typed into PolyPocket. The OS syncs shared Google/iCloud calendars, so the app stays offline, and events are never stored. Replaces the earlier plan of RRULE busy times.
15. **Food names aren't merged automatically** (2026-12-01). Case and spacing already match, and autocomplete steers toward existing names; typos are left for the user to fix.
16. **Tabs: People · Web · Table · Me** (2026-12-01).
17. **Sharing merges by meaning, never deletes, and asks on conflicts** (2026-12-02). Received profiles default to new people; merging (including into yourself) adds what's new and lets you choose per conflict. Labels, notes, other photos, connections and calendars stay private. The share file isn't encrypted.
18. **Reminders live on each date** (2026-12-02), not derived from the label, so renaming a date keeps its reminder; names show in notifications by default with a setting to hide them; 9 AM default.
