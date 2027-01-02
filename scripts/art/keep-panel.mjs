// Re-draw the idle frame's accent panel (e.g. a tabard) on top of a walk frame: pixels in rows [r0,r1] whose idle
// colour is in the accent hue range, plus their 8-neighbour border, are copied from idle.
// usage: node scripts/art/keep-panel.mjs <idle.png> <in.png> <out.png> <r0> <r1> <hueMin> <hueMax>
import { load, save } from './frameIo.mjs';

const [idF, inF, outF, r0s, r1s, hmin, hmax] = process.argv.slice(2);
const r0 = +r0s,
  r1 = +r1s;
const id = load(idF),
  src = load(inF);
const { w, h } = src;
const out = Buffer.from(src.px);
const hue = (r, g, b) => {
  const mx = Math.max(r, g, b),
    mn = Math.min(r, g, b),
    d = mx - mn;
  if (!d) return [-1, 0];
  const hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(hh * 60 + 360) % 360, d / mx];
};
const acc = new Uint8Array(w * h);
for (let y = r0; y <= r1; y++)
  for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    if (id.px[i + 3] < 128) continue;
    const [hu, s] = hue(id.px[i], id.px[i + 1], id.px[i + 2]);
    if (hu >= +hmin && hu <= +hmax && s > 0.35) acc[y * w + x] = 1;
  }
let n = 0;
for (let y = r0; y <= Math.min(h - 1, r1 + 1); y++)
  for (let x = 0; x < w; x++) {
    let near = false;
    for (let dy = -1; dy <= 1 && !near; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const yy = y + dy,
          xx = x + dx;
        if (yy >= 0 && yy < h && xx >= 0 && xx < w && acc[yy * w + xx]) {
          near = true;
          break;
        }
      }
    const i = (y * w + x) * 4;
    if (near && id.px[i + 3] >= 128) {
      id.px.copy(out, i, i, i + 4);
      n++;
    }
  }
save(outF, { w, h, px: out });
console.log(`${inF}: ${n} panel px restored from idle`);
