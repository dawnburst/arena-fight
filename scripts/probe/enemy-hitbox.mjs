// Enemy hitbox vs art probe (AF-0102). Offline: decodes each enemy walk sheet,
// maps the opaque pixels (alpha > 32) to world space and compares them with the
// physics body that GameScene.createEnemySprite builds.
//
//   node scripts/probe/enemy-hitbox.mjs            # before/after table
//   node scripts/probe/enemy-hitbox.mjs --json     # machine-readable
//   node scripts/probe/enemy-hitbox.mjs --centres  # print ENEMY_BODY_CENTER values
//
// Run from the repo root. Bullets are assumed to register at their drawn
// centre (radius BULLET_R). Every number is the mean over the 4 walk frames.
import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { CFG } from '../../src/config.js';
import { ENEMY_BODY_CENTER } from '../../src/enemyBodyCenter.js';

const FRAME = 64;
const BULLET_R = 4;
const ALPHA = 32;
const OLD_CENTER = { x: 32, y: 38 };
const HITBOX_MULT = Number(
  /const ENEMY_HITBOX_MULT = ([\d.]+);/.exec(readFileSync('src/scenes/GameScene.js', 'utf8'))[1],
);

// [label, sprite id, cfg radius, scale] mirroring the create* calls in GameScene.
const TYPES = [
  ['swarmer', 'monster', CFG.enemy.radius, 0.58],
  ['dasher', 'monster', CFG.dasher.radius, 0.64],
  ['firecaster', 'firecaster', CFG.firecaster.radius, 0.58],
  ['tank', 'tank', CFG.tank.radius, 0.82],
  ['splitter', 'splitter', CFG.splitter.radius, 0.62],
  ['splitter-child', 'splitter', CFG.splitter.childRadius, 0.38],
  ['bomber', 'bomber', CFG.bomber.radius, 0.62],
  ['healer', 'healer', CFG.healer.radius, 0.58],
  ['summoner', 'summoner', CFG.summoner.radius, 0.6],
  ['shielded', 'shielded', CFG.shielded.radius, 0.68],
  ['teleporter', 'teleporter', CFG.teleporter.radius, 0.58],
  ['sniper', 'sniper', CFG.sniper.radius, 0.6],
  ['egg', 'egg', CFG.egg.radius, 0.7],
  ['slime', 'slime', CFG.slime.radius, 0.62],
];

function decodePng(buf) {
  let p = 8;
  let w = 0;
  let h = 0;
  const idat = [];
  while (p < buf.length) {
    const len = buf.readUInt32BE(p);
    const type = buf.toString('ascii', p + 4, p + 8);
    const data = buf.subarray(p + 8, p + 8 + len);
    if (type === 'IHDR') {
      w = data.readUInt32BE(0);
      h = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6) throw new Error('expected 8-bit RGBA PNG');
    } else if (type === 'IDAT') idat.push(data);
    p += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(idat));
  const stride = w * 4;
  const out = Buffer.alloc(h * stride);
  for (let y = 0; y < h; y++) {
    const f = raw[y * (stride + 1)];
    for (let i = 0; i < stride; i++) {
      const x = raw[y * (stride + 1) + 1 + i];
      const a = i >= 4 ? out[y * stride + i - 4] : 0;
      const b = y > 0 ? out[(y - 1) * stride + i] : 0;
      const c = i >= 4 && y > 0 ? out[(y - 1) * stride + i - 4] : 0;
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
  return { w, data: out };
}

const sheets = {};
function opaquePixels(spriteId, frame) {
  sheets[spriteId] ??= decodePng(readFileSync(`public/assets/enemies/${spriteId}/walk.png`));
  const img = sheets[spriteId];
  const px = [];
  for (let y = 0; y < FRAME; y++) {
    for (let x = 0; x < FRAME; x++) {
      if (img.data[(y * img.w + frame * FRAME + x) * 4 + 3] > ALPHA) px.push([x + 0.5, y + 0.5]);
    }
  }
  return px;
}

const FRAMES = 4;
const QUADS = ['upRight', 'upLeft', 'lowRight', 'lowLeft'];
const pct = (v) => Math.round(v * 1000) / 10;
const r1 = (v) => Math.round(v * 100) / 100;

function artCentre(spriteId) {
  let x = 0;
  let y = 0;
  for (let f = 0; f < FRAMES; f++) {
    const px = opaquePixels(spriteId, f);
    x += px.reduce((s, q) => s + q[0], 0) / px.length;
    y += px.reduce((s, q) => s + q[1], 0) / px.length;
  }
  return { x: x / FRAMES, y: y / FRAMES };
}

function measure(spriteId, radius, scale, center) {
  const R = radius * HITBOX_MULT * scale; // body radius, world px
  const acc = { cx: 0, cy: 0, sil: 0, core: 0, outside: 0, quad: [0, 0, 0, 0] };
  for (let f = 0; f < FRAMES; f++) {
    const px = opaquePixels(spriteId, f);
    const n = px.length;
    const ox = px.reduce((s, q) => s + q[0], 0) / n;
    const oy = px.reduce((s, q) => s + q[1], 0) / n;
    acc.cx += (center.x - ox) * scale;
    acc.cy += (center.y - oy) * scale;
    const maxD = Math.max(...px.map((q) => Math.hypot(q[0] - ox, q[1] - oy)));
    let sil = 0;
    let core = 0;
    let coreN = 0;
    const un = [0, 0, 0, 0];
    const qn = [0, 0, 0, 0];
    for (const [x, y] of px) {
      const hit = Math.hypot(x - center.x, y - center.y) * scale <= R + BULLET_R;
      const q = (y < oy ? 0 : 2) + (x < ox ? 1 : 0);
      qn[q]++;
      if (hit) sil++;
      else un[q]++;
      // Core = opaque pixels within 60% of the silhouette's reach from its centroid.
      if (Math.hypot(x - ox, y - oy) <= 0.6 * maxD) {
        coreN++;
        if (hit) core++;
      }
    }
    acc.sil += sil / n;
    acc.core += core / coreN;
    for (let q = 0; q < 4; q++) acc.quad[q] += qn[q] ? un[q] / qn[q] : 0;
    // Body disc area (world px^2) lying on transparent pixels.
    const set = new Set(px.map(([x, y]) => `${Math.floor(x)},${Math.floor(y)}`));
    let out = 0;
    const rf = R / scale;
    for (let y = 0; y < FRAME; y++) {
      for (let x = 0; x < FRAME; x++) {
        if (Math.hypot(x + 0.5 - center.x, y + 0.5 - center.y) <= rf && !set.has(`${x},${y}`))
          out++;
      }
    }
    acc.outside += out * scale * scale;
  }
  const quad = Object.fromEntries(QUADS.map((name, i) => [name, pct(acc.quad[i] / FRAMES)]));
  const q = Object.values(quad);
  return {
    dx: r1(acc.cx / FRAMES),
    dy: r1(acc.cy / FRAMES),
    silhouette: pct(acc.sil / FRAMES),
    core: pct(acc.core / FRAMES),
    quadrants: quad,
    quadSpread: r1(Math.max(...q) - Math.min(...q)),
    outsideArea: Math.round(acc.outside / FRAMES),
  };
}

if (process.argv.includes('--centres')) {
  for (const id of new Set(TYPES.map((t) => t[1]))) {
    const c = artCentre(id);
    console.log(`${id}: { x: ${r1(c.x)}, y: ${r1(c.y)} }`);
  }
  process.exit(0);
}

const rows = TYPES.map(([label, id, radius, scale]) => ({
  label,
  before: measure(id, radius, scale, OLD_CENTER),
  after: measure(id, radius, scale, ENEMY_BODY_CENTER[id]),
}));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify(rows, null, 2));
} else {
  const q = (m) => QUADS.map((n) => Math.round(m.quadrants[n])).join('/');
  console.log(
    '| type | centre delta (x,y) px | silhouette % | core % | unhittable UR/UL/LR/LL % | spread pp | body on empty px2 |',
  );
  console.log('|---|---|---|---|---|---|---|');
  for (const { label, before: b, after: a } of rows) {
    console.log(
      `| ${label} | (${b.dx},${b.dy}) -> (${a.dx},${a.dy}) | ${b.silhouette} -> ${a.silhouette} | ${b.core} -> ${a.core} | ${q(b)} -> ${q(a)} | ${b.quadSpread} -> ${a.quadSpread} | ${b.outsideArea} -> ${a.outsideArea} |`,
    );
  }
}

// Flipped (facing left): the art centroid mirrors to 64 - x. Arcade bodies do
// not follow flipX, so GameScene.faceEnemy mirrors the offset. Centre delta in
// world px (body - art, x only) for the unmirrored body vs the mirrored one.
if (!process.argv.includes('--json')) {
  console.log('\nflipX=true centre delta x (body - art), world px');
  console.log('| type | unmirrored body | mirrored body (shipped) |');
  console.log('|---|---|---|');
  for (const [label, id, , scale] of TYPES) {
    const art = artCentre(id);
    const c = ENEMY_BODY_CENTER[id];
    const artX = FRAME - art.x;
    console.log(`| ${label} | ${r1((c.x - artX) * scale)} | ${r1((FRAME - c.x - artX) * scale)} |`);
  }
}
