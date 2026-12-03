import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import dotenv from 'dotenv';

dotenv.config();

const cwd = process.cwd();
const dataDir = path.resolve(process.env.DATA_DIR || path.join(cwd, 'data'));
const dbPath = path.resolve(process.env.DB_PATH || path.join(dataDir, 'graduation.sqlite'));
const uploadsDir = path.resolve(process.env.UPLOADS_DIR || path.join(dataDir, 'uploads'));
const originalsDir = path.join(uploadsDir, 'originals');
const thumbsDir = path.join(uploadsDir, 'thumbs');
const backupDir = path.resolve(process.env.BACKUP_DIR || path.join(dataDir, 'backups'));
const retentionRaw = Number.parseInt(process.env.BACKUP_RETENTION_DAYS || '30', 10);
const backupRetentionDays = Number.isFinite(retentionRaw) ? Math.max(30, retentionRaw) : 30;
const port = Number.parseInt(process.env.PORT || '3000', 10) || 3000;

const runtimeSessionSecret = crypto.randomBytes(32).toString('hex');

export const config = {
  port,
  appUrl: (process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || '').trim(),
  enableSelfPing: process.env.ENABLE_SELF_PING === 'true',
  dataDir,
  dbPath,
  uploadsDir,
  originalsDir,
  thumbsDir,
  backupDir,
  backupRetentionDays,
  adminUsername: (process.env.ADMIN_USERNAME || '').trim(),
  adminPassword: process.env.ADMIN_PASSWORD || '',
  sessionSecret: (process.env.SESSION_SECRET || '').trim() || runtimeSessionSecret,
  nodeEnv: process.env.NODE_ENV || 'development',
};

export function ensureStorageDirectories(): void {
  for (const dir of [
    config.dataDir,
    path.dirname(config.dbPath),
    config.uploadsDir,
    config.originalsDir,
    config.thumbsDir,
    config.backupDir,
  ]) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

export function isPathInside(baseDir: string, targetPath: string): boolean {
  const resolvedBase = path.resolve(baseDir);
  const resolvedTarget = path.resolve(targetPath);
  return resolvedTarget.startsWith(resolvedBase + path.sep);
}
