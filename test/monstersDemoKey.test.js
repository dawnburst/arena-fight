import { describe, expect, it, vi } from 'vitest';
import MonstersScene from '../src/scenes/MonstersScene.js';

// Importing real Phaser needs a canvas (absent under happy-dom).
vi.mock('phaser', () => {
  class Scene {}
  const stub = { Scene, Math: {}, Scenes: { Events: {} }, Scale: { Events: {} }, BlendModes: {} };
  return { default: stub, ...stub };
});

const key = (k, extra = {}) => ({ key: k, preventDefault: () => {}, ...extra });

function fake(entryId) {
  return {
    mode: 'detail',
    detailEntry: { id: entryId },
    back: vi.fn(),
    scene: { start: vi.fn() },
    openDemo: MonstersScene.prototype.openDemo,
    snapshotUi: () => ({ mode: 'detail', detailId: entryId }),
  };
}

describe('MonstersScene detail keys', () => {
  it('Enter and Space open the demo for a non-boss entry', () => {
    for (const ev of [key('Enter'), key(' ', { code: 'Space' })]) {
      const s = fake('swarmer');
      MonstersScene.prototype.onKey.call(s, ev);
      expect(s.scene.start).toHaveBeenCalledWith('GameScene', {
        demo: true,
        demoEnemyId: 'swarmer',
        returnScene: 'MonstersScene',
        returnData: { resumeUi: { mode: 'detail', detailId: 'swarmer' } },
      });
    }
  });

  it('does nothing for a boss entry', () => {
    const s = fake('boss1');
    MonstersScene.prototype.onKey.call(s, key('Enter'));
    MonstersScene.prototype.onKey.call(s, key(' ', { code: 'Space' }));
    expect(s.scene.start).not.toHaveBeenCalled();
  });

  it('ignores repeated keydowns in detail mode', () => {
    const s = fake('swarmer');
    MonstersScene.prototype.onKey.call(s, key('Enter', { repeat: true }));
    expect(s.scene.start).not.toHaveBeenCalled();
  });

  it('B and Esc still go back', () => {
    const s = fake('swarmer');
    MonstersScene.prototype.onKey.call(s, key('b'));
    MonstersScene.prototype.onKey.call(s, key('Escape'));
    expect(s.back).toHaveBeenCalledTimes(2);
  });
});
