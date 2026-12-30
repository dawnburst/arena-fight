import { describe, expect, it, vi } from 'vitest';
import { CFG } from '../src/config.js';
import { ENEMY_BESTIARY } from '../src/enemies.js';
import MonstersScene from '../src/scenes/MonstersScene.js';

// Importing real Phaser needs a canvas (absent under happy-dom).
vi.mock('phaser', () => {
  class Scene {}
  const stub = { Scene, Math: {}, Scenes: { Events: {} }, Scale: { Events: {} }, BlendModes: {} };
  return { default: stub, ...stub };
});

// Any property is another stub and any call returns one, so the detail view's
// game objects need no individual fakes.
const stubObject = () =>
  new Proxy(() => {}, { get: () => stubObject(), apply: () => stubObject() });

function healthLine(entry) {
  const detailHp = { setText: vi.fn() };
  const scene = new Proxy(
    { detailHp, hasArt: () => false, layoutDetailText: () => {} },
    { get: (target, prop) => (prop in target ? target[prop] : stubObject()) },
  );
  MonstersScene.prototype.openDetail.call(scene, entry, 'gallery', true);
  return detailHp.setText.mock.calls[0][0];
}

const entryFor = (id) => ENEMY_BESTIARY.find((e) => e.id === id);

describe('MonstersScene health', () => {
  const bosses = ENEMY_BESTIARY.filter((e) => e.id.startsWith('boss'));
  const expected = [126, 231, 336, 441, 546, 699, 948, 1293, 1734, 2271];

  it('lists ten bosses', () => {
    expect(bosses).toHaveLength(expected.length);
  });

  it.each(
    bosses.map((e, i) => [e.id, e, expected[i]]),
  )('%s shows the HP it has in play', (_id, entry, hp) => {
    expect(healthLine(entry)).toBe(`Health: ${hp} HP`);
  });

  it('leaves regular enemies unchanged', () => {
    expect(healthLine(entryFor('tank'))).toBe(`Health: ${CFG.tank.hp} HP`);
    expect(healthLine(entryFor('swarmer'))).toBe(`Health: ${CFG.enemy.hp} HP`);
  });
});
