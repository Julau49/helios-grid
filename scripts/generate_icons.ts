import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function renderIcon(size: number): Buffer {
  const raw = Buffer.alloc(size * (1 + size * 4));
  const cx = size * 0.5;
  const cy = size * 0.5;
  const maxR = size * 0.5;

  for (let y = 0; y < size; y++) {
    const rowOff = y * (1 + size * 4);
    raw[rowOff] = 0;
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const normD = dist / maxR;
      const angle = Math.atan2(dy, dx);

      // Fond vide spatial #05070C avec halo radial subtil
      let r = 5 + Math.max(0, 1 - normD) * 14;
      let g = 7 + Math.max(0, 1 - normD) * 24;
      let b = 12 + Math.max(0, 1 - normD) * 38;

      // Disque planétaire basalte/acier
      const planetR = 0.52;
      if (normD < planetR) {
        const nz = Math.sqrt(Math.max(0, 1 - (normD / planetR) ** 2));
        const sunDot = Math.max(0, (dx / maxR) * 0.7 - (dy / maxR) * 0.4 + nz * 0.65);
        r = 18 + sunDot * 65;
        g = 24 + sunDot * 80;
        b = 34 + sunDot * 110;
        // Grille hexagonale subtile sur la planète
        const grid = Math.abs(Math.sin(dx * 0.095)) * Math.abs(Math.sin(dy * 0.095 + dx * 0.05));
        if (grid < 0.06) {
          r += 0;
          g += 110 * sunDot;
          b += 140 * sunDot;
        }
      }

      // Halo atmosphérique cyan
      const atmo = Math.exp(-Math.pow((normD - planetR) / 0.055, 2));
      r += 0 * atmo;
      g += 180 * atmo;
      b += 220 * atmo;

      // Anneau de Dyson incliné ambré #FFB703
      const rx = dx * Math.cos(0.32) - dy * Math.sin(0.32);
      const ry = (dx * Math.sin(0.32) + dy * Math.cos(0.32)) * 2.8;
      const ringD = Math.hypot(rx, ry) / maxR;
      const ringGlow = Math.exp(-Math.pow((ringD - 0.78) / 0.032, 2));
      const inFront = dy > -0.05 * maxR || normD > planetR;
      if (inFront && ringGlow > 0.02) {
        const seg = 0.75 + 0.25 * Math.cos(angle * 12);
        r += 255 * ringGlow * seg;
        g += 183 * ringGlow * seg;
        b += 10 * ringGlow * seg;
      }

      // Noyau cyan ponctuel orbital
      const coreD = Math.hypot(dx + size * 0.22, dy + size * 0.12) / maxR;
      const core = Math.exp(-Math.pow(coreD / 0.05, 2));
      r += 80 * core;
      g += 235 * core;
      b += 255 * core;

      // Bordure hexagonale fine
      const px = Math.abs(dx) / maxR;
      const py = Math.abs(dy) / maxR;
      const hexDist = Math.max(px * 0.866025 + py * 0.5, py);
      if (Math.abs(hexDist - 0.90) < 0.012) {
        r = 0;
        g = 229;
        b = 255;
      }

      const off = rowOff + 1 + x * 4;
      raw[off] = Math.min(255, Math.max(0, Math.round(r)));
      raw[off + 1] = Math.min(255, Math.max(0, Math.round(g)));
      raw[off + 2] = Math.min(255, Math.max(0, Math.round(b)));
      raw[off + 3] = 255;
    }
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const compressed = zlib.deflateSync(raw, { level: 9 });
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', compressed), pngChunk('IEND', Buffer.alloc(0))]);
}

const outDir = path.resolve('public/icons');
fs.mkdirSync(outDir, { recursive: true });
for (const size of [192, 512]) {
  fs.writeFileSync(path.join(outDir, `icon-${size}.png`), renderIcon(size));
  console.log(`Generated icon-${size}.png`);
}
