import type { Request, Response, NextFunction } from 'express';

export const ALLOWED_RELATIONSHIPS = [
  'Bạn bè',
  'Gia đình',
  'Anh chị',
  'Em',
  'Thầy cô',
  'Đồng nghiệp',
  'Khác',
] as const;

export const ALLOWED_RSVP_STATUSES = ['attending', 'maybe', 'declined'] as const;
export const ALLOWED_MODERATION_STATUSES = ['pending', 'approved', 'hidden'] as const;
export const ALLOWED_VISIBILITIES = ['private', 'public'] as const;

interface RateEntry {
  count: number;
  resetAt: number;
}

export function createRateLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
}) {
  const store = new Map<string, RateEntry>();

  const cleanup = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of store.entries()) {
      if (entry.resetAt <= now) {
        store.delete(key);
      }
    }
  }, Math.max(options.windowMs, 60_000));
  cleanup.unref();

  return (req: Request, res: Response, next: NextFunction): void => {
    const forwarded = req.headers['x-forwarded-for'];
    const ip =
      typeof forwarded === 'string'
        ? forwarded.split(',')[0].trim()
        : req.ip || req.socket.remoteAddress || 'unknown';
    const now = Date.now();
    const current = store.get(ip);

    if (!current || current.resetAt <= now) {
      store.set(ip, { count: 1, resetAt: now + options.windowMs });
      next();
      return;
    }

    if (current.count >= options.max) {
      const retryAfterSec = Math.ceil((current.resetAt - now) / 1000);
      res.setHeader('Retry-After', String(Math.max(1, retryAfterSec)));
      res.status(429).json({ error: options.message });
      return;
    }

    current.count += 1;
    next();
  };
}

export function verifySameOrigin(req: Request, res: Response, next: NextFunction): void {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    next();
    return;
  }

  const origin = req.headers.origin;
  const hostHeader = (req.headers['x-forwarded-host'] || req.headers.host || '').toString().split(',')[0].trim();

  if (origin && hostHeader) {
    try {
      const parsedOrigin = new URL(origin);
      if (parsedOrigin.host !== hostHeader) {
        res.status(403).json({ error: 'Yêu cầu bị từ chối do khác nguồn gốc (CSRF protection).' });
        return;
      }
    } catch {
      res.status(403).json({ error: 'Origin không hợp lệ.' });
      return;
    }
  } else if (!req.headers['x-requested-with'] && !req.headers.authorization) {
    // Allow standard same-site browser fetches with Origin header; require X-Requested-With if Origin is absent
    const referer = req.headers.referer;
    if (referer && hostHeader) {
      try {
        const parsedRef = new URL(referer);
        if (parsedRef.host !== hostHeader) {
          res.status(403).json({ error: 'Referer không hợp lệ.' });
          return;
        }
      } catch {
        res.status(403).json({ error: 'Referer không hợp lệ.' });
        return;
      }
    }
  }

  next();
}

export function cleanText(value: unknown, maxLength: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\r\n/g, '\n').trim().slice(0, maxLength);
}

export function isValidTokenFormat(token: string): boolean {
  return /^[A-Za-z0-9_-]{8,64}$/.test(token);
}

export function escapeCsvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const neutralized = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${neutralized.replace(/"/g, '""')}"`;
}
