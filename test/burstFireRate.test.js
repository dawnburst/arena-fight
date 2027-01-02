import { describe, expect, it, vi } from 'vitest';
import { getWeapon } from '../src/catalog.js';
import GameScene from '../src/scenes/GameScene.js';

// Importing real Phaser needs a canvas (absent under happy-dom).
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

function makeScene(weaponId, fireRateMult) {
  const shots = [];
  const scene = {
    testInput: { fire: true },
    weaponDef: getWeapon(weaponId),
    runtime: { fireRateMult },
    player: { nextFireAt: 0 },
    burstShotsRemaining: 0,
    burstNextAt: 0,
    fireWeaponShot: (t) => shots.push(t),
    spawnMuzzleFlash: () => {},
    ejectShell: () => {},
    fireBullet: (t) => shots.push(t),
    playWeaponSfx: () => {},
    handleFire: GameScene.prototype.handleFire,
  };
  return { scene, shots };
}

// Trigger pull at t=0 arms the salvo; shots then land at 0, 100, 200.
function runSalvo(scene) {
  for (const t of [0, 0, 50, 100, 200]) {
    scene.handleFire(t);
    scene.testInput.fire = false;
  }
}

describe('Burst post-salvo cooldown honours fireRateMult', () => {
  it.each([
    [0.9, 740],
    [1 / 1.4, 200 + 600 / 1.4],
    [1, 800],
  ])('fireRateMult %s -> nextFireAt %s', (mult, expected) => {
    const { scene, shots } = makeScene('burst', mult);
    runSalvo(scene);
    expect(shots).toEqual([0, 100, 200]);
    expect(Math.abs(scene.player.nextFireAt - expected)).toBeLessThanOrEqual(1);
  });
});

describe('non-burst weapons', () => {
  it('Pistol nextFireAt is time + rateMs * fireRateMult', () => {
    const { scene } = makeScene('pistol', 0.9);
    scene.handleFire(1000);
    expect(scene.player.nextFireAt).toBeCloseTo(1000 + scene.weaponDef.fire.rateMs * 0.9, 5);
  });
});
