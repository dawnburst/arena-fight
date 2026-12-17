import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TIER_COLORS } from '../src/catalog.js';
import {
  DEFAULT_SKIN_ID,
  getSkin,
  SKIN_THUMB_BASE_KEY,
  SKINS,
  skinsByPrice,
  skinThumb,
} from '../src/skins.js';

// Mirrors PLAYER_DIRECTIONS / PLAYER_POSES in src/scenes/GameScene.js (~50-57).
// Hardcoded on purpose so this test needs no GameScene import; keep in sync.
const DIRECTIONS = [
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
  'north',
  'northeast',
];
const POSES = ['idle', 'walk1', 'walk2', 'dash', 'hit', 'death'];

const nonDefault = SKINS.filter((s) => s.id !== DEFAULT_SKIN_ID);

describe('skins data invariants', () => {
  it('has unique ids', () => {
    const ids = SKINS.map((s) => s.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('includes the default skin, free and untinted', () => {
    const def = SKINS.find((s) => s.id === DEFAULT_SKIN_ID);
    expect(def).toBeDefined();
    expect(def.price).toBe(0);
    expect(def.tint).toBeNull();
  });

  it('gives every non-default skin a positive integer price', () => {
    for (const s of nonDefault) {
      expect(Number.isInteger(s.price) && s.price > 0, `${s.id} price ${s.price}`).toBe(true);
    }
  });

  it('uses only known tiers', () => {
    for (const s of SKINS) {
      expect(Object.keys(TIER_COLORS), `${s.id} tier ${s.tier}`).toContain(s.tier);
    }
  });

  it('gives skins without art a placeholder tint', () => {
    for (const s of SKINS.filter((x) => !x.assetsReady)) {
      expect(s.tint, `${s.id} has no art and no tint`).not.toBeNull();
    }
  });
});

describe('getSkin', () => {
  it('falls back to the default skin for unknown ids', () => {
    for (const bad of ['nope', undefined, null]) {
      expect(getSkin(bad).id).toBe(DEFAULT_SKIN_ID);
    }
  });

  it('returns the requested skin', () => {
    expect(getSkin('ninja').id).toBe('ninja');
  });
});

describe('skinsByPrice', () => {
  it('sorts ascending without reordering SKINS', () => {
    const before = SKINS.map((s) => s.id);
    const sorted = skinsByPrice();
    expect(sorted).toHaveLength(SKINS.length);
    for (let i = 1; i < sorted.length; i++) {
      expect(sorted[i].price).toBeGreaterThanOrEqual(sorted[i - 1].price);
    }
    expect(SKINS.map((s) => s.id)).toEqual(before);
  });
});

describe('skinThumb', () => {
  it('uses the skin art for ready non-default skins', () => {
    expect(skinThumb(getSkin('ninja'))).toEqual({
      key: 'skin-thumb-ninja',
      path: 'assets/player/skins/ninja/south-idle.png',
      tint: null,
    });
  });

  it('uses the base body for the default skin', () => {
    expect(skinThumb(getSkin(DEFAULT_SKIN_ID))).toEqual({
      key: SKIN_THUMB_BASE_KEY,
      path: 'assets/player/body/south-idle.png',
      tint: null,
    });
  });

  it('uses the base body plus tint for skins without art', () => {
    expect(skinThumb({ id: 'x', assetsReady: false, tint: 0x123456 })).toEqual({
      key: SKIN_THUMB_BASE_KEY,
      path: 'assets/player/body/south-idle.png',
      tint: 0x123456,
    });
  });
});

describe('skin frames on disk', () => {
  for (const s of nonDefault.filter((x) => x.assetsReady)) {
    it(`${s.id} ships all ${DIRECTIONS.length * POSES.length} frames`, () => {
      const missing = [];
      for (const dir of DIRECTIONS) {
        for (const pose of POSES) {
          const rel = `public/assets/player/skins/${s.id}/${dir}-${pose}.png`;
          if (!existsSync(join(process.cwd(), rel))) missing.push(rel);
        }
      }
      expect(missing, `missing skin frames: ${missing.join(', ')}`).toEqual([]);
    });
  }
});
