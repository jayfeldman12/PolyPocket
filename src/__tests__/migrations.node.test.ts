/**
 * Applies the generated SQL migrations to a real SQLite database (Node's built-in
 * `node:sqlite`) and checks the constraints the app relies on.
 */
import { readFileSync } from 'fs';
import { join } from 'path';

import journal from '@/db/migrations/meta/_journal.json';

interface Db {
  exec(sql: string): void;
  prepare(sql: string): { run(...params: unknown[]): unknown; all(...params: unknown[]): Record<string, unknown>[] };
  close(): void;
}

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { DatabaseSync } = require('node:sqlite') as { DatabaseSync: new (path: string) => Db };

function migratedDb(upTo = journal.entries.length, db: Db = new DatabaseSync(':memory:'), from = 0): Db {
  db.exec('PRAGMA foreign_keys = ON;');
  for (const entry of journal.entries.slice(from, upTo)) {
    const sql = readFileSync(join(__dirname, '..', 'db', 'migrations', `${entry.tag}.sql`), 'utf8');
    for (const stmt of sql.split('--> statement-breakpoint')) if (stmt.trim()) db.exec(stmt);
  }
  return db;
}

describe('migrations', () => {
  it('apply cleanly and create every table the app uses', () => {
    const db = migratedDb();
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all()
      .map((r) => r.name);
    expect(tables).toEqual(
      expect.arrayContaining(['profile', 'label', 'profile_label', 'field', 'diet_item', 'order_preference', 'note', 'photo', 'setting']),
    );
    db.close();
  });

  it('cascades deletes from a person to members and attached rows', () => {
    const db = migratedDb();
    db.prepare("INSERT INTO profile (id, kind, name) VALUES ('p', 'person', 'Sam')").run();
    db.prepare("INSERT INTO profile (id, kind, parent_id, name) VALUES ('m', 'member', 'p', 'Ash')").run();
    db.prepare("INSERT INTO note (id, profile_id) VALUES ('n', 'm')").run();
    db.prepare("INSERT INTO field (id, profile_id, type, value) VALUES ('f', 'p', 'text', '{}')").run();
    db.prepare("INSERT INTO label (id, name) VALUES ('l', 'Partner')").run();
    db.prepare("INSERT INTO profile_label (profile_id, label_id) VALUES ('p', 'l')").run();

    db.prepare("DELETE FROM profile WHERE id = 'p'").run();
    for (const t of ['profile', 'note', 'field', 'profile_label']) {
      expect(db.prepare(`SELECT count(*) AS n FROM ${t}`).all()[0].n).toBe(0);
    }
    // Labels themselves survive.
    expect(db.prepare('SELECT count(*) AS n FROM label').all()[0].n).toBe(1);
    db.close();
  });

  it('treats label names as unique regardless of case', () => {
    const db = migratedDb();
    db.prepare("INSERT INTO label (id, name) VALUES ('a', 'Partner')").run();
    expect(() => db.prepare("INSERT INTO label (id, name) VALUES ('b', 'partner')").run()).toThrow(/UNIQUE/);
    db.close();
  });

  it('converts old diet levels and drinks when upgrading (0002_diet_sections)', () => {
    const db = migratedDb(2);
    db.prepare("INSERT INTO profile (id, kind, name) VALUES ('p', 'person', 'Sam')").run();
    const rows = [
      ['a', 'food', 'allergy'],
      ['b', 'food', 'sick'],
      ['c', 'drink', 'wont_eat'],
      ['d', 'drink', 'love'],
      ['e', 'cuisine', 'allergy'],
      ['f', 'cuisine', 'like'],
    ];
    for (const [id, category, level] of rows) {
      db.prepare('INSERT INTO diet_item (id, profile_id, category, name, level) VALUES (?, ?, ?, ?, ?)').run(
        id,
        'p',
        category,
        id,
        level,
      );
    }
    migratedDb(journal.entries.length, db, 2);
    const after = db.prepare('SELECT id, category, level FROM diet_item ORDER BY id').all();
    expect(after).toEqual([
      { id: 'a', category: 'food', level: 'intolerance' },
      { id: 'b', category: 'food', level: 'intolerance' },
      { id: 'c', category: 'food', level: 'dislike' },
      { id: 'd', category: 'food', level: 'like' },
      { id: 'e', category: 'cuisine', level: 'dislike' },
      { id: 'f', category: 'cuisine', level: 'like' },
    ]);
    db.close();
  });

  it('fills timestamps by default in ISO-8601 UTC', () => {
    const db = migratedDb();
    db.prepare("INSERT INTO profile (id, kind, name) VALUES ('p', 'person', 'Sam')").run();
    const row = db.prepare("SELECT created_at FROM profile WHERE id = 'p'").all()[0];
    expect(String(row.created_at)).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    db.close();
  });

  it('orders people oldest first (0005_people_oldest_first)', () => {
    const db = migratedDb(5);
    const add = (id: string, created: string, sort: number, kind = 'person', parent: string | null = null) =>
      db
        .prepare('INSERT INTO profile (id, kind, parent_id, name, sort_order, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, kind, parent, id, sort, created);
    add('newest', '2026-11-03T00:00:00.000Z', -2);
    add('middle', '2026-11-02T00:00:00.000Z', -1);
    add('oldest', '2026-11-01T00:00:00.000Z', 0);
    add('member', '2026-11-04T00:00:00.000Z', 7, 'member', 'oldest');
    migratedDb(undefined, db, 5);
    const order = db
      .prepare("SELECT id FROM profile WHERE kind = 'person' ORDER BY sort_order")
      .all()
      .map((r) => r.id);
    expect(order).toEqual(['oldest', 'middle', 'newest']);
    expect(db.prepare("SELECT sort_order AS s FROM profile WHERE id = 'member'").all()[0].s).toBe(7);
    db.close();
  });

  it('orders labels by when they were created (0006_label_order)', () => {
    const db = migratedDb(6);
    const add = (id: string, name: string, created: string) =>
      db.prepare('INSERT INTO label (id, name, created_at) VALUES (?, ?, ?)').run(id, name, created);
    add('b', 'Zebra', '2026-11-01T00:00:00.000Z');
    add('a', 'Apple', '2026-11-02T00:00:00.000Z');
    migratedDb(undefined, db, 6);
    expect(db.prepare('SELECT id FROM label ORDER BY sort_order').all().map((r) => r.id)).toEqual(['b', 'a']);
    db.close();
  });

  it('turns on reminders for birthdays and anniversaries only (0008_date_reminders)', () => {
    const db = migratedDb(8);
    db.prepare("INSERT INTO profile (id, kind, name) VALUES ('p', 'person', 'Sam')").run();
    const add = (id: string, type: string, label: string, builtin: string | null) =>
      db
        .prepare('INSERT INTO field (id, profile_id, type, label, value, builtin_key) VALUES (?, ?, ?, ?, ?, ?)')
        .run(id, 'p', type, label, '{}', builtin);
    add('bday', 'date', 'Birthday', 'birthday');
    add('anniv', 'date', 'Dating Anniversary', null);
    add('met', 'date', 'First met', null);
    add('note', 'text', 'Anniversary gift idea', null);
    migratedDb(undefined, db, 8);
    const rows = Object.fromEntries(db.prepare('SELECT id, remind_days_before AS r FROM field').all().map((r) => [r.id, r.r]));
    expect(rows).toEqual({ bday: 0, anniv: 0, met: null, note: null });
    db.close();
  });
});
