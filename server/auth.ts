import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Request, Response, NextFunction } from 'express';
import { getDb } from './db.ts';
import { config } from './config.ts';

export const SESSION_COOKIE_NAME = 'nlu_admin_sid';
const SESSION_TTL_DAYS = 7;

export interface AdminSession {
  sessionId: string;
  adminId: number;
  username: string;
}

export interface RequestWithAdmin extends Request {
  adminSession?: AdminSession;
}

export function hasAnyAdmin(): boolean {
  const db = getDb();
  const row = db.prepare('SELECT COUNT(*) AS count FROM admins').get() as { count: number };
  return row.count > 0;
}

export function isEnvAdminConfigured(): boolean {
  return Boolean(config.adminUsername && config.adminPassword);
}

export function createFirstAdmin(username: string, password: string): { id: number; username: string } {
  const db = getDb();
  const hash = bcrypt.hashSync(password, 12);

  const tx = db.transaction(() => {
    const existing = db.prepare('SELECT COUNT(*) AS count FROM admins').get() as { count: number };
    if (existing.count > 0 || isEnvAdminConfigured()) {
      throw new Error('ADMIN_ALREADY_INITIALIZED');
    }
    const result = db
      .prepare('INSERT INTO admins (username, password_hash) VALUES (?, ?)')
      .run(username, hash);
    return {
      id: Number(result.lastInsertRowid),
      username,
    };
  });

  return tx();
}

function isHttpsRequest(req: Request): boolean {
  const proto = req.headers['x-forwarded-proto'];
  if (typeof proto === 'string' && proto.split(',')[0].trim() === 'https') {
    return true;
  }
  return Boolean(req.secure);
}

function signSessionId(sessionId: string): string {
  const sig = crypto.createHmac('sha256', config.sessionSecret).update(sessionId).digest('hex');
  return `${sessionId}.${sig}`;
}

function verifySignedSessionCookie(rawCookie: string): string | null {
  const dotIdx = rawCookie.lastIndexOf('.');
  if (dotIdx <= 0) return null;
  const sessionId = rawCookie.slice(0, dotIdx);
  const sig = rawCookie.slice(dotIdx + 1);
  if (!/^[a-f0-9]{64}$/.test(sessionId) || !/^[a-f0-9]{64}$/.test(sig)) {
    return null;
  }
  const expected = crypto.createHmac('sha256', config.sessionSecret).update(sessionId).digest('hex');
  const sigBuf = Buffer.from(sig, 'hex');
  const expBuf = Buffer.from(expected, 'hex');
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  return sessionId;
}

export function createAdminSession(
  adminId: number,
  username: string,
  req: Request,
  res: Response
): void {
  const db = getDb();
  const sessionId = crypto.randomBytes(32).toString('hex');
  const payload = JSON.stringify({ adminId, username });

  // Clean expired sessions opportunistically
  db.prepare("DELETE FROM sessions WHERE expires_at <= datetime('now')").run();
  db.prepare("INSERT INTO sessions (id, session_data, expires_at) VALUES (?, ?, datetime('now', ?))").run(
    sessionId,
    payload,
    `+${SESSION_TTL_DAYS} days`
  );

  const signed = signSessionId(sessionId);
  const maxAge = SESSION_TTL_DAYS * 24 * 60 * 60;
  const parts = [`${SESSION_COOKIE_NAME}=${encodeURIComponent(signed)}`, 'HttpOnly', 'Path=/', `Max-Age=${maxAge}`];

  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }

  res.setHeader('Set-Cookie', parts.join('; '));
}

export function clearAdminSession(req: Request, res: Response): void {
  const db = getDb();
  const raw = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof raw === 'string') {
    const sid = verifySignedSessionCookie(decodeURIComponent(raw));
    if (sid) {
      db.prepare('DELETE FROM sessions WHERE id = ?').run(sid);
    }
  }

  const parts = [`${SESSION_COOKIE_NAME}=`, 'HttpOnly', 'Path=/', 'Max-Age=0'];
  if (isHttpsRequest(req)) {
    parts.push('Secure', 'SameSite=None', 'Partitioned');
  } else {
    parts.push('SameSite=Lax');
  }
  res.setHeader('Set-Cookie', parts.join('; '));
}

export function resolveAdminSession(req: Request): AdminSession | null {
  const raw = req.cookies?.[SESSION_COOKIE_NAME];
  if (typeof raw !== 'string' || !raw) {
    return null;
  }

  const sessionId = verifySignedSessionCookie(decodeURIComponent(raw));
  if (!sessionId) {
    return null;
  }

  const db = getDb();
  const row = db
    .prepare("SELECT session_data FROM sessions WHERE id = ? AND expires_at > datetime('now')")
    .get(sessionId) as { session_data: string } | undefined;

  if (!row) {
    return null;
  }

  try {
    const parsed = JSON.parse(row.session_data) as { adminId: number; username: string };
    const admin = db.prepare('SELECT id, username FROM admins WHERE id = ?').get(parsed.adminId) as
      | { id: number; username: string }
      | undefined;
    if (!admin) {
      return null;
    }
    return {
      sessionId,
      adminId: admin.id,
      username: admin.username,
    };
  } catch {
    return null;
  }
}

export function requireAdmin(req: RequestWithAdmin, res: Response, next: NextFunction): void {
  const session = resolveAdminSession(req);
  if (!session) {
    res.status(401).json({ error: 'Vui lòng đăng nhập tài khoản quản trị.' });
    return;
  }
  req.adminSession = session;
  next();
}
