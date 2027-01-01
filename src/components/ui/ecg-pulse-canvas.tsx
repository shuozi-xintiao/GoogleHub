'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

interface Ripple {
  x: number;
  amp: number;
}

function ecgShape(phase: number): number {
  const p = ((phase % 1) + 1) % 1;
  // P wave
  if (p > 0.14 && p < 0.22) {
    return -0.14 * Math.sin(((p - 0.14) / 0.08) * Math.PI);
  }
  // Q dip
  if (p > 0.27 && p < 0.30) {
    return 0.2 * Math.sin(((p - 0.27) / 0.03) * Math.PI);
  }
  // R sharp peak
  if (p >= 0.30 && p < 0.345) {
    return -1.0 * Math.sin(((p - 0.30) / 0.045) * Math.PI);
  }
  // S dip
  if (p >= 0.345 && p < 0.385) {
    return 0.42 * Math.sin(((p - 0.345) / 0.04) * Math.PI);
  }
  // T wave
  if (p > 0.48 && p < 0.60) {
    return -0.22 * Math.sin(((p - 0.48) / 0.12) * Math.PI);
  }
  return 0;
}

/**
 * 实时交互式高分辨率 ECG 心电示波器画布
 * - 平时保持清晰优雅的呼吸脉搏
 * - 输入打字或点击卡片时（pulseNonce 增加）真实注入一道向右扩散的波峰
 * - Agent 执行中（active=true）自动切换为高频遥测脉冲
 */
export function EcgPulseCanvas({
  active = false,
  pulseNonce = 0,
  theme,
  className,
}: {
  active?: boolean;
  pulseNonce?: number;
  theme: 'light' | 'dark';
  className?: string;
}) {
  const canvasRef = React.useRef<HTMLCanvasElement>(null);
  const activeRef = React.useRef(active);
  const themeRef = React.useRef(theme);
  const ripplesRef = React.useRef<Ripple[]>([]);

  React.useEffect(() => {
    activeRef.current = active;
  }, [active]);

  React.useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  React.useEffect(() => {
    if (pulseNonce > 0) {
      ripplesRef.current.push({ x: 0.5, amp: 1.0 });
      if (ripplesRef.current.length > 6) {
        ripplesRef.current.shift();
      }
    }
  }, [pulseNonce]);

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let rafId = 0;
    let width = 0;
    let height = 0;
    let offset = 0;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);

    const draw = () => {
      const isDark = themeRef.current === 'dark';
      const isAct = activeRef.current;
      const speed = isAct ? 0.0062 : 0.0022;
      offset = (offset + speed) % 1;

      // Update ripples radiating out from center
      const nextRipples: Ripple[] = [];
      for (const r of ripplesRef.current) {
        r.amp *= 0.945;
        if (r.amp > 0.04) nextRipples.push(r);
      }
      ripplesRef.current = nextRipples;

      ctx.clearRect(0, 0, width, height);

      const midY = height * 0.27;
      const baseAmp = Math.min(68, Math.max(42, height * 0.088)) * (isAct ? 1.25 : 1);

      // Horizontal gradient fade mask
      const grad = ctx.createLinearGradient(0, 0, width, 0);
      if (isDark) {
        grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
        grad.addColorStop(0.18, isAct ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.14)');
        grad.addColorStop(0.5, isAct ? 'rgba(255, 255, 255, 0.65)' : 'rgba(255, 255, 255, 0.34)');
        grad.addColorStop(0.82, isAct ? 'rgba(255, 255, 255, 0.28)' : 'rgba(255, 255, 255, 0.14)');
        grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      } else {
        grad.addColorStop(0, 'rgba(13, 13, 15, 0)');
        grad.addColorStop(0.18, isAct ? 'rgba(13, 13, 15, 0.22)' : 'rgba(13, 13, 15, 0.1)');
        grad.addColorStop(0.5, isAct ? 'rgba(13, 13, 15, 0.45)' : 'rgba(13, 13, 15, 0.24)');
        grad.addColorStop(0.82, isAct ? 'rgba(13, 13, 15, 0.22)' : 'rgba(13, 13, 15, 0.1)');
        grad.addColorStop(1, 'rgba(13, 13, 15, 0)');
      }

      // Soft ambient glow line underneath
      ctx.save();
      ctx.beginPath();
      const step = 3;
      const cycles = width > 1000 ? 2.6 : 1.8;

      const sampleY = (x: number) => {
        const nx = x / width;
        const p = (nx * cycles - offset + 10) % 1;
        let y = ecgShape(p) * baseAmp;

        // Interactive keystroke / click ripple boost
        for (const r of ripplesRef.current) {
          const d = Math.abs(nx - r.x);
          const env = Math.exp(-d * d * 42);
          y += Math.sin((nx - offset * 6) * Math.PI * 26) * 26 * r.amp * env;
        }
        return midY + y;
      };

      for (let x = 0; x <= width; x += step) {
        const y = sampleY(x);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }

      ctx.strokeStyle = grad;
      ctx.lineWidth = isAct ? 2.1 : 1.6;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.stroke();

      // Secondary ghost echo trace
      ctx.beginPath();
      for (let x = 0; x <= width; x += 6) {
        const nx = x / width;
        const p = (nx * cycles - offset + 0.045 + 10) % 1;
        const y = midY + ecgShape(p) * (baseAmp * 0.62);
        if (x === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.globalAlpha = isDark ? 0.25 : 0.18;
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();

      // Traveling phosphor head dot
      const headNx = (offset * 1.4) % 1;
      const headX = headNx * width;
      const headY = sampleY(headX);
      const edgeFade = Math.sin(headNx * Math.PI);
      if (edgeFade > 0.05) {
        ctx.save();
        const rGrad = ctx.createRadialGradient(headX, headY, 0, headX, headY, isAct ? 18 : 12);
        if (isDark) {
          rGrad.addColorStop(0, `rgba(255, 255, 255, ${0.8 * edgeFade})`);
          rGrad.addColorStop(1, 'rgba(255, 255, 255, 0)');
        } else {
          rGrad.addColorStop(0, `rgba(13, 13, 15, ${0.55 * edgeFade})`);
          rGrad.addColorStop(1, 'rgba(13, 13, 15, 0)');
        }
        ctx.fillStyle = rGrad;
        ctx.beginPath();
        ctx.arc(headX, headY, isAct ? 18 : 12, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      ro.disconnect();
      if (rafId) window.cancelAnimationFrame(rafId);
    };
  }, []);

  return (
    <div
      aria-hidden="true"
      className={cn(
        'pointer-events-none select-none absolute inset-0 overflow-hidden',
        className
      )}
    >
      {/* 建筑感径向渐隐微点阵 */}
      <div className="hub-dot-grid absolute inset-0" />

      {/* 极光式单色顶部柔光 */}
      <div
        className={cn(
          'absolute left-1/2 -top-28 h-[320px] w-[760px] -translate-x-1/2 rounded-full blur-3xl transition-opacity duration-500',
          theme === 'dark'
            ? 'bg-white/[0.045]'
            : 'bg-black/[0.035]',
          active && 'opacity-100 scale-105'
        )}
      />

      {/* 实时响应 ECG 示波器画布 */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full"
      />
    </div>
  );
}
