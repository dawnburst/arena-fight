import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import {
  colorDistance,
  hsv,
  isRedLike,
  planSplat,
  splatAlpha,
  splatCap,
  splatColor,
  splatColorIssues,
  splatExtent,
} from '../src/splat.js';

// AF-0366: colour splats. The plan is pure, so every rule is checked here.

const S = CFG.splat;
const TYPES = Object.keys(CFG.kill.shardColors); // every killable non-boss type
const HAZARDS = Object.entries(S.hazardColors);

afterEach(() => vi.restoreAllMocks());

describe('colour per enemy type', () => {
  it('every killable type has its own entry', () => {
    for (const type of TYPES) expect(S.colors[type], type).toBeTypeOf('number');
  });

  it('no splat colour is blood red or any red-like hue', () => {
    for (const [type, color] of Object.entries(S.colors)) {
      expect(isRedLike(color), `${type} ${color.toString(16)}`).toBe(false);
    }
    expect(isRedLike(0xe53935)).toBe(true); // the check does catch a red
    expect(isRedLike(0xff8a00)).toBe(true); // and an orange
  });

  it('every colour is far from every hazard and telegraph colour', () => {
    for (const [type, color] of Object.entries(S.colors)) {
      for (const [name, hazard] of HAZARDS) {
        const d = colorDistance(color, hazard);
        expect(d, `${type} vs ${name}`).toBeGreaterThanOrEqual(S.minHazardDistance);
      }
      expect(splatColorIssues(color), type).toEqual([]);
    }
  });

  it('the poison puddle, the lime it uses and the reds are out of reach', () => {
    const puddle = CFG.slime.puddleFillColor;
    const ring = CFG.slime.puddleStrokeColor;
    expect(puddle).toBe(S.hazardColors.poisonFill);
    expect(ring).toBe(S.hazardColors.poisonStroke);
    for (const color of Object.values(S.colors)) {
      expect(colorDistance(color, puddle)).toBeGreaterThanOrEqual(100);
      expect(colorDistance(color, ring)).toBeGreaterThanOrEqual(100);
      // no yellow-green hue band either (puddle hue is about 80 degrees)
      const { h } = hsv(color);
      expect(h > 55 && h < 110).toBe(false);
    }
  });

  it('the checker flags a colour that is too close to a hazard', () => {
    expect(splatColorIssues(0xb2ff2e)).toContain('near poisonFill');
    expect(splatColorIssues(0xff1744)).toContain('red-like');
    expect(splatColorIssues(0x69f0ae)).toContain('near healZone');
  });

  it('unknown types fall back to a safe default', () => {
    expect(splatColor('nope')).toBe(S.defaultColor);
    expect(splatColorIssues(S.defaultColor)).toEqual([]);
  });

  it('the hazard list covers the colours the game really draws', () => {
    expect(S.hazardColors.bossFireball).toBe(CFG.enemyFireball.color);
    expect(S.hazardColors.shieldRing).toBe(CFG.boss.shieldColor);
    expect(S.hazardColors.giftPickup).toBe(CFG.gift.color);
    expect(S.hazardColors.bossPlayerRim).toBe(CFG.boss.playerRim.color);
  });
});

describe('shape and alpha differ from the hazards', () => {
  it('alpha is well above the puddle fill and ring', () => {
    expect(S.alpha - CFG.slime.puddleFillAlpha).toBeGreaterThanOrEqual(0.2);
    // reduced splats stay clearly apart from the puddle fill
    expect(Math.abs(S.alpha * S.reduced.alphaScale - CFG.slime.puddleFillAlpha)).toBeGreaterThan(
      0.1,
    );
  });

  it('is a cluster of squares that stays smaller than the puddle disc', () => {
    for (const type of TYPES) {
      const plan = planSplat({ type, x: 300, y: 200, serial: 3 });
      expect(plan.rects.length).toBeGreaterThan(8);
      expect(splatExtent(plan, 300, 200)).toBeLessThan(CFG.slime.puddleRadius * 0.85);
      for (const r of plan.rects) {
        expect(Number.isInteger(r.x) || r.w % 2 === 1).toBe(true);
        expect(r.w).toBeGreaterThan(0);
        expect(r.h).toBeGreaterThan(0);
      }
    }
  });

  it('is not a disc: it fills much less than a round disc of the same reach', () => {
    const plan = planSplat({ type: 'tank', x: 0, y: 0, serial: 1 });
    const cells = new Set();
    for (const r of plan.rects) {
      for (let x = r.x; x < r.x + r.w; x++)
        for (let y = r.y; y < r.y + r.h; y++) cells.add(`${x},${y}`);
    }
    const area = cells.size;
    const reach = splatExtent(plan, 0, 0);
    expect(area).toBeLessThan(Math.PI * reach * reach);
  });

  it('draws below every hazard, telegraph, pickup, enemy and shot', () => {
    expect(S.depth).toBeLessThan(0); // coins have the default depth 0
    expect(S.depth).toBeLessThan(CFG.playerHitFx.tick.depth); // red edge strips (-10)
    expect(S.depth).toBeLessThan(2.5); // poison puddle
    expect(S.depth).toBeGreaterThan(-19); // boss hell background
  });
});

describe('fade and cap', () => {
  const plan = planSplat({ type: 'dasher', x: 10, y: 10 });

  it('lives about 7 s and is full until the last fadeMs', () => {
    expect(S.lifeMs).toBe(7000);
    expect(splatAlpha(plan, 0)).toBeCloseTo(S.alpha);
    expect(splatAlpha(plan, S.lifeMs - S.fadeMs)).toBeCloseTo(S.alpha);
    expect(splatAlpha(plan, S.lifeMs - S.fadeMs / 2)).toBeCloseTo(S.alpha / 2);
    expect(splatAlpha(plan, S.lifeMs - 1)).toBeLessThan(0.01);
    expect(splatAlpha(plan, S.lifeMs)).toBeNull();
    expect(splatAlpha(plan, 99999)).toBeNull();
  });

  it('the fade depends on age only (frame deltas sum to the same result)', () => {
    let age = 0;
    for (let i = 0; i < 100; i++) age += 16.6;
    let coarse = 0;
    for (let i = 0; i < 50; i++) coarse += 33.2;
    expect(splatAlpha(plan, age)).toBeCloseTo(splatAlpha(plan, coarse));
  });

  it('is capped, less on Low, and reduce keeps a smaller number', () => {
    expect(splatCap()).toBe(S.maxSplats);
    expect(splatCap({ reduced: true })).toBe(S.reduced.maxSplats);
    expect(splatCap({ low: true })).toBe(S.low.maxSplats);
    expect(splatCap({ low: true, reduced: true })).toBeLessThanOrEqual(S.low.maxSplats);
    expect(S.low.maxSplats).toBeLessThan(S.reduced.maxSplats);
    expect(S.reduced.maxSplats).toBeLessThan(S.maxSplats);
  });
});

describe('Low and reduce', () => {
  it('Low draws a smaller splat with no drops', () => {
    const high = planSplat({ type: 'tank', x: 50, y: 50, serial: 2 });
    const low = planSplat({ type: 'tank', x: 50, y: 50, serial: 2, low: true });
    expect(low.rects.length).toBeLessThan(high.rects.length);
    expect(low.rects.length).toBe(S.low.lumps * 2 + S.low.drops);
  });

  it('reduced effects keep the splat but paler', () => {
    const full = planSplat({ type: 'tank', x: 50, y: 50, serial: 2 });
    const pale = planSplat({ type: 'tank', x: 50, y: 50, serial: 2, reduced: true });
    expect(pale.rects).toEqual(full.rects);
    expect(pale.alpha).toBeLessThan(full.alpha);
    expect(pale.alpha).toBeGreaterThan(0);
  });
});

describe('determinism', () => {
  it('the same input gives the same plan, a new serial moves the shape', () => {
    const a = planSplat({ type: 'swarmer', x: 120, y: 80, serial: 5 });
    expect(planSplat({ type: 'swarmer', x: 120, y: 80, serial: 5 })).toEqual(a);
    expect(planSplat({ type: 'swarmer', x: 120, y: 80, serial: 6 }).rects).not.toEqual(a.rects);
  });

  it('never calls Math.random', () => {
    const spy = vi.spyOn(Math, 'random');
    for (let i = 0; i < 50; i++) {
      const plan = planSplat({ type: TYPES[i % TYPES.length], x: i * 7, y: i * 3, serial: i });
      splatAlpha(plan, i * 100);
      splatExtent(plan, i * 7, i * 3);
    }
    expect(spy).not.toHaveBeenCalled();
  });

  it('the source files use no random and no scene-clock deadline', () => {
    const noComments = (text) => text.replace(/^\s*\/\/.*$/gm, '');
    const lib = noComments(readFileSync('src/splat.js', 'utf8'));
    expect(lib).not.toMatch(/Math\.random|Phaser|RND|time\.now/);
    const scene = noComments(readFileSync('src/scenes/GameScene.js', 'utf8'));
    const start = scene.indexOf('initSplats() {');
    const end = scene.indexOf('destroyExplosions() {');
    const block = scene.slice(start, end);
    expect(block.length).toBeGreaterThan(500);
    expect(block).not.toMatch(/Math\.random|Phaser\.Math\.|time\.now|delayedCall|addEvent/);
    expect(block).not.toMatch(/setTint/);
  });
});
