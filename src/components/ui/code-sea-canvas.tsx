'use client';

import * as React from 'react';
import { cn } from '@/lib/utils';

interface WaterRipple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  strength: number;
}

const CODE_GLYPHS = [
  '0',
  '1',
  '{',
  '}',
  '[',
  ']',
  '<',
  '>',
  '/',
  '=',
  ';',
  ':',
  '·',
  '+',
  '~',
  '_',
  '#',
  'λ',
  '->',
  '::',
];

function hash2d(col: number, row: number): number {
  let n = col * 374761393 + row * 668265263;
  n = (n ^ (n >> 13)) * 1274126177;
  return ((n ^ (n >> 16)) >>> 0) / 4294967295;
}

/**
 * 极简建筑感「代码海 + 鼠标水波荡漾」交互式 60fps Canvas
 * - 鼠标在页面上移动/点击时，会以指针为中心荡开同心水波
 * - 波纹经过的每一个代码字符都会产生径向位移、微幅放大与镜面增亮
 * - 平时如静夜海面般柔和漂移，不抢视线、不晃眼
 */
export function CodeSeaCanvas({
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
  const ripplesRef = React.useRef<WaterRipple[]>([]);
  const pointerRef = React.useRef<{ x: number; y: number; active: boolean; lastSpawn: number }>({
    x: 0,
    y: 0,
    active: false,
    lastSpawn: 0,
  });

  React.useEffect(() => {
    activeRef.current = active;
  }, [active]);

  React.useEffect(() => {
    themeRef.current = theme;
  }, [theme]);

  React.useEffect(() => {
    if (pulseNonce > 0) {
      const canvas = canvasRef.current;
      if (canvas) {
        const rect = canvas.getBoundingClientRect();
        ripplesRef.current.push({
          x: rect.width * 0.5,
          y: rect.height * 0.36,
          radius: 0,
          maxRadius: Math.max(rect.width, rect.height) * 0.42,
          strength: 0.9,
        });
        if (ripplesRef.current.length > 10) ripplesRef.current.shift();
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
    let cols = 0;
    let rows = 0;
    let time = 0;
    const cellW = 28;
    const cellH = 26;

    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(1, rect.width);
      height = Math.max(1, rect.height);
      cols = Math.ceil(width / cellW) + 1;
      rows = Math.ceil(height / cellH) + 1;
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawnRipple = (clientX: number, clientY: number, strength: number, maxR: number) => {
      const rect = canvas.getBoundingClientRect();
      const x = clientX - rect.left;
      const y = clientY - rect.top;
      if (x < -40 || y < -40 || x > rect.width + 40 || y > rect.height + 40) return;
      ripplesRef.current.push({ x, y, radius: 4, maxRadius: maxR, strength });
      if (ripplesRef.current.length > 12) ripplesRef.current.shift();
    };

    const onMouseMove = (e: MouseEvent) => {
      const rect = canvas.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      pointerRef.current.x = x;
      pointerRef.current.y = y;
      pointerRef.current.active = x >= 0 && y >= 0 && x <= rect.width && y <= rect.height;

      const now = performance.now();
      if (pointerRef.current.active && now - pointerRef.current.lastSpawn > 95) {
        pointerRef.current.lastSpawn = now;
        spawnRipple(e.clientX, e.clientY, 0.72, 230);
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      spawnRipple(e.clientX, e.clientY, 1.2, 340);
    };

    const onMouseLeave = () => {
      pointerRef.current.active = false;
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mousedown', onMouseDown, { passive: true });
    window.addEventListener('blur', onMouseLeave);

    let lastAmbient = 0;

    const draw = () => {
      time += activeRef.current ? 0.045 : 0.018;
      const isDark = themeRef.current === 'dark';

      // Periodic gentle ambient ripple when active (loading)
      const now = performance.now();
      if (activeRef.current && now - lastAmbient > 1400) {
        lastAmbient = now;
        ripplesRef.current.push({
          x: width * 0.5,
          y: height * 0.36,
          radius: 8,
          maxRadius: Math.max(width, height) * 0.48,
          strength: 0.75,
        });
      }

      // Advance expanding water ripples
      const nextRipples: WaterRipple[] = [];
      for (const r of ripplesRef.current) {
        r.radius += activeRef.current ? 3.8 : 2.9;
        if (r.radius < r.maxRadius) nextRipples.push(r);
      }
      ripplesRef.current = nextRipples;

      ctx.clearRect(0, 0, width, height);

      // Draw subtle expanding translucent water rings
      for (const r of ripplesRef.current) {
        const progress = r.radius / r.maxRadius;
        const ringAlpha = (1 - progress) * (1 - progress) * (isDark ? 0.16 : 0.11) * r.strength;
        if (ringAlpha < 0.006) continue;
        ctx.beginPath();
        ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
        ctx.strokeStyle = isDark
          ? `rgba(217, 119, 87, ${ringAlpha})`
          : `rgba(201, 100, 66, ${ringAlpha})`;
        ctx.lineWidth = 1.1;
        ctx.stroke();
      }

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      const baseFont = '11px "JetBrains Mono", "Fira Code", ui-monospace, monospace';
      ctx.font = baseFont;

      const cx = width * 0.5;
      const cy = height * 0.46;
      const maxDist = Math.hypot(cx, cy) || 1;
      const ptr = pointerRef.current;

      for (let row = 0; row < rows; row++) {
        const by = row * cellH + cellH * 0.5;
        for (let col = 0; col < cols; col++) {
          const bx = col * cellW + cellW * 0.5;
          const seed = hash2d(col, row);

          // Gentle sea tide breathing
          const tide =
            Math.sin(col * 0.24 + time) * Math.cos(row * 0.22 - time * 0.72) * 0.5 + 0.5;

          // Edge radial fade so canvas blends smoothly into margins
          const edgeRatio = Math.hypot(bx - cx, by - cy) / maxDist;
          const edgeMask = Math.max(0, 1 - Math.pow(edgeRatio, 1.55) * 0.92);
          if (edgeMask < 0.04) continue;

          // Base calm glyph opacity
          let alpha = (isDark ? 0.045 : 0.04) + tide * (isDark ? 0.075 : 0.06);
          let dispX = 0;
          let dispY = Math.sin(col * 0.35 + time * 1.1) * 1.6;
          let scaleBoost = 0;
          let warm = 0;

          // Direct soft hover lens near cursor
          if (ptr.active) {
            const pdx = bx - ptr.x;
            const pdy = by - ptr.y;
            const pd = Math.hypot(pdx, pdy);
            if (pd < 130) {
              const falloff = Math.pow(1 - pd / 130, 2);
              alpha += falloff * (isDark ? 0.32 : 0.24);
              scaleBoost += falloff * 0.24;
              warm += falloff * 0.7;
              if (pd > 1) {
                dispX += (pdx / pd) * falloff * 5.5;
                dispY += (pdy / pd) * falloff * 5.5;
              }
            }
          }

          // Concentric water ripple crests
          for (const r of ripplesRef.current) {
            const rdx = bx - r.x;
            const rdy = by - r.y;
            const rd = Math.hypot(rdx, rdy);
            const band = rd - r.radius;
            const waveWidth = 34;
            if (Math.abs(band) < waveWidth) {
              const progress = r.radius / r.maxRadius;
              const fade = (1 - progress) * r.strength;
              const crest = Math.cos((band / waveWidth) * Math.PI * 0.5);
              const waveEnergy = Math.max(0, crest * crest) * fade;
              alpha += waveEnergy * (isDark ? 0.42 : 0.32);
              scaleBoost += waveEnergy * 0.34;
              warm += waveEnergy;
              if (rd > 1) {
                const push = Math.sin((band / waveWidth) * Math.PI) * 7.2 * fade;
                dispX += (rdx / rd) * push;
                dispY += (rdy / rd) * push;
              }
            }
          }

          const finalAlpha = Math.min(isDark ? 0.78 : 0.62, alpha * edgeMask);
          if (finalAlpha < 0.02) continue;

          // Glyph slowly evolves like a living code sea
          const glyphIdx =
            Math.floor(seed * CODE_GLYPHS.length + Math.floor((time * 0.35 + seed * 9) % 4)) %
            CODE_GLYPHS.length;
          const glyph = CODE_GLYPHS[glyphIdx];

          const drawX = bx + dispX;
          const drawY = by + dispY;

          if (scaleBoost > 0.04) {
            const size = (11 + scaleBoost * 5.2).toFixed(1);
            ctx.font = `${size}px "JetBrains Mono", "Fira Code", ui-monospace, monospace`;
          } else if (ctx.font !== baseFont) {
            ctx.font = baseFont;
          }

          // 波峰经过处字符暖橙染色（Claude 赤陶色）
          const mix = Math.min(1, warm * 1.35);
          const baseR = isDark ? 250 : 61;
          const baseG = isDark ? 249 : 57;
          const baseB = isDark ? 245 : 41;
          const accR = isDark ? 230 : 201;
          const accG = isDark ? 145 : 100;
          const accB = isDark ? 111 : 66;
          const cr = Math.round(baseR + (accR - baseR) * mix);
          const cg = Math.round(baseG + (accG - baseG) * mix);
          const cb = Math.round(baseB + (accB - baseB) * mix);
          ctx.fillStyle = `rgba(${cr}, ${cg}, ${cb}, ${finalAlpha})`;
          ctx.fillText(glyph, drawX, drawY);
        }
      }

      if (!prefersReduced) {
        rafId = window.requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      ro.disconnect();
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('blur', onMouseLeave);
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
      {/* 柔和单色海面顶部微光 */}
      <div
        className={cn(
          'absolute left-1/2 -top-28 h-[320px] w-[780px] -translate-x-1/2 rounded-full blur-3xl transition-opacity duration-500',
          theme === 'dark' ? 'bg-[#d97757]/[0.06]' : 'bg-[#c96442]/[0.05]'
        )}
      />

      {/* 交互式代码海 + 水波荡漾 Canvas */}
      <canvas ref={canvasRef} className="absolute inset-0 w-full h-full" />
    </div>
  );
}
