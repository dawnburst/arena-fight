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
      updateHudScale() {
        this.hudScale = 1;
      },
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

describe('coin count outline', () => {
  it('draws hudCoins bold with a dark stroke of at most 2 px, same size and colour', () => {
    const styles = new Map();
    const scene = {
      add: {
        text: (_x, _y, _t, style) => {
          const obj = makeObj();
          styles.set(obj, style);
          return obj;
        },
        image: makeObj,
        rectangle: makeObj,
      },
      arenaW: 800,
      arenaH: 600,
      touchMode: false,
      buildPauseMenu: () => {},
      createLoadoutIcons: () => {},
      layoutHud: () => {},
      updateHudScale() {
        this.hudScale = 1;
      },
      updateHUD: () => {},
    };
    GameScene.prototype.createHUD.call(scene);
    const style = styles.get(scene.hudCoins);
    expect(style).toMatchObject({
      color: '#ffd54f',
      fontSize: '16px',
      fontStyle: 'bold',
      stroke: '#000000',
    });
    expect(style.strokeThickness).toBeGreaterThan(0);
    expect(style.strokeThickness).toBeLessThanOrEqual(2);
  });
});

describe('boss bar label styling', () => {
  it('outlines the boss name and phase label from CFG.boss.bar.label', () => {
    const styles = {};
    const scene = {
      add: {
        text: (_x, _y, _t, s) => {
          styles[s.fontSize] = s;
          return makeObj();
        },
        image: makeObj,
        rectangle: makeObj,
      },
      arenaW: 800,
      arenaH: 600,
      touchMode: false,
      buildPauseMenu: () => {},
      createLoadoutIcons: () => {},
      layoutHud: () => {},
      updateHudScale() {
        this.hudScale = 1;
      },
      updateHUD: () => {},
    };
    GameScene.prototype.createHUD.call(scene);
    const label = CFG.boss.bar.label;
    const name = styles['18px'];
    const pips = styles['13px'];
    expect(name.color).toBe('#ff5252');
    expect(name.stroke).toBe(label.stroke);
    expect(name.strokeThickness).toBe(label.strokeThickness);
    expect(name.shadow.offsetY).toBe(label.shadow.offsetY);
    expect(name.shadow.blur).toBe(label.shadow.blur);
    expect(pips.color).toBe('#ffd54f');
    expect(pips.stroke).toBe(label.stroke);
    expect(pips.strokeThickness).toBe(label.pipStrokeThickness);
    expect(pips.shadow.offsetY).toBe(label.shadow.offsetY);
    expect(pips.shadow.blur).toBe(label.shadow.blur);
  });
});

describe('showWaveBanner styling', () => {
  it('draws at CFG.hud.depth with the configured stroke and shadow', () => {
    let style;
    const obj = makeObj();
    const scene = {
      arenaW: 800,
      waveBanner: null,
      bannerArt: [],
      destroyBannerArt() {},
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
