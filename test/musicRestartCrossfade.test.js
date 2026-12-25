import { beforeEach, describe, expect, it, vi } from 'vitest';
import { enterBossMusic, syncMusic } from '../src/audio.js';
import { Save } from '../src/save.js';

vi.mock('phaser', () => {
  const stub = {
    Math: { Clamp: (v, lo, hi) => Math.min(Math.max(v, lo), hi) },
    Sound: { Events: { UNLOCKED: 'unlocked' } },
  };
  return { default: stub, ...stub };
});

const store = new Map();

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
    // Like Phaser's Clock.shutdown: every pending event is destroyed (callback cleared).
    shutdown: () => {
      for (const e of events) e.callback = undefined;
    },
    delayedCall: (d, cb) => mk('call', d, cb),
    addEvent: (o) => mk('event', o.delay, o.callback),
  };
}

// Same scene key every time; the registry (and its music manager) is shared,
// like a Phaser scene restart.
function makeScene(key = 'MainMenuScene') {
  return {
    scene: { key },
    registry: { get: (k) => store.get(k), set: (k, v) => store.set(k, v) },
    cache: { audio: { exists: () => true } },
    sound: { locked: false, add: () => makeTrack(), once() {} },
    tweens: { killTweensOf() {}, add: () => ({}) },
    time: makeClock(),
  };
}

const manager = () => store.get('backgroundMusicManager');
const playing = () => manager().tracks.filter((t) => t.isPlaying);

beforeEach(() => {
  store.clear();
  const settings = Save.get().settings;
  settings.musicEnabled = true;
  settings.musicVolume = 0.5;
});

describe('music manager across a same-key scene restart', () => {
  it('recovers from a restart in the middle of a crossfade', () => {
    const s1 = makeScene();
    syncMusic(s1);
    s1.time.live('call')[0].callback(); // crossfade timer: starts the next track
    const m = manager();
    expect(m.fading).toBe(true);
    expect(playing()).toHaveLength(2);
    // mid-fade: track 0 is louder
    m.tracks[0].volume = 0.4;
    m.tracks[1].volume = 0.1;

    const s2 = makeScene();
    syncMusic(s2);

    expect(m.fading).toBe(false);
    expect(playing()).toHaveLength(1);
    expect(playing()[0]).toBe(m.tracks[0]);
    expect(playing()[0].volume).toBe(m.volume);
    expect(s2.time.live('call')).toHaveLength(2); // crossfade + end timer
    s2.time.live('call')[0].callback();
    expect(m.tracks[1].isPlaying).toBe(true);
    expect(m.fading).toBe(true);
  });

  it('recovers when the restart reuses the same scene and clock (Phaser 3.90)', () => {
    const s1 = makeScene();
    syncMusic(s1);
    s1.time.live('call')[0].callback();
    const m = manager();
    expect(m.fading).toBe(true);
    s1.time.shutdown(); // scene.restart(): same instance, same Clock, timers destroyed
    syncMusic(s1);
    expect(m.fading).toBe(false);
    expect(playing()).toHaveLength(1);
    expect(s1.time.live('call')).toHaveLength(2);
    s1.time.live('call')[0].callback();
    expect(m.fading).toBe(true);
  });

  it('a same-scene volume re-sync keeps one crossfade timer and one end timer', () => {
    const s1 = makeScene();
    syncMusic(s1);
    Save.get().settings.musicVolume = 0.8;
    syncMusic(s1);
    expect(s1.time.live('call')).toHaveLength(2);
    expect(playing()).toHaveLength(1);
    expect(playing()[0].volume).toBe(0.8);
  });

  it('a same-scene re-sync does not cut a live crossfade', () => {
    const s1 = makeScene();
    syncMusic(s1);
    s1.time.live('call')[0].callback();
    syncMusic(s1);
    expect(manager().fading).toBe(true);
    expect(playing()).toHaveLength(2);
  });

  it('a restart with no fade in progress keeps one track and reschedules', () => {
    const s1 = makeScene();
    syncMusic(s1);
    const s2 = makeScene();
    syncMusic(s2);
    expect(playing()).toHaveLength(1);
    expect(s2.time.live('call')).toHaveLength(2);
  });

  it('bossMode re-sync after a restart keeps normal tracks at 0 and the boss track at volume', () => {
    const s1 = makeScene();
    syncMusic(s1);
    enterBossMusic(s1);
    const s2 = makeScene();
    syncMusic(s2);
    const m = manager();
    for (const t of m.tracks) expect(t.volume).toBe(0);
    expect(m.bossTrack.isPlaying).toBe(true);
    expect(m.bossTrack.volume).toBe(m.volume);
  });
});
