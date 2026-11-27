/* Uygulama ikonlarını kütüphanesiz üretir (PNG kodlayıcı + 4x4 süper örnekleme).
   Çalıştır: node tools/icons.js  → icons/ klasörüne yazar. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const BG = [0, 122, 255]; // iOS mavi
const FG = [255, 255, 255];

// CRC32 (PNG parçaları için)
const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(size, rgb) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; // 8 bit, RGB
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) rgb.copy(raw, y * (size * 3 + 1) + 1, y * size * 3, (y + 1) * size * 3);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

/** Üç yükselen yuvarlak köşeli çubuk; koordinatlar 0..1. safe: maskable için içe çekme oranı. */
function shapes(safe) {
  const s = (v) => 0.5 + (v - 0.5) * safe;
  const bars = [[0.24, 0.46], [0.43, 0.26], [0.62, 0.56]]; // [x, üst]: orta, uzun, kısa
  return bars.map(([x, top]) => ({ x0: s(x), x1: s(x + 0.14), y0: s(top), y1: s(0.76), r: 0.035 * safe }));
}
const inRect = (px, py, b) => {
  if (px < b.x0 || px > b.x1 || py < b.y0 || py > b.y1) return false;
  const cx = Math.min(Math.max(px, b.x0 + b.r), b.x1 - b.r);
  const cy = Math.min(Math.max(py, b.y0 + b.r), b.y1 - b.r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= b.r ** 2;
};

function render(size, safe = 1) {
  const sh = shapes(safe), SS = 4, out = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let hit = 0;
      for (let j = 0; j < SS; j++)
        for (let i = 0; i < SS; i++) {
          const px = (x + (i + 0.5) / SS) / size, py = (y + (j + 0.5) / SS) / size;
          if (sh.some((b) => inRect(px, py, b))) hit++;
        }
      const a = hit / (SS * SS), o = (y * size + x) * 3;
      for (let k = 0; k < 3; k++) out[o + k] = Math.round(BG[k] * (1 - a) + FG[k] * a);
    }
  return png(size, out);
}

const dir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(dir, { recursive: true });
for (const [name, size, safe] of [['apple-touch-icon.png', 180, 1], ['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['maskable-512.png', 512, 0.8]]) {
  fs.writeFileSync(path.join(dir, name), render(size, safe));
  console.log('yazıldı:', name);
}
