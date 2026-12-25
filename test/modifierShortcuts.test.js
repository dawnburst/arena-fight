import { beforeEach, describe, expect, it, vi } from 'vitest';

// AF-0232: these specs exercise the supported path; happy-dom has no fullscreen API.
Object.defineProperty(document, 'fullscreenEnabled', { value: true, configurable: true });

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Scenes: { Events: {} },
    Scale: { Events: {} },
    Display: {},
    Utils: {},
    Input: { Keyboard: {} },
    Math: {
      Wrap: (v, min, max) => ((((v - min) % (max - min)) + (max - min)) % (max - min)) + min,
      Clamp: (v, min, max) => Math.min(max, Math.max(min, v)),
    },
  };
  return { default: stub, ...stub };
});
vi.mock('../src/audio.js', () => ({
  enterBossMusic: vi.fn(),
  exitBossMusic: vi.fn(),
  playSfx: vi.fn(),
  preloadMusic: vi.fn(),
  preloadSfx: vi.fn(),
  syncMusic: vi.fn(),
}));
vi.mock('../src/save.js', () => ({ Save: { get: vi.fn(), set: vi.fn(), reset: vi.fn() } }));
const { toggleFullscreen } = vi.hoisted(() => ({ toggleFullscreen: vi.fn() }));
vi.mock('../src/viewport.js', async (importOriginal) => ({
  ...(await importOriginal()),
  toggleFullscreen,
}));

const { hasCommandModifier } = await import('../src/scenes/sceneUtils.js');
const { default: MainMenuScene } = await import('../src/scenes/MainMenuScene.js');
const { default: SettingsScene } = await import('../src/scenes/SettingsScene.js');
const { default: StoreScene } = await import('../src/scenes/StoreScene.js');
const { default: LoadoutScene } = await import('../src/scenes/LoadoutScene.js');
const { default: AchievementsScene } = await import('../src/scenes/AchievementsScene.js');
const { default: MonstersScene } = await import('../src/scenes/MonstersScene.js');
const { default: GameScene } = await import('../src/scenes/GameScene.js');
const { Save } = await import('../src/save.js');

const MODIFIERS = ['ctrlKey', 'metaKey', 'altKey'];
const key = (props) => ({ preventDefault: vi.fn(), repeat: false, ...props });

function stub(scene, names) {
  for (const n of names) scene[n] = vi.fn();
}

beforeEach(() => vi.clearAllMocks());

describe('hasCommandModifier (AF-0204)', () => {
  it.each([
    [{}, false],
    [{ shiftKey: true }, false],
    [{ ctrlKey: false, metaKey: false, altKey: false }, false],
    [{ ctrlKey: true }, true],
    [{ metaKey: true }, true],
    [{ altKey: true }, true],
    [{ ctrlKey: true, shiftKey: true }, true],
  ])('%j -> %s', (event, expected) => {
    expect(hasCommandModifier(event)).toBe(expected);
  });
});

describe.each(MODIFIERS)('menu shortcuts with %s held (AF-0204)', (modifier) => {
  // Presses each key with the modifier; nothing may be prevented or acted on.
  function expectIgnored(press, keys, spies) {
    for (const k of keys) {
      const event = key({ key: k, [modifier]: true });
      press(event);
      expect(event.preventDefault, k).not.toHaveBeenCalled();
      for (const spy of spies) expect(spy, k).not.toHaveBeenCalled();
    }
  }

  it('MainMenuScene', () => {
    const scene = new MainMenuScene();
    scene.scene = { start: vi.fn() };
    scene.actionIndex = 0;
    stub(scene, ['selectAction', 'activateAction']);
    expectIgnored(
      (e) => scene.onKey(e),
      ['s', 'n', 't', 'l', 'm', 'a', 'o', 'Enter', ' ', 'ArrowDown'],
      [scene.scene.start, scene.selectAction, scene.activateAction],
    );
  });

  it('SettingsScene', () => {
    const scene = new SettingsScene();
    scene.scene = { start: vi.fn() };
    scene.selectedIndex = 0;
    const actions = [
      'toggleMusic',
      'toggleSfx',
      'cycleTouchControls',
      'toggleFullscreenSetting',
      'applySelection',
      'select',
      'setSfxVolume',
      'setMusicVolume',
    ];
    stub(scene, actions);
    expectIgnored(
      (e) => scene.onKey(e),
      ['s', 'm', 't', 'f', 'b', 'Escape', 'Enter', ' ', 'ArrowDown', '=', '-'],
      [scene.scene.start, Save.set, ...actions.map((n) => scene[n])],
    );
  });

  it('StoreScene', () => {
    const scene = new StoreScene();
    scene.pendingBuy = null;
    scene.confirmReset = false;
    const actions = ['setResetPrompt', 'back', 'switchTab', 'moveSelection', 'tryBuy'];
    stub(scene, [...actions, 'confirmBuy', 'hideBuyConfirm', 'refresh']);
    const spies = [...actions, 'confirmBuy', 'hideBuyConfirm'].map((n) => scene[n]);
    const press = (e) => scene.onKey(e);
    expectIgnored(press, ['r', 'R', 'b', 'Enter', 'Tab', 'ArrowDown'], [...spies, Save.reset]);
    scene.pendingBuy = {};
    expectIgnored(press, ['y', 'n', 'Enter'], spies);
    scene.pendingBuy = null;
    scene.confirmReset = true;
    expectIgnored(press, ['y', 'n'], [...spies, Save.reset]);
  });

  it('LoadoutScene', () => {
    const scene = new LoadoutScene();
    const actions = ['back', 'startRun', 'moveSlot', 'cycle'];
    stub(scene, actions);
    expectIgnored(
      (e) => scene.onKey(e),
      ['a', 'd', 'w', 's', 'b', 'Enter', 'Escape'],
      actions.map((n) => scene[n]),
    );
  });

  it('AchievementsScene', () => {
    const scene = new AchievementsScene();
    scene.popup = null;
    const actions = ['openDetail', 'back', 'moveSelection', 'setCategory', 'closeDetail'];
    stub(scene, actions);
    scene.currentTiers = () => [1, 2, 3];
    const press = (e) => scene.onKey(e);
    const spies = actions.map((n) => scene[n]);
    expectIgnored(press, ['b', 'Enter', ' ', 'Tab', 'ArrowRight'], spies);
    scene.popup = {};
    expectIgnored(press, ['b', 'Escape'], spies);
  });

  it('MonstersScene', () => {
    const scene = new MonstersScene();
    const actions = ['back', 'openDemo', 'selectActive', 'openDetail'];
    stub(scene, actions);
    for (const mode of ['gallery', 'detail']) {
      scene.mode = mode;
      expectIgnored(
        (e) => scene.onKey(e),
        ['b', 'Escape', 'Enter', ' ', 'ArrowRight'],
        actions.map((n) => scene[n]),
      );
    }
  });

  it('GameScene F fullscreen', () => {
    const scene = { tutorial: null, paused: false, cheatPromptActive: false };
    expectIgnored(
      (e) => GameScene.prototype.onKeyDown.call(scene, e),
      ['f', 'F'],
      [toggleFullscreen],
    );
  });
});

describe('unmodified and Shift shortcuts still work (AF-0204)', () => {
  it.each([{ key: 's' }, { key: 'S', shiftKey: true }])('MainMenu %j opens the Store', (props) => {
    const scene = new MainMenuScene();
    scene.scene = { start: vi.fn() };
    const event = key(props);
    scene.onKey(event);
    expect(event.preventDefault).toHaveBeenCalled();
    expect(scene.scene.start).toHaveBeenCalledWith('StoreScene', expect.any(Object));
  });

  it('GameScene Shift+F toggles fullscreen', () => {
    const scene = { tutorial: null, paused: false, cheatPromptActive: false };
    GameScene.prototype.onKeyDown.call(scene, key({ key: 'F', shiftKey: true }));
    expect(toggleFullscreen).toHaveBeenCalledTimes(1);
  });

  it.each([
    { key: ']', ctrlKey: true, altKey: true },
    { key: '[', altKey: true },
  ])('Settings %j (AltGr / Option bracket) still steps SFX volume', (props) => {
    Save.get.mockReturnValue({ settings: { sfxVolume: 0.5 } });
    const scene = new SettingsScene();
    scene.setSfxVolume = vi.fn();
    scene.onKey(key(props));
    expect(scene.setSfxVolume).toHaveBeenCalledTimes(1);
  });

  it.each([
    { key: '[', metaKey: true },
    { key: ']', metaKey: true, altKey: true },
    { key: '[', ctrlKey: true },
  ])('Settings %j (browser back/forward) stays ignored', (props) => {
    const scene = new SettingsScene();
    scene.setSfxVolume = vi.fn();
    scene.onKey(key(props));
    expect(scene.setSfxVolume).not.toHaveBeenCalled();
  });
});
