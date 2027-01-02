import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { MIRROR_STEPS } from '../src/walkCycle.js';
import { decodeRgba, flipX } from './helpers/png.js';

// AF-0352: the walk cycle must show legs moving, for every character and direction.
//
// Metric (legDiff): take the union of both frames' opaque pixels (alpha > 32), keep its
// lowest LEG_FRACTION (40 %) of rows, and return |A xor B| / |A or B| over that region:
// the share of leg pixels that sit in one frame and not the other. 0 = identical legs,
// 1 = no overlap. Frames are drawn aligned in the 64 px cell, so there is no shift search.
//
// What the cycle (src/walkCycle.js) draws is walk1 -> idle -> walk2 -> idle, with walk1
// mirrored standing in for walk2 on MIRROR_STEPS. Two checks follow:
//  1. CYCLE: every consecutive pair of the cycle differs by at least MIN_LEG_DIFF, so the
//     legs visibly open and close on every frame change. This holds for every skin.
//  2. OPPOSITE STEP: the two steps (walk1 vs walk2, or walk1 vs its mirror) also differ by
//     at least MIN_LEG_DIFF, i.e. a different leg leads. Some existing art fails this
//     (STATIC_STEPS below, the AF-0262 / AF-0260 art rule fixes it); the list may only
//     shrink, and any new skin must pass with no entry.

const ASSETS = join(import.meta.dirname, '..', 'public', 'assets', 'player');
const DIRECTIONS = [
  'south',
  'southeast',
  'east',
  'northeast',
  'north',
  'northwest',
  'west',
  'southwest',
];
const LEG_FRACTION = 0.4;
const MIN_LEG_DIFF = 0.1;
const MIRROR_WHEN_STEPS_BELOW = 0.15; // walk1/walk2 too alike to read as two steps
const MIRROR_MIN_DIFF = 0.15; // and the mirror must really differ from walk1
const MAX_MIRROR_SHIFT_PX = 2; // horizontal centre-of-mass jump when the flip swaps in

// Skin/direction pairs whose walk1 and walk2 (after the mirror where used) put the same leg
// forward. The cycle still shows the legs opening and closing through idle.
const STATIC_STEPS = new Set(['panda/east', 'panda/west']);

const skins = ['default', ...readdirSync(join(ASSETS, 'skins')).sort()];

function load(skin, direction, pose) {
  const dir = skin === 'default' ? join(ASSETS, 'body') : join(ASSETS, 'skins', skin);
  return decodeRgba(readFileSync(join(dir, `${direction}-${pose}.png`)));
}

const opaque = (img, x, y) => img.data[(y * img.width + x) * 4 + 3] > 32;

function legDiff(a, b) {
  let top = a.height;
  let bottom = -1;
  for (const img of [a, b]) {
    for (let y = 0; y < img.height; y++) {
      for (let x = 0; x < img.width; x++) {
        if (!opaque(img, x, y)) continue;
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
    }
  }
  const first = Math.floor(bottom + 1 - (bottom + 1 - top) * LEG_FRACTION);
  let union = 0;
  let xor = 0;
  for (let y = first; y <= bottom; y++) {
    for (let x = 0; x < a.width; x++) {
      const p = opaque(a, x, y);
      const q = opaque(b, x, y);
      if (p || q) union++;
      if (p !== q) xor++;
    }
  }
  return union ? xor / union : 0;
}

function centreX(img) {
  let sum = 0;
  let n = 0;
  for (let y = 0; y < img.height; y++) {
    for (let x = 0; x < img.width; x++) {
      if (opaque(img, x, y)) {
        sum += x;
        n++;
      }
    }
  }
  return sum / n;
}

function frames(skin, direction) {
  const mirror = MIRROR_STEPS.has(`${skin}/${direction}`);
  const walk1 = load(skin, direction, 'walk1');
  const idle = load(skin, direction, 'idle');
  const second = mirror ? flipX(walk1) : load(skin, direction, 'walk2');
  return { walk1, idle, second, mirror };
}

describe('walk cycle legs (AF-0352)', () => {
  it('covers all eight characters', () => {
    expect(skins).toHaveLength(8);
  });

  for (const skin of skins) {
    for (const direction of DIRECTIONS) {
      const key = `${skin}/${direction}`;
      const { walk1, idle, second } = frames(skin, direction);

      it(`${key}: the legs open and close through the cycle`, () => {
        expect(legDiff(walk1, idle)).toBeGreaterThanOrEqual(MIN_LEG_DIFF);
        expect(legDiff(idle, second)).toBeGreaterThanOrEqual(MIN_LEG_DIFF);
      });

      it(`${key}: the two steps put a different leg forward`, () => {
        const d = legDiff(walk1, second);
        if (STATIC_STEPS.has(key)) expect(d).toBeLessThan(MIN_LEG_DIFF);
        else expect(d).toBeGreaterThanOrEqual(MIN_LEG_DIFF);
      });
    }
  }

  it('MIRROR_STEPS is exactly what the art needs (south and north, alike steps, real mirror)', () => {
    const derived = new Set();
    for (const skin of skins) {
      for (const direction of ['south', 'north']) {
        const w1 = load(skin, direction, 'walk1');
        const alike = legDiff(w1, load(skin, direction, 'walk2')) < MIRROR_WHEN_STEPS_BELOW;
        if (alike && legDiff(w1, flipX(w1)) >= MIRROR_MIN_DIFF) derived.add(`${skin}/${direction}`);
      }
    }
    expect([...derived].sort()).toEqual([...MIRROR_STEPS].sort());
  });

  for (const key of MIRROR_STEPS) {
    it(`${key}: the mirrored step does not jump sideways`, () => {
      const [skin, direction] = key.split('/');
      const w1 = load(skin, direction, 'walk1');
      expect(Math.abs(centreX(w1) - centreX(flipX(w1)))).toBeLessThanOrEqual(MAX_MIRROR_SHIFT_PX);
    });
  }
});
