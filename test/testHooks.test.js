import TimeStep from 'phaser/src/core/TimeStep.js';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getE2EFpsConfig,
  getE2ERendererType,
  getE2ESeed,
  installE2ERandom,
  installTestHooks,
  isE2EEnabled,
  opaqueCentroid,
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
    expect(window.__arena.save).toMatchObject({ version: 6, wallet: 0 });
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
  const P = { HEADLESS: 'h', CANVAS: 'c', WEBGL: 'w' };
  it('selects headless/canvas only in e2e mode', () => {
    window.history.replaceState({}, '', '/?renderer=canvas');
    expect(getE2ERendererType(P)).toBeNull();
    window.history.replaceState({}, '', '/?e2e=1&renderer=canvas');
    expect(getE2ERendererType(P)).toBe('c');
    window.history.replaceState({}, '', '/?e2e=1&renderer=headless');
    expect(getE2ERendererType(P)).toBe('h');
    window.history.replaceState({}, '', '/?e2e=1&renderer=webgl');
    expect(getE2ERendererType(P)).toBe('w');
    window.history.replaceState({}, '', '/?e2e=1&renderer=auto');
    expect(getE2ERendererType(P)).toBeNull();
    window.history.replaceState({}, '', '/?e2e=1');
    expect(getE2ERendererType(P)).toBeNull();
  });
});

describe('getE2EFpsConfig (AF-0224)', () => {
  const at = (query) => {
    window.history.replaceState({}, '', `/${query}`);
    return getE2EFpsConfig();
  };

  it('is off without the e2e flag', () => {
    expect(at('')).toBeNull();
    expect(at('?fps=30')).toBeNull();
    expect(at('?e2e=0&fps=30')).toBeNull();
  });

  it('is off in e2e mode unless fps is asked for', () => {
    expect(at('?e2e=1')).toBeNull();
    expect(at('?e2e=1&seed=7&renderer=canvas')).toBeNull();
  });

  // Phaser's limiter waits for whole animation frames until the added time
  // reaches 1000/limit, so this runs its real code on the config we hand it.
  const stepsPerSecond = (config, frameMs) => {
    const loop = new TimeStep({}, config);
    let steps = 0;
    loop.callback = () => steps++;
    loop.deltaHistory = Array(loop.deltaSmoothingMax).fill(frameMs);
    for (let i = 1; i <= 600; i++) loop.stepLimitFPS(i * frameMs);
    return (steps / (600 * frameMs)) * 1000;
  };

  it('steps every second frame for fps=30, on a 60 Hz display and the fake clock', () => {
    const config = at('?e2e=1&fps=30');
    expect(stepsPerSecond(config, 1000 / 60)).toBeCloseTo(30, 0);
    expect(stepsPerSecond(config, 16)).toBeCloseTo(31.25, 0); // Playwright's clock
  });

  it('ignores a value that is not a positive whole number', () => {
    for (const bad of ['', '0', '-30', 'abc', '30abc', '29.5']) {
      expect(at(`?e2e=1&fps=${bad}`), bad).toBeNull();
    }
  });
});

describe('AF-0112 player body hooks', () => {
  function install(gs) {
    window.history.replaceState({}, '', '/?e2e=1');
    installTestHooks({ scene: { getScenes: () => [], getScene: () => gs } });
    return window.__arena;
  }
  afterEach(() => {
    window.__arena = undefined;
    vi.restoreAllMocks();
  });

  it('opaqueCentroid averages only pixels with alpha above 32', () => {
    // 4x2 frame: opaque at (1,0) and (3,1); (0,0) is faint (alpha 32) and ignored.
    const px = new Uint8ClampedArray(4 * 2 * 4);
    px[(0 * 4 + 1) * 4 + 3] = 255;
    px[(1 * 4 + 3) * 4 + 3] = 33;
    px[(0 * 4 + 0) * 4 + 3] = 32;
    expect(opaqueCentroid(px, 4, 2)).toEqual({ x: 2.5, y: 1 });
  });

  it('showPhysicsDebug returns false without a running GameScene', () => {
    expect(install(null).showPhysicsDebug()).toBe(false);
    const inactive = { scene: { isActive: () => false } };
    expect(install(inactive).showPhysicsDebug()).toBe(false);
  });

  it('showPhysicsDebug creates the debug graphic once and turns drawing on', () => {
    const world = { drawDebug: false, debugGraphic: null, createDebugGraphic: vi.fn() };
    world.createDebugGraphic.mockImplementation(() => {
      world.debugGraphic = {};
    });
    const gs = { scene: { isActive: () => true }, physics: { world } };
    const arena = install(gs);
    expect(arena.showPhysicsDebug()).toBe(true);
    expect(arena.showPhysicsDebug()).toBe(true);
    expect(world.drawDebug).toBe(true);
    expect(world.createDebugGraphic).toHaveBeenCalledTimes(1);
  });

  it('playerBodyProbe returns null without a scene or player body', () => {
    expect(install(null).playerBodyProbe()).toBeNull();
    const noBody = { scene: { isActive: () => true }, player: { sprite: {} } };
    expect(install(noBody).playerBodyProbe()).toBeNull();
  });

  it('playerBodyProbe compares body centre to the drawn centroid and holds facing', () => {
    // 4x4 frame with one opaque pixel at (3,1): centroid (3.5, 1.5).
    const px = new Uint8ClampedArray(4 * 4 * 4);
    px[(1 * 4 + 3) * 4 + 3] = 255;
    const img = { width: 4, height: 4 };
    const ctx = { drawImage: vi.fn(), getImageData: () => ({ data: px }) };
    const canvas = { getContext: () => ctx };
    const realCreate = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tag) =>
      tag === 'canvas' ? canvas : realCreate(tag),
    );
    const sprite = {
      x: 100,
      y: 200,
      scaleX: 2,
      scaleY: 2,
      setTexture: vi.fn(),
      texture: { getSourceImage: () => img },
      body: { center: { x: 101, y: 198 }, updateCenter: vi.fn() },
    };
    const gs = {
      scene: { isActive: () => true },
      player: { sprite, facing: 'north' },
      playerFrameKey: vi.fn((f, p) => `${f}-${p}`),
    };
    const out = install(gs).playerBodyProbe('east', 'walk');
    expect(gs.player.facing).toBe('east');
    expect(gs.playerFrameKey).toHaveBeenCalledWith('east', 'walk');
    expect(sprite.setTexture).toHaveBeenCalledWith('east-walk');
    expect(sprite.body.updateCenter).toHaveBeenCalled();
    expect(canvas.width).toBe(4);
    // drawn = sprite + (centroid - size/2) * scale
    expect(out).toEqual({ bodyX: 101, bodyY: 198, drawnX: 103, drawnY: 199 });
  });
});

describe('AF-0225 renderer staging hooks', () => {
  beforeEach(() => window.history.replaceState({}, '', '/?e2e=1'));
  afterEach(() => {
    window.__arena = undefined;
    window.history.replaceState({}, '', '/');
  });

  const install = (gs) => {
    installTestHooks({ scene: { getScenes: () => [], getScene: () => gs } });
    return window.__arena.control;
  };

  const makeScene = () => {
    const list = [];
    const gs = {
      scene: { isActive: () => true, pause: vi.fn(), resume: vi.fn() },
      time: { now: 1000 },
      enemies: { getChildren: () => list },
      applyDamageTint: vi.fn(),
      createTank: () =>
        list.push({
          active: true,
          hp: 8,
          maxHp: 8,
          tintTopLeft: 0xff0000,
          clearTint: vi.fn(),
          getBounds: () => ({ x: 1, y: 2, width: 3, height: 4 }),
        }),
      createNothing: () => {},
    };
    return { gs, list };
  };

  it('report false (or nothing) without a GameScene', () => {
    const control = install(null);
    expect(control.holdSpawns()).toBe(false);
    expect(control.spawnFoe('Tank', 0, 0)).toBe(false);
    expect(control.foes()).toEqual([]);
    expect(control.freeze()).toBe(false);
  });

  it('holdSpawns removes the spawn timer and leaves the wave open', () => {
    const remove = vi.fn();
    const gs = { scene: { isActive: () => true }, activeSpawnEvent: { remove }, pendingSpawns: 4 };
    expect(install(gs).holdSpawns()).toBe(true);
    expect(remove).toHaveBeenCalledWith(false);
    expect(gs.activeSpawnEvent).toBeNull();
    expect(gs.pendingSpawns).toBe(4);
  });

  it('spawnFoe holds the warning flash or halves hp, as asked', () => {
    const { gs, list } = makeScene();
    const control = install(gs);
    expect(control.spawnFoe('Tank', 5, 6)).toBe(true);
    expect(control.spawnFoe('Tank', 5, 6, { windup: true, hurt: true })).toBe(true);
    expect(list[0]).toMatchObject({ isProbe: true, hp: 8 });
    expect(list[0].windupEndsAt).toBeUndefined();
    expect(list[1]).toMatchObject({ isProbe: true, hp: 4, windupEndsAt: 601_000 });
    expect(gs.applyDamageTint).toHaveBeenCalledExactlyOnceWith(list[1]);
    expect(control.spawnFoe('Nothing', 0, 0)).toBe(false);
  });

  it('foes lists the staged enemies and can clear their tints', () => {
    const { gs, list } = makeScene();
    const control = install(gs);
    control.spawnFoe('Tank', 0, 0);
    gs.createTank(); // a natural spawn is not listed
    expect(control.foes()).toMatchObject([{ tint: 0xff0000, fill: false, x: 1, y: 2, w: 3, h: 4 }]);
    expect(list[0].clearTint).not.toHaveBeenCalled();
    control.foes({ clear: true });
    expect(list[0].clearTint).toHaveBeenCalledOnce();
  });

  it('freeze pauses and resumes the scene', () => {
    const { gs } = makeScene();
    const control = install(gs);
    control.freeze();
    expect(gs.scene.pause).toHaveBeenCalledOnce();
    control.freeze(false);
    expect(gs.scene.resume).toHaveBeenCalledOnce();
  });
});

describe('AF-0225 castBossPower', () => {
  beforeEach(() => window.history.replaceState({}, '', '/?e2e=1'));
  afterEach(() => {
    window.__arena = undefined;
    window.history.replaceState({}, '', '/');
  });

  const install = (gs) => {
    installTestHooks({ scene: { getScenes: () => [], getScene: () => gs } });
    return window.__arena.control;
  };

  it('casts through the scene, and winds the charge up itself', () => {
    const gs = {
      scene: { isActive: () => true },
      time: { now: 1000 },
      boss: {},
      castBossPower: vi.fn(),
    };
    const control = install(gs);
    expect(control.castBossPower('nova')).toBe(true);
    expect(gs.castBossPower).toHaveBeenCalledExactlyOnceWith(gs.boss, 'nova', 1000);
    expect(control.castBossPower('charge')).toBe(true);
    expect(gs.boss.chargeWindupUntil).toBeGreaterThan(1000);
    expect(gs.castBossPower).toHaveBeenCalledOnce();
  });

  it('reports false without a boss', () => {
    expect(install({ scene: { isActive: () => true } }).castBossPower('nova')).toBe(false);
  });
});

describe('AF-0230 step counter', () => {
  afterEach(() => {
    window.__arena = undefined;
    window.history.replaceState({}, '', '/');
  });

  it('counts game steps, not browser frames', () => {
    window.history.replaceState({}, '', '/?e2e=1');
    const handlers = {};
    const events = {
      on: (name, fn) => {
        handlers[name] = fn;
      },
    };
    installTestHooks({ ...makeFakeGame(), events, loop: { frame: 99 } });
    expect(window.__arena.steps).toBe(0);
    handlers.poststep();
    handlers.poststep();
    expect(window.__arena.steps).toBe(2);
  });
});

describe('AF-0228 refillPlayerHp', () => {
  beforeEach(() => window.history.replaceState({}, '', '/?e2e=1'));
  afterEach(() => {
    window.__arena = undefined;
    window.history.replaceState({}, '', '/');
  });

  it('refills to runtime.maxHp, finite, and stays finite after a hit', () => {
    const gs = {
      scene: { isActive: () => true },
      runtime: { maxHp: 5 },
      player: { hp: 5 }, // the player has no maxHp field of its own
    };
    installTestHooks({ scene: { getScenes: () => [], getScene: () => gs } });
    gs.player.hp -= 2;
    expect(window.__arena.control.refillPlayerHp()).toBe(true);
    expect(gs.player.hp).toBe(gs.runtime.maxHp);
    expect(Number.isFinite(gs.player.hp)).toBe(true);
    gs.player.hp -= 1;
    expect(Number.isFinite(gs.player.hp)).toBe(true);
  });
});

describe('AF-0249 probeShieldStar', () => {
  beforeEach(() => window.history.replaceState({}, '', '/?e2e=1'));
  afterEach(() => {
    window.__arena = undefined;
    window.history.replaceState({}, '', '/');
  });

  const install = (gs) => {
    installTestHooks({ scene: { getScenes: () => [], getScene: () => gs } });
    return window.__arena.control;
  };

  it('reports the drawn path centre next to the body centre', () => {
    const star = {
      x: 0,
      y: 0,
      rotation: Math.PI / 2,
      scaleX: 2,
      scaleY: 2,
      displayOriginX: 0,
      displayOriginY: 0,
      geom: { points: [{ x: 1, y: 0 }] },
      pulseTween: { stop: vi.fn() },
      rotateTween: { stop: vi.fn() },
      body: {
        center: { x: 5, y: 6 },
        halfWidth: 14,
        reset: vi.fn(),
        updateFromGameObject: vi.fn(),
      },
      setPosition(x, y) {
        this.x = x;
        this.y = y;
        return this;
      },
      setAngle: () => star,
      setScale: () => star,
      getBounds: () => ({ centerX: 7, centerY: 8 }),
    };
    const gs = {
      scene: { isActive: () => true },
      despawnShieldBonus: vi.fn(),
      spawnShieldBonus: vi.fn(() => {
        gs.shieldPickup = star;
      }),
    };
    const m = install(gs).probeShieldStar(10, 20, 90, 2);
    expect(star.pulseTween.stop).toHaveBeenCalled();
    expect(m.bodyX).toBe(5);
    expect(m.drawnX).toBeCloseTo(10);
    expect(m.drawnY).toBeCloseTo(22);
    expect(m.boundsX).toBe(7);
  });

  it('reports null without a scene or a star', () => {
    expect(install(null).probeShieldStar(0, 0)).toBeNull();
    const gs = { scene: { isActive: () => true }, despawnShieldBonus() {}, spawnShieldBonus() {} };
    expect(install(gs).probeShieldStar(0, 0)).toBeNull();
  });
});

describe('AF-0285 tween-leak staging hooks', () => {
  beforeEach(() => window.history.replaceState({}, '', '/?e2e=1'));
  afterEach(() => {
    window.__arena = undefined;
    window.history.replaceState({}, '', '/');
  });

  const install = (gs) => {
    installTestHooks({ scene: { getScenes: () => [], getScene: () => gs } });
    return window.__arena.control;
  };

  it('report false (or null) without a GameScene', () => {
    const control = install(null);
    expect(control.spawnLeakShots(1)).toBe(false);
    expect(control.spawnLeakCoins(1)).toBe(false);
    expect(control.clearBossShots()).toBe(false);
    expect(control.tweenAudit()).toBeNull();
  });

  it('stages shots and coins, and audits destroyed-target tweens', () => {
    const coin = {};
    const live = { scene: {}, active: true };
    const deadShot = { scene: null, active: false, sourceType: 'probe' };
    const deadCoin = { scene: {}, active: false, value: 5 };
    const deadOther = { scene: null, active: false };
    const pulse = (...targets) => ({ targets, isInfinite: true, data: [] });
    const gs = {
      scene: { isActive: () => true },
      time: { now: 5 },
      player: { sprite: { x: 100, y: 200 } },
      fireEnemyShot: vi.fn(),
      spawnBigCoin: vi.fn(),
      clearBossProjectiles: vi.fn(),
      coins: { getChildren: () => [coin], countActive: () => 2 },
      enemyProjectiles: { countActive: () => 3 },
      tweens: {
        getTweens: () => [
          pulse(live),
          pulse(deadShot),
          pulse(deadCoin),
          { targets: [deadOther], data: [{ repeat: 0 }] },
        ],
      },
    };
    const control = install(gs);
    expect(control.spawnLeakShots(2, { atPlayer: true })).toBe(true);
    expect(gs.fireEnemyShot).toHaveBeenCalledTimes(2);
    expect(gs.fireEnemyShot.mock.calls[0][0]).toMatchObject({ x: 100, y: 200 });
    expect(control.spawnLeakCoins(2, { lifeMs: 50 })).toBe(true);
    expect(gs.spawnBigCoin).toHaveBeenCalledTimes(2);
    expect(coin.lifeMs).toBe(50);
    expect(control.clearBossShots()).toBe(true);
    expect(gs.clearBossProjectiles).toHaveBeenCalledWith(true);
    expect(control.tweenAudit()).toEqual({
      total: 4,
      orphans: 3,
      infiniteOrphans: 2,
      kinds: ['shot', 'coin', 'Object'],
      shots: 3,
      coins: 2,
    });
  });
});
