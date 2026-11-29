/* Uygulama ikonlarını kütüphanesiz üretir (PNG kodlayıcı + 4x4 süper örnekleme).
   Çalıştır: node tools/icons.js  → icons/ klasörüne yazar. */
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// Uygulamadaki net servet kartıyla aynı degrade: mavi → çivit → mor (sol üstten sağ alta)
const STOPS = [[0, [10, 132, 255]], [0.55, [94, 92, 230]], [1.15, [191, 90, 242]]];
const WHITE = [255, 255, 255];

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

const mix = (c1, c2, t) => c1.map((v, k) => v + (c2[k] - v) * t);
function bg(px, py) {
  const t = (px + py) / 2;
  for (let i = 1; i < STOPS.length; i++) {
    const [t0, c0] = STOPS[i - 1], [t1, c1] = STOPS[i];
    if (t <= t1) return mix(c0, c1, Math.max(0, (t - t0) / (t1 - t0)));
  }
  return STOPS[STOPS.length - 1][1];
}
const roundRect = (b) => (px, py) => {
  if (px < b.x0 || px > b.x1 || py < b.y0 || py > b.y1) return false;
  const cx = Math.min(Math.max(px, b.x0 + b.r), b.x1 - b.r), cy = Math.min(Math.max(py, b.y0 + b.r), b.y1 - b.r);
  return (px - cx) ** 2 + (py - cy) ** 2 <= b.r ** 2;
};
const circle = (x, y, r) => (px, py) => (px - x) ** 2 + (py - y) ** 2 <= r * r;
/** Yuvarlak uçlu kalın çizgi (noktalar arası parçalar). */
const polyline = (pts, w) => (px, py) => pts.slice(1).some(([x1, y1], i) => {
  const [x0, y0] = pts[i], dx = x1 - x0, dy = y1 - y0;
  const t = Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / (dx * dx + dy * dy)));
  return (px - x0 - t * dx) ** 2 + (py - y0 - t * dy) ** 2 <= (w / 2) ** 2;
});

/** Katmanlar: [şekil, renk, opaklık]. safe: maskable için içe çekme oranı (zemin tam kalır). */
function layers(safe) {
  const s = (v) => 0.5 + (v - 0.5) * safe, z = (v) => v * safe;
  const bars = [[0.215, 0.62, 0.6], [0.425, 0.49, 0.8], [0.635, 0.35, 1]]; // [x, üst, opaklık]: yükselen
  const L = [[circle(0.86, 0.08, 0.46), WHITE, 0.10], [circle(0.1, 1.0, 0.32), WHITE, 0.06]];
  for (const [x, top, a] of bars) L.push([roundRect({ x0: s(x), x1: s(x + 0.15), y0: s(top), y1: s(0.80), r: z(0.045) }), WHITE, a]);
  const pts = [[0.24, 0.46], [0.45, 0.32], [0.56, 0.355], [0.735, 0.2]].map(([x, y]) => [s(x), s(y)]);
  L.push([polyline(pts, z(0.04)), WHITE, 1]);
  L.push([circle(pts[3][0], pts[3][1], z(0.05)), WHITE, 1]);
  return L;
}

function render(size, safe = 1) {
  const L = layers(safe), SS = 4, out = Buffer.alloc(size * size * 3);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const acc = [0, 0, 0];
      for (let j = 0; j < SS; j++)
        for (let i = 0; i < SS; i++) {
          const px = (x + (i + 0.5) / SS) / size, py = (y + (j + 0.5) / SS) / size;
          let c = bg(px, py);
          for (const [hit, col, a] of L) if (hit(px, py)) c = mix(c, col, a);
          for (let k = 0; k < 3; k++) acc[k] += c[k];
        }
      const o = (y * size + x) * 3;
      for (let k = 0; k < 3; k++) out[o + k] = Math.round(acc[k] / (SS * SS));
    }
  return png(size, out);
}

const dir = path.join(__dirname, '..', 'icons');
fs.mkdirSync(dir, { recursive: true });
for (const [name, size, safe] of [['apple-touch-icon.png', 180, 1], ['icon-192.png', 192, 1], ['icon-512.png', 512, 1], ['maskable-512.png', 512, 0.8]]) {
  fs.writeFileSync(path.join(dir, name), render(size, safe));
  console.log('yazıldı:', name);
}
