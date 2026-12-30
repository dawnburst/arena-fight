import { describe, expect, it, vi } from 'vitest';
import {
  addEmblem,
  addPlate,
  BOSS_EMBLEM_IDS,
  BOSS_EMBLEMS_KEY,
  BOSS_PLATE_KEY,
  bossEmblemFrame,
  hasBossEmblems,
  hasBossPlate,
  PLATE_DISPLAY_W,
  plateLayout,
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

  it('widens the plate until the text fits right of the socket', () => {
    const short = plateLayout(400, 100);
    expect(short.width).toBe(PLATE_DISPLAY_W);
    const long = plateLayout(400, 540);
    expect(long.width).toBeGreaterThan(540);
    expect(long.left + long.width / 2).toBe(400);
    expect(long.textX - 270).toBeGreaterThan(long.left + 45);
    expect(long.textX + 270).toBeLessThan(long.left + long.width);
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
