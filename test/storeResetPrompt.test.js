import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: { Scene: class {}, Scenes: { Events: {} }, Scale: { Events: {} }, Display: {} },
}));
vi.mock('../src/save.js', () => ({ Save: { reset: vi.fn() } }));

const { default: StoreScene } = await import('../src/scenes/StoreScene.js');
const { Save } = await import('../src/save.js');

const part = () => ({
  visible: false,
  setVisible(v) {
    this.visible = v;
    return this;
  },
});

function makeScene() {
  const scene = new StoreScene();
  scene.confirmBackdrop = part();
  scene.confirmText = part();
  scene.confirmReset = false;
  scene.refresh = vi.fn();
  return scene;
}

const key = (scene, k) => scene.onKey({ key: k });
const shown = (s) => [s.confirmBackdrop.visible, s.confirmText.visible];

describe('Store reset prompt', () => {
  let scene;
  beforeEach(() => {
    Save.reset.mockClear();
    scene = makeScene();
  });

  it('R shows the backdrop and text together', () => {
    key(scene, 'r');
    expect(shown(scene)).toEqual([true, true]);
    expect(Save.reset).not.toHaveBeenCalled();
  });

  it.each(['n', 'N', 'Escape'])('%s hides both without resetting', (k) => {
    key(scene, 'R');
    key(scene, k);
    expect(shown(scene)).toEqual([false, false]);
    expect(Save.reset).not.toHaveBeenCalled();
  });

  it('Y resets, hides both and refreshes', () => {
    key(scene, 'r');
    key(scene, 'y');
    expect(Save.reset).toHaveBeenCalledTimes(1);
    expect(shown(scene)).toEqual([false, false]);
    expect(scene.refresh).toHaveBeenCalled();
  });
});
