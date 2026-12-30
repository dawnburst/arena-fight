import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import {
  coinGroupLayout,
  coinTexture,
  hasHudIcons,
  heartTexture,
  preloadHudIcons,
  shieldIconSize,
  shieldTexture,
} from '../src/hudIcons.js';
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

const textures = (present) => ({ exists: (k) => present && k === 'hud-icons' });

describe('hud icon sheet (AF-0251)', () => {
  it('picks frames 0/1/2/3 when the sheet exists', () => {
    const scene = { textures: textures(true) };
    expect(hasHudIcons(scene)).toBe(true);
    expect(heartTexture(scene, true)).toEqual(['hud-icons', 0]);
    expect(heartTexture(scene, false)).toEqual(['hud-icons', 1]);
    expect(shieldTexture(scene)).toEqual(['hud-icons', 2]);
    expect(coinTexture(scene)).toEqual(['hud-icons', 3]);
    expect(shieldIconSize(scene, 2)).toEqual([32, 32]);
  });

  it('keeps the generated textures and no coin icon when it is missing', () => {
    const scene = { textures: textures(false) };
    expect(hasHudIcons(scene)).toBe(false);
    expect(heartTexture(scene, true)).toEqual(['hp-heart']);
    expect(heartTexture(scene, false)).toEqual(['hp-heart-empty']);
    expect(shieldTexture(scene)).toEqual(['shield-icon']);
    expect(coinTexture(scene)).toBeNull();
    expect(shieldIconSize(scene, 1)).toEqual([14, 16]);
  });

  it('preloads a 28x28 spritesheet once', () => {
    const load = { spritesheet: vi.fn() };
    preloadHudIcons({ textures: textures(false), load });
    expect(load.spritesheet).toHaveBeenCalledTimes(1);
    expect(load.spritesheet.mock.calls[0][0]).toBe('hud-icons');
    expect(load.spritesheet.mock.calls[0][2]).toEqual({ frameWidth: 28, frameHeight: 28 });
    const done = { textures: textures(true), load: { spritesheet: vi.fn() } };
    preloadHudIcons(done);
    expect(done.load.spritesheet).not.toHaveBeenCalled();
  });

  it('centres the icon plus number group', () => {
    const { iconX, textX } = coinGroupLayout(400, 40, 22, 4);
    expect(iconX).toBe(400 - 33);
    expect(textX - 20).toBe(iconX + 26);
    expect(textX + 20 - 400).toBeCloseTo(400 - iconX, 5);
  });
});

function pipScene(present) {
  const makeImg = (key, frame) => {
    const img = { key, frame, tints: [] };
    img.setDisplaySize = () => img;
    img.setDepth = () => img;
    img.setAlpha = () => img;
    img.setTexture = (k, f) => {
      img.key = k;
      img.frame = f;
      return img;
    };
    img.setTint = (c) => {
      img.tints.push(c);
      return img;
    };
    return img;
  };
  const tweens = [];
  const scene = {
    textures: textures(present),
    runtime: { maxHp: 3 },
    player: { hp: 3 },
    hpPips: [],
    hpPipsX: 10,
    add: { image: (_x, _y, k, f) => makeImg(k, f) },
    tweens: { add: (c) => tweens.push(c), killTweensOf: () => {} },
    flashLostPip: GameScene.prototype.flashLostPip,
    renderHpPips: GameScene.prototype.renderHpPips,
  };
  return { scene, tweens };
}

describe('heart pips with the sheet', () => {
  it('use frames 0/1 and the same tints as before', () => {
    const { scene, tweens } = pipScene(true);
    const cfg = CFG.hud.hpPips;
    scene.renderHpPips();
    expect(scene.hpPips.map((p) => [p.key, p.frame])).toEqual([
      ['hud-icons', 0],
      ['hud-icons', 0],
      ['hud-icons', 0],
    ]);
    scene.player.hp = 1;
    scene.renderHpPips(); // pips 1 and 2 lost: flash colour, then the empty frame
    expect(scene.hpPips[1].tints.at(-1)).toBe(cfg.flashColor);
    expect(scene.hpPips[1].frame).toBe(0);
    for (const t of tweens) t.onComplete();
    expect(scene.hpPips[1].frame).toBe(1);
    expect(scene.hpPips[1].tints.at(-1)).toBe(cfg.fillColor);
    expect(scene.hpPips[0].frame).toBe(0);
  });

  it('use the generated textures when the sheet is missing', () => {
    const { scene } = pipScene(false);
    scene.renderHpPips();
    expect(scene.hpPips.map((p) => p.key)).toEqual(['hp-heart', 'hp-heart', 'hp-heart']);
    scene.player.hp = 0;
    scene.renderHpPips();
    expect(scene.hpPips.every((p) => p.key === 'hp-heart')).toBe(true); // flashing
  });
});
