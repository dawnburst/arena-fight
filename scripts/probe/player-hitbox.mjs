// Player hitbox vs art probe (AF-0112). Offline: decodes every player frame
// (default body + each skin; 8 directions x 6 poses), takes the centroid of the
// opaque pixels (alpha > 32) and compares it with the centre of the Arcade body
// that GameScene.spawnPlayer builds from PLAYER_HITBOX.
//
//   node scripts/probe/player-hitbox.mjs           # per-skin table
//   node scripts/probe/player-hitbox.mjs --json    # machine-readable
//   node scripts/probe/player-hitbox.mjs --assert  # exit 1 if default skin gap > 1 px
//   node scripts/probe/player-hitbox.mjs --centre  # print the suggested offset
//
// Run from the repo root. Gaps are world px (frame px x PLAYER_BODY_SCALE),
// body centre minus art centroid. The sprite is not flipped (per-direction frames).
import { readdirSync, readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';

const ALPHA = 32;
const src = readFileSync('src/scenes/GameScene.js', 'utf8');
const SCALE = Number(/const PLAYER_BODY_SCALE = ([\d.]+);/.exec(src)[1]);
const hb = /const PLAYER_HITBOX = \{([^}]*)\}/.exec(src)[1];
const HB = Object.fromEntries(
  [...hb.matchAll(/(\w+):\s*(-?[\d.]+)/g)].map((m) => [m[1], Number(m[2])]),
);
const BODY = { x: HB.offsetX + HB.width / 2, y: HB.offsetY + HB.height / 2 };

function decodePng(buf) {
  let p = 8;
  let w = 0;
  let h = 0;
  let ct = 6;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('ascii', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      ct = data[9];
      if (data[8] !== 8 || (ct !== 6 && ct !== 4)) throw new Error('expected 8-bit RGBA/GA PNG');
    } else if (type === 'IDAT') idat.push(data);
    p += 12 + len;
  }
  const bpp = ct === 6 ? 4 : 2;
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * bpp;
  const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= bpp ? out[y * stride + i - bpp] : 0;
      const b = y > 0 ? out[(y - 1) * stride + i] : 0;
      const c = i >= bpp && y > 0 ? out[(y - 1) * stride + i - bpp] : 0;
      let v = x;
      if (f === 1) v += a;
      else if (f === 2) v += b;
      else if (f === 3) v += (a + b) >> 1;
      else if (f === 4) {
        const pp = a + b - c;
        const pa = Math.abs(pp - a);
        const pb = Math.abs(pp - b);
        const pc = Math.abs(pp - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[y * stride + i] = v & 255;
    }
  }
  return { w, h, bpp, data: out };
}

function centroid(file) {
  const img = decodePng(readFileSync(file));
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (img.data[(y * img.w + x) * img.bpp + img.bpp - 1] > ALPHA) {
        sx += x + 0.5;
        sy += y + 0.5;
        n++;
      }
    }
  }
  return n ? { x: sx / n, y: sy / n } : null;
}

const root = 'public/assets/player';
const sets = [['default', `${root}/body`]];
for (const id of readdirSync(`${root}/skins`).sort()) sets.push([id, `${root}/skins/${id}`]);

const r2 = (v) => Math.round(v * 100) / 100;
const farthest = (gaps) =>
  gaps.reduce((w, g) => (Math.hypot(g.dx, g.dy) > Math.hypot(w.dx, w.dy) ? g : w));
const results = sets.map(([id, dir]) => {
  const frames = readdirSync(dir)
    .filter((f) => f.endsWith('.png'))
    .map((f) => ({ name: f.replace('.png', ''), c: centroid(`${dir}/${f}`) }))
    // The death pose is a lying-down frame shown at game over, not gameplay.
    .filter((f) => f.c && !f.name.endsWith('-death'));
  const mean = (k) => frames.reduce((s, f) => s + f.c[k], 0) / frames.length;
  // World px; positive x = body right of art, positive y = body below art.
  const gaps = frames.map((f) => ({
    name: f.name,
    dx: (BODY.x - f.c.x) * SCALE,
    dy: (BODY.y - f.c.y) * SCALE,
  }));
  const worst = farthest(gaps);
  return {
    skin: id,
    frames: frames.length,
    meanCentroid: { x: r2(mean('x')), y: r2(mean('y')) },
    meanGap: { dx: r2((BODY.x - mean('x')) * SCALE), dy: r2((BODY.y - mean('y')) * SCALE) },
    worst: {
      frame: worst.name,
      dx: r2(worst.dx),
      dy: r2(worst.dy),
      dist: r2(Math.hypot(worst.dx, worst.dy)),
    },
    // Mean gap per pose (8 directions each), world px.
    poses: Object.fromEntries(
      [...new Set(frames.map((f) => f.name.split('-')[1]))].map((pose) => {
        const g = gaps.filter((q) => q.name.endsWith(`-${pose}`));
        const m = (k) => r2(g.reduce((t, q) => t + q[k], 0) / g.length);
        return [pose, { dx: m('dx'), dy: m('dy') }];
      }),
    ),
    worstAbsDx: r2(Math.max(...gaps.map((g) => Math.abs(g.dx)))),
    worstAbsDy: r2(Math.max(...gaps.map((g) => Math.abs(g.dy)))),
  };
});

if (process.argv.includes('--json')) {
  console.log(
    JSON.stringify({ hitbox: HB, bodyCentreFrame: BODY, scale: SCALE, results }, null, 2),
  );
} else if (process.argv.includes('--poses')) {
  for (const r of results)
    console.log(
      `${r.skin}: ${Object.entries(r.poses)
        .map(([k, v]) => `${k} ${v.dx},${v.dy}`)
        .join(' | ')}`,
    );
} else if (process.argv.includes('--centre')) {
  const c = results[0].meanCentroid;
  console.log(`default mean centroid (frame px): ${c.x}, ${c.y}`);
  console.log(
    `offset for ${HB.width}x${HB.height}: offsetX=${r2(c.x - HB.width / 2)} offsetY=${r2(c.y - HB.height / 2)}`,
  );
} else {
  console.log(`PLAYER_HITBOX ${JSON.stringify(HB)}, body centre (frame px) ${BODY.x},${BODY.y}`);
  console.log(`scale ${SCALE}; gap = body centre - art centroid, world px (+y = body lower)\n`);
  console.log(
    '| skin | mean centroid | mean gap (dx,dy) | worst frame | worst gap (dx,dy) dist | max abs dx / dy |',
  );
  console.log('|---|---|---|---|---|---|');
  for (const r of results) {
    console.log(
      `| ${r.skin} | ${r.meanCentroid.x},${r.meanCentroid.y} | ${r.meanGap.dx},${r.meanGap.dy} | ${r.worst.frame} | ${r.worst.dx},${r.worst.dy} ${r.worst.dist} | ${r.worstAbsDx} / ${r.worstAbsDy} |`,
    );
  }
}

if (process.argv.includes('--assert')) {
  const d = results[0];
  const ok = Math.abs(d.meanGap.dx) <= 1 && Math.abs(d.meanGap.dy) <= 1;
  console.error(
    ok
      ? 'PASS: default skin mean gap within 1 px'
      : `FAIL: default skin mean gap ${d.meanGap.dx},${d.meanGap.dy} exceeds 1 px`,
  );
  process.exit(ok ? 0 : 1);
}
