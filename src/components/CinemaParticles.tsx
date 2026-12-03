import React, { useEffect, useRef } from 'react';

export type ParticleTheme =
  | 'dust'
  | 'sakura'
  | 'fireflies'
  | 'leaves'
  | 'snow'
  | 'starlight'
  | 'fireworks'
  | 'rain';

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
  spin: number;
  angle: number;
  hue: string;
}

interface CinemaParticlesProps {
  theme: ParticleTheme;
}

/**
 * Lightweight DPR-capped Canvas ambient particle layer inspired by NetEase Cloud Music
 * and Bilibili annual report H5s. Adapts gently to each scene's weather & atmosphere,
 * and completely disables animation when prefers-reduced-motion is active.
 */
export const CinemaParticles: React.FC<CinemaParticlesProps> = React.memo(({ theme }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: true });
    if (!ctx) return;

    let rafId = 0;
    let width = window.innerWidth;
    let height = window.innerHeight;
    // Cap ambient particle canvas at DPR 1: soft petals/bokeh look identical with 4x less GPU fill!
    const dpr = 1;

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const isMobile = width < 640;
    const countMap: Record<ParticleTheme, number> = {
      dust: isMobile ? 14 : 22,
      sakura: isMobile ? 12 : 18,
      fireflies: isMobile ? 12 : 20,
      leaves: isMobile ? 10 : 14,
      snow: isMobile ? 18 : 28,
      starlight: isMobile ? 16 : 26,
      fireworks: isMobile ? 16 : 24,
      rain: isMobile ? 22 : 34,
    };

    const count = countMap[theme];
    const particles: Particle[] = [];

    const spawn = (randomY = true): Particle => {
      const y = randomY ? Math.random() * height : -20;
      const x = Math.random() * width;

      if (theme === 'sakura') {
        return {
          x,
          y,
          vx: 0.35 + Math.random() * 0.55,
          vy: 0.65 + Math.random() * 0.85,
          size: 4.5 + Math.random() * 4.5,
          alpha: 0.45 + Math.random() * 0.4,
          phase: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.04,
          angle: Math.random() * Math.PI * 2,
          hue: Math.random() > 0.4 ? '#FFC8D6' : '#FFE4EC',
        };
      }
      if (theme === 'leaves') {
        return {
          x,
          y,
          vx: -0.45 - Math.random() * 0.45,
          vy: 0.55 + Math.random() * 0.75,
          size: 5 + Math.random() * 5,
          alpha: 0.42 + Math.random() * 0.38,
          phase: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.035,
          angle: Math.random() * Math.PI * 2,
          hue: Math.random() > 0.45 ? '#F5C16C' : '#E87E52',
        };
      }
      if (theme === 'snow') {
        return {
          x,
          y,
          vx: (Math.random() - 0.5) * 0.45,
          vy: 0.5 + Math.random() * 0.95,
          size: 1.4 + Math.random() * 2.6,
          alpha: 0.32 + Math.random() * 0.5,
          phase: Math.random() * Math.PI * 2,
          spin: 0,
          angle: 0,
          hue: '#EAF2FF',
        };
      }
      if (theme === 'rain') {
        return {
          x,
          y,
          vx: -1.4 - Math.random() * 0.8,
          vy: 8.5 + Math.random() * 5.5,
          size: 10 + Math.random() * 14,
          alpha: 0.14 + Math.random() * 0.22,
          phase: 0,
          spin: 0,
          angle: 0,
          hue: '#B8D4FF',
        };
      }
      if (theme === 'fireworks' || theme === 'starlight') {
        const palette =
          theme === 'fireworks'
            ? ['#FCE8BA', '#FFB8A1', '#9EC8FF', '#FFF9EE']
            : ['#FCE8BA', '#FFF3D4', '#9BC5FF'];
        return {
          x,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.18,
          vy: -0.15 - Math.random() * 0.25,
          size: 1.2 + Math.random() * 2.4,
          alpha: 0.3 + Math.random() * 0.65,
          phase: Math.random() * Math.PI * 2,
          spin: 0.02 + Math.random() * 0.03,
          angle: 0,
          hue: palette[Math.floor(Math.random() * palette.length)],
        };
      }
      // dust or fireflies
      return {
        x,
        y: Math.random() * height,
        vx: (Math.random() - 0.5) * 0.26,
        vy: -0.12 - Math.random() * 0.28,
        size: theme === 'fireflies' ? 2 + Math.random() * 3.2 : 1.5 + Math.random() * 3,
        alpha: 0.22 + Math.random() * 0.52,
        phase: Math.random() * Math.PI * 2,
        spin: 0.015 + Math.random() * 0.02,
        angle: 0,
        hue: theme === 'fireflies' ? '#FFE9A8' : '#FCE8BA',
      };
    };

    for (let i = 0; i < count; i++) {
      particles.push(spawn(true));
    }

    let t = 0;
    let lastDraw = 0;
    const render = (now: number) => {
      rafId = requestAnimationFrame(render);
      if (document.hidden) return;
      // 30fps gentle cadence for slow drifting ambience -> halves CPU/GPU draw pressure with silky motion
      if (now - lastDraw < 32) return;
      const step = Math.min(2.4, Math.max(0.8, (now - (lastDraw || now)) / 16.67));
      lastDraw = now;

      t += 0.016 * step;
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];

        if (theme === 'rain') {
          p.x += p.vx * step;
          p.y += p.vy * step;
          if (p.y > height + 30 || p.x < -30) {
            particles[i] = spawn(false);
            particles[i].x = Math.random() * (width + 120);
            continue;
          }
          ctx.strokeStyle = p.hue;
          ctx.globalAlpha = p.alpha;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x + p.vx * 1.4, p.y + p.size);
          ctx.stroke();
        } else if (theme === 'sakura' || theme === 'leaves') {
          p.phase += 0.025 * step;
          p.angle += p.spin * step;
          p.x += (p.vx + Math.sin(p.phase) * 0.55) * step;
          p.y += p.vy * step;
          if (p.y > height + 24 || p.x > width + 30 || p.x < -30) {
            particles[i] = spawn(false);
            continue;
          }
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.fillStyle = p.hue;
          ctx.globalAlpha = p.alpha;
          ctx.beginPath();
          ctx.ellipse(0, 0, p.size, p.size * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (theme === 'snow') {
          p.phase += 0.02 * step;
          p.x += (p.vx + Math.sin(p.phase) * 0.3) * step;
          p.y += p.vy * step;
          if (p.y > height + 12) {
            particles[i] = spawn(false);
            continue;
          }
          ctx.fillStyle = p.hue;
          ctx.globalAlpha = p.alpha;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // dust, fireflies, fireworks, starlight
          p.phase += (p.spin || 0.02) * step;
          p.x += (p.vx + Math.sin(t + p.phase) * 0.14) * step;
          p.y += p.vy * step;
          if (p.y < -20) p.y = height + 16;
          if (p.x < -20) p.x = width + 16;
          if (p.x > width + 20) p.x = -16;

          const twinkle = 0.45 + 0.55 * Math.sin(p.phase * 2.2);
          ctx.globalAlpha = p.alpha * twinkle;
          ctx.fillStyle = p.hue;

          if (theme === 'fireworks' || theme === 'fireflies') {
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size * 2.3, 0, Math.PI * 2);
            ctx.globalAlpha = p.alpha * twinkle * 0.22;
            ctx.fill();
            ctx.globalAlpha = p.alpha * twinkle;
          }

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
    };

    rafId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [theme]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 z-[3] h-full w-full"
    />
  );
});
