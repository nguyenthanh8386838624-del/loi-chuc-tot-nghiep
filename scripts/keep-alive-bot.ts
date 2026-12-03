/**
 * Keep-Alive Ping Bot cho Render
 * Cách dùng:
 *   RENDER_APP_URL=https://ten-app-cua-ban.onrender.com node scripts/keep-alive-bot.ts
 */

const rawUrl = (process.env.RENDER_APP_URL || process.argv[2] || '').trim();
if (!rawUrl || !/^https?:\/\//i.test(rawUrl)) {
  console.error('Vui lòng truyền URL Render hợp lệ. Ví dụ:');
  console.error('  RENDER_APP_URL=https://graduation-2026.onrender.com node scripts/keep-alive-bot.ts');
  process.exit(1);
}

const intervalMsRaw = Number.parseInt(process.env.PING_INTERVAL_MS || String(10 * 60 * 1000), 10);
const intervalMs = Number.isFinite(intervalMsRaw) ? Math.max(60_000, intervalMsRaw) : 10 * 60 * 1000;
const targetUrl = `${rawUrl.replace(/\/+$/, '')}/api/health`;

async function pingOnce(): Promise<void> {
  const started = Date.now();
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 25_000);

  try {
    const res = await fetch(targetUrl, {
      method: 'GET',
      headers: { 'User-Agent': 'GraduationMemoryBook-KeepAliveBot/1.0' },
      signal: controller.signal,
    });
    const elapsed = Date.now() - started;
    const body = await res.text();
    console.log(`[${new Date().toISOString()}] GET ${targetUrl} -> ${res.status} (${elapsed}ms) ${body}`);
  } catch (err) {
    console.error(
      `[${new Date().toISOString()}] Ping lỗi:`,
      err instanceof Error ? err.message : String(err)
    );
  } finally {
    clearTimeout(timeout);
  }
}

console.log(`Keep-Alive Bot đang theo dõi ${targetUrl} mỗi ${Math.round(intervalMs / 1000)} giây...`);
void pingOnce();
setInterval(() => {
  void pingOnce();
}, intervalMs);
