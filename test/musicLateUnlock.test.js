import { beforeEach, describe, expect, it, vi } from 'vitest';
import { enterBossMusic, syncMusic } from '../src/audio.js';
import { Save } from '../src/save.js';

// AF-0281: the one-time UNLOCKED listener must schedule on the scene that is
// current when the audio unlocks, not on the one that armed it.

vi.mock('phaser', () => {
  const stub = {
    Math: { Clamp: (v, lo, hi) => Math.min(Math.max(v, lo), hi) },
    Sound: { Events: { UNLOCKED: 'unlocked' } },
  };
  return { default: stub, ...stub };
});

const store = new Map();
let unlockListeners = [];
let locked = true;

function makeTrack() {
  const t = {
    isPlaying: false,
    volume: 0,
    duration: 60,
    seek: 0,
    play(o = {}) {
      t.isPlaying = true;
      t.volume = o.volume ?? 0;
    },
    stop() {
      t.isPlaying = false;
    },
    setVolume(v) {
      t.volume = v;
    },
  };
  return t;
}

function makeClock() {
  const events = [];
  const mk = (kind, delay, cb) => {
    const ev = {
      kind,
      delay,
      callback: cb,
      removed: false,
      remove: () => {
        ev.removed = true;
      },
    };
    events.push(ev);
    return ev;
  };
  return {
    live: (kind) => events.filter((e) => e.kind === kind && !e.removed && e.callback),
    shutdown: () => {
      for (const e of events) e.callback = undefined;
    },
    delayedCall: (d, cb) => mk('call', d, cb),
    addEvent: (o) => mk('event', o.delay, o.callback),
  };
}

// The sound manager is shared by all scenes, so its listener list is global here.
function makeScene(key) {
  return {
    scene: { key },
    registry: { get: (k) => store.get(k), set: (k, v) => store.set(k, v) },
    cache: { audio: { exists: () => true } },
    sound: {
      get locked() {
        return locked;
      },
      add: () => makeTrack(),
      once: (_ev, cb) => unlockListeners.push(cb),
    },
    tweens: { killTweensOf() {}, add: () => ({}) },
    time: makeClock(),
  };
}

const manager = () => store.get('backgroundMusicManager');
const playing = () => manager().tracks.filter((t) => t.isPlaying);
const unlock = () => {
  locked = false;
  const fns = unlockListeners;
  unlockListeners = [];
  for (const fn of fns) fn();
};

beforeEach(() => {
  store.clear();
  unlockListeners = [];
  locked = true;
  const settings = Save.get().settings;
  settings.musicEnabled = true;
  settings.musicVolume = 0.5;
});

describe('late audio unlock after a scene change', () => {
  it('schedules on the current scene clock, not the shut-down one', () => {
    const a = makeScene('IntroScene');
    syncMusic(a);
    expect(unlockListeners).toHaveLength(1);
    a.time.shutdown();
    const b = makeScene('MainMenuScene');
    syncMusic(b);
    expect(unlockListeners).toHaveLength(1); // still the single armed listener

    unlock();

    expect(playing()).toHaveLength(1);
    expect(a.time.live('call')).toHaveLength(0);
    expect(b.time.live('call')).toHaveLength(2);
    expect(manager().timer).toBe(b.time.live('call')[0]);
    expect(manager().endTimer).toBe(b.time.live('call')[1]);
    // advancing B past the track length starts the next track
    b.time.live('call')[0].callback();
    expect(manager().tracks[1].isPlaying).toBe(true);
    expect(manager().fading).toBe(true);
  });

  it('same-scene unlock schedules on that scene', () => {
    const a = makeScene('MainMenuScene');
    syncMusic(a);
    unlock();
    expect(playing()).toHaveLength(1);
    expect(a.time.live('call')).toHaveLength(2);
  });

  it('unlock during a boss fight starts the boss track, not the normal ones', () => {
    const a = makeScene('GameScene');
    syncMusic(a);
    enterBossMusic(a);
    const b = makeScene('GameScene2');
    syncMusic(b);
    unlock();
    const m = manager();
    expect(m.bossTrack.isPlaying).toBe(true);
    expect(m.bossTrack.volume).toBe(m.volume);
    expect(playing()).toHaveLength(0);
  });

  it('starts nothing when music was disabled before the unlock', () => {
    const a = makeScene('IntroScene');
    syncMusic(a);
    Save.get().settings.musicEnabled = false;
    unlock();
    expect(playing()).toHaveLength(0);
    expect(manager().bossTrack.isPlaying).toBe(false);
  });
});
