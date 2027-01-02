import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import {
  advanceStreak,
  blocked,
  messageAlpha,
  messageStyle,
  newStreak,
  noteKill,
  pickSlot,
  popScale,
  rectHitsCircle,
  rectsOverlap,
  slotCenters,
  slotRect,
  tierIndexFor,
} from '../src/killMessage.js';

const stripComments = (s) => s.replace(/\/\/.*$/gm, '');
const C = CFG.killMessage;
const words = C.tiers.map((t) => t.text);

// `n` kills `gapMs` apart; returns the tier shown by each kill (-1 = none).
function kills(streak, n, gapMs) {
  const shown = [];
  for (let i = 0; i < n; i++) {
    if (i > 0) advanceStreak(streak, gapMs);
    shown.push(noteKill(streak));
  }
  return shown;
}

describe('kill message tiers (AF-0368)', () => {
  it('uses the owner words in ascending order', () => {
    expect(words.map((w) => w.replace('!', ''))).toEqual([
      'DOUBLE',
      'TRIPLE',
      'AWESOME',
      'UNSTOPPABLE',
      'LEGENDARY',
    ]);
    const counts = C.tiers.map((t) => t.kills);
    expect([...counts].sort((a, b) => a - b)).toEqual(counts);
  });

  it('selects the highest tier reached by the kill count', () => {
    expect(tierIndexFor(1)).toBe(-1);
    expect(tierIndexFor(2)).toBe(0);
    expect(tierIndexFor(3)).toBe(1);
    expect(tierIndexFor(4)).toBe(1);
    expect(tierIndexFor(5)).toBe(2);
    expect(tierIndexFor(8)).toBe(3);
    expect(tierIndexFor(12)).toBe(4);
    expect(tierIndexFor(99)).toBe(4);
  });

  it('shows each tier once per streak as kills come fast, a higher one replacing the lower', () => {
    const shown = kills(newStreak(), 13, 100);
    expect(shown.filter((i) => i >= 0).map((i) => words[i])).toEqual(words);
    expect(shown[0]).toBe(-1); // a single kill shows nothing
    expect(shown[1]).toBe(0);
    expect(shown[2]).toBe(1);
    expect(shown[4]).toBe(2);
    expect(shown[7]).toBe(3);
    expect(shown[11]).toBe(4);
  });

  it('re-arms the window on every kill', () => {
    // Each gap is below the window, so the total is far above it and the streak lives.
    const streak = newStreak();
    const shown = kills(streak, 5, C.windowMs - 10);
    expect(streak.count).toBe(5);
    expect(shown[4]).toBe(2);
  });

  it('starts over after a gap longer than the window', () => {
    const streak = newStreak();
    kills(streak, 3, 100);
    for (let i = 0; i < 20; i++) advanceStreak(streak, C.maxStepMs); // 2 s of steps
    expect(noteKill(streak)).toBe(-1);
    expect(streak.count).toBe(1);
    advanceStreak(streak, 100);
    expect(noteKill(streak)).toBe(0); // DOUBLE again on the new streak
  });

  it('does not show a tier again that the streak already showed', () => {
    expect(kills(newStreak(), 4, 100)).toEqual([-1, 0, 1, -1]);
  });

  it('counts a long frame as at most maxStepMs of game time', () => {
    const streak = newStreak();
    noteKill(streak);
    advanceStreak(streak, 5000);
    expect(streak.sinceMs).toBe(C.maxStepMs);
    advanceStreak(streak, -50);
    expect(streak.sinceMs).toBe(C.maxStepMs);
  });
});

describe('kill message look', () => {
  it('holds, fades linearly, then is gone', () => {
    expect(messageAlpha(0)).toBe(1);
    expect(messageAlpha(C.holdMs - 1)).toBe(1);
    expect(messageAlpha(C.holdMs + C.fadeMs / 2)).toBeCloseTo(0.5);
    expect(messageAlpha(C.holdMs + C.fadeMs)).toBeNull();
  });

  it('pops on High and is static on Low and under Reduce effects', () => {
    expect(popScale(0)).toBe(C.pop.scale);
    expect(popScale(C.pop.ms / 2)).toBeGreaterThan(1);
    expect(popScale(C.pop.ms)).toBe(1);
    expect(popScale(0, { low: true })).toBe(1);
    expect(popScale(0, { reduced: true })).toBe(1);
  });

  it('keeps words, colour and outline on Low and drops only the shadow', () => {
    const high = messageStyle(2);
    const low = messageStyle(2, { low: true });
    expect(high.shadow).not.toBeNull();
    expect(low.shadow).toBeNull();
    expect({ ...high, shadow: 0 }).toEqual({ ...low, shadow: 0 });
    expect(low.text).toBe('AWESOME!');
    expect(low.strokeThickness).toBeGreaterThan(0);
  });
});

describe('kill message placement', () => {
  const big = { w: 220, h: 40 };

  it('clears the boss bar, name and wave banner on both canvases', () => {
    for (const [w, h] of [
      [800, 600],
      [844, 390],
    ]) {
      const [upper, lower] = slotCenters(w, h);
      const r = slotRect(upper, big.w * C.pop.scale, big.h * C.pop.scale);
      expect(r.y).toBeGreaterThan(92); // banner plate bottom (60 + 30)
      expect(r.y).toBeGreaterThan(CFG.boss.bar.nameY + 16);
      expect(r.x).toBeGreaterThan(112); // past the MENU and Combo columns
      expect(r.x + r.w).toBeLessThan(w - 112);
      const l = slotRect(lower, big.w * C.pop.scale, big.h * C.pop.scale);
      expect(l.y + l.h).toBeLessThan(h - 30); // above the dash text
      expect(l.y).toBeGreaterThan(r.y + r.h); // bands do not touch
    }
  });

  it('moves to the lower slot when the player is in the upper one', () => {
    const [upper, lower] = slotCenters(800, 600);
    const player = { x: upper.x - 20, y: upper.y - 20, w: 40, h: 40 };
    expect(pickSlot(800, 600, 220, 40, { rects: [player] }).name).toBe('lower');
    expect(pickSlot(800, 600, 220, 40, { rects: [] }).name).toBe('upper');
    const low = { x: lower.x - 20, y: lower.y - 20, w: 40, h: 40 };
    expect(pickSlot(800, 600, 220, 40, { rects: [low] }).name).toBe('upper');
  });

  it('avoids touch circles and reports overlaps exactly', () => {
    const rect = { x: 0, y: 0, w: 10, h: 10 };
    expect(rectsOverlap(rect, { x: 9, y: 9, w: 5, h: 5 })).toBe(true);
    expect(rectsOverlap(rect, { x: 10, y: 0, w: 5, h: 5 })).toBe(false);
    expect(rectHitsCircle(rect, { x: 15, y: 5, r: 6 })).toBe(true);
    expect(rectHitsCircle(rect, { x: 15, y: 5, r: 5 })).toBe(false);
    expect(blocked(rect, { circles: [{ x: 5, y: 5, r: 1 }] })).toBe(true);
  });
});

describe('kill message source', () => {
  it('never calls a random function and sets no scene-clock deadline', () => {
    const src = stripComments(readFileSync('src/killMessage.js', 'utf8'));
    expect(src).not.toMatch(/Math\.random|Phaser\.Math\.(Between|RND|FloatBetween)|\.rnd\b/);
    expect(src).not.toMatch(/time\.now|delayedCall|Date\.now|performance\.now/);
  });

  it('the scene section uses no random call, setTint or delayedCall', () => {
    const scene = readFileSync('src/scenes/GameScene.js', 'utf8');
    const a = scene.indexOf('// ── Kill messages (AF-0368');
    const b = scene.indexOf('destroyComboFx() {', a);
    const block = stripComments(scene.slice(a, b));
    expect(block.length).toBeGreaterThan(400);
    expect(block).not.toMatch(/Math\.random|Phaser\.Math\.(Between|RND|FloatBetween)|setTint/);
    expect(block).not.toMatch(/time\.now|delayedCall|time\.addEvent/);
  });
});
