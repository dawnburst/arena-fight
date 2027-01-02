// Minimal PNG decoder and encoder (node:zlib only, no dependency) for the art tools.
// Decoder: 8-bit non-interlaced greyscale, RGB, palette, grey+alpha and RGBA.
// decodePng(buffer) -> { width, height, hasAlpha, alpha: Uint8Array(w*h), rgba: Uint8Array(w*h*4) }
// encodePng(width, height, rgba) -> Buffer (8-bit RGBA, filter 0)

import { deflateSync, inflateSync } from 'node:zlib';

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
  let plte = null;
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
    else if (type === 'PLTE') plte = body;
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
  const rgba = new Uint8Array(width * height * 4);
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
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4;
      let r;
      let g;
      let b;
      let a = 255;
      if (colorType === 6)
        [r, g, b, a] = [cur[x * 4], cur[x * 4 + 1], cur[x * 4 + 2], cur[x * 4 + 3]];
      else if (colorType === 2) [r, g, b] = [cur[x * 3], cur[x * 3 + 1], cur[x * 3 + 2]];
      else if (colorType === 4) [r, g, b, a] = [cur[x * 2], cur[x * 2], cur[x * 2], cur[x * 2 + 1]];
      else if (colorType === 0) r = g = b = cur[x];
      else {
        if (!plte) throw new Error('palette PNG has no PLTE');
        const k = cur[x] * 3;
        [r, g, b] = [plte[k], plte[k + 1], plte[k + 2]];
        if (trns) a = trns[cur[x]] ?? 255; // palette index -> tRNS
      }
      rgba[o] = r;
      rgba[o + 1] = g;
      rgba[o + 2] = b;
      rgba[o + 3] = a;
      alpha[y * width + x] = a;
    }
    prev = Uint8Array.from(cur);
  }
  return { width, height, hasAlpha, alpha, rgba };
}

let crcTable = null;
function crc32(buf) {
  if (!crcTable) {
    crcTable = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      crcTable[n] = c >>> 0;
    }
  }
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, body) {
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0);
  out.write(type, 4, 'latin1');
  Buffer.from(body).copy(out, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
  return out;
}

export function encodePng(width, height, rgba) {
  if (rgba.length !== width * height * 4)
    throw new Error('rgba length does not match width x height');
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6; // RGBA
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    Buffer.from(rgba.buffer, rgba.byteOffset + y * width * 4, width * 4).copy(
      raw,
      y * (width * 4 + 1) + 1,
    );
  }
  return Buffer.concat([
    SIGNATURE,
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
