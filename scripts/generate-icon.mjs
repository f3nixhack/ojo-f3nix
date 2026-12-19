import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

// Genera build/icon.png (256x256 RGBA) con emblema táctico "Ojo F3nix" sin dependencias externas
const SIZE = 256;
const pixels = Buffer.alloc(SIZE * SIZE * 4);

function setPx(x, y, r, g, b, a = 255) {
  if (x < 0 || y < 0 || x >= SIZE || y >= SIZE) return;
  const idx = (y * SIZE + x) * 4;
  const alpha = a / 255;
  const inv = 1 - alpha;
  pixels[idx] = Math.round(r * alpha + pixels[idx] * inv);
  pixels[idx + 1] = Math.round(g * alpha + pixels[idx + 1] * inv);
  pixels[idx + 2] = Math.round(b * alpha + pixels[idx + 2] * inv);
  pixels[idx + 3] = Math.min(255, Math.round(a + pixels[idx + 3] * inv));
}

const cx = SIZE / 2;
const cy = SIZE / 2;

for (let y = 0; y < SIZE; y++) {
  for (let x = 0; x < SIZE; x++) {
    const dx = x - cx;
    const dy = y - cy;
    const dist = Math.hypot(dx, dy);

    // Fondo circular oscuro táctico con borde redondeado
    const inBox = Math.max(Math.abs(dx), Math.abs(dy)) <= 120;
    const corner = Math.hypot(Math.max(0, Math.abs(dx) - 84), Math.max(0, Math.abs(dy) - 84));
    if (inBox && corner <= 36) {
      const grad = Math.max(0, 1 - dist / 145);
      setPx(x, y, Math.round(5 + grad * 10), Math.round(11 + grad * 22), Math.round(24 + grad * 38), 255);
    }

    // Anillo orbital exterior cian
    if (Math.abs(dist - 96) < 3.4) {
      setPx(x, y, 34, 211, 238, 220);
    }
    if (Math.abs(dist - 96) < 8) {
      const glow = Math.max(0, 1 - Math.abs(dist - 96) / 8);
      setPx(x, y, 34, 211, 238, Math.round(glow * 70));
    }

    // Contorno de Ojo (doble arco)
    const nx = dx / 84;
    if (Math.abs(nx) <= 1) {
      const eyeH = 44 * (1 - nx * nx);
      const dTop = Math.abs(dy + eyeH);
      const dBot = Math.abs(dy - eyeH);
      if (Math.abs(dy) < eyeH) {
        setPx(x, y, 8, 36, 58, 170);
      }
      if (dTop < 4.2 || dBot < 4.2) {
        setPx(x, y, 56, 232, 255, 255);
      } else if (dTop < 9 || dBot < 9) {
        const g = Math.max(0, 1 - Math.min(dTop, dBot) / 9);
        setPx(x, y, 34, 211, 238, Math.round(g * 90));
      }
    }

    // Iris cian + pupila + núcleo esmeralda
    if (dist <= 34 && dist >= 22) {
      setPx(x, y, 6, 182, 212, 235);
    }
    if (dist < 22) {
      setPx(x, y, 4, 14, 28, 255);
    }
    if (dist < 10) {
      setPx(x, y, 52, 211, 153, 255);
    }

    // Retícula táctica (4 marcas)
    if ((Math.abs(dx) < 2 && Math.abs(dy) > 64 && Math.abs(dy) < 110) ||
        (Math.abs(dy) < 2 && Math.abs(dx) > 96 && Math.abs(dx) < 114)) {
      setPx(x, y, 52, 211, 153, 230);
    }
  }
}

// Codificador PNG mínimo estándar
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let y = 0; y < SIZE; y++) {
  raw[y * (SIZE * 4 + 1)] = 0;
  pixels.copy(raw, y * (SIZE * 4 + 1) + 1, y * SIZE * 4, (y + 1) * SIZE * 4);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);

const outDir = path.resolve(process.cwd(), 'build');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon.png'), png);
console.log('Generated build/icon.png (' + png.length + ' bytes)');
