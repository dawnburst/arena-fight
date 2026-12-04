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

// Chainable game-object fake: every method returns itself; setDepth records.
function makeObj() {
  const state = { depth: 0 };
  const proxy = new Proxy(state, {
    get(t, k) {
      if (k === 'depth') return t.depth;
      if (k === 'setDepth')
        return (d) => {
          t.depth = d;
          return proxy;
        };
      return () => proxy;
    },
  });
  return proxy;
}

describe('createHUD depth', () => {
  it('puts the 11 HUD elements at CFG.hud.depth, fill above its background', () => {
    const scene = {
      add: { text: makeObj, image: makeObj, rectangle: makeObj },
      arenaW: 800,
      arenaH: 600,
      touchMode: false,
      buildPauseMenu: () => {},
      createLoadoutIcons: () => {},
      layoutHud: () => {},
      updateHUD: () => {},
    };
    GameScene.prototype.createHUD.call(scene);
    const names = [
      'hudScore',
      'hudWave',
      'hudCombo',
      'hudWaveLeft',
      'waveBarBg',
      'hudCoins',
      'dashCdText',
      'hudWeapon',
      'shieldHud',
      'giftHud',
    ];
    for (const n of names) expect(scene[n].depth, n).toBe(CFG.hud.depth);
    expect(scene.waveBarFill.depth).toBeGreaterThan(CFG.hud.depth);
    expect(scene.waveBarFill.depth).toBeLessThan(20);
  });
});

describe('showWaveBanner styling', () => {
  it('draws at CFG.hud.depth with the configured stroke and shadow', () => {
    let style;
    const obj = makeObj();
    const scene = {
      arenaW: 800,
      waveBanner: null,
      add: {
        text: (_x, _y, _t, s) => {
          style = s;
          return obj;
        },
      },
      tweens: { add: () => {} },
    };
    GameScene.prototype.showWaveBanner.call(scene, 'WAVE 2');
    expect(obj.depth).toBe(CFG.hud.depth);
    expect(style.stroke).toBe(CFG.hud.waveBanner.stroke);
    expect(style.strokeThickness).toBe(CFG.hud.waveBanner.strokeThickness);
    expect(style.shadow.offsetY).toBe(CFG.hud.waveBanner.shadow.offsetY);
    expect(style.color).toBe('#ffffff');
  });
});
