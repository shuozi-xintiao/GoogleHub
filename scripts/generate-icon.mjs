import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const output = path.resolve('build');
const { viewBox, path: pulse, weight } = JSON.parse(fs.readFileSync('src/data/pulse.json', 'utf8'));
const source = sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="${viewBox}">
  <path d="${pulse}" fill="none" stroke="white" stroke-width="${weight}" stroke-linejoin="round" stroke-linecap="round"/>
</svg>`));
const sizes = [16, 24, 32, 48, 64, 128, 256];

async function iconFrame(size) {
  const frame = source.clone().resize(size, size).ensureAlpha();
  if (size === 256) return frame.png().toBuffer();

  const pixels = await frame.flip().raw().toBuffer();

  const header = Buffer.alloc(40);
  header.writeUInt32LE(40, 0);
  header.writeInt32LE(size, 4);
  header.writeInt32LE(size * 2, 8);
  header.writeUInt16LE(1, 12);
  header.writeUInt16LE(32, 14);
  header.writeUInt32LE(pixels.length, 20);
  const stride = Math.ceil(size / 32) * 4;
  const mask = Buffer.alloc(stride * size);
  for (let row = 0; row < size; row++) {
    for (let column = 0; column < size; column++) {
      const alpha = pixels[(row * size + column) * 4 + 3];
      if (!alpha) mask[row * stride + (column >> 3)] |= 128 >> (column % 8);
    }
  }
  return Buffer.concat([header, pixels, mask]);
}

const frames = await Promise.all(sizes.map(iconFrame));
const directory = Buffer.alloc(6 + frames.length * 16);
directory.writeUInt16LE(1, 2);
directory.writeUInt16LE(frames.length, 4);
let offset = directory.length;
frames.forEach((frame, index) => {
  const entry = 6 + index * 16;
  directory[entry] = directory[entry + 1] = sizes[index] % 256;
  directory.writeUInt16LE(1, entry + 4);
  directory.writeUInt16LE(32, entry + 6);
  directory.writeUInt32LE(frame.length, entry + 8);
  directory.writeUInt32LE(offset, entry + 12);
  offset += frame.length;
});

fs.mkdirSync(output, { recursive: true });
const icon = Buffer.concat([directory, ...frames]);
fs.writeFileSync(path.join(output, 'icon.ico'), icon);
fs.writeFileSync(path.resolve('src/app/favicon.ico'), icon);
await source.resize(1024, 1024).png().toFile(path.join(output, 'icon.png'));
