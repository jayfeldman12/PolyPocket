/**
 * Opens the encrypted database (docs/SPEC.md §3 and §6).
 *
 * - The SQLCipher key is 32 random bytes kept in the Keychain / Android Keystore with
 *   AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY, so it never syncs or migrates to another device.
 * - Before running pending migrations on an existing DB we copy the DB file aside; if a
 *   migration throws, the copy is restored so the user never sees a half-migrated DB.
 */
import { drizzle, type ExpoSQLiteDatabase } from 'drizzle-orm/expo-sqlite';
import { migrate } from 'drizzle-orm/expo-sqlite/migrator';
import { getRandomBytes } from 'expo-crypto';
import { Directory, File } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import {
  defaultDatabaseDirectory,
  deleteDatabaseSync,
  openDatabaseSync,
  type SQLiteDatabase,
} from 'expo-sqlite';

import { excludeFromBackup } from '@/lib/native';
import { photosDirectory } from '@/lib/photos/storage';

import { type AppliedMigration, decideLaunchAction, hasPendingMigrations } from './lifecycle';
import migrations from './migrations/migrations';
import * as schema from './schema';

export const DB_NAME = 'polypocket.db';
const SNAPSHOT_NAME = 'polypocket.pre-migration.db';
const KEY_NAME = 'polypocket.dbkey.v1';
const KEY_OPTIONS: SecureStore.SecureStoreOptions = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
};

export type AppDb = ExpoSQLiteDatabase<typeof schema>;

export type DbOpenResult =
  | { status: 'ready' }
  | { status: 'locked'; reason: 'missing-key' | 'wrong-key' }
  | { status: 'error'; message: string; restoredSnapshot: boolean };

let connection: SQLiteDatabase | null = null;
let database: AppDb | null = null;

/** The open database. Only call after `openAppDatabase()` resolved with `ready`. */
export function getDb(): AppDb {
  if (!database) throw new Error('Database is not open yet.');
  return database;
}

function toUri(path: string): string {
  return path.startsWith('file:') ? path : `file://${encodeURI(path)}`;
}

function dbDirectory(): Directory {
  return new Directory(toUri(defaultDatabaseDirectory as string));
}

function dbFile(name = DB_NAME): File {
  return new File(dbDirectory(), name);
}

function sidecars(name: string): File[] {
  return ['-wal', '-shm', '-journal'].map((s) => dbFile(name + s));
}

async function createAndStoreKey(): Promise<string> {
  const hex = Array.from(getRandomBytes(32), (b) => b.toString(16).padStart(2, '0')).join('');
  await SecureStore.setItemAsync(KEY_NAME, hex, KEY_OPTIONS);
  return hex;
}

/** Opens and unlocks the DB. Returns null if the key doesn't decrypt it. */
function openWithKey(hexKey: string): SQLiteDatabase | null {
  if (!/^[0-9a-f]{64}$/.test(hexKey)) return null;
  const conn = openDatabaseSync(DB_NAME);
  // Raw-key form: SQLCipher uses the bytes directly instead of running its own KDF.
  conn.execSync(`PRAGMA key = "x'${hexKey}'";`);
  try {
    conn.getFirstSync('SELECT count(*) FROM sqlite_master;');
  } catch {
    conn.closeSync();
    return null;
  }
  conn.execSync('PRAGMA foreign_keys = ON;');
  conn.execSync('PRAGMA journal_mode = WAL;');
  return conn;
}

function lastAppliedMigration(conn: SQLiteDatabase): AppliedMigration | null {
  try {
    return conn.getFirstSync<AppliedMigration>(
      'SELECT created_at FROM __drizzle_migrations ORDER BY created_at DESC LIMIT 1;',
    );
  } catch {
    return null; // Table doesn't exist yet.
  }
}

function checkpointAndClose(conn: SQLiteDatabase) {
  try {
    conn.execSync('PRAGMA wal_checkpoint(TRUNCATE);');
  } finally {
    conn.closeSync();
  }
}

function writeSnapshot() {
  const snap = dbFile(SNAPSHOT_NAME);
  if (snap.exists) snap.delete();
  dbFile().copySync(snap);
}

function restoreSnapshot() {
  deleteDatabaseSync(DB_NAME);
  dbFile(SNAPSHOT_NAME).copySync(dbFile());
}

export async function openAppDatabase(): Promise<DbOpenResult> {
  if (database) return { status: 'ready' };

  const storedKey = await SecureStore.getItemAsync(KEY_NAME, KEY_OPTIONS);
  const action = decideLaunchAction(storedKey != null, dbFile().exists);

  let hexKey: string;
  switch (action) {
    case 'locked':
      return { status: 'locked', reason: 'missing-key' };
    case 'discard-key-and-create':
      await SecureStore.deleteItemAsync(KEY_NAME, KEY_OPTIONS);
      hexKey = await createAndStoreKey();
      break;
    case 'create':
      hexKey = await createAndStoreKey();
      break;
    case 'open':
      hexKey = storedKey!;
      break;
  }

  let conn = openWithKey(hexKey);
  if (!conn) return { status: 'locked', reason: 'wrong-key' };

  excludeFromBackup(dbDirectory().uri);
  excludeFromBackup(photosDirectory().uri);

  const pending = hasPendingMigrations(migrations.journal, lastAppliedMigration(conn));
  const snapshotTaken = pending && action === 'open';
  if (snapshotTaken) {
    checkpointAndClose(conn);
    writeSnapshot();
    conn = openWithKey(hexKey);
    if (!conn) return { status: 'error', message: 'Could not reopen the database.', restoredSnapshot: false };
  }

  const db = drizzle(conn, { schema });
  try {
    await migrate(db, migrations);
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    if (snapshotTaken) {
      conn.closeSync();
      restoreSnapshot();
    }
    return { status: 'error', message, restoredSnapshot: snapshotTaken };
  }

  connection = conn;
  database = db;
  return { status: 'ready' };
}

/**
 * Permanently deletes the database, its key, and all photos. Used by "Start fresh" and
 * "Delete all data". The next `openAppDatabase()` creates an empty DB.
 */
export async function destroyAllData(): Promise<void> {
  if (connection) {
    connection.closeSync();
    connection = null;
    database = null;
  }
  for (const name of [DB_NAME, SNAPSHOT_NAME]) {
    const f = dbFile(name);
    if (f.exists) f.delete();
    for (const s of sidecars(name)) if (s.exists) s.delete();
  }
  await SecureStore.deleteItemAsync(KEY_NAME, KEY_OPTIONS);
  const photos = photosDirectory();
  if (photos.exists) photos.delete();
}
