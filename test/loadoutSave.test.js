import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('phaser', () => ({
  default: { Scene: class {}, Scenes: { Events: {} }, Scale: { Events: {} }, Display: {} },
}));
vi.mock('../src/audio.js', () => ({ playSfx: vi.fn(), preloadSfx: vi.fn() }));

const { default: LoadoutScene } = await import('../src/scenes/LoadoutScene.js');
const { Save } = await import('../src/save.js');

function makeScene() {
  const save = Save.get();
  const scene = new LoadoutScene();
  scene.slotIndex = 0;
  scene.weaponIds = [save.loadout.weapons[0], save.loadout.weapons[1]];
  scene.modIds = [save.loadout.mods[0], save.loadout.mods[1]];
  scene.skinId = save.loadout.skin;
  scene.refresh = vi.fn();
  scene.scene = { settings: { data: {} }, start: vi.fn() };
  return scene;
}

describe('Loadout saves on change', () => {
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
    Save.set((s) => ({
      ...s,
      ownedWeapons: ['pistol', 'spread', 'rapid'],
      ownedMods: ['stride', 'steel-plate'],
    }));
  });

  it('cycle() on a weapon slot persists the loadout', () => {
    const scene = makeScene();
    scene.cycle(1);
    expect(scene.weaponIds[0]).not.toBe('pistol');
    expect(Save.get().loadout.weapons).toEqual([scene.weaponIds[0], null]);
    expect(Save.get().loadout.weapon).toBe(scene.weaponIds[0]);
  });

  it('cycle() on a mod slot persists the loadout', () => {
    const scene = makeScene();
    scene.slotIndex = 2;
    scene.cycle(1);
    expect(scene.modIds[0]).toBeTruthy();
    expect(Save.get().loadout.mods).toEqual([scene.modIds[0], null]);
  });

  it('back() leaves the edited loadout saved', () => {
    const scene = makeScene();
    scene.cycle(1);
    scene.slotIndex = 2;
    scene.cycle(1);
    const expected = { weapons: [...scene.weaponIds], mods: [...scene.modIds] };
    scene.back();
    expect(Save.get().loadout.weapons).toEqual(expected.weapons);
    expect(Save.get().loadout.mods).toEqual(expected.mods);
    expect(scene.scene.start).toHaveBeenCalledWith('MainMenuScene', {});
  });

  it('never saves an unowned skin', () => {
    const scene = makeScene();
    scene.skinId = 'ninja'; // not owned
    scene.cycle(1);
    expect(Save.get().loadout.skin).toBe('default');
  });

  it('startRun() still saves and starts GameScene with the start wave', () => {
    const scene = makeScene();
    scene.scene.settings.data = { startWave: 11 };
    scene.cycle(1);
    scene.startRun();
    expect(scene.scene.start).toHaveBeenCalledWith('GameScene', {
      tutorial: false,
      startWave: 11,
    });
  });
});
