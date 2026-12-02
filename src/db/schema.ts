/**
 * PolyPocket database schema (see docs/SPEC.md §4).
 *
 * Changing this file? Run `npm run db:generate` to create a new migration and
 * commit it. Never edit a migration that has shipped.
 */
import { sql } from 'drizzle-orm';
import {
  type AnySQLiteColumn,
  index,
  integer,
  primaryKey,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

const timestamps = {
  createdAt: text('created_at')
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
  updatedAt: text('updated_at')
    .notNull()
    .default(sql`(strftime('%Y-%m-%dT%H:%M:%fZ', 'now'))`),
};

export const profile = sqliteTable(
  'profile',
  {
    id: text('id').primaryKey(),
    kind: text('kind', { enum: ['person', 'member', 'self'] }).notNull(),
    parentId: text('parent_id').references((): AnySQLiteColumn => profile.id, {
      onDelete: 'cascade',
    }),
    name: text('name').notNull(),
    emoji: text('emoji'),
    pronouns: text('pronouns'),
    description: text('description'),
    isPlural: integer('is_plural', { mode: 'boolean' }).notNull().default(false),
    membersTerm: text('members_term'),
    // No FK constraint: photo also references profile, and SQLite can't express the cycle
    // cleanly. Kept consistent in code (deleting a photo clears this).
    avatarPhotoId: text('avatar_photo_id'),
    /**
     * Focal point of the profile picture, 0–1 from the left/top (CSS object-position semantics).
     * Null means centered.
     */
    avatarFocusX: real('avatar_focus_x'),
    avatarFocusY: real('avatar_focus_y'),
    /** Where this node sits in the web once the user has arranged it. Null = not placed yet. */
    webX: real('web_x'),
    webY: real('web_y'),
    spiceTolerance: integer('spice_tolerance'),
    sortOrder: real('sort_order').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('profile_parent_idx').on(t.parentId), index('profile_kind_idx').on(t.kind)],
);

export const label = sqliteTable(
  'label',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    color: text('color'),
    /** "Describes a relationship": a person's relationship labels draw a line from Me in the web. */
    isRelationship: integer('is_relationship', { mode: 'boolean' }).notNull().default(true),
    /** Display order wherever labels are listed (filters, suggestions, Settings). Oldest first by default. */
    sortOrder: real('sort_order').notNull().default(0),
    ...timestamps,
  },
  (t) => [uniqueIndex('label_name_unique').on(sql`lower(${t.name})`)],
);

export const profileLabel = sqliteTable(
  'profile_label',
  {
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    labelId: text('label_id')
      .notNull()
      .references(() => label.id, { onDelete: 'cascade' }),
    position: integer('position').notNull().default(0),
  },
  (t) => [primaryKey({ columns: [t.profileId, t.labelId] }), index('profile_label_label_idx').on(t.labelId)],
);

export const field = sqliteTable(
  'field',
  {
    id: text('id').primaryKey(),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    type: text('type', {
      enum: ['text', 'long_text', 'number', 'date', 'phone', 'address', 'email', 'url'],
    }).notNull(),
    label: text('label').notNull().default(''),
    /** JSON; shape depends on `type` (see src/lib/fields.ts). */
    value: text('value').notNull(),
    builtinKey: text('builtin_key', { enum: ['birthday', 'home_address'] }),
    /** Date fields: remind this many days before each yearly occurrence (0 = on the day). Null = no reminder. */
    remindDaysBefore: integer('remind_days_before'),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('field_profile_idx').on(t.profileId)],
);

export const dietItem = sqliteTable(
  'diet_item',
  {
    id: text('id').primaryKey(),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    // Foods and drinks share 'food'. Older rows were converted by 0002_diet_sections.
    category: text('category', { enum: ['food', 'cuisine'] }).notNull(),
    name: text('name').notNull(),
    level: text('level', { enum: ['intolerance', 'dislike', 'like'] }).notNull(),
    note: text('note'),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('diet_item_profile_idx').on(t.profileId)],
);

export const orderPreference = sqliteTable(
  'order_preference',
  {
    id: text('id').primaryKey(),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    label: text('label').notNull(),
    orderText: text('order_text').notNull(),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('order_preference_profile_idx').on(t.profileId)],
);

export const note = sqliteTable(
  'note',
  {
    id: text('id').primaryKey(),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    title: text('title').notNull().default(''),
    body: text('body').notNull().default(''),
    ...timestamps,
  },
  (t) => [index('note_profile_idx').on(t.profileId)],
);

export const photo = sqliteTable(
  'photo',
  {
    id: text('id').primaryKey(),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    fileName: text('file_name').notNull(),
    thumbFileName: text('thumb_file_name').notNull(),
    width: integer('width').notNull(),
    height: integer('height').notNull(),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('photo_profile_idx').on(t.profileId)],
);

/**
 * A connection between two profiles (people, or Me). Either the same label both ways
 * (`mutual`, uses `aToBLabelId`), or one label per direction drawn as two half-arrows:
 * the top arrow points A→B with `aToBLabelId`, the bottom one B→A with `bToALabelId`.
 * A pair can have several connections.
 */
export const connection = sqliteTable(
  'connection',
  {
    id: text('id').primaryKey(),
    aProfileId: text('a_profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    bProfileId: text('b_profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    mutual: integer('mutual', { mode: 'boolean' }).notNull().default(true),
    /** Not settled yet: drawn dashed. */
    tentative: integer('tentative', { mode: 'boolean' }).notNull().default(false),
    // Deleting a label leaves the connection in place, just unlabeled.
    aToBLabelId: text('a_to_b_label_id').references(() => label.id, { onDelete: 'set null' }),
    bToALabelId: text('b_to_a_label_id').references(() => label.id, { onDelete: 'set null' }),
    ...timestamps,
  },
  (t) => [index('connection_a_idx').on(t.aProfileId), index('connection_b_idx').on(t.bProfileId)],
);

/**
 * A calendar on this phone (synced by the OS: Google, iCloud, Exchange…) that belongs to a
 * person. PolyPocket only reads it; events are never copied into the database.
 * `calendarId` is the phone's id for it, which differs between phones, so `title` and
 * `account` are kept to find it again after restoring a backup on another phone.
 */
export const calendarLink = sqliteTable(
  'calendar_link',
  {
    id: text('id').primaryKey(),
    profileId: text('profile_id')
      .notNull()
      .references(() => profile.id, { onDelete: 'cascade' }),
    calendarId: text('calendar_id').notNull(),
    title: text('title').notNull(),
    account: text('account').notNull().default(''),
    position: integer('position').notNull().default(0),
    ...timestamps,
  },
  (t) => [index('calendar_link_profile_idx').on(t.profileId), uniqueIndex('calendar_link_calendar_unique').on(t.calendarId)],
);

export const setting = sqliteTable('setting', {
  key: text('key').primaryKey(),
  /** JSON-encoded value. */
  value: text('value').notNull(),
});

export type Profile = typeof profile.$inferSelect;
export type Label = typeof label.$inferSelect;
export type ProfileLabel = typeof profileLabel.$inferSelect;
export type Field = typeof field.$inferSelect;
export type DietItem = typeof dietItem.$inferSelect;
export type OrderPreference = typeof orderPreference.$inferSelect;
export type Note = typeof note.$inferSelect;
export type Photo = typeof photo.$inferSelect;
export type Setting = typeof setting.$inferSelect;
export type Connection = typeof connection.$inferSelect;
export type CalendarLink = typeof calendarLink.$inferSelect;

/** Every table, in an order that satisfies foreign keys on insert. Used by backup export/import. */
export const ALL_TABLES = {
  profile,
  label,
  profileLabel,
  field,
  dietItem,
  orderPreference,
  note,
  photo,
  connection,
  calendarLink,
  setting,
} as const;
