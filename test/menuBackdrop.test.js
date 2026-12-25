import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: {
    Scene: class {},
    Scenes: { Events: {} },
    Scale: { Events: {} },
    Display: { Color: { HexStringToColor: () => ({ color: 0 }) } },
    Math: { Clamp: (v, min, max) => Math.min(max, Math.max(min, v)) },
  },
}));
vi.mock('../src/audio.js', () => ({ playSfx: vi.fn(), preloadSfx: vi.fn() }));

const { default: StoreScene } = await import('../src/scenes/StoreScene.js');
const { default: LoadoutScene } = await import('../src/scenes/LoadoutScene.js');
const { ARENA_BACKGROUNDS, backgroundKey } = await import('../src/backgrounds.js');
const { CFG } = await import('../src/config.js');
const { Save } = await import('../src/save.js');

// Stands in for any game object: every method chains, every size is a number.
function stub() {
  const own = { x: 0, y: 0, width: 0, height: 0 };
  const object = new Proxy(own, {
    get: (target, prop) => (prop in target ? target[prop] : () => object),
  });
  return object;
}

function makeScene(Scene, textures) {
  const scene = new Scene();
  const any = () => stub();
  scene.scene = { settings: { data: {} } };
  scene.scale = { width: 800, height: 600, on: vi.fn() };
  scene.textures = {
    exists: (key) => textures.has(key),
    get: () => ({ getSourceImage: () => ({ width: 800, height: 600 }) }),
  };
  scene.load = { image: vi.fn() };
  scene.add = {
    text: any,
    zone: any,
    container: any,
    graphics: vi.fn(any),
    image: vi.fn(any),
    rectangle: vi.fn(any),
  };
  scene.events = { once: vi.fn() };
  scene.input = { keyboard: { on: vi.fn() } };
  return scene;
}

const arenaKeys = ARENA_BACKGROUNDS.map((b) => backgroundKey(b.id));
const queuedArenas = (scene) =>
  scene.load.image.mock.calls.map(([key]) => key).filter((key) => arenaKeys.includes(key));
const drawnArenas = (scene) =>
  scene.add.image.mock.calls.map((args) => args[2]).filter((key) => arenaKeys.includes(key));
const dimmed = (scene) =>
  scene.add.rectangle.mock.calls.some((args) => args[5] === CFG.menu.arenaDim);

describe.each([
  ['StoreScene', StoreScene],
  ['LoadoutScene', LoadoutScene],
])('%s arena backdrop (AF-0220)', (_name, Scene) => {
  beforeEach(() => localStorage.clear());

  it.each(ARENA_BACKGROUNDS.map((b) => b.id))('loads and draws only the saved %s', (id) => {
    Save.setBackground(id);
    const cold = makeScene(Scene, new Set());
    cold.preload();
    expect(queuedArenas(cold)).toEqual([backgroundKey(id)]);

    const warm = makeScene(Scene, new Set(arenaKeys));
    warm.preload();
    warm.create();
    expect(queuedArenas(warm)).toEqual([]);
    expect(drawnArenas(warm)).toEqual([backgroundKey(id)]);
    expect(dimmed(warm)).toBe(true);
    expect(warm.add.graphics).toHaveBeenCalled();
  });

  it('keeps the flat field when the arena image failed to load', () => {
    const scene = makeScene(Scene, new Set());
    scene.create();
    expect(drawnArenas(scene)).toEqual([]);
    expect(dimmed(scene)).toBe(false);
    expect(scene.add.graphics).not.toHaveBeenCalled();
  });
});
