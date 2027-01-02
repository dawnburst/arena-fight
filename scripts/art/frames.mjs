// Per-frame consistency metrics against the idle frame (AF-0262 / AF-0260). Frames are { w, h, px } (RGBA).
export const POSES = ['idle', 'walk1', 'walk2', 'dash', 'hit', 'death'];

export const hsv = (r, g, b) => {
  const mx = Math.max(r, g, b);
  const mn = Math.min(r, g, b);
  const d = mx - mn;
  let hh = 0;
  if (d) hh = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(hh * 60 + 360) % 360, mx ? d / mx : 0, mx / 255];
};

export const median = (a) => {
  const s = [...a].sort((x, y) => x - y);
  return s.length ? s[Math.floor(s.length / 2)] : 0;
};

/** Euclidean RGB distance between two accent colours. */
export const accentDistance = (a, b) => Math.round(Math.hypot(...a.map((v, i) => v - b[i])));

/**
 * opaque = pixels with alpha >= 128; accent = opaque pixels in hue [hueMin, hueMax], sat > 0.35, value > 0.15;
 * head = widest opaque row in the top 25 % of the box; torso = median run (35-60 %, runs > 6);
 * leg = median run (70-100 %); edge = mean luminance jump between neighbouring opaque pixels.
 */
export function metrics({ w, h, px }, hueMin, hueMax) {
  const op = (x, y) => px[(y * w + x) * 4 + 3] >= 128;
  let y0 = h;
  let y1 = -1;
  let opaque = 0;
  const acc = [0, 0, 0, 0, 0];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!op(x, y)) continue;
      opaque++;
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      const i = (y * w + x) * 4;
      const [hu, s, v] = hsv(px[i], px[i + 1], px[i + 2]);
      if (hu >= +hueMin && hu <= +hueMax && s > 0.35 && v > 0.15) {
        acc[0] += px[i];
        acc[1] += px[i + 1];
        acc[2] += px[i + 2];
        acc[3]++;
        acc[4] += s;
      }
    }
  }
  const bh = y1 - y0 + 1;
  const runs = (a, b) => {
    const out = [];
    for (let y = y0 + Math.round(bh * a); y < y0 + Math.round(bh * b); y++) {
      let r = 0;
      for (let x = 0; x <= w; x++) {
        if (x < w && op(x, y)) r++;
        else if (r) {
          out.push(r);
          r = 0;
        }
      }
    }
    return out;
  };
  let head = 0;
  for (let y = y0; y < y0 + Math.round(bh * 0.25); y++) {
    let l = -1;
    let r = -1;
    for (let x = 0; x < w; x++) {
      if (op(x, y)) {
        if (l < 0) l = x;
        r = x;
      }
    }
    if (l >= 0) head = Math.max(head, r - l + 1);
  }
  let jump = 0;
  let nj = 0;
  const lum = (i) => 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x + 1 < w; x++) {
      if (!op(x, y) || !op(x + 1, y)) continue;
      const i = (y * w + x) * 4;
      jump += Math.abs(lum(i) - lum(i + 4));
      nj++;
    }
  }
  const n = acc[3] || 1;
  return {
    opaque,
    accent: [acc[0] / n, acc[1] / n, acc[2] / n].map(Math.round),
    sat: +(acc[4] / n).toFixed(2),
    head,
    torso: median(runs(0.35, 0.6).filter((r) => r > 6)),
    leg: median(runs(0.7, 1)),
    edge: +(jump / (nj || 1)).toFixed(1),
  };
}

/** Markdown table rows for one direction; `loadPose(pose)` returns the frame. */
export function tableRows(d, loadPose, hueMin, hueMax) {
  const ref = metrics(loadPose('idle'), hueMin, hueMax);
  const sg = (v) => (v > 0 ? `+${v}` : `${v}`);
  return POSES.map((p) => {
    const m = metrics(loadPose(p), hueMin, hueMax);
    const dc = accentDistance(m.accent, ref.accent);
    const walk = p.startsWith('walk') || p === 'idle';
    const cell = (k) => (walk ? `${m[k]} (${sg(m[k] - ref[k])})` : `${m[k]} (pose)`);
    return `| ${d}-${p} | rgb(${m.accent}) | ${m.sat} | ${dc} | ${m.head} (${sg(m.head - ref.head)}) | ${cell('torso')} | ${cell('leg')} | ${(m.opaque / ref.opaque).toFixed(2)} | ${m.edge} |`;
  });
}

export const TABLE_HEAD = [
  '| Frame | Accent mean | Sat | dColour | Head (dIdle) | Torso (dIdle) | Leg (dIdle) | Area vs idle | Edge |',
  '|---|---|---|---|---|---|---|---|---|',
];
