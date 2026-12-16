import { afterEach, describe, expect, it, vi } from 'vitest';
import { buildRuntimeStats } from '../src/catalog.js';
import { CFG } from '../src/config.js';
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
  playSfx: () => {},
  preloadMusic: () => {},
  preloadSfx: () => {},
  syncMusic: () => {},
}));
vi.mock('../src/skins.js', () => ({ DEFAULT_SKIN_ID: 'default', getSkin: () => null }));

const WAVE = 4;
const BASE = CFG.store.waveClearBase + CFG.store.waveClearPerWave * WAVE;

function makeScene(luckyChance) {
  return {
    wave: WAVE,
    coinsThisRun: 0,
    runtime: { coinDropMult: 1, luckyChance },
    player: { sprite: { x: 0, y: 0 } },
    time: { now: 0 },
    showFloatingText: vi.fn(),
    updateHUD: vi.fn(),
    payWaveClearBonus: GameScene.prototype.payWaveClearBonus,
  };
}

afterEach(() => vi.restoreAllMocks());

describe('Lucky Charm wave-clear roll (AF-0104)', () => {
  it('lucky-charm sets luckyChance 0.3', () => {
    expect(buildRuntimeStats(['lucky-charm']).luckyChance).toBe(0.3);
  });

  it('luckyChance 0 never rolls and pays the plain bonus', () => {
    const wallet = vi.spyOn(Save, 'addToWallet').mockImplementation(() => {});
    const rnd = vi.spyOn(Math, 'random');
    const scene = makeScene(0);
    scene.payWaveClearBonus();
    expect(rnd).not.toHaveBeenCalled();
    expect(wallet).toHaveBeenCalledWith(BASE);
    expect(scene.coinsThisRun).toBe(BASE);
  });

  it('a winning roll (0.29 < 0.3) doubles the bonus', () => {
    const wallet = vi.spyOn(Save, 'addToWallet').mockImplementation(() => {});
    vi.spyOn(Math, 'random').mockReturnValue(0.29);
    const scene = makeScene(0.3);
    scene.payWaveClearBonus();
    expect(wallet).toHaveBeenCalledWith(BASE * 2);
    expect(scene.coinsThisRun).toBe(BASE * 2);
  });

  it('a losing roll (0.31) leaves the bonus alone', () => {
    const wallet = vi.spyOn(Save, 'addToWallet').mockImplementation(() => {});
    vi.spyOn(Math, 'random').mockReturnValue(0.31);
    const scene = makeScene(0.3);
    scene.payWaveClearBonus();
    expect(wallet).toHaveBeenCalledWith(BASE);
  });
});
