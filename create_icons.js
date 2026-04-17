/**
 * FocusAssit Icon Generator
 * Run once with: node create_icons.js
 * Generates images/icon-16.png, icon-48.png, icon-128.png
 * No external npm packages required — uses only Node.js built-ins.
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const OUT_DIR = path.join(__dirname, 'images');
if (!fs.existsSync(OUT_DIR)) fs.mkdirSync(OUT_DIR);

// ─── Minimal PNG encoder ──────────────────────────────────────────────────────

function u32be(n) {
  const b = Buffer.alloc(4);
  b.writeUInt32BE(n, 0);
  return b;
}

function crc32(buf) {
  let crc = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    crc ^= buf[i];
    for (let j = 0; j < 8; j++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const crcInput = Buffer.concat([typeBuf, data]);
  return Buffer.concat([u32be(data.length), typeBuf, data, u32be(crc32(crcInput))]);
}

function makePng(size, drawFn) {
  // IHDR
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);  // width
  ihdr.writeUInt32BE(size, 4);  // height
  ihdr[8]  = 8;  // bit depth
  ihdr[9]  = 2;  // color type: RGB
  ihdr[10] = 0;  // compression
  ihdr[11] = 0;  // filter
  ihdr[12] = 0;  // interlace

  // Raw pixel data with filter bytes
  const rowSize = 1 + size * 3;  // 1 filter byte + RGB pixels
  const raw = Buffer.alloc(size * rowSize, 0);
  for (let y = 0; y < size; y++) {
    raw[y * rowSize] = 0;  // filter type: None
    for (let x = 0; x < size; x++) {
      const [r, g, b] = drawFn(x, y, size);
      raw[y * rowSize + 1 + x * 3]     = r;
      raw[y * rowSize + 1 + x * 3 + 1] = g;
      raw[y * rowSize + 1 + x * 3 + 2] = b;
    }
  }

  const compressed = zlib.deflateSync(raw, { level: 9 });

  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0))
  ]);
}

// ─── Icon drawing function ────────────────────────────────────────────────────
// Royal blue circle with white "A" letterform

function drawIcon(x, y, size) {
  const BG   = [26, 107, 255];   // #1A6BFF
  const WHITE = [255, 255, 255];

  const cx = size / 2;
  const cy = size / 2;
  const r  = size / 2 - 1;

  const dx = x - cx + 0.5;
  const dy = y - cy + 0.5;
  const dist = Math.sqrt(dx * dx + dy * dy);

  // Outside circle → transparent white (will show as white in most contexts)
  if (dist > r) return WHITE;

  // Draw "A" as a rasterized shape
  const norm = size / 48;  // normalize to 48px design
  const nx   = (x + 0.5) / size;  // 0..1
  const ny   = (y + 0.5) / size;  // 0..1

  const lm  = 0.28;  // left margin of A
  const rm  = 0.72;  // right margin of A
  const top = 0.18;  // top of A
  const bot = 0.82;  // bottom of A
  const thick = 0.10 * (48 / size) + 0.04;  // stroke thickness (thicker at small sizes)
  const crossY = 0.55;  // y position of crossbar

  // Left leg of A: line from (lm, bot) to (cx, top)
  const isOnLeftLeg  = onSegment(nx, ny, lm, bot, 0.5, top, thick);
  // Right leg of A: line from (cx, top) to (rm, bot)
  const isOnRightLeg = onSegment(nx, ny, 0.5, top, rm, bot, thick);
  // Crossbar
  const isOnCross    = ny >= crossY - thick / 2 && ny <= crossY + thick / 2
                     && nx >= lm + 0.08 && nx <= rm - 0.08;

  if (isOnLeftLeg || isOnRightLeg || isOnCross) return WHITE;

  return BG;
}

function onSegment(px, py, x1, y1, x2, y2, halfWidth) {
  const dx = x2 - x1, dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  let t = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  t = Math.max(0, Math.min(1, t));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  const dist = Math.sqrt((px - cx) ** 2 + (py - cy) ** 2);
  return dist <= halfWidth;
}

// ─── Generate icons ───────────────────────────────────────────────────────────

[16, 48, 128].forEach(size => {
  const png = makePng(size, drawIcon);
  const outPath = path.join(OUT_DIR, `icon-${size}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Created ${outPath} (${png.length} bytes)`);
});

console.log('\nDone! You can now load the extension in Chrome.');
