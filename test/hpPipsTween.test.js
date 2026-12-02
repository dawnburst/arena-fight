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
