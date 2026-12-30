import { describe, expect, it, vi } from 'vitest';
import {
  addEmblem,
  addPlate,
  BANNER_MIN_FONT_SCALE,
  BOSS_EMBLEM_IDS,
  BOSS_EMBLEMS_KEY,
  BOSS_PLATE_KEY,
  bossEmblemFrame,
  hasBossEmblems,
  hasBossPlate,
  PLATE_DISPLAY_W,
  plateLayout,
  plateSlices,
  preloadBossPlate,
} from '../src/bossPlate.js';
import { CFG } from '../src/config.js';

function img() {
  const o = {};
  for (const m of ['setOrigin', 'setDisplaySize', 'setDepth']) o[m] = vi.fn(() => o);
  return o;
}
function fakeScene(keys) {
  const tex = { setFilter: vi.fn(), add: vi.fn(), has: vi.fn(() => false) };
  return {
    tex,
    textures: { exists: vi.fn((k) => keys.includes(k)), get: vi.fn(() => tex) },
    add: { image: vi.fn(() => img()) },
    load: { image: vi.fn(), spritesheet: vi.fn() },
  };
}

describe('boss plate and emblems (AF-0252)', () => {
  it('has one frame per boss variant, found by id', () => {
    expect(BOSS_EMBLEM_IDS).toEqual(CFG.boss.variants.map((v) => v.id));
    expect(bossEmblemFrame('colossus')).toBe(7);
    expect(bossEmblemFrame('annihilator')).toBe(9);
    expect(bossEmblemFrame('nope')).toBe(-1);
  });

  it('widens the plate until the text fits with padding, keeping the font', () => {
    const short = plateLayout(400, 100);
    expect(short.width).toBe(PLATE_DISPLAY_W);
    expect(short.scale).toBe(1);
    const long = plateLayout(400, 540);
    expect(long.scale).toBe(1);
    expect(long.left + long.width / 2).toBe(400);
    // 8+ px clear of the socket (75) and of the right rim (18).
    expect(long.textX - 270 - (long.left + 75)).toBeGreaterThanOrEqual(8);
    expect(long.left + long.width - 18 - (long.textX + 270)).toBeGreaterThanOrEqual(8);
  });

  it('shrinks the text to fit a plate capped by the HUD span', () => {
    const lay = plateLayout(400, 540, 150, 688);
    expect(lay.left).toBeGreaterThanOrEqual(150);
    expect(lay.left + lay.width).toBeLessThanOrEqual(688);
    expect(lay.scale).toBeLessThan(1);
    expect(lay.scale).toBeGreaterThanOrEqual(BANNER_MIN_FONT_SCALE);
    const w = 540 * lay.scale;
    expect(lay.textX - w / 2 - (lay.left + 75)).toBeGreaterThanOrEqual(8);
    expect(lay.left + lay.width - 18 - (lay.textX + w / 2)).toBeGreaterThanOrEqual(8);
  });

  it('keeps a name that fits the span at full size and slides the plate in', () => {
    const lay = plateLayout(400, 250, 400, 800);
    expect(lay.scale).toBe(1);
    expect(lay.left).toBe(400);
    const narrow = plateLayout(422, 540, 236, 726);
    expect(narrow.left).toBeGreaterThanOrEqual(236);
    expect(narrow.left + narrow.width).toBeLessThanOrEqual(726);
    expect(narrow.scale).toBeLessThan(0.75);
  });

  it('never shrinks below the floor', () => {
    expect(plateLayout(200, 2000, 0, 400).scale).toBe(BANNER_MIN_FONT_SCALE);
  });

  it('lays three slices edge to edge', () => {
    const [a, b, c] = plateSlices(100, 400);
    expect(a.x).toBe(100);
    expect(b.x).toBe(a.x + a.w);
    expect(c.x).toBe(b.x + b.w);
    expect(c.x + c.w).toBe(500);
  });

  it('draws plate slices and the emblem when the art exists', () => {
    const scene = fakeScene([BOSS_PLATE_KEY, BOSS_EMBLEMS_KEY]);
    expect(hasBossPlate(scene) && hasBossEmblems(scene)).toBe(true);
    expect(addPlate(scene, 100, 30, 360, 15)).toHaveLength(3);
    expect(addEmblem(scene, 'warden', 10, 10, 24, 16)).not.toBeNull();
    expect(scene.add.image).toHaveBeenLastCalledWith(10, 10, BOSS_EMBLEMS_KEY, 0);
  });

  it('draws nothing when the art is missing', () => {
    const scene = fakeScene([]);
    expect(addPlate(scene, 0, 0, 360, 1)).toEqual([]);
    expect(addEmblem(scene, 'warden', 0, 0, 24, 1)).toBeNull();
    expect(scene.add.image).not.toHaveBeenCalled();
    expect(addEmblem(fakeScene([BOSS_EMBLEMS_KEY]), 'unknown', 0, 0, 24, 1)).toBeNull();
  });

  it('preloads only what is not loaded', () => {
    const s = fakeScene([]);
    preloadBossPlate(s);
    expect(s.load.image).toHaveBeenCalledTimes(1);
    expect(s.load.spritesheet).toHaveBeenCalledTimes(1);
    const loaded = fakeScene([BOSS_PLATE_KEY, BOSS_EMBLEMS_KEY]);
    preloadBossPlate(loaded);
    expect(loaded.load.image).not.toHaveBeenCalled();
  });
});
