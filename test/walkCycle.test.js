import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import {
  advanceWalkPhase,
  usesMirrorStep,
  WALK_SEQUENCE,
  walkBob,
  walkDistance,
  walkPose,
} from '../src/walkCycle.js';

const D = CFG.walk.poseDistancePx;

// Walks `total` px in `n` equal updates and returns the final phase.
function walkPhase(total, n) {
  let phase = 0;
  for (let i = 0; i < n; i++) phase = advanceWalkPhase(phase, total / n);
  return phase;
}

describe('walk cycle (AF-0352)', () => {
  it('runs walk1, idle, walk2, idle and wraps', () => {
    const seq = [];
    let phase = 0;
    for (let i = 0; i < 6; i++) {
      seq.push(walkPose(phase).pose);
      phase = advanceWalkPhase(phase, D);
    }
    expect(seq).toEqual(['walk1', 'idle', 'walk2', 'idle', 'walk1', 'idle']);
    expect(WALK_SEQUENCE).toEqual(['walk1', 'idle', 'walk2', 'idle']);
  });

  it('never flips in the normal cycle', () => {
    for (let p = 0; p < 4; p += 0.25) expect(walkPose(p).flipX).toBe(false);
  });

  it('uses walk1 flipped as the second step when mirrored', () => {
    expect(walkPose(0, true)).toEqual({ pose: 'walk1', flipX: false });
    expect(walkPose(2, true)).toEqual({ pose: 'walk1', flipX: true });
    expect(walkPose(1, true)).toEqual({ pose: 'idle', flipX: false });
    expect(walkPose(3, true)).toEqual({ pose: 'idle', flipX: false });
  });

  it('knows which frames are mirrored', () => {
    expect(usesMirrorStep('knight', 'south')).toBe(true);
    expect(usesMirrorStep('knight', 'east')).toBe(false);
    expect(usesMirrorStep('default', 'south')).toBe(false);
  });

  it('steps by distance, not by update count', () => {
    expect(walkPhase(D * 3, 3)).toBeCloseTo(3);
    expect(walkPhase(D * 3, 30)).toBeCloseTo(3);
  });

  it('steps faster at a higher speed (Stride)', () => {
    const base = CFG.player.speed;
    const ms = 1000 / 60;
    const slowDist = walkDistance(base, 0, ms);
    const fastDist = walkDistance(base * 1.5, 0, ms);
    expect(fastDist).toBeCloseTo(slowDist * 1.5);
    expect(advanceWalkPhase(0, fastDist)).toBeGreaterThan(advanceWalkPhase(0, slowDist));
  });

  it('uses the speed of both axes', () => {
    expect(walkDistance(3, 4, 1000)).toBeCloseTo(5);
  });

  it('does not advance when the clock is frozen (hit-stop) or there is no delta', () => {
    expect(walkDistance(220, 0, 16, 0)).toBe(0);
    expect(walkDistance(220, 0, 0, 1)).toBe(0);
    expect(advanceWalkPhase(1.5, walkDistance(220, 0, 16, 0))).toBe(1.5);
  });

  it('follows a slowed clock (slow-mo) proportionally', () => {
    expect(walkDistance(220, 0, 16, 0.25)).toBeCloseTo(walkDistance(220, 0, 16, 1) * 0.25);
  });

  it('does not advance with no distance (idle when stopped)', () => {
    expect(advanceWalkPhase(2.5, 0)).toBe(2.5);
    expect(advanceWalkPhase(2.5, -3)).toBe(2.5);
    expect(advanceWalkPhase(2.5, Number.NaN)).toBe(2.5);
  });

  it('bobs on the legs-together poses only, in whole pixels', () => {
    expect(walkBob(0)).toBe(0);
    expect(walkBob(1)).toBe(CFG.walk.bobPx);
    expect(walkBob(2)).toBe(0);
    expect(walkBob(3)).toBe(CFG.walk.bobPx);
    expect(Number.isInteger(CFG.walk.bobPx)).toBe(true);
    expect(CFG.walk.bobPx).toBeLessThanOrEqual(2);
  });
});
