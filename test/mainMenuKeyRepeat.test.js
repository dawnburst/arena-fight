import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    Scene: class {},
    Scenes: { Events: {} },
    Scale: { Events: {} },
    Display: {},
    Math: {
      Wrap: (v, min, max) => ((((v - min) % (max - min)) + (max - min)) % (max - min)) + min,
    },
  },
}));
vi.mock('../src/audio.js', () => ({ playSfx: vi.fn(), preloadSfx: vi.fn() }));

const { default: MainMenuScene } = await import('../src/scenes/MainMenuScene.js');

function makeScene() {
  const scene = new MainMenuScene();
  scene.gameOverData = { wave: 7, score: 100 };
  scene.playStartWave = 1;
  scene.actionIndex = 0;
  const action = vi.fn();
  scene.actions = [
    { action, color: 0xffffff },
    { action, color: 0xffffff },
    { action, color: 0xffffff },
  ];
  scene.actionViews = [];
  scene.input = { setDefaultCursor: vi.fn() };
  scene.scene = { start: vi.fn() };
  scene.activated = action;
  return scene;
}

const press = (scene, props) => {
  const event = { preventDefault: vi.fn(), ...props };
  scene.onKey(event);
  return event;
};

describe('MainMenuScene.onKey key repeat', () => {
  let scene;
  beforeEach(() => {
    scene = makeScene();
  });

  it.each([
    [{ key: 's' }],
    [{ key: 'a' }],
    [{ key: 'n' }],
    [{ key: 't' }],
    [{ key: 'l' }],
    [{ key: 'm' }],
    [{ key: 'o' }],
    [{ key: 'Enter' }],
    [{ key: ' ', code: 'Space' }],
  ])('ignores repeat %j but still prevents default', (props) => {
    const event = press(scene, { ...props, repeat: true });
    expect(scene.scene.start).not.toHaveBeenCalled();
    expect(scene.activated).not.toHaveBeenCalled();
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('arrow repeats still move the cursor', () => {
    const event = press(scene, { key: 'ArrowDown', repeat: true });
    expect(scene.actionIndex).toBe(1);
    expect(event.preventDefault).toHaveBeenCalled();
  });

  it('a non-repeat s opens the Store with game-over data', () => {
    press(scene, { key: 's', repeat: false });
    expect(scene.scene.start).toHaveBeenCalledWith(
      'StoreScene',
      expect.objectContaining({ returnScene: 'MainMenuScene', wave: 7 }),
    );
  });

  it('a non-repeat Enter activates the selected action', () => {
    press(scene, { key: 'Enter', repeat: false });
    expect(scene.activated).toHaveBeenCalledTimes(1);
  });
});
