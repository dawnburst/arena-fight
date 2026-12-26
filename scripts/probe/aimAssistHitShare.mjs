// AF-0196: deterministic hit-share model for the touch aim assist.
// A thumb aims `err` degrees off a moving enemy; the shot goes out at
// assistAngle(raw) and either meets the enemy or not. No randomness: the sweep
// is a fixed grid. Run `node scripts/probe/aimAssistHitShare.mjs [outDir]` to
// print (and optionally write) the markdown tables.
import { mkdirSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { CFG } from '../../src/config.js';
import { assistAngle } from '../../src/input/aimAssist.js';

export const BEFORE = { enabled: true, coneDeg: 12, range: 420, strength: 0.6 };
export const ERRORS = [10, 15, 20];
export const DISTANCES = [150, 250, 350, 400];
const ENEMY_SPEED = CFG.enemy.speed; // px/s
const BULLET_SPEED = CFG.bullet.speed;
const LIFETIME = CFG.bullet.lifetimeMs / 1000;
// Enemy body radius (about) + bullet radius: a shot hits if it passes this close.
export const HIT_RADIUS = 16 + CFG.bullet.radius;
const rad = (d) => (d * Math.PI) / 180;
const P = { x: 0, y: 0 };

// Does a bullet fired at `angle` from the origin touch an enemy that starts at
// `e` and moves with velocity (vx, vy)? Fine time grid, deterministic.
function hits(angle, e, vx, vy) {
  const ca = Math.cos(angle);
  const sa = Math.sin(angle);
  for (let t = 0; t <= LIFETIME; t += 0.005) {
    const bx = ca * BULLET_SPEED * t;
    const by = sa * BULLET_SPEED * t;
    const dx = e.x + vx * t - bx;
    const dy = e.y + vy * t - by;
    if (dx * dx + dy * dy <= HIT_RADIUS * HIT_RADIUS) return true;
  }
  return false;
}

// Enemy at bearing 0 and `dist`; thumb error +-err; four motions: sideways
// both ways, toward and away from the player. Share of the 8 shots that hit.
export function hitShare(cfg, err, dist) {
  const e = { x: dist, y: 0, active: true };
  const motions = [
    [0, ENEMY_SPEED],
    [0, -ENEMY_SPEED],
    [-ENEMY_SPEED, 0],
    [ENEMY_SPEED, 0],
  ];
  let hit = 0;
  let total = 0;
  for (const sign of [1, -1]) {
    for (const [vx, vy] of motions) {
      const raw = rad(err * sign);
      const out = assistAngle(raw, P, [e], cfg);
      if (hits(out, e, vx, vy)) hit++;
      total++;
    }
  }
  return hit / total;
}

export function hitShareTable(cfgBefore, cfgAfter) {
  const lines = [
    '| thumb off by | distance | hit share before | hit share after |',
    '|---|---|---|---|',
  ];
  const avg = (x) => ((x.reduce((p, c) => p + c, 0) / x.length) * 100).toFixed(0);
  for (const err of ERRORS) {
    for (const d of DISTANCES) {
      const b = hitShare(cfgBefore, err, d);
      const a = hitShare(cfgAfter, err, d);
      lines.push(`| ${err} deg | ${d} px | ${(b * 100).toFixed(0)}% | ${(a * 100).toFixed(0)}% |`);
    }
    const bs = DISTANCES.map((d) => hitShare(cfgBefore, err, d));
    const as = DISTANCES.map((d) => hitShare(cfgAfter, err, d));
    lines.push(`| **${err} deg, all distances** | | **${avg(bs)}%** | **${avg(as)}%** |`);
  }
  return lines.join('\n');
}

export function angleTable(cfg, gaps = [0, 5, 10, 15, 20, 25, 30]) {
  const lines = [
    '| thumb off the enemy by | final aim off the enemy by | pulled by |',
    '|---|---|---|',
  ];
  const e = { x: 300, y: 0, active: true };
  for (const g of gaps) {
    const out = assistAngle(-rad(g), P, [e], cfg);
    const left = (Math.abs(out) * 180) / Math.PI;
    lines.push(`| ${g} deg | ${left.toFixed(1)} deg | ${(g - left).toFixed(1)} deg |`);
  }
  return lines.join('\n');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const after = { ...CFG.touch.aimAssist };
  const hs = hitShareTable(BEFORE, after);
  const an = `Before (cone 12, strength 0.6):\n\n${angleTable(BEFORE)}\n\nAfter (cone ${after.coneDeg}, strength ${after.strength}):\n\n${angleTable(after)}`;
  console.log(hs);
  console.log(`\n${an}`);
  const out = process.argv[2];
  if (out) {
    mkdirSync(out, { recursive: true });
    writeFileSync(`${out}/hit-share.md`, `${hs}\n`);
    writeFileSync(`${out}/angles.md`, `${an}\n`);
  }
}
