import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = { Scene, Math: {}, Display: {}, Utils: {} };
  return { default: stub, ...stub };
});
vi.mock('../src/audio.js', () => ({
  enterBossMusic: () => {},
  exitBossMusic: () => {},
  playSfx: () => {},
  preloadMusic: () => {},
  preloadSfx: () => {},
  syncMusic: () => {},
}));
vi.mock('../src/skins.js', () => ({ DEFAULT_SKIN_ID: 'default', getSkin: () => null }));

const P = GameScene.prototype;
const HIT_WINDOW = CFG.player.hitFlashMs * 2;

function makeScene() {
  return {
    time: { now: 1000 },
    tweens: { add: vi.fn() },
    cameras: { main: { shake: () => {} } },
    demo: false,
    tutorial: false,
    shieldActive: false,
    shieldHitsRemaining: 0,
    shieldRing: {},
    aimAngle: 0,
    runtime: { dashCooldownMs: 800 },
    player: {
      hp: 3,
      invulnerableUntil: 0,
      dashReadyAt: 0,
      dashEndsAt: 0,
      hitUntil: 0,
      sprite: { setAlpha: () => {} },
    },
    recordTestEvent: () => {},
    damageContext: () => ({}),
    breakCombo: () => {},
    playerHitConfirm: () => {}, // no-op stub (AF-0236): the cue is not under test here
    endShield: () => {},
    tryDash: P.tryDash,
    damagePlayer: P.damagePlayer,
    onPlayerHitEnemy: P.onPlayerHitEnemy,
    cleanupEnemyExtras: () => {},
    getEnemyContactDamage: () => 1,
    maybeStartNextWave: () => {},
  };
}

describe('dash keeps existing invulnerability (AF-0140)', () => {
  it('hit then dash 60 ms later keeps the full post-hit window', () => {
    const s = makeScene();
    const t = s.time.now;
    s.damagePlayer(1, 'test');
    s.time.now = t + 60;
    s.tryDash(s.time.now, 1, 0);
    expect(s.player.invulnerableUntil).toBeGreaterThanOrEqual(t + HIT_WINDOW);
  });

  it('contact hit then dash 60 ms later keeps the full post-hit window', () => {
    const s = makeScene();
    const t = s.time.now;
    s.onPlayerHitEnemy(null, { type: 'grunt', destroy: () => {} });
    s.time.now = t + 60;
    s.tryDash(s.time.now, 1, 0);
    expect(s.player.invulnerableUntil).toBeGreaterThanOrEqual(t + HIT_WINDOW);
  });

  it('dash with no recent hit equals dashEndsAt', () => {
    const s = makeScene();
    s.tryDash(s.time.now, 1, 0);
    expect(s.player.invulnerableUntil).toBe(s.player.dashEndsAt);
    expect(s.player.invulnerableUntil).toBe(1000 + CFG.player.dashDurationMs);
  });

  it('dash 300 ms after a hit: dash window wins', () => {
    const s = makeScene();
    const t = s.time.now;
    s.damagePlayer(1, 'test');
    s.time.now = t + 300;
    s.tryDash(s.time.now, 1, 0);
    expect(s.player.invulnerableUntil).toBe(s.player.dashEndsAt);
    expect(s.player.invulnerableUntil).toBe(t + 300 + CFG.player.dashDurationMs);
  });

  it('shield block then dash within 50 ms is not shortened', () => {
    const s = makeScene();
    s.shieldActive = true;
    s.shieldHitsRemaining = 3;
    const t = s.time.now;
    s.damagePlayer(1, 'test');
    expect(s.player.invulnerableUntil).toBe(t + 200);
    s.time.now = t + 50;
    s.tryDash(s.time.now, 1, 0);
    expect(s.player.invulnerableUntil).toBeGreaterThanOrEqual(t + 200);
  });

  it('dash cooldown and tutorial flag unchanged', () => {
    const s = makeScene();
    s.tryDash(1000, 1, 0);
    expect(s.player.dashReadyAt).toBe(1800);
    expect(s.tutorialDashed).toBe(true);
  });
});
