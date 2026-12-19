import { beforeEach, describe, expect, it, vi } from 'vitest';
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

const loadout = { mods: [] };
vi.mock('../src/save.js', () => ({
  Save: { get: () => ({ loadout }) },
}));

// AF-0163: a gifted max-HP mod adds real HP that soaks hits first and is
// removed at expiry, so it is never a permanent heal.

const P = GameScene.prototype;
const GIFT_MS = 30_000;
const STEEL = { id: 'steel-plate', name: 'Steel Plate' };
const GLASS = { id: 'glass-cannon', name: 'Glass Cannon' };

function makeScene(hp = 3) {
  const view = () => {
    const o = { setTexture: () => o, setDisplaySize: () => o, setVisible: () => o };
    return o;
  };
  const scene = {
    time: { now: 1000 },
    textures: { exists: () => false },
    player: { hp, sprite: { x: 0, y: 0 } },
    tempMod: null,
    tempModEndsAt: 0,
    tempModHpDebt: 0,
    tempModHpBonus: 0,
    tempModHpBase: 0,
    tempPhoenixActive: false,
    phoenixCharges: 0,
    giftIcon: view(),
    giftHud: view(),
    giftIconSize: 16,
    showFloatingText: () => {},
  };
  for (const k of [
    'computeRuntime',
    'activateTempMod',
    'expireTempMod',
    'clearTempPhoenix',
    'updateTempMod',
  ]) {
    scene[k] = P[k];
  }
  scene.computeRuntime();
  scene.player.hp = Math.min(hp, scene.runtime.maxHp);
  return scene;
}
const state = (s) => `${s.player.hp}/${s.runtime.maxHp}`;
const hit = (s, n = 1) => {
  s.player.hp -= n;
};
const expire = (s) => s.updateTempMod(s.tempModEndsAt);

describe('gifted max-HP bonus (AF-0163)', () => {
  beforeEach(() => {
    loadout.mods = [];
  });

  it('full HP: 3/3 -> 4/4 -> 3/3', () => {
    const s = makeScene(3);
    expect(state(s)).toBe('3/3');
    s.activateTempMod(STEEL);
    expect(state(s)).toBe('4/4');
    expire(s);
    expect(state(s)).toBe('3/3');
    expect(s.tempModHpBonus).toBe(0);
  });

  it('2/3: 2/3 -> 3/4 -> 2/3 (no permanent heal)', () => {
    const s = makeScene(2);
    s.activateTempMod(STEEL);
    expect(state(s)).toBe('3/4');
    expire(s);
    expect(state(s)).toBe('2/3');
  });

  it('one hit: 4/4 -> 3/4 -> 3/3; two hits: 2/4 -> 2/3', () => {
    const one = makeScene(3);
    one.activateTempMod(STEEL);
    hit(one);
    expect(state(one)).toBe('3/4');
    expire(one);
    expect(state(one)).toBe('3/3');

    const two = makeScene(3);
    two.activateTempMod(STEEL);
    hit(two, 2);
    expect(state(two)).toBe('2/4');
    expire(two);
    expect(state(two)).toBe('2/3');
  });

  it('Glass Cannon loadout + gifted Steel Plate: 2/2 -> 3/3 -> 2/2', () => {
    loadout.mods = ['glass-cannon'];
    const s = makeScene(3);
    expect(state(s)).toBe('2/2');
    s.activateTempMod(STEEL);
    expect(state(s)).toBe('3/3');
    expire(s);
    expect(state(s)).toBe('2/2');
  });

  it('back-to-back: Glass Cannon gift then Steel Plate, and the reverse', () => {
    const a = makeScene(3);
    a.activateTempMod(GLASS);
    expect(state(a)).toBe('2/2');
    expect(a.tempModHpDebt).toBe(1);
    a.activateTempMod(STEEL);
    expect(state(a)).toBe('4/4'); // Glass Cannon expired first: debt refunded, then +1
    expect(a.tempModHpDebt).toBe(0);
    expect(a.tempModHpBonus).toBe(1);
    expire(a);
    expect(state(a)).toBe('3/3');

    const b = makeScene(3);
    b.activateTempMod(STEEL);
    b.activateTempMod(GLASS);
    expect(state(b)).toBe('2/2');
    expect(b.tempModHpBonus).toBe(0);
    expect(b.tempModHpDebt).toBe(1);
    expire(b);
    expect(state(b)).toBe('3/3');
    for (const s of [a, b]) expect(s.player.hp).toBeLessThanOrEqual(s.runtime.maxHp);
  });

  it('Glass Cannon gift behaviour is unchanged', () => {
    const s = makeScene(3);
    s.activateTempMod(GLASS);
    expect(state(s)).toBe('2/2');
    expire(s);
    expect(state(s)).toBe('3/3');
    expect(s.tempModHpBonus).toBe(0);
  });

  it('does not expire before the shifted end time (pause shift)', () => {
    const s = makeScene(3);
    s.activateTempMod(STEEL);
    s.tempModEndsAt += 10_000; // AF-0070 shifts the end by the paused time
    s.updateTempMod(1000 + GIFT_MS + 1);
    expect(state(s)).toBe('4/4');
    s.updateTempMod(s.tempModEndsAt);
    expect(state(s)).toBe('3/3');
  });
});
