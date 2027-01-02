// Fill a transparent slit in rows [r0,r1] from the idle frame, and delete isolated opaque slivers (<= maxW px wide,
// transparent on both sides) in rows (r1, 63]. usage: node fix-slit.mjs <idle.png> <in.png> <out.png> <r0> <r1> [maxW=3]
import { load, save } from './frameIo.mjs';

const [idleF, inF, outF, r0s, r1s, mw] = process.argv.slice(2);
const r0 = +r0s,
  r1 = +r1s,
  maxW = +(mw || 3);
const id = load(idleF),
  src = load(inF);
const { w, h } = src;
const out = Buffer.from(src.px);
let filled = 0,
  removed = 0;
for (let y = r0; y <= r1; y++) {
  // only fill between the frame's own leftmost and rightmost opaque pixel on that row
  let l = -1,
    r = -1;
  for (let x = 0; x < w; x++)
    if (out[(y * w + x) * 4 + 3] >= 128) {
      if (l < 0) l = x;
      r = x;
    }
  for (let x = l; x >= 0 && x <= r; x++) {
    const i = (y * w + x) * 4;
    if (out[i + 3] < 128 && id.px[i + 3] >= 128) {
      for (let c = 0; c < 4; c++) out[i + c] = id.px[i + c];
      filled++;
    }
  }
}
for (let y = r1 + 1; y < h; y++) {
  let x = 0;
  while (x < w) {
    if (out[(y * w + x) * 4 + 3] === 0) {
      x++;
      continue;
    }
    let e = x;
    while (e < w && out[(y * w + e) * 4 + 3] > 0) e++;
    const run = e - x;
    const leftClear = x === 0 || out[(y * w + x - 1) * 4 + 3] === 0;
    const rightClear = e === w || out[(y * w + e) * 4 + 3] === 0;
    if (run <= maxW && leftClear && rightClear) {
      for (let k = x; k < e; k++) out[(y * w + k) * 4 + 3] = 0;
      removed += run;
    }
    x = e;
  }
}
save(outF, { w, h, px: out });
console.log(`${inF}: filled ${filled} from idle, removed ${removed} sliver px`);
