import { config } from './config.ts';

let keepAliveTimer: NodeJS.Timeout | null = null;

export function startSelfKeepAlive(): void {
  if (!config.enableSelfPing) return;
  const target = config.appUrl;
  if (!target || !/^https?:\/\//i.test(target) || target.includes('localhost') || target.includes('127.0.0.1')) {
    return;
  }

  const healthUrl = `${target.replace(/\/+$/, '')}/api/health`;
  const intervalMs = 12 * 60 * 1000; // 12 minutes

  const ping = async () => {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10_000);
      const res = await fetch(healthUrl, {
        method: 'GET',
        headers: { 'User-Agent': 'GraduationMemoryBook-KeepAlive/1.0' },
        signal: controller.signal,
      });
      clearTimeout(timeout);
      if (!res.ok) {
        console.warn(`[keep-alive] Ping ${healthUrl} returned ${res.status}`);
      }
    } catch (err) {
      console.warn('[keep-alive] Ping failed:', err instanceof Error ? err.message : err);
    }
  };

  if (!keepAliveTimer) {
    keepAliveTimer = setInterval(() => {
      void ping();
    }, intervalMs);
    keepAliveTimer.unref();
  }
}
