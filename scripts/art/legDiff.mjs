// Leg difference and foot lift for the walk check (AF-0352 metric). One shared legDiff: test/walkLegs.test.js
// (#705) can import it. Frames are { w, h, px } with px = RGBA bytes.

const opaque = (im, x, y) => im.px[(y * im.w + x) * 4 + 3] > 32;

/** Mirror a frame left to right. */
export function flip(im) {
  const px = Buffer.alloc(im.px.length);
  for (let y = 0; y < im.h; y++) {
    for (let x = 0; x < im.w; x++) {
      const i = (y * im.w + x) * 4;
      const j = (y * im.w + (im.w - 1 - x)) * 4;
      for (let c = 0; c < 4; c++) px[j + c] = im.px[i + c];
    }
  }
  return { ...im, px };
}

/** Union of opaque (alpha > 32) pixels of both frames, lowest 40 % of rows of the union box, |A xor B| / |A or B|. */
export function legDiff(a, b) {
  let top = a.h;
  let bottom = -1;
  for (const im of [a, b]) {
    for (let y = 0; y < im.h; y++) {
      for (let x = 0; x < im.w; x++) {
        if (opaque(im, x, y)) {
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    }
  }
  const first = Math.floor(bottom + 1 - (bottom + 1 - top) * 0.4);
  let union = 0;
  let xor = 0;
  for (let y = first; y <= bottom; y++) {
    for (let x = 0; x < a.w; x++) {
      const p = opaque(a, x, y);
      const q = opaque(b, x, y);
      if (p || q) union++;
      if (p !== q) xor++;
    }
  }
  return union ? xor / union : 0;
}

/** Horizontal centre of the opaque (alpha > 32) pixels, rounded. */
export function centreX(im) {
  let sum = 0;
  let n = 0;
  for (let y = 0; y < im.h; y++) {
    for (let x = 0; x < im.w; x++) {
      if (opaque(im, x, y)) {
        sum += x;
        n++;
      }
    }
  }
  return n ? Math.round(sum / n) : 0;
}

/** Lowest opaque (alpha >= 128) row of the left half (x < cx) and the right half; -1 when a half is empty. */
export function footRows(im, cx) {
  const low = [-1, -1];
  for (let y = 0; y < im.h; y++) {
    for (let x = 0; x < im.w; x++) {
      if (im.px[(y * im.w + x) * 4 + 3] >= 128) {
        const s = x < cx ? 0 : 1;
        low[s] = Math.max(low[s], y);
      }
    }
  }
  return low;
}

/** Foot lift in px: how much higher one foot is than the other. */
export function footLift(im, cx) {
  const [l, r] = footRows(im, cx);
  return Math.abs(l - r);
}

export const WALK_LIMITS = { legDiffMin: 0.2, liftMin: 6, walkIdleMin: 0.1 };

/** Walk flags for one direction's numbers; a flag means "look at it at game scale", not a failure. */
export function walkFlags({ walk1Walk2, walk1Idle, idleWalk2, lift1, lift2 }, lim = WALK_LIMITS) {
  const flags = [];
  if (walk1Walk2 < lim.legDiffMin && !(lift1 >= lim.liftMin && lift2 >= lim.liftMin)) {
    flags.push(
      `walk1/walk2 ${walk1Walk2.toFixed(3)} < ${lim.legDiffMin} without a foot lift >= ${lim.liftMin} px on both steps`,
    );
  }
  const wi = Math.min(walk1Idle, idleWalk2);
  if (wi < lim.walkIdleMin) flags.push(`walk/idle ${wi.toFixed(3)} < ${lim.walkIdleMin}`);
  return flags;
}
