import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import {
  fatalBeatFits,
  fatalFrame,
  lerpColor,
  playerHitCue,
  tickFrame,
  tickRects,
} from '../src/playerHitFx.js';

// AF-0236: player-hit edge tick and the fatal-hit beat. Pure decisions only; the
// scene draws. The caps below are the item's contract, read from the live config.

const cfg = CFG.playerHitFx;

describe('which cue a hit earns', () => {
  it('non-fatal damage gets the tick, a fatal hit the beat, a revive neither', () => {
    expect(playerHitCue({ hp: 2, phoenix: 0, demo: false, tutorial: false })).toBe('tick');
    expect(playerHitCue({ hp: 0, phoenix: 0, demo: false, tutorial: false })).toBe('fatal');
    expect(playerHitCue({ hp: 0, phoenix: 1, demo: false, tutorial: false })).toBe('none');
  });
  it('demo and tutorial get nothing', () => {
    expect(playerHitCue({ hp: 2, phoenix: 0, demo: true, tutorial: false })).toBe('none');
    expect(playerHitCue({ hp: 0, phoenix: 0, demo: false, tutorial: true })).toBe('none');
  });
});

describe('edge tick geometry and caps', () => {
  it('is four rectangles, each at most 12 px thick, on the canvas edges', () => {
    const rects = tickRects(800, 600, cfg.tick);
    expect(rects).toHaveLength(4);
    for (const r of rects) {
      expect(Math.min(r.w, r.h)).toBeLessThanOrEqual(12);
      expect(Math.min(r.w, r.h)).toBeGreaterThan(0);
      expect(r.x).toBeGreaterThanOrEqual(0);
      expect(r.y).toBeGreaterThanOrEqual(0);
      expect(r.x + r.w).toBeLessThanOrEqual(800);
      expect(r.y + r.h).toBeLessThanOrEqual(600);
    }
  });
  it('the strips do not overlap (alpha would double at the corners)', () => {
    const rects = tickRects(800, 600, cfg.tick);
    const hit = (p, q) => p.x < q.x + q.w && q.x < p.x + p.w && p.y < q.y + q.h && q.y < p.y + p.h;
    for (let i = 0; i < rects.length; i++) {
      for (let j = i + 1; j < rects.length; j++) expect(hit(rects[i], rects[j])).toBe(false);
    }
  });
  it('lives at most 150 ms and never exceeds 0.35 alpha', () => {
    expect(cfg.tick.lifeMs).toBeLessThanOrEqual(150);
    expect(cfg.tick.alpha).toBeLessThanOrEqual(0.35);
    expect(tickFrame(0, cfg.tick).alpha).toBeLessThanOrEqual(0.35);
    expect(tickFrame(cfg.tick.lifeMs, cfg.tick).alpha).toBe(0);
    expect(tickFrame(cfg.tick.lifeMs / 2, cfg.tick).alpha).toBeLessThan(
      tickFrame(0, cfg.tick).alpha,
    );
  });
  it('is thin at every canvas size, small phone included', () => {
    for (const [w, h] of [
      [844, 390],
      [600, 450],
      [320, 240],
    ]) {
      for (const r of tickRects(w, h, cfg.tick)) expect(Math.min(r.w, r.h)).toBeLessThanOrEqual(12);
    }
  });
});

describe('fatal beat timeline', () => {
  it('fits inside the 400 ms endGame window with margin', () => {
    expect(cfg.deathDelayMs).toBe(400);
    expect(fatalBeatFits(cfg)).toBe(true);
    expect(cfg.fatal.durationMs).toBeLessThan(cfg.deathDelayMs);
  });
  it('goes white to red and ends invisible', () => {
    const start = fatalFrame(0, cfg.fatal);
    const end = fatalFrame(cfg.fatal.durationMs, cfg.fatal);
    expect(start.color).toBe(0xffffff);
    expect(end.color).toBe(cfg.fatal.colorTo);
    expect(end.flashAlpha).toBe(0);
    expect(end.ringAlpha).toBe(0);
    expect(end.ringRadius).toBeGreaterThan(start.ringRadius);
  });
  it('lerpColor blends channels', () => {
    expect(lerpColor(0x000000, 0xff0000, 0.5)).toBe(0x800000);
    expect(lerpColor(0xffffff, 0xff1744, 0)).toBe(0xffffff);
    expect(lerpColor(0xffffff, 0xff1744, 1)).toBe(0xff1744);
  });
});
