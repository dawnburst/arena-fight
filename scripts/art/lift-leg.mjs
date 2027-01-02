// Lift one leg: move the opaque pixels of rows >= top on one side of split x (left|right) up by k px.
// Rows < top never change. The moved leg overwrites its own thigh (reads as a shorter leg / bent knee),
// the vacated bottom rows on that side become transparent.
// usage: node scripts/art/lift-leg.mjs <in.png> <out.png> <left|right> <splitX> <k> [top=46]
import { load, save } from './frameIo.mjs';

const [inF, outF, side, sxs, ks, tops] = process.argv.slice(2);
const sx = +sxs,
  k = +ks,
  top = +(tops || 46);
const im = load(inF);
const { w, h, px } = im;
const out = Buffer.from(px);
const inSide = (x) => (side === 'left' ? x < sx : x >= sx);
for (let y = top; y < h; y++)
  for (let x = 0; x < w; x++)
    if (inSide(x)) {
      const i = (y * w + x) * 4;
      out[i] = out[i + 1] = out[i + 2] = out[i + 3] = 0;
    }
for (let y = top; y < h; y++)
  for (let x = 0; x < w; x++) {
    if (!inSide(x)) continue;
    const sy = y + k;
    if (sy >= h) continue;
    const j = (sy * w + x) * 4,
      i = (y * w + x) * 4;
    if (px[j + 3] === 0) continue;
    for (let c = 0; c < 4; c++) out[i + c] = px[j + c];
  }
// keep the other-side pixels and any gap pixels intact; fill rows top..top+k-1 on this side from the original
// where the moved leg left a hole under the hips (so no see-through hip)
for (let y = top; y < top + k; y++)
  for (let x = 0; x < w; x++) {
    if (!inSide(x)) continue;
    const i = (y * w + x) * 4;
    if (out[i + 3] === 0 && px[i + 3] > 0 && y <= top + 1)
      for (let c = 0; c < 4; c++) out[i + c] = px[i + c];
  }
save(outF, { w, h, px: out });
