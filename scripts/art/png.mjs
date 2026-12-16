// Minimal PNG decoder (node:zlib only, no dependency) for art:check.
// Supports 8-bit non-interlaced greyscale, RGB, palette, grey+alpha and RGBA.
// decodePng(buffer) -> { width, height, hasAlpha, alpha: Uint8Array(w*h) }
// Only the alpha plane is kept: that is all the art checks need.

import { inflateSync } from 'node:zlib';

const SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
// colour type -> samples per pixel
const CHANNELS = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 };

function paeth(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  return pb <= pc ? b : c;
}

export function decodePng(buf) {
  if (buf.length < 8 || !buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG file');
  let pos = 8;
  let header = null;
  let trns = null;
  const data = [];
  while (pos + 8 <= buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('latin1', pos + 4, pos + 8);
    const body = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      header = {
        width: body.readUInt32BE(0),
        height: body.readUInt32BE(4),
        depth: body[8],
        colorType: body[9],
        interlace: body[12],
      };
    } else if (type === 'tRNS') trns = body;
    else if (type === 'IDAT') data.push(body);
    else if (type === 'IEND') break;
  }
  if (!header) throw new Error('PNG has no IHDR');
  const { width, height, depth, colorType, interlace } = header;
  if (depth !== 8) throw new Error(`unsupported PNG bit depth ${depth} (need 8)`);
  if (interlace) throw new Error('interlaced PNG is not supported');
  const ch = CHANNELS[colorType];
  if (!ch) throw new Error(`unsupported PNG colour type ${colorType}`);

  const raw = inflateSync(Buffer.concat(data));
  const stride = width * ch;
  if (raw.length < (stride + 1) * height) throw new Error('PNG data is truncated');
  const cur = new Uint8Array(stride);
  let prev = new Uint8Array(stride);
  const alpha = new Uint8Array(width * height).fill(255);
  const hasAlpha = colorType === 4 || colorType === 6 || (colorType === 3 && trns !== null);

  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    for (let i = 0; i < stride; i++) {
      const left = i >= ch ? cur[i - ch] : 0;
      const up = prev[i];
      const upLeft = i >= ch ? prev[i - ch] : 0;
      let v = line[i];
      if (filter === 1) v += left;
      else if (filter === 2) v += up;
      else if (filter === 3) v += (left + up) >> 1;
      else if (filter === 4) v += paeth(left, up, upLeft);
      else if (filter !== 0) throw new Error(`bad PNG filter ${filter}`);
      cur[i] = v & 255;
    }
    if (hasAlpha) {
      for (let x = 0; x < width; x++) {
        if (colorType === 6) alpha[y * width + x] = cur[x * 4 + 3];
        else if (colorType === 4) alpha[y * width + x] = cur[x * 2 + 1];
        else alpha[y * width + x] = trns[cur[x]] ?? 255; // palette index -> tRNS
      }
    }
    prev = Uint8Array.from(cur);
  }
  return { width, height, hasAlpha, alpha };
}
