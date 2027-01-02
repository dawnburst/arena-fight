// Load and save one PNG frame as { w, h, px } (px = Buffer of w*h*4 RGBA bytes), no ffmpeg.
import { readFileSync, writeFileSync } from 'node:fs';
import { decodePng, encodePng } from './png.mjs';

export function load(file) {
  const d = decodePng(readFileSync(file));
  return { w: d.width, h: d.height, px: Buffer.from(d.rgba) };
}

export function save(file, { w, h, px }) {
  writeFileSync(file, encodePng(w, h, px));
}
