import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const OUT_DIR = path.resolve('build');
fs.mkdirSync(OUT_DIR, { recursive: true });

const CRC_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba) {
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (stride + 1);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    signature,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/** 生成 32 位 BGRA BMP-DIB 数据（兼容所有 Windows / NSIS / Explorer 图标读取器） */
function encodeBmpDib(size, rgba) {
  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);        // biSize
  header.writeInt32LE(size, 4);       // biWidth
  header.writeInt32LE(size * 2, 8);   // biHeight (XOR + AND)
  header.writeUInt16LE(1, 12);        // biPlanes
  header.writeUInt16LE(32, 14);       // biBitCount
  header.writeUInt32LE(0, 16);        // biCompression = BI_RGB
  header.writeUInt32LE(size * size * 4, 20); // biSizeImage

  const xorPixels = Buffer.alloc(size * size * 4);
  const andRowBytes = Math.ceil(size / 32) * 4;
  const andMask = Buffer.alloc(andRowBytes * size);

  for (let y = 0; y < size; y++) {
    const dstY = size - 1 - y; // BMP bottom-up
    for (let x = 0; x < size; x++) {
      const srcIdx = (y * size + x) * 4;
      const dstIdx = (dstY * size + x) * 4;
      const r = rgba[srcIdx];
      const g = rgba[srcIdx + 1];
      const b = rgba[srcIdx + 2];
      const a = rgba[srcIdx + 3];
      xorPixels[dstIdx] = b;
      xorPixels[dstIdx + 1] = g;
      xorPixels[dstIdx + 2] = r;
      xorPixels[dstIdx + 3] = a;

      if (a < 16) {
        const byteIdx = dstY * andRowBytes + (x >> 3);
        andMask[byteIdx] |= 0x80 >> (x & 7);
      }
    }
  }

  return Buffer.concat([header, xorPixels, andMask]);
}

function clamp(v, min = 0, max = 1) {
  return v < min ? min : v > max ? max : v;
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function distToSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? clamp((wx * vx + wy * vy) / lenSq, 0, 1) : 0;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

function renderPulseIconRgba(size) {
  const buf = Buffer.alloc(size * size * 4);
  const aa = 1.6 / size;

  const pts = [
    [-0.70, 0.0],
    [-0.36, 0.0],
    [-0.18, -0.58],
    [0.16, 0.62],
    [0.36, 0.0],
    [0.70, 0.0],
  ];
  const strokeHalf = 0.088;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const nx = ((x + 0.5) / size) * 2 - 1;
      const ny = ((y + 0.5) / size) * 2 - 1;

      const half = 0.90;
      const corner = 0.24;
      const qx = Math.abs(nx) - (half - corner);
      const qy = Math.abs(ny) - (half - corner);
      const boxDist =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) +
        Math.min(Math.max(qx, qy), 0) -
        corner;

      const bgAlpha = 1 - smoothstep(-aa, aa, boxDist);
      if (bgAlpha <= 0) continue;

      const sheen = clamp(1 - (ny + 1) * 0.5) * 6;
      let r = 13 + sheen;
      let g = 13 + sheen;
      let b = 15 + sheen;

      const edgeRing = smoothstep(-aa * 4, -aa, boxDist) * (1 - smoothstep(-aa, aa, boxDist));
      if (edgeRing > 0) {
        r = mix(r, 52, edgeRing * 0.55);
        g = mix(g, 52, edgeRing * 0.55);
        b = mix(b, 58, edgeRing * 0.55);
      }

      let minD = 999;
      for (let i = 0; i < pts.length - 1; i++) {
        const d = distToSegment(nx, ny, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
        if (d < minD) minD = d;
      }

      const waveMask = 1 - smoothstep(strokeHalf - aa * 1.4, strokeHalf + aa * 1.4, minD);
      if (waveMask > 0) {
        r = mix(r, 255, waveMask);
        g = mix(g, 255, waveMask);
        b = mix(b, 255, waveMask);
      }

      const idx = (y * size + x) * 4;
      buf[idx] = Math.round(clamp(r, 0, 255));
      buf[idx + 1] = Math.round(clamp(g, 0, 255));
      buf[idx + 2] = Math.round(clamp(b, 0, 255));
      buf[idx + 3] = Math.round(bgAlpha * 255);
    }
  }
  return buf;
}

function encodeHybridIco(sizes) {
  const images = sizes.map((s) => {
    const rgba = renderPulseIconRgba(s);
    // <= 128 用经典 32-bit BMP-DIB，256 用 PNG-in-ICO
    return s >= 256 ? encodePng(s, s, rgba) : encodeBmpDib(s, rgba);
  });

  const count = images.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);

  const dir = Buffer.alloc(16 * count);
  let offset = 6 + 16 * count;
  for (let i = 0; i < count; i++) {
    const size = sizes[i];
    const data = images[i];
    const base = i * 16;
    dir[base] = size >= 256 ? 0 : size;
    dir[base + 1] = size >= 256 ? 0 : size;
    dir[base + 2] = 0;
    dir[base + 3] = 0;
    dir.writeUInt16LE(1, base + 4);
    dir.writeUInt16LE(32, base + 6);
    dir.writeUInt32LE(data.length, base + 8);
    dir.writeUInt32LE(offset, base + 12);
    offset += data.length;
  }
  return Buffer.concat([header, dir, ...images]);
}

const icon1024 = encodePng(1024, 1024, renderPulseIconRgba(1024));
fs.writeFileSync(path.join(OUT_DIR, 'icon.png'), icon1024);

const icoSizes = [16, 32, 48, 64, 128, 256];
const hybridIco = encodeHybridIco(icoSizes);
fs.writeFileSync(path.join(OUT_DIR, 'icon.ico'), hybridIco);

// 同步更新网页 favicon.ico
const faviconPath = path.resolve('src', 'app', 'favicon.ico');
if (fs.existsSync(path.dirname(faviconPath))) {
  fs.writeFileSync(faviconPath, hybridIco);
}

console.log('Generated hybrid BMP-DIB + PNG build/icon.ico, build/icon.png, and src/app/favicon.ico');
