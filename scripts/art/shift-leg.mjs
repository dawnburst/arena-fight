// Shift one leg sideways: move the opaque pixels of rows >= top on one side of split x by dx (neg = left).
// usage: node scripts/art/shift-leg.mjs <in.png> <out.png> <left|right> <splitX> <dx> [top=50]
import { load, save } from './frameIo.mjs';

const [inF, outF, side, sxs, dxs, tops] = process.argv.slice(2);
const sx = +sxs,
  dx = +dxs,
  top = +(tops || 50);
const { w, h, px } = load(inF);
const out = Buffer.from(px);
const inSide = (x) => (side === 'left' ? x < sx : x >= sx);
for (let y = top; y < h; y++)
  for (let x = 0; x < w; x++)
    if (inSide(x)) {
      const i = (y * w + x) * 4;
      out.fill(0, i, i + 4);
    }
for (let y = top; y < h; y++)
  for (let x = 0; x < w; x++) {
    if (!inSide(x)) continue;
    const j = (y * w + x) * 4;
    if (px[j + 3] === 0) continue;
    const nx = x + dx;
    if (nx < 0 || nx >= w) continue;
    const i = (y * w + nx) * 4;
    if (out[i + 3] === 255 && !inSide(nx)) continue;
    px.copy(out, i, j, j + 4);
  }
save(outF, { w, h, px: out });
