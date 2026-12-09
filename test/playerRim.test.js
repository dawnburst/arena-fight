import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import { createPlayerRim, playerRimEnabled } from '../src/playerRim.js';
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

function fakeSprite() {
  const s = {
    x: 100,
    y: 200,
    depth: 5,
    scaleX: 0.78,
    scaleY: 0.78,
    flipX: false,
    flipY: false,
    alpha: 1,
    visible: true,
    texture: { key: 'player-south-idle' },
    frame: { name: '__BASE' },
    destroyed: false,
  };
  s.setDepth = (d) => {
    s.depth = d;
    return s;
  };
  s.setTexture = (k, f) => {
    s.texture = { key: k };
    s.frame = { name: f };
    return s;
  };
  s.setPosition = (x, y) => {
    s.x = x;
    s.y = y;
    return s;
  };
  s.setScale = (x, y) => {
    s.scaleX = x;
    s.scaleY = y;
    return s;
  };
  s.setFlip = (x, y) => {
    s.flipX = x;
    s.flipY = y;
    return s;
  };
  s.setAlpha = (a) => {
    s.alpha = a;
    return s;
  };
  s.setVisible = (v) => {
    s.visible = v;
    return s;
  };
  s.destroy = () => {
    s.destroyed = true;
  };
  return s;
}

function fakeScene() {
  const created = [];
  const canvases = {};
  const calls = [];
  const listeners = {};
  const ctx = {
    clearRect: () => {},
    drawImage: (...a) => calls.push(['drawImage', ...a]),
    fillRect: () => calls.push(['fillRect']),
    set fillStyle(v) {
      calls.push(['fillStyle', v]);
    },
    set globalCompositeOperation(v) {
      calls.push(['op', v]);
    },
  };
  return {
    created,
    listeners,
    events: {
      on: (e, f) => {
        listeners[e] = [...(listeners[e] || []), f];
      },
      off: (e, f) => {
        listeners[e] = (listeners[e] || []).filter((g) => g !== f);
      },
    },
    canvases,
    calls,
    textures: {
      exists: (k) => k in canvases,
      getFrame: () => ({ source: { image: {} }, cutX: 0, cutY: 0, cutWidth: 64, cutHeight: 64 }),
      createCanvas: (k) => {
        canvases[k] = { getContext: () => ctx, refresh: () => calls.push(['refresh']) };
        return canvases[k];
      },
    },
    add: {
      sprite: (x, y, key) => {
        const s = fakeSprite();
        s.x = x;
        s.y = y;
        s.texture = { key };
        created.push(s);
        return s;
      },
    },
  };
}

describe('config', () => {
  it('ships an enabled 1-2px rim distinct from shield/bullet/weak-point colours', () => {
    const r = CFG.boss.playerRim;
    expect(r.enabled).toBe(true);
    expect(r.thickness).toBeGreaterThanOrEqual(1);
    expect(r.thickness).toBeLessThanOrEqual(2);
    for (const c of [0x80d8ff, 0x40c4ff, CFG.bullet.bossColor, CFG.boss.weakPoint.color]) {
      expect(r.color).not.toBe(c);
    }
  });
});

describe('createPlayerRim', () => {
  it('builds 8 silhouette copies behind the player, offset by the thickness', () => {
    const scene = fakeScene();
    const player = fakeSprite();
    const rim = createPlayerRim(scene, player, { enabled: true, color: 0xff00ff, thickness: 2 });
    expect(scene.created).toHaveLength(8);
    for (const c of scene.created) {
      expect(c.texture.key).toBe('rim-ff00ff-player-south-idle');
      expect(c.depth).toBeLessThan(player.depth);
      expect(Math.max(Math.abs(c.x - 100), Math.abs(c.y - 200))).toBe(2);
    }
    // flat colour via source-in on a cached canvas (no tintFill: Canvas renderer safe)
    expect(scene.calls).toContainEqual(['op', 'source-in']);
    expect(scene.calls).toContainEqual(['fillStyle', '#ff00ff']);
    expect(Object.keys(scene.canvases)).toEqual(['rim-ff00ff-player-south-idle']);
    rim.destroy();
    expect(scene.created.every((c) => c.destroyed)).toBe(true);
  });

  it('follows the player frame, flip, position and alpha on sync()', () => {
    const scene = fakeScene();
    const player = fakeSprite();
    const rim = createPlayerRim(scene, player, { enabled: true, color: 1, thickness: 1 });
    player.setTexture('player-east-walk1', 'f');
    player.x = 300;
    player.y = 50;
    player.flipX = true;
    player.alpha = 0.3;
    rim.sync();
    for (const c of scene.created) {
      expect(c.texture.key).toBe('rim-000001-player-east-walk1');
      expect(Math.abs(c.x - 300)).toBeLessThanOrEqual(1);
      expect(Math.abs(c.y - 50)).toBeLessThanOrEqual(1);
      expect(c.flipX).toBe(true);
      expect(c.alpha).toBe(0.3);
    }
  });

  it('syncs on postupdate (after physics moves the body) and unhooks on destroy', () => {
    const scene = fakeScene();
    const player = fakeSprite();
    const rim = createPlayerRim(scene, player, { enabled: true, color: 1, thickness: 2 });
    expect(scene.listeners.postupdate).toHaveLength(1);
    // scene update ran, then physics postUpdate moved the sprite, then POST_UPDATE fires
    player.x = 340;
    for (const f of scene.listeners.postupdate) f();
    for (const c of scene.created) expect(Math.abs(c.x - 340)).toBeLessThanOrEqual(2);
    rim.destroy();
    expect(scene.listeners.postupdate).toHaveLength(0);
  });

  it('is null (nothing drawn) when disabled or zero thickness', () => {
    const scene = fakeScene();
    expect(createPlayerRim(scene, fakeSprite(), { enabled: false, color: 1, thickness: 2 })).toBe(
      null,
    );
    expect(createPlayerRim(scene, fakeSprite(), { enabled: true, color: 1, thickness: 0 })).toBe(
      null,
    );
    expect(scene.created).toHaveLength(0);
    expect(playerRimEnabled(undefined)).toBe(false);
  });
});

describe('GameScene rim lifecycle', () => {
  function makeScene() {
    const scene = fakeScene();
    scene.player = { sprite: fakeSprite() };
    scene.tweens = { killTweensOf: () => {}, add: () => {} };
    scene.bossBgImage = null;
    scene.showPlayerRim = GameScene.prototype.showPlayerRim;
    scene.hidePlayerRim = GameScene.prototype.hidePlayerRim;
    return scene;
  }

  it('shows on enter and hides on exit (fade and immediate)', () => {
    for (const immediate of [false, true]) {
      const scene = makeScene();
      scene.showPlayerRim();
      expect(scene.playerRim).not.toBeNull();
      expect(scene.created).toHaveLength(8);
      scene.showPlayerRim(); // idempotent
      expect(scene.created).toHaveLength(8);
      GameScene.prototype.exitBossBackground.call(scene, immediate);
      expect(scene.playerRim).toBeNull();
      expect(scene.bossBackgroundActive).toBe(false);
      expect(scene.created.every((c) => c.destroyed)).toBe(true);
    }
  });

  it('teardownBossState removes the rim, and the config switch skips it', () => {
    const scene = makeScene();
    scene.showPlayerRim();
    scene.exitBossBackground = GameScene.prototype.exitBossBackground;
    scene.clearBossShadow = () => {};
    scene.clearBossEffects = () => {};
    scene.bossShieldFill = { setVisible: () => {} };
    scene.bossName = { setVisible: () => {} };
    scene.bossPips = { setVisible: () => {} };
    scene.hideBossBar = () => {};
    scene.layoutLeftHud = () => {};
    GameScene.prototype.teardownBossState.call(scene);
    expect(scene.playerRim).toBeNull();

    const off = makeScene();
    const saved = CFG.boss.playerRim.enabled;
    CFG.boss.playerRim.enabled = false;
    try {
      off.showPlayerRim();
    } finally {
      CFG.boss.playerRim.enabled = saved;
    }
    expect(off.playerRim).toBeNull();
    expect(off.created).toHaveLength(0);
  });
});
