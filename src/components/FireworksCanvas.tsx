import { useEffect, useRef } from 'react';

interface FireworksCanvasProps {
  triggerCount: number;
}

interface BurstSpec {
  at: number;
  xRatio: number;
  yRatio: number;
  color: string;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  decay: number;
  color: string;
  size: number;
}

const COLORS = ['#D4B478', '#FFF8ED', '#65D8FF', '#FFD16A', '#65FFBF', '#F7A8B8'];

export function FireworksCanvas({ triggerCount }: FireworksCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (triggerCount <= 0) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let width = window.innerWidth;
    let height = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const rand = (min: number, max: number) => min + Math.random() * (max - min);
    const now = performance.now();

    // Keep bursts strictly in outer left/right sky perimeter & upper margin
    // so they never obscure faces or central text content.
    const bursts: BurstSpec[] = [];
    const totalBursts = 14;
    for (let i = 0; i < totalBursts; i += 1) {
      const isMobile = width < 768;
      let xRatio: number;
      let yRatio: number;
      if (isMobile) {
        xRatio = i % 2 === 0 ? rand(0.08, 0.22) : rand(0.78, 0.92);
        yRatio = rand(0.08, 0.24);
      } else {
        xRatio = i % 2 === 0 ? rand(0.06, 0.18) : rand(0.82, 0.94);
        yRatio = rand(0.1, 0.42);
      }
      bursts.push({
        at: now + i * 320,
        xRatio,
        yRatio,
        color: COLORS[i % COLORS.length],
      });
    }

    let particles: Particle[] = [];
    let rafId = 0;
    let last = now;

    const spawnBurst = (b: BurstSpec) => {
      const cx = width * b.xRatio;
      const cy = height * b.yRatio;
      const count = 48;
      for (let i = 0; i < count; i += 1) {
        const angle = (i / count) * Math.PI * 2 + rand(-0.08, 0.08);
        const speed = rand(1.4, 3.8);
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          life: rand(45, 80),
          decay: rand(0.85, 1.35),
          color: i % 6 === 0 ? '#FFF8ED' : b.color,
          size: rand(1.6, 2.8),
        });
      }
    };

    const tick = (t: number) => {
      const dt = Math.min(2, (t - last) / 16.67 || 1);
      last = t;

      ctx.clearRect(0, 0, width, height);

      while (bursts.length > 0 && bursts[0].at <= t) {
        const next = bursts.shift();
        if (next) spawnBurst(next);
      }

      particles = particles.filter((p) => p.life > 0);
      ctx.globalCompositeOperation = 'lighter';

      for (const p of particles) {
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.vx *= Math.pow(0.975, dt);
        p.vy = p.vy * Math.pow(0.975, dt) + 0.035 * dt;
        p.life -= p.decay * dt;

        const alpha = Math.max(0, Math.min(0.85, p.life / 80));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';

      if (bursts.length > 0 || particles.length > 0) {
        rafId = window.requestAnimationFrame(tick);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    rafId = window.requestAnimationFrame(tick);

    return () => {
      window.removeEventListener('resize', resize);
      if (rafId) window.cancelAnimationFrame(rafId);
      ctx.clearRect(0, 0, width, height);
    };
  }, [triggerCount]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-20 h-full w-full"
    />
  );
}
