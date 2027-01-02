import { describe, expect, it, vi } from 'vitest';
import { getWeapon } from '../src/catalog.js';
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

function makeScene(weaponId, fireRateMult = 1) {
  const shots = [];
  const scene = {
    testInput: { fire: true },
    weaponDef: getWeapon(weaponId),
    weapons: [getWeapon(weaponId), getWeapon('pistol')],
    runtime: { fireRateMult },
    player: { nextFireAt: 0, sprite: { x: 0, y: 0 } },
    burstShotsRemaining: 0,
    burstNextAt: 0,
    fireWeaponShot: (t) => shots.push(t),
    fireBullet: (t) => shots.push(t),
    fireLaser: (t) => shots.push(t),
    playWeaponSfx: () => {},
    spawnMuzzleFlash: () => {},
    ejectShell: () => {},
    handleFire: GameScene.prototype.handleFire,
  };
  return { scene, shots };
}

// Run fixed-step frames from t0 for ms, passing delta like update() does.
function run(scene, ms, stepMs, t0 = 1000) {
  for (let t = t0; t < t0 + ms - 1e-9; t += stepMs) scene.handleFire(t, stepMs);
}

const F60 = 1000 / 60;

describe('fire cadence carries the sub-frame remainder', () => {
  it.each([
    ['beam', 1, 83, 84],
    ['beam', 0.9, 92, 93],
    ['rapid', 1, 38, 39],
    ['rapid', 0.9, 42, 43],
    ['pistol', 1, 11, 11],
    ['beam', 1 / 1.4, 115, 117],
  ])('%s x%s over 300 frames fires %s-%s shots', (id, mult, lo, hi) => {
    const { scene, shots } = makeScene(id, mult);
    run(scene, 300 * F60, F60, 0);
    expect(shots.length).toBeGreaterThanOrEqual(lo);
    expect(shots.length).toBeLessThanOrEqual(hi);
  });

  it('Pistol mean interval is 455 ms within one frame', () => {
    const { scene, shots } = makeScene('pistol');
    run(scene, 300 * F60, F60, 0);
    const mean = (shots.at(-1) - shots[0]) / (shots.length - 1);
    expect(Math.abs(mean - 455)).toBeLessThanOrEqual(F60);
  });

  it('Beam fires the same count (+-1) held 5 s at 60 Hz and 144 Hz', () => {
    const a = makeScene('beam');
    run(a.scene, 5000, 1000 / 60, 0);
    const b = makeScene('beam');
    run(b.scene, 5000, 1000 / 144, 0);
    expect(Math.abs(a.shots.length - b.shots.length)).toBeLessThanOrEqual(1);
  });

  it('fires on press after idle, then one interval later', () => {
    const { scene, shots } = makeScene('pistol');
    scene.testInput.fire = false;
    run(scene, 2000, F60, 0);
    scene.testInput.fire = true;
    run(scene, 1000, F60, 2000);
    expect(shots[0]).toBe(2000);
    expect(Math.abs(shots[1] - shots[0] - 455)).toBeLessThanOrEqual(F60);
  });

  it('a 200 ms hitch fires one shot and resumes from time', () => {
    const { scene, shots } = makeScene('beam');
    run(scene, 500, F60, 0);
    const n = shots.length;
    const t = 700;
    scene.handleFire(t, 200);
    expect(shots.length).toBe(n + 1);
    scene.handleFire(t + F60, F60);
    expect(shots.length).toBe(n + 1);
    expect(scene.player.nextFireAt).toBeGreaterThan(t + F60);
    expect(scene.player.nextFireAt).toBeLessThanOrEqual(t + 60 + 1e-6);
  });

  it('first shot after switchWeapon waits the swap delay', () => {
    const { scene, shots } = makeScene('beam');
    scene.updateLoadoutIconHighlight = () => {};
    scene.setBarrelTexture = () => {};
    scene.showFloatingText = () => {};
    scene.updateHUD = () => {};
    scene.activeWeaponIndex = 0;
    GameScene.prototype.switchWeapon.call(scene, 1000);
    scene.weaponDef = getWeapon('beam');
    scene.handleFire(1000 + CFG.player.weaponSwapDelayMs - 1, F60);
    expect(shots.length).toBe(0);
    scene.handleFire(1000 + CFG.player.weaponSwapDelayMs, F60);
    expect(shots.length).toBe(1);
  });

  it('burst keeps 100 ms intra-salvo and 600 ms post-salvo gaps', () => {
    const { scene, shots } = makeScene('burst');
    run(scene, 3000, F60, 0);
    expect(shots.length).toBeGreaterThanOrEqual(6);
    for (let i = 1; i < shots.length; i++) {
      const want = i % 3 !== 0 ? 100 : 600;
      expect(Math.abs(shots[i] - shots[i - 1] - want)).toBeLessThanOrEqual(F60 + 1e-6);
    }
  });
});
