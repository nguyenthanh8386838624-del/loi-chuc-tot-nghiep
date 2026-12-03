import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { config } from './server/config.ts';
import { closeDb, initDb } from './server/db.ts';
import { createApiRouter } from './server/routes.ts';
import { startDailyBackupScheduler } from './server/backup.ts';
import { startSelfKeepAlive } from './server/keepalive.ts';

async function startServer(): Promise<void> {
  initDb();
  startDailyBackupScheduler();
  startSelfKeepAlive();

  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');

  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(cookieParser());
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false, limit: '1mb' }));

  // Block direct access to database or private upload paths if ever requested
  app.use((req, res, next) => {
    const p = req.path.toLowerCase();
    if (p.startsWith('/data') || p.endsWith('.sqlite') || p.endsWith('.sqlite-wal') || p.endsWith('.sqlite-shm')) {
      res.status(403).json({ error: 'Truy cập bị từ chối.' });
      return;
    }
    next();
  });

  app.use('/api', createApiRouter());

  const distDir = path.resolve(process.cwd(), 'dist');

  if (config.nodeEnv !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(
      express.static(distDir, {
        index: false,
        maxAge: '7d',
      })
    );

    app.get('/{*splat}', (req, res) => {
      if (req.path.startsWith('/api')) {
        res.status(404).json({ error: 'Endpoint không tồn tại.' });
        return;
      }
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(500).send('Ứng dụng chưa được build (npm run build).');
      }
    });
  }

  const server = app.listen(config.port, '0.0.0.0', () => {
    console.log(`Graduation Memory Book 2026 running on http://0.0.0.0:${config.port}`);
  });

  const shutdown = () => {
    server.close(() => {
      closeDb();
      process.exit(0);
    });
    setTimeout(() => {
      closeDb();
      process.exit(0);
    }, 4000).unref();
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
