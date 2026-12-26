import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import { createHitStop, hitStopBlocked } from '../src/hitStop.js';

// AF-0237: the hit-stop timeline. A freeze of the simulation (Clock and Arcade
// timeScale) counted in game frames, restoring the exact previous scales.

const cfg = CFG.hitStop;
const OPEN = {};

function makeHost(clock = 1, world = 1) {
  const host = {
    clock,
    world,
    sets: [],
    getScales: () => ({ clock: host.clock, world: host.world }),
    setScales: (s) => {
      host.clock = s.clock;
      host.world = s.world;
      host.sets.push({ ...s });
    },
  };
  return host;
}

describe('config', () => {
  it('is 2-4 frames (about 40-60 ms at 60 Hz) and only for the big kills', () => {
    expect(cfg.frames).toBeGreaterThanOrEqual(2);
    expect(cfg.frames).toBeLessThanOrEqual(4);
    expect(cfg.kinds).toEqual(['tank', 'shielded', 'bomber', 'bossShield']);
    expect(cfg.crowdKills).toBe(6);
    expect(cfg.crowdWindowMs).toBe(500);
  });
});

describe('timeline', () => {
  it('starts frozen, lasts exactly cfg.frames updates, then restores the exact scales', () => {
    const host = makeHost();
    const hs = createHitStop({ cfg, host });
    hs.noteKill(1000);
    expect(hs.request('tank', 1000, OPEN)).toBe(true);
    expect(hs.active).toBe(true);
    expect(host.clock).toBe(0);
    expect(host.world).toBeGreaterThan(1e3);
    let frozen = 0;
    while (hs.step()) frozen += 1;
    expect(frozen).toBe(cfg.frames);
    expect(hs.active).toBe(false);
    expect(host.clock).toBe(1);
    expect(host.world).toBe(1);
    expect(hs.step()).toBe(false);
  });

  it('restores a non-default previous scale exactly', () => {
    const host = makeHost(0.3, 1 / 0.3);
    const hs = createHitStop({ cfg, host });
    hs.request('tank', 0, OPEN);
    hs.cancel();
    expect(host.clock).toBe(0.3);
    expect(host.world).toBe(1 / 0.3);
  });

  it('does not stack: a second request during a stop is ignored', () => {
    const host = makeHost();
    const hs = createHitStop({ cfg, host });
    expect(hs.request('tank', 0, OPEN)).toBe(true);
    expect(hs.request('bomber', 10, OPEN)).toBe(false);
    hs.cancel();
    expect(host.clock).toBe(1);
    expect(host.sets).toHaveLength(2);
  });

  it('waits cfg.cooldownMs after one stop before the next', () => {
    const host = makeHost();
    const hs = createHitStop({ cfg, host });
    hs.request('tank', 0, OPEN);
    while (hs.step());
    expect(hs.request('tank', cfg.cooldownMs - 1, OPEN)).toBe(false);
    expect(hs.request('tank', cfg.cooldownMs, OPEN)).toBe(true);
    hs.cancel();
  });

  it('ignores kinds that are not big kills', () => {
    const hs = createHitStop({ cfg, host: makeHost() });
    expect(hs.request('grunt', 0, OPEN)).toBe(false);
    expect(hs.request('boss', 0, OPEN)).toBe(false);
  });
});

describe('crowd skip', () => {
  it('skips when more than 6 kills fall inside 500 ms', () => {
    const hs = createHitStop({ cfg, host: makeHost() });
    for (let i = 0; i < 7; i++) hs.noteKill(100 + i * 50);
    expect(hs.request('tank', 450, OPEN)).toBe(false);
    expect(hs.stats.crowdSkips).toBe(1);
  });
  it('allows exactly 6 kills in the window', () => {
    const hs = createHitStop({ cfg, host: makeHost() });
    for (let i = 0; i < 6; i++) hs.noteKill(100 + i * 50);
    expect(hs.request('tank', 350, OPEN)).toBe(true);
    hs.cancel();
  });
  it('forgets kills older than the window', () => {
    const hs = createHitStop({ cfg, host: makeHost() });
    for (let i = 0; i < 9; i++) hs.noteKill(i * 10);
    expect(hs.request('tank', 90 + cfg.crowdWindowMs + 1, OPEN)).toBe(true);
    hs.cancel();
  });
});

describe('guards', () => {
  const cases = [
    'demo',
    'tutorial',
    'paused',
    'gameOver',
    'leaving',
    'cheat',
    'slowMo',
    'reduced',
    'disabled',
  ];
  for (const key of cases) {
    it(`${key} blocks the stop and leaves time alone`, () => {
      const host = makeHost();
      const hs = createHitStop({ cfg, host });
      expect(hitStopBlocked({ [key]: true })).toBe(true);
      expect(hs.request('tank', 0, { [key]: true })).toBe(false);
      expect(hs.active).toBe(false);
      expect(host.sets).toHaveLength(0);
    });
  }
  it('nothing blocks an open scene', () => {
    expect(hitStopBlocked({})).toBe(false);
  });
});

describe('never leaves time frozen', () => {
  it('cancel mid-stop (shutdown, pause, game over) restores at once and is idempotent', () => {
    const host = makeHost();
    const hs = createHitStop({ cfg, host });
    hs.request('bomber', 0, OPEN);
    hs.step();
    hs.cancel();
    expect(host.clock).toBe(1);
    expect(host.world).toBe(1);
    hs.cancel();
    expect(host.sets).toHaveLength(2);
    expect(hs.step()).toBe(false);
  });

  it('cancel then a slow-mo scale: the stop does not overwrite the slow-mo later', () => {
    const host = makeHost();
    const hs = createHitStop({ cfg, host });
    hs.request('tank', 0, OPEN);
    hs.cancel(); // what triggerSlowMo does first
    host.setScales({ clock: 0.3, world: 1 / 0.3 });
    expect(hs.step()).toBe(false);
    hs.cancel();
    expect(host.clock).toBe(0.3);
  });

  it('survives a host whose clock is already gone', () => {
    const host = makeHost();
    const hs = createHitStop({ cfg, host });
    hs.request('tank', 0, OPEN);
    host.setScales = () => {
      throw new Error('torn down');
    };
    expect(() => hs.cancel()).not.toThrow();
    expect(hs.active).toBe(false);
  });
});
