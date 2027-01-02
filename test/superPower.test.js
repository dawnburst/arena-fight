import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import { colorDistance } from '../src/splat.js';
import {
  addKill,
  boltAlpha,
  boltCap,
  boltDamage,
  boltDelay,
  bossCap,
  fillFraction,
  isFull,
  pickTargets,
  planBolt,
} from '../src/superPower.js';

// AF-0370: the kill-charged lightning storm. Planning is pure; the scene wiring (bar,
// release, pause and hit-stop freezing, no save) is covered by e2e/superPower.spec.js.

const P = CFG.superPower;
const scene = readFileSync('src/scenes/GameScene.js', 'utf8');
const enemy = (x, y, extra = {}) => ({ active: true, type: 'swarmer', hp: 1, x, y, ...extra });
const player = { x: 400, y: 300 };

afterEach(() => vi.restoreAllMocks());

describe('the bar', () => {
  it('fills by one per kill and stops at full', () => {
    let kills = 0;
    for (let i = 0; i < P.killsToFill - 1; i++) kills = addKill(kills);
    expect(isFull(kills)).toBe(false);
    kills = addKill(kills);
    expect(isFull(kills)).toBe(true);
    expect(addKill(kills)).toBe(P.killsToFill);
    expect(fillFraction(kills)).toBe(1);
    expect(fillFraction(0)).toBe(0);
  });

  it('takes about 25 kills by default (OQ-015, unconfirmed)', () => {
    expect(P.killsToFill).toBe(25);
  });
});

describe('targets', () => {
  it('are the nearest live enemies in range, nearest first, up to the cap', () => {
    const list = [];
    for (let i = 0; i < 12; i++) list.push(enemy(400 + 20 * (i + 1), 300));
    list.push(enemy(400 + P.radius + 50, 300)); // out of range
    list.push(enemy(410, 300, { active: false }));
    list.push(enemy(405, 300, { type: 'decoy' }));
    list.push(enemy(404, 300, { type: 'missile' }));
    const picked = pickTargets(player, list);
    expect(picked).toHaveLength(P.maxTargets);
    expect(picked).toEqual(list.slice(0, P.maxTargets));
  });

  it('is the same every time for the same input, and breaks ties by list order', () => {
    const a = enemy(500, 300);
    const b = enemy(300, 300);
    const list = [a, b, enemy(400, 450)];
    expect(pickTargets(player, list)).toEqual(pickTargets(player, list));
    expect(pickTargets(player, list).slice(0, 2)).toEqual([a, b]);
  });

  it('always includes a boss in range, even behind a crowd', () => {
    const list = [];
    for (let i = 0; i < 12; i++) list.push(enemy(400 + 10 * (i + 1), 300));
    const boss = enemy(400 + P.radius + CFG.boss.radius - 5, 300, { type: 'boss' });
    list.push(boss);
    const picked = pickTargets(player, list);
    expect(picked).toHaveLength(P.maxTargets);
    expect(picked).toContain(boss);
  });

  it('is empty with nothing in range', () => {
    expect(pickTargets(player, [enemy(400 + P.radius + 10, 300)])).toEqual([]);
  });

  it('staggers bolts by negative start ages, in game time', () => {
    expect(boltDelay(0)).toBe(-0);
    expect(boltDelay(3)).toBe(-3 * P.staggerMs);
  });
});

describe('damage', () => {
  it('is a set amount on normal enemies', () => {
    expect(boltDamage('swarmer', 0)).toBe(P.damage);
    expect(boltDamage('tank', 5)).toBe(P.damage);
  });

  it('is flat and capped on a boss, with no weak-point multiplier', () => {
    let total = 0;
    for (let n = 0; n < 10; n++) total += boltDamage('boss', n);
    expect(total).toBe(bossCap());
    expect(total).toBe(P.boss.damage * P.boss.maxBolts);
    expect(P.boss.damage).toBeLessThan(CFG.boss.baseHp);
    expect(scene).toMatch(/damageBoss\(enemy, x, y, amount, false\)/);
  });
});

describe('the bolt', () => {
  const plan = (over = {}) => planBolt({ x: 300, y: 260, serial: 0, ...over });

  it('is the same for the same input and differs by counter', () => {
    expect(plan()).toEqual(plan());
    expect(plan({ serial: 1 }).core).not.toEqual(plan({ serial: 0 }).core);
  });

  it('ends at the struck enemy and starts above it', () => {
    const p = plan();
    expect(p.points.at(-1)).toEqual({ x: 300, y: 260 });
    expect(p.points[0].y).toBeLessThan(260);
  });

  it('is flat squares with no tint; Low drops the edge, reduce effects the impact', () => {
    const high = plan();
    expect(high.edge.length).toBeGreaterThan(0);
    expect(high.impact.length).toBeGreaterThan(0);
    expect(plan({ low: true }).edge).toHaveLength(0);
    expect(plan({ low: true }).core).toEqual(high.core);
    expect(plan({ reduced: true }).impact).toHaveLength(0);
    expect(plan({ reduced: true }).alpha).toBeLessThan(1);
    expect(boltCap({ low: true })).toBeLessThan(boltCap({ low: false }));
  });

  it('holds, fades and ends; an unstruck bolt is invisible', () => {
    const p = plan();
    expect(boltAlpha(p, -10)).toBe(0);
    expect(boltAlpha(p, 0)).toBe(1);
    expect(boltAlpha(p, p.lifeMs - p.fadeMs / 2)).toBeCloseTo(0.5, 5);
    expect(boltAlpha(p, p.lifeMs)).toBeNull();
    expect(plan({ reduced: true }).lifeMs).toBeLessThan(p.lifeMs);
  });

  it('stays inside the screen', () => {
    for (let i = 0; i < 20; i++) {
      const p = planBolt({ x: 30 + i * 35, y: 40 + i * 25, serial: i });
      for (const r of [...p.edge, ...p.core]) {
        expect(r.y).toBeGreaterThanOrEqual(-4);
        expect(r.x).toBeGreaterThanOrEqual(-60);
        expect(r.x).toBeLessThanOrEqual(900);
      }
    }
  });
});

describe('looks like neither a hazard nor a pickup', () => {
  it('both colours are clear of the splat hazard colours and the pickup colours', () => {
    const others = { ...CFG.splat.hazardColors, ...CFG.shell.pickupColors };
    for (const [name, c] of Object.entries(others)) {
      expect(colorDistance(P.edgeColor, c), `edge vs ${name}`).toBeGreaterThanOrEqual(
        P.minHazardDistance,
      );
    }
    // The pale core is a highlight on the edge colour; it must not be a shot or pickup colour.
    for (const name of ['coin', 'gift', 'shield', 'enemyShot', 'bossFireball', 'weakPoint']) {
      expect(
        colorDistance(P.color, CFG.shell.pickupColors[name]),
        `core vs ${name}`,
      ).toBeGreaterThanOrEqual(P.minHazardDistance);
    }
  });

  it('is drawn above enemies and shots and below the HUD', () => {
    expect(P.depth).toBeGreaterThan(5);
    expect(P.depth).toBeLessThan(CFG.hud.depth);
  });
});

describe('no random stream, no clock, no save', () => {
  it('never calls Math.random, and the source does not mention it or Phaser RND', () => {
    const rnd = vi.spyOn(Math, 'random');
    for (let i = 0; i < 20; i++) planBolt({ x: 100 + i, y: 200, serial: i });
    expect(rnd).not.toHaveBeenCalled();
    const src = readFileSync('src/superPower.js', 'utf8');
    expect(src.replace(/\/\/.*$/gm, '')).not.toMatch(/Math\.random|Phaser|RND/);
  });

  it('adds no scene-clock deadline, tween or tint in the scene code', () => {
    const block = scene.slice(
      scene.indexOf('  superPowerOn()'),
      scene.indexOf('  destroySuperPower()'),
    );
    expect(block).toMatch(/updateSuperPower/);
    expect(block).not.toMatch(/time\.now|delayedCall|time\.addEvent|tweens\.add/);
    expect(block).not.toMatch(/setTint|Math\.random|Save\./);
  });

  it('keeps the bar out of the save', () => {
    const save = readFileSync('src/save.js', 'utf8');
    expect(save).not.toMatch(/superPower|power/i);
    expect(`${block()}`).not.toMatch(/localStorage/);
  });

  it('is gated off in the demo and the tutorial, and bots never release it', () => {
    expect(scene).toMatch(
      /superPowerOn\(\) \{\s*return CFG\.superPower\.enabled && !this\.demo && !this\.tutorial;/,
    );
    const runtime = readFileSync('scripts/play/lib/runtime.js', 'utf8');
    expect(runtime).not.toMatch(/power/i);
  });
});

function block() {
  return scene.slice(scene.indexOf('  superPowerOn()'), scene.indexOf('  destroySuperPower()'));
}
