import { beforeEach, describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

// AF-0291: the base arena background is hidden only while the boss overlay is fully
// opaque, and shown again before the overlay fades or is destroyed.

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
const quality = vi.hoisted(() => ({ low: false }));
vi.mock('../src/quality.js', async (importOriginal) => ({
  ...(await importOriginal()),
  isLowQuality: () => quality.low,
}));

function fakeImage(key) {
  const img = {
    texture: { key },
    visible: true,
    alpha: 1,
    destroyed: false,
    setTexture: () => img,
    setOrigin: () => img,
    setPosition: () => img,
    setScale: () => img,
    setDepth: () => img,
    setAlpha: (a) => {
      img.alpha = a;
      return img;
    },
    setVisible: (v) => {
      img.visible = v;
      return img;
    },
    destroy: () => {
      img.destroyed = true;
    },
  };
  return img;
}

function fakeScene() {
  const tweens = [];
  const scene = {
    bgImage: fakeImage('bg'),
    bossBgImage: null,
    bossBackgroundActive: false,
    playerRim: null,
    player: null,
    scale: { width: 800, height: 600 },
    textures: { get: () => ({ getSourceImage: () => ({ width: 800, height: 600 }) }) },
    add: { image: (_x, _y, key) => fakeImage(key) },
    tweens: {
      pending: tweens,
      killTweensOf: (t) => {
        for (let i = tweens.length - 1; i >= 0; i--) {
          if (tweens[i].targets === t) tweens.splice(i, 1);
        }
      },
      add: (cfg) => tweens.push(cfg),
    },
    showPlayerRim: () => {},
    hidePlayerRim: () => {},
  };
  // Runs the oldest pending tween to its end (alpha set, then onComplete).
  scene.finishTween = () => {
    const cfg = tweens.shift();
    cfg.targets.alpha = cfg.alpha;
    cfg.onComplete?.();
  };
  return scene;
}

const enter = (s) => GameScene.prototype.enterBossBackground.call(s);
const exit = (s, immediate) => GameScene.prototype.exitBossBackground.call(s, immediate);

beforeEach(() => {
  quality.low = false;
});

describe('boss background hides the covered base (AF-0291)', () => {
  it('Low: base hidden once the overlay is opaque, shown again on exit', () => {
    quality.low = true;
    const s = fakeScene();
    enter(s);
    expect(s.bossBgImage.alpha).toBe(1);
    expect(s.bgImage.visible).toBe(false);
    exit(s);
    expect(s.bgImage.visible).toBe(true);
    expect(s.bossBgImage).toBeNull();
  });

  it('High: base stays visible during the fade, hidden only after alpha 1', () => {
    const s = fakeScene();
    enter(s);
    expect(s.bossBgImage.alpha).toBe(0);
    expect(s.bgImage.visible).toBe(true);
    s.bossBgImage.alpha = 0.5;
    expect(s.bgImage.visible).toBe(true);
    s.finishTween();
    expect(s.bossBgImage.alpha).toBe(1);
    expect(s.bgImage.visible).toBe(false);
  });

  it('High: exit restores the base before the overlay fades out', () => {
    const s = fakeScene();
    enter(s);
    s.finishTween();
    exit(s);
    expect(s.bgImage.visible).toBe(true);
    expect(s.bossBgImage.alpha).toBe(1);
    s.finishTween();
    expect(s.bossBgImage).toBeNull();
    expect(s.bgImage.visible).toBe(true);
  });

  it('High: exiting during the cross-fade leaves the base visible', () => {
    const s = fakeScene();
    enter(s);
    s.bossBgImage.alpha = 0.4;
    exit(s);
    expect(s.bgImage.visible).toBe(true);
    s.finishTween();
    expect(s.bgImage.visible).toBe(true);
    expect(s.bossBgImage).toBeNull();
  });

  it('immediate exit (SHUTDOWN) restores the base', () => {
    const s = fakeScene();
    enter(s);
    s.finishTween();
    exit(s, true);
    expect(s.bgImage.visible).toBe(true);
    expect(s.bossBgImage).toBeNull();
  });

  it('re-entering while active keeps the invariant', () => {
    const s = fakeScene();
    enter(s);
    s.finishTween();
    enter(s);
    if (s.bossBgImage.alpha < 1) expect(s.bgImage.visible).toBe(true);
    while (s.tweens.pending.length) s.finishTween();
    expect(s.bgImage.visible).toBe(false);
    exit(s, true);
    expect(s.bgImage.visible).toBe(true);
  });

  it('re-entering a boss wave after a faded-out boss (CONTINUE) works again', () => {
    const s = fakeScene();
    enter(s);
    s.finishTween();
    exit(s);
    s.finishTween();
    enter(s);
    expect(s.bgImage.visible).toBe(true);
    s.finishTween();
    expect(s.bgImage.visible).toBe(false);
  });

  it('Low: re-entering after the overlay was destroyed hides the base again', () => {
    quality.low = true;
    const s = fakeScene();
    enter(s);
    exit(s);
    enter(s);
    expect(s.bgImage.visible).toBe(false);
  });
});
