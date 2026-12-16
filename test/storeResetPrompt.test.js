import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: { Scene: class {}, Scenes: { Events: {} }, Scale: { Events: {} }, Display: {} },
}));
vi.mock('../src/save.js', () => ({ Save: { reset: vi.fn() } }));

const { default: StoreScene } = await import('../src/scenes/StoreScene.js');
const { Save } = await import('../src/save.js');

const part = () => ({
  visible: false,
  setInteractive: vi.fn(),
  disableInteractive: vi.fn(),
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
  scene.tryBuy = vi.fn();
  scene.time = { delayedCall: vi.fn() };
  scene.tab = 'weapons';
  scene.selectedIndex = 0;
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

  it.each([true, false])('selectRow(i, %s) is inert while the prompt is open', (buy) => {
    key(scene, 'r');
    scene.selectRow(2, buy);
    expect(scene.time.delayedCall).not.toHaveBeenCalled();
    expect(scene.tryBuy).not.toHaveBeenCalled();
    expect(scene.selectedIndex).toBe(0);
  });

  it('setTab is ignored while the prompt is open', () => {
    key(scene, 'r');
    scene.setTab('mods');
    expect(scene.tab).toBe('weapons');
    expect(scene.refresh).not.toHaveBeenCalled();
  });

  it('selectRow schedules again once the prompt is closed', () => {
    key(scene, 'r');
    key(scene, 'n');
    scene.selectRow(1, true);
    expect(scene.time.delayedCall).toHaveBeenCalledTimes(1);
  });

  it('backdrop swallows pointer input only while shown', () => {
    const b = scene.confirmBackdrop;
    key(scene, 'r');
    expect(b.setInteractive).toHaveBeenCalled();
    expect(b.disableInteractive).not.toHaveBeenCalled();
    key(scene, 'n');
    expect(b.disableInteractive).toHaveBeenCalled();
  });
});
