import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodePng(width, height, rgba, stripAlpha = false) {
  const channels = stripAlpha ? 3 : 4;
  const rowBytes = width * channels + 1;
  const raw = Buffer.alloc(height * rowBytes);
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const si = (y * width + x) * 4;
      const di = rowStart + 1 + x * channels;
      raw[di] = rgba[si];
      raw[di + 1] = rgba[si + 1];
      raw[di + 2] = rgba[si + 2];
      if (!stripAlpha) raw[di + 3] = rgba[si + 3];
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = stripAlpha ? 2 : 6; // RGB (24-bit) or RGBA (32-bit)
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

function blendPx(buf, w, h, x, y, r, g, b, a) {
  if (x < 0 || y < 0 || x >= w || y >= h || a <= 0) return;
  const idx = (y * w + x) * 4;
  const af = Math.min(1, a / 255);
  const inv = 1 - af;
  buf[idx] = Math.round(r * af + buf[idx] * inv);
  buf[idx + 1] = Math.round(g * af + buf[idx + 1] * inv);
  buf[idx + 2] = Math.round(b * af + buf[idx + 2] * inv);
  buf[idx + 3] = Math.min(255, Math.round(a + buf[idx + 3] * inv));
}

function renderOjoF3nixEmblem(size, { transparentBg = false, roundClip = false, safePadding = 1.0 } = {}) {
  const buf = Buffer.alloc(size * size * 4);
  const cx = size / 2;
  const cy = size / 2;
  const rUnit = (size / 2) * safePadding;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.hypot(dx, dy);
      const u = dx / rUnit;
      const v = dy / rUnit;
      const nr = dist / rUnit;

      if (roundClip && dist > size * 0.49) continue;

      if (!transparentBg) {
        const bgGrad = Math.max(0, 1 - nr * 0.85);
        blendPx(
          buf,
          size,
          size,
          x,
          y,
          Math.round(4 + bgGrad * 12),
          Math.round(7 + bgGrad * 24),
          Math.round(15 + bgGrad * 44),
          255,
        );
      }

      // Outer brushed gold-amber Fenix ring (family cohesion with FenixGames)
      const ringD = Math.abs(nr - 0.78);
      if (ringD < 0.045) {
        const shine = 0.65 + 0.35 * Math.sin((u - v) * 2.4);
        blendPx(buf, size, size, x, y, Math.round(245 * shine), Math.round(176 * shine), Math.round(52 * shine), 235);
      } else if (ringD < 0.095) {
        const glow = Math.max(0, 1 - ringD / 0.095);
        blendPx(buf, size, size, x, y, 251, 191, 36, Math.round(glow * 55));
      }

      // Inner orbital cyan radar ring
      const cyanRing = Math.abs(nr - 0.64);
      if (cyanRing < 0.022) {
        blendPx(buf, size, size, x, y, 34, 211, 238, 225);
      } else if (cyanRing < 0.065) {
        const g = Math.max(0, 1 - cyanRing / 0.065);
        blendPx(buf, size, size, x, y, 34, 211, 238, Math.round(g * 65));
      }

      // Stylized Eye arcs
      const ex = u / 0.58;
      if (Math.abs(ex) <= 1) {
        const eyeH = 0.31 * (1 - ex * ex);
        const dTop = Math.abs(v + eyeH);
        const dBot = Math.abs(v - eyeH);
        if (Math.abs(v) < eyeH) {
          blendPx(buf, size, size, x, y, 6, 35, 58, 195);
        }
        const edge = Math.min(dTop, dBot);
        if (edge < 0.032) {
          blendPx(buf, size, size, x, y, 56, 232, 255, 255);
        } else if (edge < 0.07) {
          const g = Math.max(0, 1 - edge / 0.07);
          blendPx(buf, size, size, x, y, 34, 211, 238, Math.round(g * 95));
        }
      }

      // Globe iris + emerald tactical core
      if (nr <= 0.25 && nr >= 0.145) {
        blendPx(buf, size, size, x, y, 6, 182, 212, 245);
      }
      if (nr < 0.145) {
        blendPx(buf, size, size, x, y, 4, 14, 28, 255);
      }
      if (nr < 0.075) {
        blendPx(buf, size, size, x, y, 52, 211, 153, 255);
      }

      // Crosshair ticks
      if (
        (Math.abs(u) < 0.016 && Math.abs(v) > 0.44 && Math.abs(v) < 0.72) ||
        (Math.abs(v) < 0.016 && Math.abs(u) > 0.64 && Math.abs(u) < 0.76)
      ) {
        blendPx(buf, size, size, x, y, 52, 211, 153, 235);
      }
    }
  }
  return buf;
}

function renderFeatureGraphic() {
  const W = 1024;
  const H = 500;
  const buf = Buffer.alloc(W * H * 4);
  const cx = 290;
  const cy = 250;
  const rUnit = 190;

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      // Deep space gradient + subtle grid lines
      const gx = x / W;
      const gy = y / H;
      const radial = Math.max(0, 1 - Math.hypot((x - cx) / 420, (y - cy) / 300));
      let r = Math.round(4 + radial * 14 + gx * 6);
      let g = Math.round(8 + radial * 30 + gy * 8);
      let b = Math.round(18 + radial * 54 + gx * 14);
      if (x % 48 === 0 || y % 48 === 0) {
        r += 5;
        g += 12;
        b += 20;
      }
      blendPx(buf, W, H, x, y, Math.min(255, r), Math.min(255, g), Math.min(255, b), 255);

      // Right-side orbital radar arcs
      const dr = Math.hypot(x - 760, y - 250);
      if (Math.abs(dr - 180) < 1.8 || Math.abs(dr - 250) < 1.5 || Math.abs(dr - 320) < 1.2) {
        blendPx(buf, W, H, x, y, 34, 211, 238, 65);
      }
    }
  }

  // Stamp high-res emblem on left-center
  const emblemSize = 360;
  const emblem = renderOjoF3nixEmblem(emblemSize, { transparentBg: true, safePadding: 0.96 });
  const ox = cx - emblemSize / 2;
  const oy = cy - emblemSize / 2;
  for (let y = 0; y < emblemSize; y++) {
    for (let x = 0; x < emblemSize; x++) {
      const si = (y * emblemSize + x) * 4;
      blendPx(buf, W, H, ox + x, oy + y, emblem[si], emblem[si + 1], emblem[si + 2], emblem[si + 3]);
    }
  }

  // Crisp glowing accent bar on right (visual balance for Play Store banner)
  for (let y = 215; y < 285; y++) {
    for (let x = 515; x < 925; x++) {
      const border = y < 217 || y > 282 || x < 517 || x > 922;
      if (border) {
        blendPx(buf, W, H, x, y, 34, 211, 238, 120);
      } else {
        blendPx(buf, W, H, x, y, 8, 22, 42, 165);
      }
    }
  }

  // Stylized clean cyan + gold horizon lines representing global live telemetry
  for (let x = 540; x < 900; x++) {
    const wave1 = Math.round(250 + Math.sin(x * 0.032) * 14);
    const wave2 = Math.round(250 + Math.cos(x * 0.022) * 10);
    for (let dy = -2; dy <= 2; dy++) {
      blendPx(buf, W, H, x, wave1 + dy, 34, 211, 238, 210);
      blendPx(buf, W, H, x, wave2 + dy, 245, 180, 52, 175);
    }
  }

  // Subtle decorative nodes on the radar
  const nodes = [
    [620, 140, 52, 211, 153],
    [790, 120, 56, 232, 255],
    [870, 360, 251, 191, 36],
    [660, 375, 56, 232, 255],
  ];
  for (const [nx, ny, nr, ng, nb] of nodes) {
    for (let dy = -16; dy <= 16; dy++) {
      for (let dx = -16; dx <= 16; dx++) {
        const d = Math.hypot(dx, dy);
        if (d < 5) blendPx(buf, W, H, nx + dx, ny + dy, nr, ng, nb, 255);
        else if (d < 16) blendPx(buf, W, H, nx + dx, ny + dy, nr, ng, nb, Math.round((1 - d / 16) * 90));
      }
    }
  }

  return encodePng(W, H, buf, true); // 24-bit RGB no alpha for Play Console
}

const root = process.cwd();
const resDir = path.join(root, 'android', 'app', 'src', 'main', 'res');
const storeDir = path.join(root, 'android', 'store_assets');
fs.mkdirSync(storeDir, { recursive: true });
fs.mkdirSync(path.join(resDir, 'drawable-nodpi'), { recursive: true });

const densities = [
  ['mipmap-mdpi', 48, 108],
  ['mipmap-hdpi', 72, 162],
  ['mipmap-xhdpi', 96, 216],
  ['mipmap-xxhdpi', 144, 324],
  ['mipmap-xxxhdpi', 192, 432],
];

for (const [folder, legacyPx, fgPx] of densities) {
  const dir = path.join(resDir, folder);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'ic_launcher.png'), encodePng(legacyPx, legacyPx, renderOjoF3nixEmblem(legacyPx)));
  fs.writeFileSync(
    path.join(dir, 'ic_launcher_round.png'),
    encodePng(legacyPx, legacyPx, renderOjoF3nixEmblem(legacyPx, { roundClip: true })),
  );
  fs.writeFileSync(
    path.join(dir, 'ic_launcher_foreground.png'),
    encodePng(fgPx, fgPx, renderOjoF3nixEmblem(fgPx, { transparentBg: true, safePadding: 0.66 })),
  );
}

// High-res splash icon & Play Store 512x512 icon & 1024x500 feature graphic
const icon512 = encodePng(512, 512, renderOjoF3nixEmblem(512), false);
fs.writeFileSync(path.join(resDir, 'drawable-nodpi', 'ojo_f3nix_brand_icon.png'), icon512);
fs.writeFileSync(path.join(storeDir, 'play_store_icon_512.png'), icon512);
fs.writeFileSync(path.join(storeDir, 'feature_graphic_1024x500.png'), renderFeatureGraphic());

console.log('Generated all Android mipmaps, splash icon, 512x512 icon and 1024x500 feature graphic OK!');
