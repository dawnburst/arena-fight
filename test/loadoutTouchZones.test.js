import { describe, expect, it } from 'vitest';
import { MODS, WEAPONS } from '../src/catalog.js';
import {
  ARROW_BOX,
  ARROW_HIT,
  arrowHitZones,
  drawnArrowBoxes,
  TOUCH_VALUE_X,
} from '../src/scenes/loadoutTouchZones.js';
import { SKINS } from '../src/skins.js';

// AF-0306: the touch ◀/▶ zones are big enough and stay clear of text.
const PITCH = 78;
const ICON_RIGHT = 225;
const CHAR = 0.602; // monospace advance per font-size px
const VALUE_FS = 24;
const DESC_FS = 13;
const DESC_LINE_H = 17; // generous line height
const DESC_DY = 46;

const overlap = (a, b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const valueWidth = (name) => name.length * VALUE_FS * CHAR;

// Greedy word wrap at `wrap` px; returns the width of each line.
function descLines(text, wrap) {
  const max = Math.floor(wrap / (DESC_FS * CHAR));
  const lines = [];
  let cur = '';
  for (const word of text.split(' ')) {
    const next = cur ? `${cur} ${word}` : word;
    if (next.length > max && cur) {
      lines.push(cur);
      cur = word;
    } else cur = next;
  }
  lines.push(cur);
  return lines.map((l) => l.length * DESC_FS * CHAR);
}

// One rect per wrapped line of a row's description.
function descRects(rowY, text, wrap) {
  return descLines(text, wrap).map((w, i) => ({
    x: TOUCH_VALUE_X,
    y: rowY + DESC_DY + i * DESC_LINE_H,
    w,
    h: DESC_LINE_H,
  }));
}

const all = [...WEAPONS, ...MODS, ...SKINS];
const names = all.map((i) => i.name);
const longest = names.reduce((a, b) => (b.length > a.length ? b : a));
const shortest = names.reduce((a, b) => (b.length < a.length ? b : a));

describe('loadout touch arrow zones', () => {
  it('▶ zone is at least 60x60, centred on the drawn box, right of the value text', () => {
    for (const name of [shortest, longest]) {
      const vr = TOUCH_VALUE_X + valueWidth(name);
      const { right } = arrowHitZones(200, vr);
      const box = drawnArrowBoxes(200, vr).right;
      expect(right.w).toBeGreaterThanOrEqual(60);
      expect(right.h).toBeGreaterThanOrEqual(60);
      expect(right.x).toBeGreaterThanOrEqual(vr);
      expect(right.x + right.w / 2).toBeCloseTo(box.x + box.w / 2);
      expect(right.y + right.h / 2).toBeCloseTo(box.y + box.h / 2);
    }
  });

  it('◀ zone is at least 60 tall and 52 wide, between the icon and the value text', () => {
    const { left } = arrowHitZones(200, 400);
    expect(left.h).toBeGreaterThanOrEqual(60);
    expect(left.w).toBeGreaterThanOrEqual(52);
    expect(left.x).toBeGreaterThanOrEqual(ICON_RIGHT);
    expect(left.x + left.w).toBeLessThanOrEqual(TOUCH_VALUE_X);
    expect(ARROW_HIT).toBe(60);
    expect(ARROW_BOX).toBe(38);
  });

  it('the zones cover the drawn boxes, which stay 38x38', () => {
    const vr = 420;
    const z = arrowHitZones(200, vr);
    const b = drawnArrowBoxes(200, vr);
    for (const side of ['left', 'right']) {
      expect(b[side].w).toBe(38);
      expect(b[side].h).toBe(38);
      expect(z[side].x).toBeLessThanOrEqual(b[side].x);
      expect(z[side].y).toBeLessThanOrEqual(b[side].y);
      expect(z[side].x + z[side].w).toBeGreaterThanOrEqual(b[side].x + b[side].w);
      expect(z[side].y + z[side].h).toBeGreaterThanOrEqual(b[side].y + b[side].h);
    }
  });

  it('the zones do not touch each other or the value text', () => {
    for (const name of [shortest, longest]) {
      const vr = TOUCH_VALUE_X + valueWidth(name);
      const { left, right } = arrowHitZones(200, vr);
      expect(overlap(left, right)).toBe(false);
      const value = { x: TOUCH_VALUE_X, y: 200, w: valueWidth(name), h: 28 };
      expect(overlap(left, value)).toBe(false);
      expect(overlap(right, value)).toBe(false);
    }
  });

  // Every description is checked against the shortest and longest value: the zones
  // of row i must clear row i's own description and the row above's description
  // lines (the scene passes those lines as blockers).
  for (const wrap of [492, 510]) {
    it(`zones clear the own and the row-above description (wrap ${wrap})`, () => {
      const bad = [];
      const trimmed = [];
      for (const name of [shortest, longest]) {
        const vr = TOUCH_VALUE_X + valueWidth(name);
        const rowY = 200;
        for (const item of all) {
          const own = descRects(rowY, item.description, wrap);
          const above = descRects(rowY - PITCH, item.description, wrap);
          const zones = arrowHitZones(rowY, vr, above);
          for (const side of ['left', 'right']) {
            const z = zones[side];
            if (own.some((r) => overlap(z, r))) bad.push(`${side} own ${name} / ${item.name}`);
            if (above.some((r) => overlap(z, r))) bad.push(`${side} above ${name} / ${item.name}`);
            // Only a wrapped last line under the zone may shorten it, never by much.
            expect(z.h).toBeGreaterThanOrEqual(40);
            if (z.h < 60) trimmed.push(`${side} ${name} / ${item.name}`);
          }
          expect(zones.right.w).toBeGreaterThanOrEqual(60);
          expect(zones.left.w).toBeGreaterThanOrEqual(52);
        }
      }
      expect(bad).toEqual([]);
      // Shortest name: the value ends early, every wrapped line tail is in reach.
      expect(trimmed.every((t) => t.startsWith('right'))).toBe(true);
    });
  }
});
