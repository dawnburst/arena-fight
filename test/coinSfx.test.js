import { beforeEach, describe, expect, it, vi } from 'vitest';
import { playSfx } from '../src/audio.js';
import { Save } from '../src/save.js';
import GameScene from '../src/scenes/GameScene.js';

// Importing real Phaser needs a canvas (absent under happy-dom).
vi.mock('phaser', () => {
  class Scene {}
  const stub = { Scene, Math: {}, Display: {}, Utils: {} };
  return { default: stub, ...stub };
});
vi.mock('../src/audio.js', () => ({
  enterBossMusic: () => {},
  exitBossMusic: () => {},
  playSfx: vi.fn(),
  preloadMusic: () => {},
  preloadSfx: () => {},
  syncMusic: () => {},
}));
vi.mock('../src/skins.js', () => ({ DEFAULT_SKIN_ID: 'default', getSkin: () => null }));

function makeScene(tutorial) {
  return {
    tutorial,
    tutorialCoins: 0,
    coinsThisRun: 0,
    time: { now: 0 },
    player: { sprite: { x: 10, y: 20 } },
    showFloatingText: vi.fn(),
    updateHUD: vi.fn(),
    // AF-0234: the real chain and glint methods, with the state they read.
    coinChainState: { step: 0, lastAt: -1e9 },
    coinGlints: [],
    playCoinChain: GameScene.prototype.playCoinChain,
    spawnCoinGlint: vi.fn(),
  };
}

const pickup = (scene, value) => {
  const coin = { value, destroy: vi.fn() };
  GameScene.prototype.onPlayerCoin.call(scene, null, coin);
};

describe('coin pickup SFX plays once (AF-0053)', () => {
  beforeEach(() => {
    playSfx.mockClear();
    vi.restoreAllMocks();
    vi.spyOn(Save, 'addToWallet').mockImplementation(() => {});
  });

  it('normal coin plays exactly one coin sound', () => {
    const scene = makeScene(false);
    pickup(scene, 1);
    expect(playSfx.mock.calls.map((c) => c[1])).toEqual(['coin']);
    expect(scene.coinsThisRun).toBe(1);
    expect(Save.addToWallet).toHaveBeenCalledWith(1);
  });

  it('big coin plays exactly one coinBig and no coin', () => {
    const scene = makeScene(false);
    pickup(scene, 5);
    expect(playSfx.mock.calls.map((c) => c[1])).toEqual(['coinBig']);
    expect(scene.showFloatingText).toHaveBeenCalled();
  });

  it('tutorial coin plays one coin, counts the step, leaves wallet alone', () => {
    const scene = makeScene(true);
    pickup(scene, 1);
    expect(playSfx.mock.calls.map((c) => c[1])).toEqual(['coin']);
    expect(scene.tutorialCoins).toBe(1);
    expect(scene.coinsThisRun).toBe(0);
    expect(Save.addToWallet).not.toHaveBeenCalled();
  });
});
