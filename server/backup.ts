import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { ZipArchive } from 'archiver';
import AdmZip from 'adm-zip';
import Database from 'better-sqlite3';
import { config, ensureStorageDirectories, isPathInside } from './config.ts';
import { closeDb, getDb, getSchemaVersion, initDb } from './db.ts';

export interface BackupEntry {
  filename: string;
  sizeBytes: number;
  createdAt: string;
  isDaily: boolean;
}

function formatTimestamp(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}_${pad(date.getHours())}-${pad(
    date.getMinutes()
  )}-${pad(date.getSeconds())}`;
}

function formatDateKey(date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export async function createConsistentBackup(tag = 'manual'): Promise<BackupEntry> {
  ensureStorageDirectories();
  const db = getDb();
  const safeTag = tag.replace(/[^a-zA-Z0-9_-]/g, '');
  const stamp = formatTimestamp();
  const zipFilename = `grad-backup-${stamp}-${safeTag}.zip`;
  const zipPath = path.join(config.backupDir, zipFilename);
  const tempSqlitePath = path.join(config.backupDir, `.tmp-${stamp}-${crypto.randomUUID()}.sqlite`);

  try {
    // Use SQLite Online Backup API for transactionally consistent snapshot
    await db.backup(tempSqlitePath);

    const sqliteBytes = fs.readFileSync(tempSqlitePath);
    const sha256 = crypto.createHash('sha256').update(sqliteBytes).digest('hex');

    const counts = {
      invitations: (db.prepare('SELECT COUNT(*) AS c FROM invitations').get() as { c: number }).c,
      wishes: (db.prepare('SELECT COUNT(*) AS c FROM wishes').get() as { c: number }).c,
      wish_images: (db.prepare('SELECT COUNT(*) AS c FROM wish_images').get() as { c: number }).c,
    };

    const manifest = {
      createdAt: new Date().toISOString(),
      tag: safeTag,
      schemaVersion: getSchemaVersion(db),
      sqliteSha256: sha256,
      counts,
    };

    await new Promise<void>((resolve, reject) => {
      const output = fs.createWriteStream(zipPath);
      const archive = new ZipArchive({ zlib: { level: 6 } });

      output.on('close', () => resolve());
      output.on('error', reject);
      archive.on('error', reject);

      archive.pipe(output);
      archive.file(tempSqlitePath, { name: 'graduation.sqlite' });
      archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });
      if (fs.existsSync(config.uploadsDir)) {
        archive.directory(config.uploadsDir, 'uploads');
      }
      void archive.finalize();
    });

    const stat = fs.statSync(zipPath);
    pruneOldBackups();

    return {
      filename: zipFilename,
      sizeBytes: stat.size,
      createdAt: stat.mtime.toISOString(),
      isDaily: safeTag === 'daily',
    };
  } finally {
    if (fs.existsSync(tempSqlitePath)) {
      fs.unlinkSync(tempSqlitePath);
    }
  }
}

export function listBackups(): BackupEntry[] {
  ensureStorageDirectories();
  const files = fs.readdirSync(config.backupDir).filter((name) => name.endsWith('.zip') && !name.startsWith('.tmp-'));
  const entries: BackupEntry[] = [];
  for (const filename of files) {
    const fullPath = path.join(config.backupDir, filename);
    if (!isPathInside(config.backupDir, fullPath)) continue;
    const stat = fs.statSync(fullPath);
    if (!stat.isFile()) continue;
    entries.push({
      filename,
      sizeBytes: stat.size,
      createdAt: stat.mtime.toISOString(),
      isDaily: filename.includes('-daily.zip'),
    });
  }
  entries.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  return entries;
}

export function pruneOldBackups(): void {
  const all = listBackups();
  const daily = all.filter((b) => b.isDaily);
  const keepMinimum = Math.max(30, config.backupRetentionDays);
  if (daily.length <= keepMinimum) {
    return;
  }
  const toDelete = daily.slice(keepMinimum);
  for (const entry of toDelete) {
    const target = path.join(config.backupDir, entry.filename);
    if (isPathInside(config.backupDir, target) && fs.existsSync(target)) {
      fs.unlinkSync(target);
    }
  }
}

export async function restoreFromBackupBuffer(zipBuffer: Buffer): Promise<{
  preRestoreBackup: string;
  restoredWishes: number;
  restoredImages: number;
}> {
  ensureStorageDirectories();
  const tempExtractDir = path.join(config.backupDir, `.restore-${crypto.randomUUID()}`);
  fs.mkdirSync(tempExtractDir, { recursive: true });

  try {
    const zip = new AdmZip(zipBuffer);
    const entries = zip.getEntries();

    for (const entry of entries) {
      const normalizedName = entry.entryName.replace(/\\/g, '/');
      if (normalizedName.includes('..') || path.isAbsolute(normalizedName)) {
        throw new Error('File sao lưu chứa đường dẫn không hợp lệ.');
      }
      const destPath = path.resolve(tempExtractDir, normalizedName);
      if (!isPathInside(tempExtractDir, destPath) && destPath !== tempExtractDir) {
        throw new Error('Phát hiện đường dẫn thoát khỏi vùng giải nén.');
      }
      if (entry.isDirectory) {
        fs.mkdirSync(destPath, { recursive: true });
      } else {
        fs.mkdirSync(path.dirname(destPath), { recursive: true });
        fs.writeFileSync(destPath, entry.getData());
      }
    }

    const candidateDbPath = path.join(tempExtractDir, 'graduation.sqlite');
    if (!fs.existsSync(candidateDbPath)) {
      throw new Error('Không tìm thấy file graduation.sqlite trong bản sao lưu.');
    }

    // Validate SQLite integrity and required tables before touching live database
    const testDb = new Database(candidateDbPath, { readonly: true });
    let counts = { wishes: 0, images: 0 };
    try {
      const integrity = testDb.pragma('integrity_check') as Array<{ integrity_check: string }>;
      if (!integrity.length || integrity[0].integrity_check !== 'ok') {
        throw new Error('Kiểm tra toàn vẹn SQLite thất bại.');
      }
      const tables = testDb
        .prepare("SELECT name FROM sqlite_master WHERE type='table'")
        .all()
        .map((r) => (r as { name: string }).name);
      for (const required of ['admins', 'invitations', 'wishes', 'wish_images', 'settings', 'sessions']) {
        if (!tables.includes(required)) {
          throw new Error(`Thiếu bảng dữ liệu bắt buộc: ${required}`);
        }
      }
      counts = {
        wishes: (testDb.prepare('SELECT COUNT(*) AS c FROM wishes').get() as { c: number }).c,
        images: (testDb.prepare('SELECT COUNT(*) AS c FROM wish_images').get() as { c: number }).c,
      };
    } finally {
      testDb.close();
    }

    // Always take a pre-restore consistent backup first
    const safetyBackup = await createConsistentBackup('pre-restore');

    // Close active DB, swap files, reopen DB
    closeDb();
    try {
      for (const suffix of ['', '-wal', '-shm']) {
        const p = `${config.dbPath}${suffix}`;
        if (fs.existsSync(p)) {
          fs.unlinkSync(p);
        }
      }
      fs.copyFileSync(candidateDbPath, config.dbPath);

      const candidateUploads = path.join(tempExtractDir, 'uploads');
      if (fs.existsSync(candidateUploads)) {
        fs.rmSync(config.uploadsDir, { recursive: true, force: true });
        fs.cpSync(candidateUploads, config.uploadsDir, { recursive: true });
      }
      ensureStorageDirectories();
    } finally {
      initDb();
    }

    return {
      preRestoreBackup: safetyBackup.filename,
      restoredWishes: counts.wishes,
      restoredImages: counts.images,
    };
  } finally {
    fs.rmSync(tempExtractDir, { recursive: true, force: true });
  }
}

let schedulerTimer: NodeJS.Timeout | null = null;

export function startDailyBackupScheduler(): void {
  const ensureTodayDailyBackup = async () => {
    try {
      const todayPrefix = `grad-backup-${formatDateKey()}`;
      const existing = listBackups().some((b) => b.filename.startsWith(todayPrefix) && b.isDaily);
      if (!existing) {
        await createConsistentBackup('daily');
      }
    } catch (err) {
      console.error('Daily backup check failed:', err);
    }
  };

  setTimeout(() => {
    void ensureTodayDailyBackup();
  }, 4000);

  if (!schedulerTimer) {
    schedulerTimer = setInterval(() => {
      void ensureTodayDailyBackup();
    }, 60 * 60 * 1000);
    schedulerTimer.unref();
  }
}
