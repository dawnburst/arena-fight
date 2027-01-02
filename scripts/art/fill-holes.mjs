// AF-0148 rule: only enclosed non-opaque pixels inside the silhouette change. Alpha >= 96 become opaque in
// their own colour; nearly clear ones take the average colour of their opaque 8-neighbours (repeated until
// all are filled). "Enclosed" = not reachable from the image border through non-opaque (alpha < 255) pixels.
// usage: node scripts/art/fill-holes.mjs <in.png> <out.png>   (prints the number of pixels changed)
import { fileURLToPath } from 'node:url';
import { load, save } from './frameIo.mjs';

/** Returns { px, changed } for a { w, h, px } frame; the input is not modified. */
export function fillHoles({ w, h, px }) {
  const out = Buffer.from(px);
  const seen = new Uint8Array(w * h);
  const q = [];
  for (let x = 0; x < w; x++) for (const y of [0, h - 1]) q.push(y * w + x);
  for (let y = 0; y < h; y++) for (const x of [0, w - 1]) q.push(y * w + x);
  while (q.length) {
    const k = q.pop();
    if (seen[k] || px[k * 4 + 3] === 255) continue;
    seen[k] = 1;
    const x = k % w;
    const y = (k / w) | 0;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]) {
      const nx = x + dx;
      const ny = y + dy;
      if (nx >= 0 && ny >= 0 && nx < w && ny < h) q.push(ny * w + nx);
    }
  }
  let changed = 0;
  let pending = [];
  for (let k = 0; k < w * h; k++) {
    if (seen[k] || px[k * 4 + 3] === 255) continue;
    changed++;
    if (px[k * 4 + 3] >= 96) out[k * 4 + 3] = 255;
    else pending.push(k);
  }
  for (let pass = 0; pending.length && pass < 64; pass++) {
    const next = [];
    for (const k of pending) {
      const x = k % w;
      const y = (k / w) | 0;
      let r = 0;
      let g = 0;
      let b = 0;
      let n = 0;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx;
          const ny = y + dy;
          if ((dx || dy) && nx >= 0 && ny >= 0 && nx < w && ny < h) {
            const j = (ny * w + nx) * 4;
            if (out[j + 3] === 255) {
              r += out[j];
              g += out[j + 1];
              b += out[j + 2];
              n++;
            }
          }
        }
      }
      if (n) {
        out[k * 4] = Math.round(r / n);
        out[k * 4 + 1] = Math.round(g / n);
        out[k * 4 + 2] = Math.round(b / n);
        out[k * 4 + 3] = 255;
      } else next.push(k);
    }
    pending = next;
  }
  return { px: out, changed };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const [inF, outF] = process.argv.slice(2);
  const im = load(inF);
  const { px, changed } = fillHoles(im);
  save(outF, { w: im.w, h: im.h, px });
  console.log(`${inF}: ${changed} enclosed pixels filled`);
}
