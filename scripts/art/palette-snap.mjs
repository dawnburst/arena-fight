// Snap every opaque pixel of <in> to the nearest colour of <ref>'s opaque palette; alpha kept. Writes <out> PNG.
// usage: node scripts/art/palette-snap.mjs <ref.png> <in.png> <out.png>
import { load, save } from './frameIo.mjs';

const [refF, inF, outF] = process.argv.slice(2);
const ref = load(refF),
  src = load(inF);
const pal = new Map();
for (let i = 0; i < ref.px.length; i += 4)
  if (ref.px[i + 3] >= 128)
    pal.set((ref.px[i] << 16) | (ref.px[i + 1] << 8) | ref.px[i + 2], [
      ref.px[i],
      ref.px[i + 1],
      ref.px[i + 2],
    ]);
const cols = [...pal.values()];
const dist = (a, b) => {
  const rm = (a[0] + b[0]) / 2;
  const dr = a[0] - b[0],
    dg = a[1] - b[1],
    db = a[2] - b[2];
  return (2 + rm / 256) * dr * dr + 4 * dg * dg + (2 + (255 - rm) / 256) * db * db;
};
const out = Buffer.from(src.px);
for (let i = 0; i < out.length; i += 4) {
  if (out[i + 3] === 0) continue;
  const c = [out[i], out[i + 1], out[i + 2]];
  let best = cols[0],
    bd = Infinity;
  for (const p of cols) {
    const d = dist(c, p);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  out[i] = best[0];
  out[i + 1] = best[1];
  out[i + 2] = best[2];
}
save(outF, { w: src.w, h: src.h, px: out });
