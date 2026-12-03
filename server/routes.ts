import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import bcrypt from 'bcryptjs';
import QRCode from 'qrcode';
import { ZipArchive } from 'archiver';
import { getDb } from './db.ts';
import { config, isPathInside } from './config.ts';
import {
  ALLOWED_MODERATION_STATUSES,
  ALLOWED_RELATIONSHIPS,
  ALLOWED_RSVP_STATUSES,
  ALLOWED_VISIBILITIES,
  cleanText,
  createRateLimiter,
  escapeCsvCell,
  isValidTokenFormat,
  verifySameOrigin,
} from './security.ts';
import {
  clearAdminSession,
  createAdminSession,
  createFirstAdmin,
  hasAnyAdmin,
  isEnvAdminConfigured,
  requireAdmin,
  resolveAdminSession,
  type RequestWithAdmin,
} from './auth.ts';
import {
  cleanupSavedImages,
  processAndSaveImages,
  resolveSafeUploadPath,
  uploadRestoreZipMiddleware,
  uploadWishImagesMiddleware,
} from './uploads.ts';
import { createConsistentBackup, listBackups, restoreFromBackupBuffer } from './backup.ts';

interface WishRow {
  id: number;
  invitation_id: number | null;
  sender_name: string;
  relationship: string;
  message: string;
  memory_story: string;
  visibility: 'private' | 'public';
  moderation_status: 'pending' | 'approved' | 'hidden';
  is_read: number;
  is_favorite: number;
  created_at: string;
  updated_at: string;
}

interface WishImageRow {
  id: number;
  wish_id: number;
  original_filename: string;
  storage_path: string;
  thumbnail_path: string;
  mime_type: string;
  file_size: number;
  created_at: string;
}

function getBaseUrl(req: Request): string {
  if (config.appUrl && /^https?:\/\//i.test(config.appUrl)) {
    return config.appUrl.replace(/\/+$/, '');
  }
  const proto = (req.headers['x-forwarded-proto'] || req.protocol || 'http').toString().split(',')[0].trim();
  const host = (req.headers['x-forwarded-host'] || req.headers.host || `localhost:${config.port}`)
    .toString()
    .split(',')[0]
    .trim();
  return `${proto}://${host}`;
}

export function createApiRouter(): express.Router {
  const router = express.Router();

  const loginLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 12,
    message: 'Thử đăng nhập quá nhiều lần. Vui lòng đợi 15 phút.',
  });

  const wishLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 15,
    message: 'Bạn gửi lời chúc hơi nhanh. Vui lòng thử lại sau ít phút.',
  });

  const rsvpLimiter = createRateLimiter({
    windowMs: 15 * 60 * 1000,
    max: 30,
    message: 'Quá nhiều yêu cầu cập nhật xác nhận tham dự. Vui lòng thử lại sau.',
  });

  // ---------------------------------------------------------------------------
  // Health & Public Event Metadata
  // ---------------------------------------------------------------------------
  router.get('/health', (_req, res) => {
    const db = getDb();
    const ok = db.prepare('SELECT 1 AS ok').get() as { ok: number };
    res.json({ ok: ok.ok === 1, timestamp: new Date().toISOString() });
  });

  router.get('/public/event', (_req, res) => {
    const db = getDb();
    const rows = db.prepare('SELECT key, value FROM settings').all() as Array<{ key: string; value: string }>;
    const settings: Record<string, string> = {};
    for (const row of rows) {
      settings[row.key] = row.value;
    }

    const stats = db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM wishes WHERE visibility = 'public' AND moderation_status = 'approved') AS public_wishes_count,
          (SELECT COUNT(*) FROM wish_images wi JOIN wishes w ON wi.wish_id = w.id WHERE w.visibility = 'public' AND w.moderation_status = 'approved') AS public_images_count,
          (SELECT COUNT(*) FROM invitations WHERE rsvp_status = 'attending' AND revoked_at IS NULL) AS attending_count`
      )
      .get() as { public_wishes_count: number; public_images_count: number; attending_count: number };

    res.json({
      event: settings,
      stats,
    });
  });

  // ---------------------------------------------------------------------------
  // Personalized Invitations & RSVP
  // ---------------------------------------------------------------------------
  router.get('/invitations/:token', (req, res) => {
    const token = (req.params.token || '').trim();
    if (!isValidTokenFormat(token)) {
      res.status(404).json({ error: 'Không tìm thấy thiệp mời này.' });
      return;
    }

    const db = getDb();
    const invite = db
      .prepare(
        'SELECT id, token, guest_name, rsvp_status, rsvp_note, created_at, responded_at, revoked_at FROM invitations WHERE token = ?'
      )
      .get(token) as
      | {
          id: number;
          token: string;
          guest_name: string;
          rsvp_status: string;
          rsvp_note: string;
          created_at: string;
          responded_at: string | null;
          revoked_at: string | null;
        }
      | undefined;

    if (!invite || invite.revoked_at) {
      res.status(404).json({ error: 'Thiệp mời không tồn tại hoặc đã bị thu hồi.' });
      return;
    }

    res.json({
      invitation: {
        token: invite.token,
        guest_name: invite.guest_name,
        rsvp_status: invite.rsvp_status,
        rsvp_note: invite.rsvp_note,
        responded_at: invite.responded_at,
      },
    });
  });

  router.post('/invitations/:token/rsvp', rsvpLimiter, verifySameOrigin, (req, res) => {
    const token = (req.params.token || '').trim();
    if (!isValidTokenFormat(token)) {
      res.status(404).json({ error: 'Không tìm thấy thiệp mời.' });
      return;
    }

    const status = cleanText(req.body?.rsvp_status, 24);
    const note = cleanText(req.body?.rsvp_note, 500);

    if (!ALLOWED_RSVP_STATUSES.includes(status as (typeof ALLOWED_RSVP_STATUSES)[number])) {
      res.status(400).json({ error: 'Trạng thái tham dự không hợp lệ.' });
      return;
    }

    const db = getDb();
    const invite = db
      .prepare('SELECT id, guest_name, revoked_at FROM invitations WHERE token = ?')
      .get(token) as { id: number; guest_name: string; revoked_at: string | null } | undefined;

    if (!invite || invite.revoked_at) {
      res.status(404).json({ error: 'Thiệp mời không tồn tại hoặc đã hết hiệu lực.' });
      return;
    }

    db.prepare(
      "UPDATE invitations SET rsvp_status = ?, rsvp_note = ?, responded_at = datetime('now') WHERE id = ?"
    ).run(status, note, invite.id);

    const updated = db
      .prepare('SELECT token, guest_name, rsvp_status, rsvp_note, responded_at FROM invitations WHERE id = ?')
      .get(invite.id);

    res.json({ invitation: updated });
  });

  // ---------------------------------------------------------------------------
  // Wishes Submission (Public Form, No Login Required)
  // ---------------------------------------------------------------------------
  router.post(
    '/wishes',
    wishLimiter,
    verifySameOrigin,
    (req: Request, res: Response, next: NextFunction) => {
      uploadWishImagesMiddleware.array('images', 5)(req, res, (err: unknown) => {
        if (err) {
          const msg =
            err instanceof Error && 'code' in err && (err as { code?: string }).code === 'LIMIT_FILE_SIZE'
              ? 'Mỗi ảnh kỷ niệm không được vượt quá 5 MB.'
              : err instanceof Error && 'code' in err && (err as { code?: string }).code === 'LIMIT_FILE_COUNT'
                ? 'Chỉ được tải lên tối đa 5 ảnh kỷ niệm.'
                : err instanceof Error
                  ? err.message
                  : 'Không thể tải ảnh lên.';
          res.status(400).json({ error: msg });
          return;
        }
        next();
      });
    },
    async (req: Request, res: Response) => {
      const senderName = cleanText(req.body?.sender_name, 120);
      const relationship = cleanText(req.body?.relationship, 40);
      const message = cleanText(req.body?.message, 2000);
      const memoryStory = cleanText(req.body?.memory_story, 2000);
      const visibilityRaw = cleanText(req.body?.visibility || 'private', 16);
      const visibility = visibilityRaw === 'public' ? 'public' : 'private';
      const inviteToken = cleanText(req.body?.invite_token, 64);
      const idempotencyKey = cleanText(req.body?.idempotency_key, 120) || null;
      const consentImages = req.body?.consent_share_images === 'true' || req.body?.consent_share_images === true;

      if (!senderName || senderName.length < 1) {
        res.status(400).json({ error: 'Vui lòng nhập tên của bạn.' });
        return;
      }

      if (!ALLOWED_RELATIONSHIPS.includes(relationship as (typeof ALLOWED_RELATIONSHIPS)[number])) {
        res.status(400).json({ error: 'Vui lòng chọn mối quan hệ hợp lệ.' });
        return;
      }

      if (!message || message.length < 2) {
        res.status(400).json({ error: 'Vui lòng viết lời chúc tốt nghiệp (tối thiểu 2 ký tự).' });
        return;
      }

      const rawMessage = typeof req.body?.message === 'string' ? req.body.message.trim() : '';
      if (rawMessage.length > 2000) {
        res.status(400).json({ error: 'Lời chúc tối đa 2.000 ký tự.' });
        return;
      }

      const files = Array.isArray(req.files) ? (req.files as Express.Multer.File[]) : [];
      if (files.length > 5) {
        res.status(400).json({ error: 'Tối đa 5 ảnh kỷ niệm.' });
        return;
      }

      if (files.length > 0 && !consentImages) {
        res.status(400).json({ error: 'Vui lòng xác nhận quyền chia sẻ hình ảnh trước khi gửi.' });
        return;
      }

      const db = getDb();

      // Deduplicate repeated clicks via idempotency key
      if (idempotencyKey) {
        const existing = db.prepare('SELECT id, created_at FROM wishes WHERE idempotency_key = ?').get(idempotencyKey) as
          | { id: number; created_at: string }
          | undefined;
        if (existing) {
          res.status(200).json({
            wish: {
              id: existing.id,
              created_at: existing.created_at,
              deduplicated: true,
            },
          });
          return;
        }
      }

      let invitationId: number | null = null;
      if (inviteToken && isValidTokenFormat(inviteToken)) {
        const inv = db
          .prepare('SELECT id, revoked_at FROM invitations WHERE token = ?')
          .get(inviteToken) as { id: number; revoked_at: string | null } | undefined;
        if (inv && !inv.revoked_at) {
          invitationId = inv.id;
        }
      }

      let savedImages: Awaited<ReturnType<typeof processAndSaveImages>> = [];
      try {
        if (files.length > 0) {
          savedImages = await processAndSaveImages(files);
        }

        const insertTx = db.transaction(() => {
          const wishRes = db
            .prepare(
              `INSERT INTO wishes (
                invitation_id, sender_name, relationship, message, memory_story,
                visibility, moderation_status, is_read, is_favorite, idempotency_key
              ) VALUES (?, ?, ?, ?, ?, ?, 'pending', 0, 0, ?)`
            )
            .run(invitationId, senderName, relationship, message, memoryStory, visibility, idempotencyKey);

          const wishId = Number(wishRes.lastInsertRowid);
          const insertImg = db.prepare(
            `INSERT INTO wish_images (
              wish_id, original_filename, storage_path, thumbnail_path, mime_type, file_size
            ) VALUES (?, ?, ?, ?, ?, ?)`
          );

          for (const img of savedImages) {
            insertImg.run(
              wishId,
              img.originalFilename,
              img.storagePath,
              img.thumbnailPath,
              img.mimeType,
              img.fileSize
            );
          }

          return wishId;
        });

        const wishId = insertTx();
        res.status(201).json({
          wish: {
            id: wishId,
            visibility,
            images_count: savedImages.length,
          },
        });
      } catch (err) {
        cleanupSavedImages(savedImages);
        const msg = err instanceof Error ? err.message : 'Không thể lưu lời chúc. Vui lòng thử lại.';
        res.status(400).json({ error: msg });
      }
    }
  );

  // ---------------------------------------------------------------------------
  // Public Memories Book (STRICTLY public + approved only)
  // ---------------------------------------------------------------------------
  router.get('/memories', (req, res) => {
    const db = getDb();
    const page = Math.max(1, Number.parseInt(String(req.query.page || '1'), 10) || 1);
    const limit = Math.min(24, Math.max(1, Number.parseInt(String(req.query.limit || '12'), 10) || 12));
    const offset = (page - 1) * limit;
    const relationship = cleanText(req.query.relationship, 40);

    const conditions = ["visibility = 'public'", "moderation_status = 'approved'"];
    const params: unknown[] = [];

    if (relationship && ALLOWED_RELATIONSHIPS.includes(relationship as (typeof ALLOWED_RELATIONSHIPS)[number])) {
      conditions.push('relationship = ?');
      params.push(relationship);
    }

    const whereClause = `WHERE ${conditions.join(' AND ')}`;

    const totalRow = db
      .prepare(`SELECT COUNT(*) AS total FROM wishes ${whereClause}`)
      .get(...params) as { total: number };

    const rows = db
      .prepare(
        `SELECT id, sender_name, relationship, message, memory_story, is_favorite, created_at
         FROM wishes
         ${whereClause}
         ORDER BY is_favorite DESC, datetime(created_at) DESC, id DESC
         LIMIT ? OFFSET ?`
      )
      .all(...params, limit, offset) as Array<{
      id: number;
      sender_name: string;
      relationship: string;
      message: string;
      memory_story: string;
      is_favorite: number;
      created_at: string;
    }>;

    const getImages = db.prepare(
      'SELECT id, original_filename, mime_type, created_at FROM wish_images WHERE wish_id = ? ORDER BY id ASC'
    );

    const memories = rows.map((row) => {
      const imgs = getImages.all(row.id) as Array<{
        id: number;
        original_filename: string;
        mime_type: string;
        created_at: string;
      }>;
      return {
        id: row.id,
        sender_name: row.sender_name,
        relationship: row.relationship,
        message: row.message,
        memory_story: row.memory_story,
        is_favorite: Boolean(row.is_favorite),
        created_at: row.created_at,
        images: imgs.map((img) => ({
          id: img.id,
          url: `/api/memories/images/${img.id}`,
          thumbnail_url: `/api/memories/images/${img.id}?variant=thumb`,
          mime_type: img.mime_type,
        })),
      };
    });

    res.json({
      memories,
      pagination: {
        page,
        limit,
        total: totalRow.total,
        totalPages: Math.max(1, Math.ceil(totalRow.total / limit)),
        hasMore: offset + memories.length < totalRow.total,
      },
    });
  });

  router.get('/memories/images/:imageId', (req, res) => {
    const imageId = Number.parseInt(req.params.imageId, 10);
    if (!Number.isFinite(imageId) || imageId <= 0) {
      res.status(404).end();
      return;
    }

    const db = getDb();
    const row = db
      .prepare(
        `SELECT wi.storage_path, wi.thumbnail_path, wi.mime_type
         FROM wish_images wi
         JOIN wishes w ON wi.wish_id = w.id
         WHERE wi.id = ? AND w.visibility = 'public' AND w.moderation_status = 'approved'`
      )
      .get(imageId) as { storage_path: string; thumbnail_path: string; mime_type: string } | undefined;

    if (!row) {
      res.status(404).end();
      return;
    }

    const useThumb = req.query.variant === 'thumb';
    const targetPath = resolveSafeUploadPath(useThumb ? row.thumbnail_path : row.storage_path);
    if (!targetPath) {
      res.status(404).end();
      return;
    }

    res.setHeader('Content-Type', useThumb ? 'image/webp' : row.mime_type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.sendFile(targetPath);
  });

  router.get('/memories/:id', (req, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(404).json({ error: 'Không tìm thấy kỷ niệm.' });
      return;
    }

    const db = getDb();
    const row = db
      .prepare(
        `SELECT id, sender_name, relationship, message, memory_story, is_favorite, created_at
         FROM wishes
         WHERE id = ? AND visibility = 'public' AND moderation_status = 'approved'`
      )
      .get(id) as
      | {
          id: number;
          sender_name: string;
          relationship: string;
          message: string;
          memory_story: string;
          is_favorite: number;
          created_at: string;
        }
      | undefined;

    if (!row) {
      res.status(404).json({ error: 'Kỷ niệm không tồn tại hoặc không ở chế độ công khai.' });
      return;
    }

    const imgs = db
      .prepare('SELECT id, mime_type FROM wish_images WHERE wish_id = ? ORDER BY id ASC')
      .all(row.id) as Array<{ id: number; mime_type: string }>;

    res.json({
      memory: {
        ...row,
        is_favorite: Boolean(row.is_favorite),
        images: imgs.map((img) => ({
          id: img.id,
          url: `/api/memories/images/${img.id}`,
          thumbnail_url: `/api/memories/images/${img.id}?variant=thumb`,
          mime_type: img.mime_type,
        })),
      },
    });
  });

  // ---------------------------------------------------------------------------
  // Admin Authentication & First-Run Setup
  // ---------------------------------------------------------------------------
  router.get('/admin/session', (req, res) => {
    const session = resolveAdminSession(req);
    const anyAdmin = hasAnyAdmin();
    res.json({
      authenticated: Boolean(session),
      username: session?.username || null,
      needsSetup: !anyAdmin && !isEnvAdminConfigured(),
    });
  });

  router.post('/admin/setup', loginLimiter, verifySameOrigin, (req, res) => {
    if (hasAnyAdmin() || isEnvAdminConfigured()) {
      res.status(403).json({ error: 'Tài khoản quản trị đã được thiết lập.' });
      return;
    }

    const username = cleanText(req.body?.username, 60);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!/^[A-Za-z0-9_.-]{3,50}$/.test(username)) {
      res.status(400).json({ error: 'Tên đăng nhập phải từ 3–50 ký tự (chữ cái, số, ., _, -).' });
      return;
    }
    if (password.length < 8 || password.length > 128) {
      res.status(400).json({ error: 'Mật khẩu quản trị phải có ít nhất 8 ký tự.' });
      return;
    }

    try {
      const created = createFirstAdmin(username, password);
      createAdminSession(created.id, created.username, req, res);
      res.status(201).json({ authenticated: true, username: created.username });
    } catch {
      res.status(409).json({ error: 'Tài khoản quản trị đã tồn tại.' });
    }
  });

  router.post('/admin/login', loginLimiter, verifySameOrigin, (req, res) => {
    const username = cleanText(req.body?.username, 60);
    const password = typeof req.body?.password === 'string' ? req.body.password : '';

    if (!username || !password) {
      res.status(400).json({ error: 'Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu.' });
      return;
    }

    const db = getDb();
    const admin = db
      .prepare('SELECT id, username, password_hash FROM admins WHERE username = ?')
      .get(username) as { id: number; username: string; password_hash: string } | undefined;

    if (!admin || !bcrypt.compareSync(password, admin.password_hash)) {
      res.status(401).json({ error: 'Tên đăng nhập hoặc mật khẩu không chính xác.' });
      return;
    }

    db.prepare("UPDATE admins SET last_login_at = datetime('now') WHERE id = ?").run(admin.id);
    createAdminSession(admin.id, admin.username, req, res);
    res.json({ authenticated: true, username: admin.username });
  });

  router.post('/admin/logout', verifySameOrigin, (req, res) => {
    clearAdminSession(req, res);
    res.json({ ok: true });
  });

  // ---------------------------------------------------------------------------
  // Admin Dashboard & Data Management (Protected)
  // ---------------------------------------------------------------------------
  router.get('/admin/dashboard', requireAdmin, (_req: RequestWithAdmin, res) => {
    const db = getDb();
    const stats = db
      .prepare(
        `SELECT
          (SELECT COUNT(*) FROM invitations WHERE revoked_at IS NULL) AS total_invitations,
          (SELECT COUNT(*) FROM invitations WHERE revoked_at IS NULL AND rsvp_status = 'attending') AS attending_count,
          (SELECT COUNT(*) FROM invitations WHERE revoked_at IS NULL AND rsvp_status = 'maybe') AS maybe_count,
          (SELECT COUNT(*) FROM invitations WHERE revoked_at IS NULL AND rsvp_status = 'declined') AS declined_count,
          (SELECT COUNT(*) FROM invitations WHERE revoked_at IS NULL AND rsvp_status = 'pending') AS pending_rsvp_count,
          (SELECT COUNT(*) FROM wishes) AS total_wishes,
          (SELECT COUNT(*) FROM wishes WHERE is_read = 0) AS unread_wishes,
          (SELECT COUNT(*) FROM wishes WHERE visibility = 'public' AND moderation_status = 'approved') AS public_approved_wishes,
          (SELECT COUNT(*) FROM wishes WHERE visibility = 'public' AND moderation_status = 'pending') AS public_pending_wishes,
          (SELECT COUNT(*) FROM wish_images) AS total_images`
      )
      .get();

    const latestWishes = db
      .prepare(
        `SELECT id, sender_name, relationship, message, visibility, moderation_status, is_read, is_favorite, created_at
         FROM wishes
         ORDER BY datetime(created_at) DESC, id DESC
         LIMIT 5`
      )
      .all();

    res.json({
      stats,
      latestWishes,
      backups: listBackups().slice(0, 5),
    });
  });

  // Invitations management
  router.get('/admin/invitations', requireAdmin, async (req: RequestWithAdmin, res) => {
    const db = getDb();
    const baseUrl = getBaseUrl(req);
    const rows = db
      .prepare(
        `SELECT id, token, guest_name, rsvp_status, rsvp_note, created_at, responded_at, revoked_at
         FROM invitations
         ORDER BY datetime(created_at) DESC, id DESC`
      )
      .all() as Array<{
      id: number;
      token: string;
      guest_name: string;
      rsvp_status: string;
      rsvp_note: string;
      created_at: string;
      responded_at: string | null;
      revoked_at: string | null;
    }>;

    const invitations = await Promise.all(
      rows.map(async (row) => {
        const inviteUrl = `${baseUrl}/invite/${row.token}`;
        const qrDataUrl = await QRCode.toDataURL(inviteUrl, {
          width: 240,
          margin: 1,
          color: { dark: '#081726', light: '#FFF8ED' },
        });
        return {
          ...row,
          invite_url: inviteUrl,
          qr_data_url: qrDataUrl,
        };
      })
    );

    res.json({ invitations });
  });

  router.post('/admin/invitations', requireAdmin, verifySameOrigin, async (req: RequestWithAdmin, res) => {
    const guestName = cleanText(req.body?.guest_name, 120);
    if (!guestName) {
      res.status(400).json({ error: 'Vui lòng nhập tên khách mời.' });
      return;
    }

    const db = getDb();
    const token = crypto.randomBytes(16).toString('base64url');
    const result = db
      .prepare('INSERT INTO invitations (token, guest_name) VALUES (?, ?)')
      .run(token, guestName);

    const created = db
      .prepare(
        'SELECT id, token, guest_name, rsvp_status, rsvp_note, created_at, responded_at, revoked_at FROM invitations WHERE id = ?'
      )
      .get(result.lastInsertRowid) as {
      id: number;
      token: string;
      guest_name: string;
      rsvp_status: string;
      rsvp_note: string;
      created_at: string;
      responded_at: string | null;
      revoked_at: string | null;
    };

    const inviteUrl = `${getBaseUrl(req)}/invite/${created.token}`;
    const qrDataUrl = await QRCode.toDataURL(inviteUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#081726', light: '#FFF8ED' },
    });

    res.status(201).json({
      invitation: {
        ...created,
        invite_url: inviteUrl,
        qr_data_url: qrDataUrl,
      },
    });
  });

  router.patch('/admin/invitations/:id', requireAdmin, verifySameOrigin, (req: RequestWithAdmin, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'ID không hợp lệ.' });
      return;
    }
    const db = getDb();
    const existing = db.prepare('SELECT id FROM invitations WHERE id = ?').get(id);
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy thiệp mời.' });
      return;
    }

    if (typeof req.body?.guest_name === 'string') {
      const name = cleanText(req.body.guest_name, 120);
      if (!name) {
        res.status(400).json({ error: 'Tên khách mời không được để trống.' });
        return;
      }
      db.prepare('UPDATE invitations SET guest_name = ? WHERE id = ?').run(name, id);
    }

    if (typeof req.body?.revoked === 'boolean') {
      db.prepare("UPDATE invitations SET revoked_at = ? WHERE id = ?").run(
        req.body.revoked ? new Date().toISOString() : null,
        id
      );
    }

    const updated = db
      .prepare(
        'SELECT id, token, guest_name, rsvp_status, rsvp_note, created_at, responded_at, revoked_at FROM invitations WHERE id = ?'
      )
      .get(id);
    res.json({ invitation: updated });
  });

  router.delete('/admin/invitations/:id', requireAdmin, verifySameOrigin, (req: RequestWithAdmin, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'ID không hợp lệ.' });
      return;
    }
    const db = getDb();
    const result = db.prepare('DELETE FROM invitations WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy thiệp mời.' });
      return;
    }
    res.json({ ok: true });
  });

  // Wishes management
  router.get('/admin/wishes', requireAdmin, (req: RequestWithAdmin, res) => {
    const db = getDb();
    const q = cleanText(req.query.q, 100);
    const visibility = cleanText(req.query.visibility, 20);
    const modStatus = cleanText(req.query.moderation_status, 20);
    const relationship = cleanText(req.query.relationship, 40);
    const onlyUnread = req.query.unread === '1' || req.query.unread === 'true';
    const onlyFavorite = req.query.favorite === '1' || req.query.favorite === 'true';

    const conditions: string[] = [];
    const params: unknown[] = [];

    if (q) {
      conditions.push('(w.sender_name LIKE ? OR w.message LIKE ? OR w.memory_story LIKE ?)');
      const pattern = `%${q}%`;
      params.push(pattern, pattern, pattern);
    }
    if (visibility && ALLOWED_VISIBILITIES.includes(visibility as (typeof ALLOWED_VISIBILITIES)[number])) {
      conditions.push('w.visibility = ?');
      params.push(visibility);
    }
    if (modStatus && ALLOWED_MODERATION_STATUSES.includes(modStatus as (typeof ALLOWED_MODERATION_STATUSES)[number])) {
      conditions.push('w.moderation_status = ?');
      params.push(modStatus);
    }
    if (relationship && ALLOWED_RELATIONSHIPS.includes(relationship as (typeof ALLOWED_RELATIONSHIPS)[number])) {
      conditions.push('w.relationship = ?');
      params.push(relationship);
    }
    if (onlyUnread) {
      conditions.push('w.is_read = 0');
    }
    if (onlyFavorite) {
      conditions.push('w.is_favorite = 1');
    }

    const whereClause = conditions.length ? `WHERE ${conditions.join(' AND ')}` : '';
    const rows = db
      .prepare(
        `SELECT w.*, i.guest_name AS invited_guest_name
         FROM wishes w
         LEFT JOIN invitations i ON w.invitation_id = i.id
         ${whereClause}
         ORDER BY datetime(w.created_at) DESC, w.id DESC`
      )
      .all(...params) as Array<WishRow & { invited_guest_name: string | null }>;

    const getImgs = db.prepare('SELECT * FROM wish_images WHERE wish_id = ? ORDER BY id ASC');

    const wishes = rows.map((row) => {
      const imgs = getImgs.all(row.id) as WishImageRow[];
      return {
        ...row,
        is_read: Boolean(row.is_read),
        is_favorite: Boolean(row.is_favorite),
        images: imgs.map((img) => ({
          id: img.id,
          original_filename: img.original_filename,
          mime_type: img.mime_type,
          file_size: img.file_size,
          url: `/api/admin/images/${img.id}`,
          thumbnail_url: `/api/admin/images/${img.id}?variant=thumb`,
          download_url: `/api/admin/images/${img.id}?download=1`,
        })),
      };
    });

    res.json({ wishes });
  });

  router.patch('/admin/wishes/:id', requireAdmin, verifySameOrigin, (req: RequestWithAdmin, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'ID lời chúc không hợp lệ.' });
      return;
    }

    const db = getDb();
    const existing = db.prepare('SELECT * FROM wishes WHERE id = ?').get(id) as WishRow | undefined;
    if (!existing) {
      res.status(404).json({ error: 'Không tìm thấy lời chúc.' });
      return;
    }

    const updates: string[] = [];
    const params: unknown[] = [];

    if (typeof req.body?.is_read === 'boolean') {
      updates.push('is_read = ?');
      params.push(req.body.is_read ? 1 : 0);
    }
    if (typeof req.body?.is_favorite === 'boolean') {
      updates.push('is_favorite = ?');
      params.push(req.body.is_favorite ? 1 : 0);
    }
    if (typeof req.body?.moderation_status === 'string') {
      const nextMod = req.body.moderation_status;
      if (!ALLOWED_MODERATION_STATUSES.includes(nextMod as (typeof ALLOWED_MODERATION_STATUSES)[number])) {
        res.status(400).json({ error: 'Trạng thái duyệt không hợp lệ.' });
        return;
      }
      updates.push('moderation_status = ?');
      params.push(nextMod);
    }
    if (typeof req.body?.visibility === 'string') {
      const nextVis = req.body.visibility;
      if (!ALLOWED_VISIBILITIES.includes(nextVis as (typeof ALLOWED_VISIBILITIES)[number])) {
        res.status(400).json({ error: 'Chế độ hiển thị không hợp lệ.' });
        return;
      }
      updates.push('visibility = ?');
      params.push(nextVis);
    }

    if (updates.length === 0) {
      res.status(400).json({ error: 'Không có trường dữ liệu nào cần cập nhật.' });
      return;
    }

    updates.push("updated_at = datetime('now')");
    params.push(id);

    db.prepare(`UPDATE wishes SET ${updates.join(', ')} WHERE id = ?`).run(...params);
    const updated = db.prepare('SELECT * FROM wishes WHERE id = ?').get(id) as WishRow;
    res.json({
      wish: {
        ...updated,
        is_read: Boolean(updated.is_read),
        is_favorite: Boolean(updated.is_favorite),
      },
    });
  });

  router.delete('/admin/wishes/:id', requireAdmin, verifySameOrigin, (req: RequestWithAdmin, res) => {
    const id = Number.parseInt(req.params.id, 10);
    if (!Number.isFinite(id) || id <= 0) {
      res.status(400).json({ error: 'ID không hợp lệ.' });
      return;
    }

    const db = getDb();
    const images = db
      .prepare('SELECT storage_path, thumbnail_path FROM wish_images WHERE wish_id = ?')
      .all(id) as Array<{ storage_path: string; thumbnail_path: string }>;

    const result = db.prepare('DELETE FROM wishes WHERE id = ?').run(id);
    if (result.changes === 0) {
      res.status(404).json({ error: 'Không tìm thấy lời chúc.' });
      return;
    }

    cleanupSavedImages(
      images.map((i) => ({ storagePath: i.storage_path, thumbnailPath: i.thumbnail_path }))
    );

    res.json({ ok: true });
  });

  router.get('/admin/images/:imageId', requireAdmin, (req: RequestWithAdmin, res) => {
    const imageId = Number.parseInt(req.params.imageId, 10);
    if (!Number.isFinite(imageId) || imageId <= 0) {
      res.status(404).end();
      return;
    }

    const db = getDb();
    const img = db.prepare('SELECT * FROM wish_images WHERE id = ?').get(imageId) as WishImageRow | undefined;
    if (!img) {
      res.status(404).end();
      return;
    }

    const useThumb = req.query.variant === 'thumb';
    const targetPath = resolveSafeUploadPath(useThumb ? img.thumbnail_path : img.storage_path);
    if (!targetPath) {
      res.status(404).end();
      return;
    }

    res.setHeader('Content-Type', useThumb ? 'image/webp' : img.mime_type);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (req.query.download === '1') {
      const safeName = img.original_filename.replace(/[^\p{L}\p{N}._-]+/gu, '_');
      res.setHeader('Content-Disposition', `attachment; filename="${safeName}"`);
    }
    res.sendFile(targetPath);
  });

  // ---------------------------------------------------------------------------
  // Exports (CSV, JSON, Full Memories ZIP)
  // ---------------------------------------------------------------------------
  router.get('/admin/export', requireAdmin, async (req: RequestWithAdmin, res) => {
    const type = cleanText(req.query.type || 'wishes_json', 32);
    const db = getDb();

    if (type === 'rsvp_csv') {
      const rows = db
        .prepare(
          'SELECT id, guest_name, token, rsvp_status, rsvp_note, created_at, responded_at, revoked_at FROM invitations ORDER BY id ASC'
        )
        .all() as Array<{
        id: number;
        guest_name: string;
        token: string;
        rsvp_status: string;
        rsvp_note: string;
        created_at: string;
        responded_at: string | null;
        revoked_at: string | null;
      }>;

      const header = ['ID', 'Tên khách mời', 'Token', 'Trạng thái RSVP', 'Ghi chú', 'Ngày tạo', 'Ngày phản hồi', 'Thu hồi'];
      const lines = [
        header.map(escapeCsvCell).join(','),
        ...rows.map((r) =>
          [
            r.id,
            r.guest_name,
            r.token,
            r.rsvp_status,
            r.rsvp_note,
            r.created_at,
            r.responded_at || '',
            r.revoked_at || '',
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="rsvp-khach-moi-2026.csv"');
      res.send('\uFEFF' + lines.join('\r\n'));
      return;
    }

    const wishes = db
      .prepare('SELECT * FROM wishes ORDER BY datetime(created_at) DESC, id DESC')
      .all() as WishRow[];
    const allImages = db.prepare('SELECT * FROM wish_images ORDER BY id ASC').all() as WishImageRow[];
    const imgsByWish = new Map<number, WishImageRow[]>();
    for (const img of allImages) {
      const arr = imgsByWish.get(img.wish_id) || [];
      arr.push(img);
      imgsByWish.set(img.wish_id, arr);
    }

    if (type === 'wishes_csv') {
      const header = [
        'ID',
        'Người gửi',
        'Mối quan hệ',
        'Lời chúc',
        'Kỷ niệm',
        'Hiển thị',
        'Kiểm duyệt',
        'Đã đọc',
        'Yêu thích',
        'Số ảnh',
        'Ngày gửi',
      ];
      const lines = [
        header.map(escapeCsvCell).join(','),
        ...wishes.map((w) =>
          [
            w.id,
            w.sender_name,
            w.relationship,
            w.message,
            w.memory_story,
            w.visibility,
            w.moderation_status,
            w.is_read ? 'Có' : 'Chưa',
            w.is_favorite ? 'Có' : 'Không',
            (imgsByWish.get(w.id) || []).length,
            w.created_at,
          ]
            .map(escapeCsvCell)
            .join(',')
        ),
      ];
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="loi-chuc-tot-nghiep-2026.csv"');
      res.send('\uFEFF' + lines.join('\r\n'));
      return;
    }

    if (type === 'wishes_json') {
      const payload = {
        exportedAt: new Date().toISOString(),
        graduate: 'Nguyễn Văn Thạnh',
        wishes: wishes.map((w) => ({
          ...w,
          is_read: Boolean(w.is_read),
          is_favorite: Boolean(w.is_favorite),
          images: (imgsByWish.get(w.id) || []).map((img) => ({
            id: img.id,
            original_filename: img.original_filename,
            mime_type: img.mime_type,
            file_size: img.file_size,
            storage_path: img.storage_path,
          })),
        })),
      };
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.setHeader('Content-Disposition', 'attachment; filename="so-luu-niem-2026.json"');
      res.send(JSON.stringify(payload, null, 2));
      return;
    }

    if (type === 'memories_zip') {
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader('Content-Disposition', 'attachment; filename="ky-niem-tot-nghiep-2026.zip"');
      const archive = new ZipArchive({ zlib: { level: 6 } });
      archive.on('error', (err: unknown) => {
        console.error('Archive export error:', err);
        if (!res.headersSent) res.status(500).end();
      });
      archive.pipe(res);

      const exportJson = {
        exportedAt: new Date().toISOString(),
        graduate: 'Nguyễn Văn Thạnh',
        university: 'Trường Đại học Nông Lâm TP.HCM',
        wishes: wishes.map((w) => ({
          ...w,
          is_read: Boolean(w.is_read),
          is_favorite: Boolean(w.is_favorite),
          images: (imgsByWish.get(w.id) || []).map((img) => ({
            id: img.id,
            original_filename: img.original_filename,
            archive_path: `photos/wish_${w.id}_${img.id}_${img.original_filename}`,
          })),
        })),
      };

      archive.append(JSON.stringify(exportJson, null, 2), { name: 'wishes.json' });
      for (const img of allImages) {
        const absPath = resolveSafeUploadPath(img.storage_path);
        if (absPath) {
          archive.file(absPath, { name: `photos/wish_${img.wish_id}_${img.id}_${img.original_filename}` });
        }
      }
      await archive.finalize();
      return;
    }

    res.status(400).json({ error: 'Định dạng export không được hỗ trợ.' });
  });

  // ---------------------------------------------------------------------------
  // Backup & Restore API
  // ---------------------------------------------------------------------------
  router.get('/admin/backups', requireAdmin, (_req: RequestWithAdmin, res) => {
    res.json({
      backupDir: config.backupDir,
      retentionDays: config.backupRetentionDays,
      backups: listBackups(),
    });
  });

  router.post('/admin/backup', requireAdmin, verifySameOrigin, async (_req: RequestWithAdmin, res) => {
    try {
      const created = await createConsistentBackup('manual');
      res.status(201).json({
        backup: created,
        backups: listBackups(),
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sao lưu thất bại.';
      res.status(500).json({ error: msg });
    }
  });

  router.get('/admin/backups/:filename/download', requireAdmin, (req: RequestWithAdmin, res) => {
    const filename = path.basename(req.params.filename || '');
    if (!/^grad-backup-[A-Za-z0-9_.-]+\.zip$/.test(filename)) {
      res.status(400).json({ error: 'Tên file sao lưu không hợp lệ.' });
      return;
    }
    const fullPath = path.resolve(config.backupDir, filename);
    if (!isPathInside(config.backupDir, fullPath) || !fs.existsSync(fullPath)) {
      res.status(404).json({ error: 'Không tìm thấy bản sao lưu.' });
      return;
    }
    res.download(fullPath, filename);
  });

  router.post(
    '/admin/restore',
    requireAdmin,
    verifySameOrigin,
    (req: Request, res: Response, next: NextFunction) => {
      uploadRestoreZipMiddleware.single('backup_zip')(req, res, (err: unknown) => {
        if (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi tải file sao lưu.' });
          return;
        }
        next();
      });
    },
    async (req: RequestWithAdmin, res: Response) => {
      const confirm = cleanText(req.body?.confirm, 32);
      if (confirm !== 'RESTORE_CONFIRM') {
        res.status(400).json({ error: 'Cần xác nhận khôi phục dữ liệu (confirm=RESTORE_CONFIRM).' });
        return;
      }

      try {
        let zipBuffer: Buffer;
        if (req.file?.buffer) {
          zipBuffer = req.file.buffer;
        } else if (typeof req.body?.filename === 'string' && req.body.filename.trim()) {
          const filename = path.basename(req.body.filename.trim());
          if (!/^grad-backup-[A-Za-z0-9_.-]+\.zip$/.test(filename)) {
            res.status(400).json({ error: 'Tên file sao lưu không hợp lệ.' });
            return;
          }
          const fullPath = path.resolve(config.backupDir, filename);
          if (!isPathInside(config.backupDir, fullPath) || !fs.existsSync(fullPath)) {
            res.status(404).json({ error: 'Không tìm thấy bản sao lưu trên máy chủ.' });
            return;
          }
          zipBuffer = fs.readFileSync(fullPath);
        } else {
          res.status(400).json({ error: 'Vui lòng chọn file ZIP sao lưu hoặc bản sao lưu có sẵn.' });
          return;
        }

        const result = await restoreFromBackupBuffer(zipBuffer);
        res.json({
          ok: true,
          ...result,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Khôi phục dữ liệu thất bại.';
        res.status(400).json({ error: msg });
      }
    }
  );

  return router;
}
