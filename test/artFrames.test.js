import { describe, expect, it } from 'vitest';
import { fillHoles } from '../scripts/art/fill-holes.mjs';
import { accentDistance, metrics } from '../scripts/art/frames.mjs';
import { centreX, footLift, footRows, legDiff, walkFlags } from '../scripts/art/legDiff.mjs';
import { decodePng, encodePng } from '../scripts/art/png.mjs';

// Tiny synthetic RGBA frames, built here; no image files.
function frame(w, h, paint) {
  const px = Buffer.alloc(w * h * 4);
  const set = (x, y, c) => {
    const i = (y * w + x) * 4;
    px[i] = c[0];
    px[i + 1] = c[1];
    px[i + 2] = c[2];
    px[i + 3] = c.length > 3 ? c[3] : 255;
  };
  paint(set);
  return { w, h, px };
}
const rect = (set, x0, y0, x1, y1, c) => {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) set(x, y, c);
};

const BLUE = [40, 70, 200];
const GREY = [120, 120, 120];

// 24 x 40: head 10 wide (rows 0-9), torso 14 wide (rows 10-27), two legs 4 wide (rows 28-39).
const figure = (accent) =>
  frame(24, 40, (set) => {
    rect(set, 7, 0, 16, 9, GREY);
    rect(set, 5, 10, 18, 27, accent);
    rect(set, 6, 28, 9, 39, GREY);
    rect(set, 14, 28, 17, 39, GREY);
  });

describe('frame metrics', () => {
  it('measures head, torso and leg widths', () => {
    const m = metrics(figure(BLUE), 200, 250);
    expect(m.head).toBe(10);
    expect(m.torso).toBe(14);
    expect(m.leg).toBe(4);
    expect(m.opaque).toBe(10 * 10 + 14 * 18 + 2 * 4 * 12);
  });

  it('measures the accent colour inside the hue range and its distance', () => {
    const a = metrics(figure(BLUE), 200, 250);
    expect(a.accent).toEqual(BLUE);
    const b = metrics(figure([40, 70, 140]), 200, 250);
    expect(b.accent).toEqual([40, 70, 140]);
    expect(accentDistance(a.accent, b.accent)).toBe(60);
    expect(accentDistance(a.accent, a.accent)).toBe(0);
  });

  it('ignores accent pixels outside the hue range', () => {
    expect(metrics(figure(BLUE), 0, 60).accent).toEqual([0, 0, 0]);
  });
});

describe('legDiff and foot lift', () => {
  const stand = figure(BLUE);
  // the left leg is 7 rows shorter (a foot lifted), the right one is planted
  const step = frame(24, 40, (set) => {
    rect(set, 7, 0, 16, 9, GREY);
    rect(set, 5, 10, 18, 27, BLUE);
    rect(set, 6, 28, 9, 32, GREY);
    rect(set, 14, 28, 17, 39, GREY);
  });

  it('is 0 for equal frames and known for two different ones', () => {
    expect(legDiff(stand, stand)).toBe(0);
    // lowest 40 % of rows 0..39 = rows 24..39; union = 4 torso rows x 14 + 2 legs x 12 rows x 4 = 56 + 96
    // (step has 5 of the 12 left-leg rows, xor = 7 rows x 4 px = 28)
    expect(legDiff(stand, step)).toBeCloseTo(28 / 152, 6);
  });

  it('finds the lowest foot row of each half and the lift', () => {
    const cx = centreX(stand);
    expect(cx).toBe(12);
    expect(footRows(stand, cx)).toEqual([39, 39]);
    expect(footRows(step, cx)).toEqual([32, 39]);
    expect(footLift(step, cx)).toBe(7);
    expect(footLift(stand, cx)).toBe(0);
  });

  it('flags a small leg difference without a lift, not with a lift on both steps', () => {
    const base = { walk1Idle: 0.3, idleWalk2: 0.3 };
    expect(walkFlags({ ...base, walk1Walk2: 0.15, lift1: 2, lift2: 7 })).toHaveLength(1);
    expect(walkFlags({ ...base, walk1Walk2: 0.15, lift1: 6, lift2: 7 })).toHaveLength(0);
    expect(walkFlags({ ...base, walk1Walk2: 0.3, lift1: 0, lift2: 0 })).toHaveLength(0);
    expect(
      walkFlags({ walk1Walk2: 0.3, walk1Idle: 0.05, idleWalk2: 0.3, lift1: 7, lift2: 7 }),
    ).toHaveLength(1);
  });
});

describe('png encode and decode', () => {
  it('round trips RGBA exactly', () => {
    const w = 5;
    const h = 3;
    const rgba = new Uint8Array(w * h * 4);
    for (let i = 0; i < rgba.length; i++) rgba[i] = (i * 37 + 11) & 255;
    const d = decodePng(encodePng(w, h, rgba));
    expect([d.width, d.height, d.hasAlpha]).toEqual([w, h, true]);
    expect(Array.from(d.rgba)).toEqual(Array.from(rgba));
    expect(d.alpha[4]).toBe(rgba[4 * 4 + 3]);
  });
});

describe('fill-holes (AF-0148 rule)', () => {
  it('fills enclosed holes and leaves the outside alone', () => {
    const f = frame(9, 9, (set) => {
      rect(set, 1, 1, 7, 7, [200, 100, 50]);
      set(4, 4, [0, 0, 0, 0]); // enclosed, clear: takes the neighbour average
      set(2, 2, [10, 20, 30, 120]); // enclosed, alpha >= 96: becomes opaque in its own colour
      set(0, 0, [9, 9, 9, 0]); // outside, untouched
    });
    const { px, changed } = fillHoles(f);
    expect(changed).toBe(2);
    const at = (x, y) => Array.from(px.subarray((y * 9 + x) * 4, (y * 9 + x) * 4 + 4));
    expect(at(4, 4)).toEqual([200, 100, 50, 255]);
    expect(at(2, 2)).toEqual([10, 20, 30, 255]);
    expect(at(0, 0)).toEqual([9, 9, 9, 0]);
  });
});
