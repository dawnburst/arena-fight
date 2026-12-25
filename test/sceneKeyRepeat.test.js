import { beforeEach, describe, expect, it, vi } from 'vitest';

// AF-0232: these specs exercise the supported path; happy-dom has no fullscreen API.
Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });

vi.mock('phaser', () => ({
  default: {
    Scene: class {},
    Scenes: { Events: {} },
    Scale: { Events: {} },
    Display: {},
    Math: {
      Wrap: (v, min, max) => ((((v - min) % (max - min)) + (max - min)) % (max - min)) + min,
      Clamp: (v, min, max) => Math.min(max, Math.max(min, v)),
    },
  },
}));
vi.mock('../src/audio.js', () => ({
  playSfx: vi.fn(),
  preloadSfx: vi.fn(),
  preloadMusic: vi.fn(),
  syncMusic: vi.fn(),
}));

const { default: SettingsScene } = await import('../src/scenes/SettingsScene.js');
const { default: AchievementsScene } = await import('../src/scenes/AchievementsScene.js');
const { default: MonstersScene } = await import('../src/scenes/MonstersScene.js');
const { default: StoreScene } = await import('../src/scenes/StoreScene.js');
const { default: LoadoutScene } = await import('../src/scenes/LoadoutScene.js');

const key = (props, repeat = false) => ({ preventDefault: vi.fn(), repeat, ...props });

function stub(scene, names) {
  for (const n of names) scene[n] = vi.fn();
}

describe('SettingsScene.onKey key repeat (AF-0154)', () => {
  let scene;
  beforeEach(() => {
    scene = new SettingsScene();
    scene.selectedIndex = 0;
    scene.scene = { start: vi.fn() };
    stub(scene, [
      'toggleMusic',
      'toggleSfx',
      'cycleTouchControls',
      'toggleFullscreenSetting',
      'applySelection',
      'select',
      'setSfxVolume',
      'setMusicVolume',
    ]);
  });

  it.each([
    ['m', 'toggleMusic'],
    ['s', 'toggleSfx'],
    ['t', 'cycleTouchControls'],
    ['f', 'toggleFullscreenSetting'],
    ['Enter', 'applySelection'],
    [' ', 'applySelection'],
  ])('%s fires once, repeats ignored', (k, method) => {
    scene.onKey(key({ key: k }));
    scene.onKey(key({ key: k }, true));
    scene.onKey(key({ key: k }, true));
    expect(scene[method]).toHaveBeenCalledTimes(1);
  });

  it.each(['b', 'Escape'])('%s repeat does not leave the scene', (k) => {
    scene.onKey(key({ key: k }, true));
    expect(scene.scene.start).not.toHaveBeenCalled();
    scene.onKey(key({ key: k }));
    expect(scene.scene.start).toHaveBeenCalledTimes(1);
  });

  it('arrow repeats still move the selection', () => {
    scene.onKey(key({ key: 'ArrowDown' }, true));
    expect(scene.select).toHaveBeenCalledWith(1);
  });

  it('volume key repeats still change the volume', () => {
    scene.onKey(key({ key: '=' }, true));
    scene.onKey(key({ key: '-' }, true));
    expect(scene.setMusicVolume.mock.calls.length + scene.setSfxVolume.mock.calls.length).toBe(2);
  });
});

describe('AchievementsScene.onKey key repeat (AF-0154)', () => {
  let scene;
  beforeEach(() => {
    scene = new AchievementsScene();
    scene.popup = null;
    scene.selectedIndex = 0;
    scene.categoryIndex = 0;
    scene.scene = { start: vi.fn(), settings: { data: {} } };
    stub(scene, ['openDetail', 'back', 'moveSelection', 'setCategory']);
    scene.closeDetail = vi.fn(() => {
      scene.popup = null;
    });
    scene.currentTiers = () => [1, 2, 3];
  });

  it('Enter opens once; an Enter repeat is ignored', () => {
    scene.onKey(key({ key: 'Enter' }));
    scene.onKey(key({ key: 'Enter' }, true));
    expect(scene.openDetail).toHaveBeenCalledTimes(1);
  });

  it('an Enter repeat with the popup open leaves it open', () => {
    scene.popup = {};
    scene.onKey(key({ key: 'Enter' }, true));
    expect(scene.closeDetail).not.toHaveBeenCalled();
  });

  it('Escape closes the popup once and a repeat does not call back()', () => {
    scene.popup = {};
    scene.onKey(key({ key: 'Escape' }));
    scene.onKey(key({ key: 'Escape' }, true));
    expect(scene.closeDetail).toHaveBeenCalledTimes(1);
    expect(scene.back).not.toHaveBeenCalled();
  });

  it.each(['Escape', 'b'])('%s repeat does not call back()', (k) => {
    scene.onKey(key({ key: k }, true));
    expect(scene.back).not.toHaveBeenCalled();
    scene.onKey(key({ key: k }));
    expect(scene.back).toHaveBeenCalledTimes(1);
  });

  it('arrow and Tab repeats still navigate', () => {
    scene.onKey(key({ key: 'ArrowRight' }, true));
    scene.onKey(key({ key: 'ArrowDown' }, true));
    scene.onKey(key({ key: 'Tab' }, true));
    expect(scene.moveSelection).toHaveBeenCalledTimes(2);
    expect(scene.setCategory).toHaveBeenCalledWith(1);
  });
});

describe('StoreScene.onKey key repeat (AF-0154)', () => {
  let scene;
  beforeEach(() => {
    scene = new StoreScene();
    scene.pendingBuy = null;
    scene.confirmReset = false;
    scene.scene = { start: vi.fn() };
    stub(scene, [
      'tryBuy',
      'back',
      'setResetPrompt',
      'confirmBuy',
      'hideBuyConfirm',
      'moveSelection',
      'switchTab',
      'refresh',
    ]);
  });

  it('Enter calls tryBuy once; repeats ignored', () => {
    scene.onKey(key({ key: 'Enter' }));
    scene.onKey(key({ key: 'Enter' }, true));
    expect(scene.tryBuy).toHaveBeenCalledTimes(1);
  });

  it('R and B/Escape ignore repeats', () => {
    for (const k of ['r', 'R', 'b', 'B', 'Escape']) scene.onKey(key({ key: k }, true));
    expect(scene.setResetPrompt).not.toHaveBeenCalled();
    expect(scene.back).not.toHaveBeenCalled();
    scene.onKey(key({ key: 'r' }));
    scene.onKey(key({ key: 'Escape' }));
    expect(scene.setResetPrompt).toHaveBeenCalledTimes(1);
    expect(scene.back).toHaveBeenCalledTimes(1);
  });

  it('buy prompt keys ignore repeats', () => {
    scene.pendingBuy = {};
    for (const k of ['y', 'Y', 'Enter', 'n', 'N', 'Escape']) scene.onKey(key({ key: k }, true));
    expect(scene.confirmBuy).not.toHaveBeenCalled();
    expect(scene.hideBuyConfirm).not.toHaveBeenCalled();
    scene.onKey(key({ key: 'y' }));
    scene.onKey(key({ key: 'n' }));
    expect(scene.confirmBuy).toHaveBeenCalledTimes(1);
    expect(scene.hideBuyConfirm).toHaveBeenCalledTimes(1);
  });

  it('reset prompt keys ignore repeats', () => {
    scene.confirmReset = true;
    for (const k of ['y', 'Y', 'n', 'N', 'Escape']) scene.onKey(key({ key: k }, true));
    expect(scene.setResetPrompt).not.toHaveBeenCalled();
    scene.onKey(key({ key: 'n' }));
    expect(scene.setResetPrompt).toHaveBeenCalledWith(false);
  });

  it('arrow and Tab repeats still navigate', () => {
    scene.onKey(key({ key: 'ArrowDown' }, true));
    scene.onKey(key({ key: 'Tab' }, true));
    expect(scene.moveSelection).toHaveBeenCalledWith(1);
    expect(scene.switchTab).toHaveBeenCalledWith(1);
  });
});

describe('MonstersScene.onKey key repeat (AF-0158)', () => {
  let scene;
  beforeEach(() => {
    scene = new MonstersScene();
    scene.back = vi.fn();
    scene.openDemo = vi.fn();
    scene.selectActive = vi.fn();
  });

  it.each(['gallery', 'bossGallery', 'detail'])('%s: B/Escape repeats do nothing', (mode) => {
    scene.mode = mode;
    ['b', 'Escape'].forEach((k, i) => {
      scene.onKey(key({ key: k }, true));
      expect(scene.back).toHaveBeenCalledTimes(i);
      scene.onKey(key({ key: k }));
      expect(scene.back).toHaveBeenCalledTimes(i + 1);
    });
  });

  it('arrow repeats still move the cursor', () => {
    scene.mode = 'gallery';
    scene.onKey(key({ key: 'ArrowRight' }, true));
    expect(scene.selectActive).toHaveBeenCalledWith('right');
  });
});

describe('MonstersScene grid activate key repeat (AF-0198)', () => {
  let scene;
  beforeEach(() => {
    scene = new MonstersScene();
    const bosses = { entries: [{ id: 'warden' }], index: 0 };
    const main = { entries: [{ id: 'swarmer' }, { bossesTile: true }], index: 0 };
    scene.mode = 'gallery';
    scene.mainGrid = main;
    scene.bossGrid = bosses;
    scene.activeGrid = main;
    scene.showBossGallery = vi.fn(() => {
      scene.mode = 'bossGallery';
      scene.activeGrid = bosses;
    });
    scene.openDetail = vi.fn(() => {
      scene.mode = 'detail';
    });
    scene.openDemo = vi.fn();
    scene.selectActive = vi.fn();
  });

  it.each([
    { key: 'Enter' },
    { key: ' ', code: 'Space' },
  ])('held %j on the BOSSES tile stops at the boss grid', (props) => {
    scene.mainGrid.index = 1;
    scene.onKey(key(props));
    scene.onKey(key(props, true));
    expect(scene.mode).toBe('bossGallery');
    expect(scene.openDetail).not.toHaveBeenCalled();
  });

  it('a non-repeat Enter on a card opens its detail', () => {
    scene.onKey(key({ key: 'Enter' }));
    expect(scene.openDetail).toHaveBeenCalledWith({ id: 'swarmer' }, 'gallery');
  });

  it.each(['ArrowRight', 'ArrowDown'])('%s repeats still move the cursor', (k) => {
    scene.onKey(key({ key: k }, true));
    expect(scene.selectActive).toHaveBeenCalledWith(k.slice(5).toLowerCase());
  });
});

describe('LoadoutScene.onKey key repeat (AF-0203)', () => {
  let scene;
  beforeEach(() => {
    scene = new LoadoutScene();
    stub(scene, ['back', 'startRun', 'moveSlot', 'cycle']);
  });

  it('an Enter carried over from the menu does not start the run; a fresh Enter does', () => {
    scene.onKey(key({ key: 'Enter' }, true));
    scene.onKey(key({ key: 'Enter' }, true));
    expect(scene.startRun).not.toHaveBeenCalled();
    scene.onKey(key({ key: 'Enter' }));
    expect(scene.startRun).toHaveBeenCalledTimes(1);
  });

  it.each(['b', 'B', 'Escape'])('%s repeat does not call back()', (k) => {
    scene.onKey(key({ key: k }, true));
    expect(scene.back).not.toHaveBeenCalled();
    scene.onKey(key({ key: k }));
    expect(scene.back).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['ArrowUp', 'moveSlot', -1],
    ['w', 'moveSlot', -1],
    ['ArrowDown', 'moveSlot', 1],
    ['s', 'moveSlot', 1],
    ['ArrowLeft', 'cycle', -1],
    ['a', 'cycle', -1],
    ['ArrowRight', 'cycle', 1],
    ['d', 'cycle', 1],
  ])('%s repeats still act', (k, method, dir) => {
    scene.onKey(key({ key: k }, true));
    expect(scene[method]).toHaveBeenCalledWith(dir);
  });
});
