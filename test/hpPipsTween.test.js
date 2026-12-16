import { describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

// Importing real Phaser needs a canvas (absent under happy-dom); the pip logic
// only needs GameScene to be a class.
vi.mock('phaser', () => {
  class Scene {}
  const stub = { Scene, Math: {}, Display: {}, Utils: {} };
  return { default: stub, ...stub };
});

// Stubbed so importing GameScene does not pull these (uncovered) modules into
// the coverage report.
vi.mock('../src/audio.js', () => ({
  enterBossMusic: () => {},
  exitBossMusic: () => {},
  playSfx: () => {},
  preloadMusic: () => {},
  preloadSfx: () => {},
  syncMusic: () => {},
}));
vi.mock('../src/skins.js', () => ({ DEFAULT_SKIN_ID: 'default', getSkin: () => null }));

// Realistic fakes: the tween manager stores tweens, killTweensOf really removes
// them, and a destroyed image throws on any further call (as Phaser does).
function makeImage() {
  const img = { destroyed: false, texture: null };
  const guard = () => {
    if (img.destroyed) throw new TypeError("Cannot read properties of null (reading 'setSize')");
  };
  img.setDisplaySize = () => {
    guard();
    return img;
  };
  img.setDepth = () => img;
  img.setTexture = (key) => {
    guard();
    img.texture = key;
    return img;
  };
  img.setTint = () => {
    guard();
    return img;
  };
  img.setAlpha = () => {
    guard();
    return img;
  };
  img.destroy = () => {
    img.destroyed = true;
  };
  return img;
}

function makeScene({ hp, maxHp }) {
  const tweens = [];
  const scene = {
    runtime: { maxHp },
    player: { hp },
    hpPips: [],
    hpPipsX: 10,
    add: { image: () => makeImage() },
    tweens: {
      add: (cfg) => {
        tweens.push(cfg);
      },
      killTweensOf: (target) => {
        for (let i = tweens.length - 1; i >= 0; i--) {
          if (tweens[i].targets === target) tweens.splice(i, 1);
        }
      },
    },
    flashLostPip: GameScene.prototype.flashLostPip,
    renderHpPips: GameScene.prototype.renderHpPips,
  };
  const completeTweens = () => {
    for (const t of tweens.splice(0)) t.onComplete?.();
  };
  return { scene, completeTweens };
}

describe('HP pip rebuild during a loss flash', () => {
  it('does not throw when maxHp grows while a lost-pip flash is pending', () => {
    const { scene, completeTweens } = makeScene({ hp: 3, maxHp: 3 });
    scene.renderHpPips();
    scene.player.hp = 2;
    scene.renderHpPips(); // flash starts on pip 2
    scene.runtime.maxHp = 4;
    scene.renderHpPips(); // rebuild destroys the flashing pip
    expect(() => completeTweens()).not.toThrow();

    expect(scene.hpPips).toHaveLength(4);
    scene.hpPips.forEach((pip, i) => {
      expect(pip.destroyed).toBe(false);
      expect(pip.texture).toBe(i < 2 ? 'hp-heart' : 'hp-heart-empty');
    });
  });
});

describe('HP pips follow hudScale', () => {
  it('rebuilds the row at the new scale on resize with no leftover pips', () => {
    const made = [];
    const { scene } = makeScene({ hp: 3, maxHp: 3 });
    scene.add.image = () => {
      const img = makeImage();
      img.setDisplaySize = (w) => {
        img.size = w;
        return img;
      };
      made.push(img);
      return img;
    };
    scene.hudScale = 1;
    scene.renderHpPips();
    expect(scene.hpPips.map((p) => p.size)).toEqual([16, 16, 16]);

    scene.hudScale = 1.6;
    scene.renderHpPips();
    expect(scene.hpPips).toHaveLength(3);
    expect(scene.hpPips.map((p) => p.size)).toEqual([25.6, 25.6, 25.6]);
    // Every pip from the 1x row was destroyed; only the 3 new ones remain alive.
    expect(made.filter((p) => !p.destroyed)).toHaveLength(3);
    expect(made.filter((p) => p.destroyed)).toHaveLength(3);
  });
});

describe('handleResize re-applies the touch HUD scale', () => {
  function makeResizeScene(displayHeight) {
    const calls = [];
    const scene = {
      touchMode: true,
      scale: { width: 1300, height: 600, displaySize: { height: displayHeight } },
      physics: { world: { setBounds: () => {} } },
      hpPips: [],
      player: { hp: 3 },
      runtime: { maxHp: 3 },
      hudWaveLeft: {
        setFontSize: (v) => calls.push(['left', v]),
        setStroke: (c, t) => calls.push(['stroke', c, t]),
      },
      shieldIcon: { setDisplaySize: (w, h) => calls.push(['icon', w, h]) },
      shieldHud: { setFontSize: (v) => calls.push(['shield', v]) },
      giftHud: { setFontSize: (v) => calls.push(['gift', v]) },
      layoutHud: () => calls.push(['layout']),
      renderHpPips: () => calls.push(['pips']),
      updateHudScale: GameScene.prototype.updateHudScale,
      applyHudScale: GameScene.prototype.applyHudScale,
      handleResize: GameScene.prototype.handleResize,
    };
    return { scene, calls };
  }

  it('rescales status text and re-renders pips when the displayed height changes', () => {
    const { scene, calls } = makeResizeScene(390);
    scene.handleResize();
    expect(scene.hudScale).toBeCloseTo(600 / 390, 6);
    expect(calls.find((c) => c[0] === 'stroke')[2]).toBeCloseTo(2 * (600 / 390), 6); // scaled on touch
    expect(calls.map((c) => c[0])).toEqual([
      'left',
      'stroke',
      'icon',
      'shield',
      'gift',
      'layout',
      'pips',
    ]);

    calls.length = 0;
    scene.scale.displaySize.height = 600;
    scene.handleResize();
    expect(scene.hudScale).toBe(1);
    expect(calls.find((c) => c[0] === 'left')[1]).toBe('12px');
    expect(calls.find((c) => c[0] === 'stroke')[2]).toBe(2); // CFG.hud.waveProgress.textStroke x 1
  });

  it('skips the text re-apply when the scale is unchanged', () => {
    const { scene, calls } = makeResizeScene(390);
    scene.handleResize();
    calls.length = 0;
    scene.handleResize();
    expect(calls.map((c) => c[0])).toEqual(['layout', 'pips']);
  });
});
