const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const sprites = JSON.parse(fs.readFileSync(path.join(__dirname, '..', 'sprites.json'), 'utf-8'));
const anim = sprites.find(s => s.n === 'idle breathe') || sprites[0];
const frame = anim.f.find(f => f.g) || anim.f[0];
const grid = frame.g;
const S = 256, CELL = S / 20;

const PAL = { 1: [205, 127, 106], 2: [15, 15, 15] };

const rgba = Buffer.alloc(S * S * 4);
for (let r = 0; r < S; r++) {
  for (let c = 0; c < S; c++) {
    const gr = Math.floor(r / CELL);
    const gc = Math.floor(c / CELL);
    const v = grid[gr * 20 + gc];
    const i = (r * S + c) * 4;
    if (v > 0) {
      rgba[i] = PAL[v][0]; rgba[i+1] = PAL[v][1];
      rgba[i+2] = PAL[v][2]; rgba[i+3] = 255;
    } else {
      rgba[i+3] = 0;
    }
  }
}

function crc32(buf) {
  let crc = 0xFFFFFFFF;
  const t = new Int32Array(256);
  for (let i = 0; i < 256; i++) {
    let x = i;
    for (let j = 0; j < 8; j++) x = (x & 1) ? (0xEDB88320 ^ (x >>> 1)) : (x >>> 1);
    t[i] = x;
  }
  for (let i = 0; i < buf.length; i++) crc = t[(crc ^ buf[i]) & 0xFF] ^ (crc >>> 8);
  return (crc ^ 0xFFFFFFFF) >>> 0;
}

function ck(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const tb = Buffer.from(type, 'ascii');
  const cd = Buffer.concat([tb, data]);
  const cv = Buffer.alloc(4); cv.writeUInt32BE(crc32(cd));
  return Buffer.concat([len, tb, data, cv]);
}

const rs = 1 + S * 4;
const raw = Buffer.alloc(rs * S);
for (let y = 0; y < S; y++) {
  raw[y * rs] = 0;
  rgba.copy(raw, y * rs + 1, y * S * 4, (y + 1) * S * 4);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(S, 0); ihdr.writeUInt32BE(S, 4);
ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const png = Buffer.concat([sig, ck('IHDR', ihdr), ck('IDAT', zlib.deflateSync(raw)), ck('IEND', Buffer.alloc(0))]);

const outDir = path.join(__dirname, '..', 'build');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'icon.png'), png);
console.log('Icon saved to build/icon.png');
