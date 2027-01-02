// Build a walk frame from the idle frame: idle's leg on one side (rows >= legTop, split at splitX) is lifted by
// `lift` px, shifted by dx, and drawn OVER the hips (a leg swinging back toward the camera covers them), the
// other leg stays planted (optionally shifted by plantDx). Rows < legTop - lift are never touched, so with
// legTop - lift >= 46 the upper body stays identical to idle. No pixel becomes see-through inside the body.
// usage: node scripts/art/build-walk.mjs <idle.png> <out.png> <left|right lifted> <splitX> <lift> <dx> [plantDx=0] [legTop=52]
import { load, save } from './frameIo.mjs';

const [idleF, outF, side, sxs, ls, dxs, pds, lts] = process.argv.slice(2);
const sx = +sxs,
  lift = +ls,
  dx = +dxs,
  pdx = +(pds || 0),
  legTop = +(lts || 52);
const { w, h, px } = load(idleF);
const out = Buffer.from(px);
const lifted = (x) => (side === 'left' ? x < sx : x >= sx);
for (let y = legTop; y < h; y++)
  for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4;
    out.fill(0, i, i + 4);
  } // clear both legs
const paste = (sel, oy, ox) => {
  for (let y = legTop; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!sel(x)) continue;
      const j = (y * w + x) * 4;
      if (px[j + 3] === 0) continue;
      const ny = y - oy,
        nx = x + ox;
      if (nx < 0 || nx >= w || ny < 0) continue;
      px.copy(out, (ny * w + nx) * 4, j, j + 4);
    }
};
paste((x) => !lifted(x), 0, pdx); // planted leg first
paste(lifted, lift, dx); // lifted leg on top, over the hips
save(outF, { w, h, px: out });
