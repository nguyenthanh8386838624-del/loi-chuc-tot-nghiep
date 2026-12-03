import Database from 'better-sqlite3';
import bcrypt from 'bcryptjs';
import { config, ensureStorageDirectories } from './config.ts';

let dbInstance: Database.Database | null = null;

export interface Migration {
  version: number;
  name: string;
  disableForeignKeys?: boolean;
  sql: string;
}

export const MIGRATIONS: Migration[] = [
  {
    version: 1,
    name: 'initial_graduation_memory_book_schema',
    sql: `
      CREATE TABLE IF NOT EXISTS admins (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        last_login_at TEXT
      );

      CREATE TABLE IF NOT EXISTS invitations (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        token TEXT NOT NULL UNIQUE,
        guest_name TEXT NOT NULL,
        rsvp_status TEXT NOT NULL DEFAULT 'pending' CHECK (rsvp_status IN ('pending', 'attending', 'maybe', 'declined')),
        rsvp_note TEXT NOT NULL DEFAULT '',
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        responded_at TEXT,
        revoked_at TEXT
      );

      CREATE INDEX IF NOT EXISTS idx_invitations_token ON invitations(token);
      CREATE INDEX IF NOT EXISTS idx_invitations_rsvp_status ON invitations(rsvp_status);
      CREATE INDEX IF NOT EXISTS idx_invitations_created_at ON invitations(created_at DESC);

      CREATE TABLE IF NOT EXISTS wishes (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        invitation_id INTEGER REFERENCES invitations(id) ON DELETE SET NULL,
        sender_name TEXT NOT NULL,
        relationship TEXT NOT NULL CHECK (relationship IN ('Bạn bè', 'Gia đình', 'Anh chị', 'Thầy cô', 'Đồng nghiệp', 'Khác')),
        message TEXT NOT NULL CHECK (length(message) <= 2000),
        memory_story TEXT NOT NULL DEFAULT '' CHECK (length(memory_story) <= 2000),
        visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
        moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'hidden')),
        is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
        is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_wishes_visibility_mod ON wishes(visibility, moderation_status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wishes_read_fav ON wishes(is_read, is_favorite);
      CREATE INDEX IF NOT EXISTS idx_wishes_invitation_id ON wishes(invitation_id);
      CREATE INDEX IF NOT EXISTS idx_wishes_created_at ON wishes(created_at DESC);

      CREATE TABLE IF NOT EXISTS wish_images (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        wish_id INTEGER NOT NULL REFERENCES wishes(id) ON DELETE CASCADE,
        original_filename TEXT NOT NULL,
        storage_path TEXT NOT NULL,
        thumbnail_path TEXT NOT NULL,
        mime_type TEXT NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
        file_size INTEGER NOT NULL CHECK (file_size > 0),
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE INDEX IF NOT EXISTS idx_wish_images_wish_id ON wish_images(wish_id);

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      CREATE TABLE IF NOT EXISTS sessions (
        id TEXT PRIMARY KEY,
        session_data TEXT NOT NULL,
        expires_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_sessions_expires_at ON sessions(expires_at);
    `,
  },
  {
    version: 2,
    name: 'add_em_relationship_option',
    disableForeignKeys: true,
    sql: `
      CREATE TABLE wishes_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        invitation_id INTEGER REFERENCES invitations(id) ON DELETE SET NULL,
        sender_name TEXT NOT NULL,
        relationship TEXT NOT NULL CHECK (relationship IN ('Bạn bè', 'Gia đình', 'Anh chị', 'Em', 'Thầy cô', 'Đồng nghiệp', 'Khác')),
        message TEXT NOT NULL CHECK (length(message) <= 2000),
        memory_story TEXT NOT NULL DEFAULT '' CHECK (length(memory_story) <= 2000),
        visibility TEXT NOT NULL DEFAULT 'private' CHECK (visibility IN ('private', 'public')),
        moderation_status TEXT NOT NULL DEFAULT 'pending' CHECK (moderation_status IN ('pending', 'approved', 'hidden')),
        is_read INTEGER NOT NULL DEFAULT 0 CHECK (is_read IN (0, 1)),
        is_favorite INTEGER NOT NULL DEFAULT 0 CHECK (is_favorite IN (0, 1)),
        idempotency_key TEXT UNIQUE,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );

      INSERT INTO wishes_new (
        id, invitation_id, sender_name, relationship, message, memory_story,
        visibility, moderation_status, is_read, is_favorite, idempotency_key,
        created_at, updated_at
      )
      SELECT
        id, invitation_id, sender_name, relationship, message, memory_story,
        visibility, moderation_status, is_read, is_favorite, idempotency_key,
        created_at, updated_at
      FROM wishes;

      DROP TABLE wishes;
      ALTER TABLE wishes_new RENAME TO wishes;

      CREATE INDEX IF NOT EXISTS idx_wishes_visibility_mod ON wishes(visibility, moderation_status, created_at DESC);
      CREATE INDEX IF NOT EXISTS idx_wishes_read_fav ON wishes(is_read, is_favorite);
      CREATE INDEX IF NOT EXISTS idx_wishes_invitation_id ON wishes(invitation_id);
      CREATE INDEX IF NOT EXISTS idx_wishes_created_at ON wishes(created_at DESC);
    `,
  },
];

const DEFAULT_SETTINGS: Array<[string, string]> = [
  ['graduate_name', 'Nguyễn Văn Thạnh'],
  ['university', 'Trường Đại học Nông Lâm TP.HCM'],
  ['ceremony_date', '04/12/2026'],
  ['ceremony_day_label', 'Thứ Sáu, ngày 04 tháng 12 năm 2026'],
  ['ceremony_time', '11h30 – 13h00'],
  ['ceremony_location', 'Khu phố 9, Phường Linh Xuân, TP.HCM'],
  ['contact_phone', '0352 169 819'],
  ['event_iso_start', '2026-12-04T11:30:00+07:00'],
  ['event_iso_end', '2026-12-04T13:00:00+07:00'],
];

function applyMigrations(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      name TEXT NOT NULL,
      applied_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const getApplied = db.prepare('SELECT version FROM schema_migrations WHERE version = ?');
  const insertMigration = db.prepare('INSERT INTO schema_migrations (version, name) VALUES (?, ?)');

  for (const migration of MIGRATIONS) {
    const existing = getApplied.get(migration.version) as { version: number } | undefined;
    if (!existing) {
      if (migration.disableForeignKeys) {
        db.pragma('foreign_keys = OFF');
      }
      try {
        const tx = db.transaction(() => {
          db.exec(migration.sql);
          insertMigration.run(migration.version, migration.name);
        });
        tx();
      } finally {
        if (migration.disableForeignKeys) {
          db.pragma('foreign_keys = ON');
          db.pragma('foreign_key_check');
        }
      }
    }
  }

  const seedSetting = db.prepare(
    'INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES (?, ?, datetime(\'now\'))'
  );
  const seedTx = db.transaction(() => {
    for (const [key, value] of DEFAULT_SETTINGS) {
      seedSetting.run(key, value);
    }
  });
  seedTx();
}

export function syncEnvAdminAccount(db: Database.Database): void {
  if (!config.adminUsername || !config.adminPassword) {
    return;
  }
  const hash = bcrypt.hashSync(config.adminPassword, 12);
  const existing = db.prepare('SELECT id FROM admins WHERE username = ?').get(config.adminUsername) as
    | { id: number }
    | undefined;
  if (existing) {
    db.prepare('UPDATE admins SET password_hash = ? WHERE id = ?').run(hash, existing.id);
  } else {
    db.prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)').run(
      config.adminUsername,
      hash
    );
  }
}

export function initDb(): Database.Database {
  ensureStorageDirectories();
  if (dbInstance) {
    return dbInstance;
  }
  const db = new Database(config.dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  db.pragma('foreign_keys = ON');
  db.pragma('synchronous = NORMAL');

  applyMigrations(db);
  syncEnvAdminAccount(db);
  dbInstance = db;
  return dbInstance;
}

export function getDb(): Database.Database {
  if (!dbInstance) {
    return initDb();
  }
  return dbInstance;
}

export function closeDb(): void {
  if (dbInstance) {
    try {
      dbInstance.pragma('wal_checkpoint(TRUNCATE)');
    } catch {
      // ignore checkpoint failure during close
    }
    dbInstance.close();
    dbInstance = null;
  }
}

export function getSchemaVersion(db: Database.Database): number {
  const row = db.prepare('SELECT COALESCE(MAX(version), 0) AS version FROM schema_migrations').get() as {
    version: number;
  };
  return row.version;
}
