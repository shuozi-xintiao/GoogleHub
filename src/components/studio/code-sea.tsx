import { useEffect, useRef } from 'react';

const symbols = Array.from('01{}[]():+-/=<>.|*#_$;~^%&@');
const words = ['const', 'fn', 'let', '=>', 'async', 'return', '0x', 'if', '++', 'await'];
const lifetime = 1600;
const smooth = (value: number) => {
  const unit = Math.min(1, Math.max(0, value));
  return unit * unit * (3 - 2 * unit);
};

function makeAtlas(light: boolean) {
  const atlas = document.createElement('canvas');
  const tokens = [...symbols, ...words];
  atlas.width = tokens.length * 96;
  atlas.height = 64;
  const brush = atlas.getContext('2d')!;
  brush.font = '24px Consolas, monospace';
  brush.textBaseline = 'middle';
  brush.textAlign = 'center';
  for (const [row, color] of (light ? ['#47484d', '#1371d6'] : ['#c5c7cd', '#81c6ff']).entries()) {
    brush.fillStyle = color;
    tokens.forEach((token, index) => brush.fillText(token, index * 96 + 48, row * 32 + 16));
  }
  return atlas;
}

interface Ripple {
  left: number;
  top: number;
  born: number;
  strength: number;
}

export function CodeSea({ light }: { light: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!;
    const context = canvas.getContext('2d');
    if (!context) return;
    const atlas = makeAtlas(light);
    const stage = canvas.closest('.stage')!;
    const home = stage.querySelector('.home');
    const composer = home?.querySelector('.composer');
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const ripples: Ripple[] = [];
    let bounds = canvas.getBoundingClientRect();
    let focus = composer?.getBoundingClientRect();
    let frame = 0;
    let lastDraw = -Infinity;

    const draw = (now: number) => {
      const { width, height } = bounds;
      const time = motion.matches ? 0 : now / 1000;
      while (ripples.length && now - ripples[0].born >= lifetime) ripples.shift();
      const waves = ripples.map(({ left, top, born, strength }) => {
        const age = (now - born) / lifetime;
        const radius = 310 * age;
        const power = strength * smooth(age * 14) * (1 - age) ** 1.6;
        return { left, top, radius, power, inner: Math.max(0, radius - 75) ** 2, outer: (radius + 75) ** 2 };
      });
      const centerX = focus ? focus.left - bounds.left + focus.width / 2 : width / 2;
      const centerY = focus ? focus.top - bounds.top + focus.height / 2 : height * .45;
      const halfWidth = (focus?.width ?? width * .65) * .39;
      const halfHeight = (focus?.height ?? 144) * .56;
      const gap = Math.max(14, Math.sqrt(width * height / 6600));
      context.clearRect(0, 0, width, height);
      for (const { left, top, radius, power } of waves) {
        const inner = Math.max(0, radius - 40);
        const outer = radius + 40;
        const shimmer = context.createRadialGradient(left, top, inner, left, top, outer);
        const color = light ? '#4476bb' : '#82bbff';
        shimmer.addColorStop(0, color + '00');
        shimmer.addColorStop(.5, color + '18');
        shimmer.addColorStop(.74, color + '06');
        shimmer.addColorStop(1, color + '00');
        context.globalAlpha = Math.min(1, power) * (.22 + .78 * smooth((Math.abs(top - centerY) + radius - halfHeight) / 200));
        context.fillStyle = shimmer;
        context.fillRect(left - outer, top - outer, outer * 2, outer * 2);
      }

      for (let row = -8; row * gap < height + 110; row++) {
        const baseY = row * gap;
        const drift = 13 * Math.sin(baseY * .012 + time * .38);
        for (let column = -4; column * gap < width + 55; column++) {
          const seed = Math.imul(row * 8191 + column, 0x45d9f3b);
          const hash = Math.imul(seed ^ (seed >>> 16), 0x45d9f3b) >>> 0;
          const word = hash % 113 === 1;
          const baseX = column * gap + drift + (hash % 5) + (word ? gap : 0);
          if (word) column += 2;
          const swell = Math.sin(baseX * .006 + baseY * .004 - time * .32);
          const phase = baseY * .019 + 1.46 * swell + .55 * Math.sin(baseX * .012 + time * .46) + time * .24;
          let left = baseX + 9 * Math.sin(phase + baseX * .005);
          let top = baseY + 32 * Math.sin(phase) + 36 * swell + ((hash >>> 5) % 3);
          if (left < -30 || top < -30 || left > width + 30 || top > height + 30) continue;
          const crest = (.5 - .5 * Math.cos(phase)) ** 3;
          let lift = 0;
          let offsetX = 0;
          let offsetY = 0;
          for (const wave of waves) {
            const deltaX = left - wave.left;
            const deltaY = top - wave.top;
            const squared = deltaX * deltaX + deltaY * deltaY;
            if (squared > wave.outer || squared < wave.inner) continue;
            const distance = Math.sqrt(squared) || 1;
            const edge = distance - wave.radius;
            const envelope = wave.power * (1 - (edge / 75) ** 2) ** 3;
            const push = Math.sin(edge * .091) * envelope * 12 / distance;
            offsetX += deltaX * push;
            offsetY += deltaY * push;
            lift += Math.cos(edge * .091) * envelope;
          }
          left += offsetX;
          top += offsetY - 6 * lift;
          const side = Math.max(0, Math.abs(left - centerX) - halfWidth);
          const vertical = Math.max(0, Math.abs(top - centerY) - halfHeight);
          const fade = smooth(Math.sqrt(side ** 2 + vertical ** 2) / Math.min(220, height * .27));
          const signature = smooth(((left - centerX) / 240) ** 2 + ((top - centerY + 175) / 114) ** 2);
          const glint = Math.min(1, Math.max(0, lift));
          const tone = .145 + .255 * crest + ((hash >>> 11) % 100) * .002;
          context.globalAlpha = Math.min(1, (tone + glint * .8) * (.09 + .91 * fade * signature) * (light ? 1.12 : .96) * (.45 + .55 * smooth(top / 75)));
          const token = word ? symbols.length + (hash >>> 10) % words.length : (hash >>> 8) % symbols.length;
          const size = 12 + (hash >>> 23) % 4 + 2 * crest + glint * 4;
          const span = word ? 96 : 24;
          const length = span * size / 32;
          context.drawImage(atlas, token * 96 + 48 - span / 2, glint > .14 ? 32 : 0, span, 32,
            left - length / 2, top - size / 2, length, size);
        }
      }
    };

    const animate = (now: number) => {
      if (now - lastDraw >= (ripples.length ? 16 : 40)) {
        draw(now);
        lastDraw = now;
      }
      frame = requestAnimationFrame(animate);
    };
    const refresh = () => {
      cancelAnimationFrame(frame);
      ripples.length = 0;
      if (document.hidden) return;
      bounds = canvas.getBoundingClientRect();
      focus = composer?.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio, 2);
      const width = Math.round(bounds.width * ratio);
      const height = Math.round(bounds.height * ratio);
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width;
        canvas.height = height;
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
      }
      lastDraw = performance.now();
      draw(lastDraw);
      if (!motion.matches) frame = requestAnimationFrame(animate);
    };
    const ripple = (event: PointerEvent) => {
      if (motion.matches || document.hidden || !event.isPrimary) return;
      const left = event.clientX - bounds.left;
      const top = event.clientY - bounds.top;
      if (left < 0 || top < 0 || left > bounds.width || top > bounds.height) return;
      const born = performance.now();
      const last = ripples.at(-1);
      const click = event.type === 'pointerdown';
      if (!click && last && (born - last.born < 85 || Math.hypot(left - last.left, top - last.top) < 18)) return;
      if (ripples.length === 10) ripples.shift();
      ripples.push({ left, top, born, strength: click ? 1.55 : 1 });
    };
    const observer = new ResizeObserver(refresh);
    observer.observe(canvas);
    if (composer) observer.observe(composer);
    home?.addEventListener('scroll', refresh);
    window.addEventListener('pointermove', ripple, { passive: true });
    window.addEventListener('pointerdown', ripple, { passive: true });
    motion.addEventListener('change', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      home?.removeEventListener('scroll', refresh);
      window.removeEventListener('pointermove', ripple);
      window.removeEventListener('pointerdown', ripple);
      motion.removeEventListener('change', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [light]);
  return <canvas ref={ref}/>;
}
