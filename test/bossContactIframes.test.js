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
const T0 = 1000;

function makeScene() {
  return {
    time: { now: T0 },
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
      hp: 5,
      invulnerableUntil: 0,
      dashReadyAt: 0,
      dashEndsAt: 0,
      hitUntil: 0,
      sprite: { setAlpha: () => {}, setScale: () => {} },
    },
    recordTestEvent: () => {},
    damageContext: () => ({}),
    breakCombo: () => {},
    endShield: () => {},
    tryDash: P.tryDash,
    onPlayerHitEnemy: P.onPlayerHitEnemy,
    playerHitConfirm: () => {},
    cleanupEnemyExtras: () => {},
    getEnemyContactDamage: () => 1,
    maybeStartNextWave: () => {},
  };
}

const boss = () => ({ type: 'boss', destroy: vi.fn() });
const grunt = () => ({ type: 'grunt', destroy: () => {} });

describe('boss contact i-frames (AF-0190)', () => {
  it('config default is longer than the normal contact window', () => {
    expect(CFG.boss.contactInvulnMs).toBeGreaterThan(CFG.player.hitFlashMs * 2);
  });

  it('boss HP hit grants contactInvulnMs; flash still uses hitFlashMs', () => {
    const s = makeScene();
    s.onPlayerHitEnemy(null, boss());
    expect(s.player.invulnerableUntil).toBe(T0 + CFG.boss.contactInvulnMs);
    expect(s.player.hitUntil).toBe(T0 + CFG.player.hitFlashMs);
    expect(s.tweens.add.mock.calls[0][0].duration).toBe(CFG.player.hitFlashMs);
  });

  it('non-boss contact stays at hitFlashMs * 2', () => {
    const s = makeScene();
    s.onPlayerHitEnemy(null, grunt());
    expect(s.player.invulnerableUntil).toBe(T0 + CFG.player.hitFlashMs * 2);
  });

  it('boss shield block grants contactInvulnMs, non-boss shield block stays 200', () => {
    const s = makeScene();
    s.shieldActive = true;
    s.shieldHitsRemaining = 3;
    s.onPlayerHitEnemy(null, boss());
    expect(s.player.invulnerableUntil).toBe(T0 + CFG.boss.contactInvulnMs);
    expect(s.player.hp).toBe(5);

    const n = makeScene();
    n.shieldActive = true;
    n.shieldHitsRemaining = 3;
    n.onPlayerHitEnemy(null, grunt());
    expect(n.player.invulnerableUntil).toBe(T0 + 200);
  });

  it('a dash right after a boss hit does not shorten the window (AF-0140)', () => {
    const s = makeScene();
    s.onPlayerHitEnemy(null, boss());
    s.time.now = T0 + 60;
    s.tryDash(s.time.now, 1, 0);
    expect(s.player.invulnerableUntil).toBe(T0 + CFG.boss.contactInvulnMs);
  });

  it('a second boss overlap inside the window does nothing, then lands after it', () => {
    const s = makeScene();
    s.onPlayerHitEnemy(null, boss());
    s.time.now = T0 + CFG.boss.contactInvulnMs - 1;
    s.onPlayerHitEnemy(null, boss());
    expect(s.player.hp).toBe(4);
    s.time.now = T0 + CFG.boss.contactInvulnMs;
    s.onPlayerHitEnemy(null, boss());
    expect(s.player.hp).toBe(3);
  });
});
