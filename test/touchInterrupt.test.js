import { afterEach, describe, expect, it, vi } from 'vitest';
import { installOrientationLock } from '../src/input/orientationLock.js';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: {},
    Display: {},
    Utils: {},
    Core: { Events: { HIDDEN: 'hidden', BLUR: 'blur' } },
    Input: { Keyboard: { JustDown: () => false } },
  };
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

const P = GameScene.prototype;

function emitter() {
  const map = new Map();
  return {
    on: (name, fn, ctx) => map.set(name, [...(map.get(name) ?? []), { fn, ctx }]),
    off: (name, fn, ctx) =>
      map.set(
        name,
        (map.get(name) ?? []).filter((l) => l.fn !== fn || l.ctx !== ctx),
      ),
    emit: (name) => {
      for (const l of map.get(name) ?? []) l.fn.call(l.ctx);
    },
    count: (name) => (map.get(name) ?? []).length,
  };
}

// (a) the lock tells the game about a landscape -> portrait turn, before it sleeps.
describe('orientation lock portrait notification (AF-0213)', () => {
  afterEach(() => vi.unstubAllGlobals());

  function install(width, height) {
    const listeners = {};
    const win = {
      innerWidth: width,
      innerHeight: height,
      addEventListener: (name, fn) => {
        listeners[name] = fn;
      },
    };
    vi.stubGlobal('window', win);
    vi.stubGlobal('document', { getElementById: () => null });
    const log = [];
    const loop = {
      running: true,
      sleep: () => {
        loop.running = false;
        log.push('sleep');
      },
      wake: () => {
        loop.running = true;
        log.push('wake');
      },
    };
    const game = { loop, events: { emit: (name) => log.push(name) } };
    installOrientationLock(game);
    const turn = (w, h) => {
      win.innerWidth = w;
      win.innerHeight = h;
      listeners.resize();
      listeners.orientationchange();
    };
    return { log, turn };
  }

  const notes = (log) => log.filter((e) => e === 'orientation-portrait');

  it('notifies once, before sleeping, on going portrait', () => {
    const { log, turn } = install(844, 390);
    log.length = 0;
    turn(390, 844);
    expect(log).toEqual(['orientation-portrait', 'sleep']);
  });

  it('does not notify while staying landscape or on returning', () => {
    const { log, turn } = install(844, 390);
    turn(900, 400);
    expect(notes(log)).toHaveLength(0);
    turn(390, 844);
    turn(844, 390);
    expect(notes(log)).toHaveLength(1);
    turn(390, 844);
    expect(notes(log)).toHaveLength(2);
  });

  it('does not notify when the game boots in portrait', () => {
    const { log, turn } = install(390, 844);
    turn(844, 390);
    expect(notes(log)).toHaveLength(0);
  });
});

function makeScene(overrides = {}) {
  const scene = {
    touchMode: true,
    game: { events: emitter() },
    time: { now: 1000, paused: false },
    physics: { pause: vi.fn(), resume: vi.fn() },
    tweens: { pauseAll: vi.fn(), resumeAll: vi.fn() },
    touch: { setPaused: vi.fn() },
    keys: { dash: {} },
    paused: false,
    gameOver: false,
    leaving: false,
    tutorial: false,
    demo: false,
    cheatPromptActive: false,
    freezeStartedAt: null,
    shieldActive: false,
    shieldEndsAt: 0,
    tempMod: null,
    tempModEndsAt: 0,
    comboMultiplier: 1,
    lastKillAt: 0,
    cancelSlowMo: () => {},
    setPauseMenuVisible: vi.fn(),
    ...overrides,
  };
  for (const m of [
    'togglePause',
    'beginFreeze',
    'endFreeze',
    'onInterrupt',
    'watchInterrupts',
    'unwatchInterrupts',
  ]) {
    scene[m] = P[m];
  }
  return scene;
}

const INTERRUPTS = ['orientation-portrait', 'hidden'];

// (b) the guard.
describe('touch interruption pauses only a live touch run (AF-0213)', () => {
  for (const event of INTERRUPTS) {
    it(`${event} pauses a live run and never un-pauses it`, () => {
      const s = makeScene();
      s.watchInterrupts();
      s.game.events.emit(event);
      expect(s.paused).toBe(true);
      expect(s.setPauseMenuVisible).toHaveBeenLastCalledWith(true);
      s.game.events.emit(event);
      expect(s.paused).toBe(true);
    });

    for (const flag of ['gameOver', 'leaving', 'tutorial', 'demo', 'cheatPromptActive']) {
      it(`${event} does nothing when ${flag} is set`, () => {
        const s = makeScene({ [flag]: true });
        s.watchInterrupts();
        s.game.events.emit(event);
        expect(s.paused).toBe(false);
        expect(s.time.paused).toBe(false);
        expect(s.freezeStartedAt).toBeNull();
      });
    }
  }

  // AF-0279: desktop pauses on a hidden page only; portrait is a touch event.
  it('hidden pauses a live run outside touch mode too', () => {
    const s = makeScene({ touchMode: false, touch: null });
    s.watchInterrupts();
    expect(s.game.events.count('hidden')).toBe(1);
    s.game.events.emit('hidden');
    expect(s.paused).toBe(true);
    expect(s.setPauseMenuVisible).toHaveBeenLastCalledWith(true);
  });

  it('portrait is not watched outside touch mode', () => {
    const s = makeScene({ touchMode: false, touch: null });
    s.watchInterrupts();
    expect(s.game.events.count('orientation-portrait')).toBe(0);
    s.game.events.emit('orientation-portrait');
    expect(s.paused).toBe(false);
  });

  it('a window blur while visible does not pause', () => {
    const s = makeScene({ touchMode: false, touch: null });
    s.watchInterrupts();
    expect(s.game.events.count('blur')).toBe(0);
    s.game.events.emit('blur');
    expect(s.paused).toBe(false);
  });

  it('removes both listeners on unwatch', () => {
    const s = makeScene();
    s.watchInterrupts();
    s.unwatchInterrupts();
    for (const event of INTERRUPTS) expect(s.game.events.count(event)).toBe(0);
  });
});

// (c) timers survive interruption + RESUME.
describe('touch interruption keeps run timers (AF-0213)', () => {
  for (const event of INTERRUPTS) {
    it(`${event} then RESUME keeps combo, shield and temp-mod time`, () => {
      const s = makeScene({
        runtime: { comboResetMs: 2500 },
        breakCombo: vi.fn(),
        comboMultiplier: 4,
        lastKillAt: 800, // 200 ms into the window
        shieldActive: true,
        shieldEndsAt: 21000,
        tempMod: { id: 'x' },
        tempModEndsAt: 31000,
      });
      s.watchInterrupts();
      s.game.events.emit(event);
      s.time.now += 8000;
      s.togglePause();
      expect(s.paused).toBe(false);
      expect(s.shieldEndsAt - s.time.now).toBe(20000);
      expect(s.tempModEndsAt - s.time.now).toBe(30000);
      expect(s.time.now - s.lastKillAt).toBe(200);
      P.maybeDecayCombo.call(s, s.time.now + 2300 - 1);
      expect(s.breakCombo).not.toHaveBeenCalled();
    });
  }
});
