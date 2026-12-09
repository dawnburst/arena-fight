import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  getE2ERendererType,
  getE2ESeed,
  installE2ERandom,
  installTestHooks,
  isE2EEnabled,
  readMissingTextures,
} from '../src/testHooks.js';

// A minimal stand-in for the Phaser.Game instance the hook reads from.
function makeFakeGame() {
  const mainMenu = { scene: { key: 'MainMenuScene' } };
  return {
    scene: {
      getScenes: () => [mainMenu],
      getScene: () => null, // GameScene not running
    },
  };
}

describe('testHooks', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/');
    localStorage.clear();
  });

  afterEach(() => {
    window.__arena = undefined;
  });

  it('is disabled without the e2e flag', () => {
    expect(isE2EEnabled()).toBe(false);
    installTestHooks(makeFakeGame());
    expect(window.__arena).toBeUndefined();
  });

  it('treats e2e=0 / e2e=false as disabled', () => {
    window.history.replaceState({}, '', '/?e2e=0');
    expect(isE2EEnabled()).toBe(false);
    window.history.replaceState({}, '', '/?e2e=false');
    expect(isE2EEnabled()).toBe(false);
  });

  it('installs a read-only hook when ?e2e=1 is set', () => {
    window.history.replaceState({}, '', '/?e2e=1');
    expect(isE2EEnabled()).toBe(true);

    installTestHooks(makeFakeGame());

    expect(window.__arena.ready).toBe(true);
    expect(window.__arena.activeSceneKeys).toEqual(['MainMenuScene']);
    // GameScene is not active, so live state is null.
    expect(window.__arena.state).toBeNull();
    // The save snapshot is a defaulted object read through Save.
    expect(window.__arena.save).toMatchObject({ version: 5, wallet: 0 });
  });

  it('exposes errors, seed and control only in e2e mode', () => {
    window.history.replaceState({}, '', '/?e2e=1&seed=9');
    installTestHooks(makeFakeGame());
    expect(window.__arena.seed).toBe(9);
    expect(Array.isArray(window.__arena.errors)).toBe(true);
    expect(typeof window.__arena.control.startRun).toBe('function');
    // No GameScene is active, so scene-bound controls report false.
    expect(window.__arena.control.jumpToWave(5)).toBe(false);
    expect(window.__arena.control.input({ fire: true })).toBe(false);
    expect(window.__arena.control.drainEvents()).toEqual([]);
  });

  it('records console errors into the error buffer', () => {
    window.history.replaceState({}, '', '/?e2e=1');
    installTestHooks(makeFakeGame());
    console.error('boom');
    expect(window.__arena.errors.at(-1).msg).toContain('boom');
  });

  it('only reads a seed when e2e is on and the seed is numeric', () => {
    window.history.replaceState({}, '', '/?seed=5');
    expect(getE2ESeed()).toBeNull();
    window.history.replaceState({}, '', '/?e2e=1&seed=abc');
    expect(getE2ESeed()).toBeNull();
    window.history.replaceState({}, '', '/?e2e=1');
    expect(getE2ESeed()).toBeNull();
    window.history.replaceState({}, '', '/?e2e=1&seed=12');
    expect(getE2ESeed()).toBe(12);
  });

  it('seeds Math.random only when a seed is given', () => {
    const original = Math.random;
    window.history.replaceState({}, '', '/?e2e=1');
    expect(installE2ERandom()).toBe(false);
    expect(Math.random).toBe(original);
    window.history.replaceState({}, '', '/?e2e=1&seed=4');
    expect(installE2ERandom()).toBe(true);
    const a = Math.random();
    installE2ERandom();
    expect(Math.random()).toBe(a);
    Math.random = original;
  });

  it('startRun grants and equips the requested loadout', () => {
    window.history.replaceState({}, '', '/?e2e=1');
    const started = [];
    const game = makeFakeGame();
    game.scene.getScenes = () => [
      { scene: { key: 'MainMenuScene', start: (k, d) => started.push([k, d]) } },
    ];
    installTestHooks(game);
    window.__arena.control.startRun({
      loadout: { weapons: ['spread', null], mods: ['stride', null] },
      startWave: 10,
    });
    expect(started).toEqual([['GameScene', { startWave: 10 }]]);
    const save = window.__arena.save;
    expect(save.ownedWeapons).toContain('spread');
    expect(save.loadout.weapons).toEqual(['spread', null]);
    expect(save.loadout.mods).toEqual(['stride', null]);
  });

  it('startRun grants and equips a requested skin', () => {
    window.history.replaceState({}, '', '/?e2e=1');
    const game = makeFakeGame();
    game.scene.getScenes = () => [{ scene: { key: 'MainMenuScene', start: () => {} } }];
    installTestHooks(game);
    window.__arena.control.startRun({
      loadout: { weapons: ['pistol', null], mods: [null, null], skin: 'ninja' },
    });
    const save = window.__arena.save;
    expect(save.ownedSkins).toEqual(expect.arrayContaining(['default', 'ninja']));
    expect(save.loadout.skin).toBe('ninja');
  });
});

describe('readMissingTextures', () => {
  const sprite = (key, extra = {}) => ({
    type: 'Sprite',
    texture: { key },
    x: 1.4,
    y: 2.6,
    ...extra,
  });

  it('lists visible objects showing the placeholder, including inside containers', () => {
    const scene = {
      scene: { key: 'GameScene' },
      children: {
        list: [
          sprite('player-south-idle'),
          sprite('__MISSING', { name: 'player' }),
          sprite('__MISSING', { visible: false }),
          sprite('__MISSING', { alpha: 0 }),
          { type: 'Container', list: [sprite('__MISSING', { type: 'Image' })] },
        ],
      },
    };
    const game = { scene: { getScenes: () => [scene] } };
    expect(readMissingTextures(game)).toEqual([
      { scene: 'GameScene', type: 'Sprite', name: 'player', x: 1, y: 3 },
      { scene: 'GameScene', type: 'Image', name: '', x: 1, y: 3 },
    ]);
  });
});

describe('getE2ERendererType', () => {
  const P = { HEADLESS: 'h', CANVAS: 'c' };
  it('selects headless/canvas only in e2e mode', () => {
    window.history.replaceState({}, '', '/?renderer=canvas');
    expect(getE2ERendererType(P)).toBeNull();
    window.history.replaceState({}, '', '/?e2e=1&renderer=canvas');
    expect(getE2ERendererType(P)).toBe('c');
    window.history.replaceState({}, '', '/?e2e=1&renderer=headless');
    expect(getE2ERendererType(P)).toBe('h');
    window.history.replaceState({}, '', '/?e2e=1');
    expect(getE2ERendererType(P)).toBeNull();
  });
});
