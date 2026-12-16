import { describe, expect, it, vi } from 'vitest';
import {
  BOSS_MUSIC_KEY,
  enterBossMusic,
  exitBossMusic,
  MUSIC_KEY,
  playSfx,
  preloadMusic,
  preloadSfx,
  syncMusic,
} from '../src/audio.js';

// Importing real Phaser needs a canvas (absent under happy-dom).
vi.mock('phaser', () => {
  const stub = {
    Math: { Clamp: (v, lo, hi) => Math.min(Math.max(v, lo), hi) },
    Sound: { Events: { UNLOCKED: 'unlocked' } },
  };
  return { default: stub, ...stub };
});

const KEY = 'backgroundMusicManager';

// A fake scene whose audio cache is the mutable `cached` set; sound.add throws
// for an uncached key exactly like Phaser does.
function makeScene(cached) {
  const store = new Map();
  const track = () => ({
    isPlaying: false,
    volume: 0,
    duration: 0,
    seek: 0,
    setVolume() {},
    play() {},
    stop() {},
  });
  return {
    store,
    scene: { key: 'TestScene' },
    registry: { get: (k) => store.get(k), set: (k, v) => store.set(k, v) },
    cache: { audio: { exists: (k) => cached.has(k) } },
    sound: {
      locked: true,
      once() {},
      add: vi.fn((k) => {
        if (!cached.has(k)) throw new Error(`Audio key "${k}" not found in cache`);
        return track();
      }),
    },
    tweens: { killTweensOf() {}, add: () => ({}) },
    time: { delayedCall: () => ({ remove() {} }) },
  };
}

describe('music with missing audio keys (AF-0055)', () => {
  it('syncMusic, enterBossMusic, exitBossMusic do not throw and register nothing', () => {
    const s = makeScene(new Set());
    expect(() => syncMusic(s)).not.toThrow();
    expect(() => enterBossMusic(s)).not.toThrow();
    expect(() => exitBossMusic(s)).not.toThrow();
    expect(s.store.has(KEY)).toBe(false);
  });

  it('only the boss key missing also yields no manager', () => {
    const s = makeScene(new Set([MUSIC_KEY]));
    expect(() => syncMusic(s)).not.toThrow();
    expect(() => enterBossMusic(s)).not.toThrow();
    expect(s.store.has(KEY)).toBe(false);
  });

  it('creates the manager once both keys exist later', () => {
    const cached = new Set();
    const s = makeScene(cached);
    syncMusic(s);
    expect(s.store.has(KEY)).toBe(false);
    cached.add(MUSIC_KEY);
    cached.add(BOSS_MUSIC_KEY);
    syncMusic(s);
    expect(s.store.has(KEY)).toBe(true);
    enterBossMusic(s);
    expect(s.store.get(KEY).bossMode).toBe(true);
    exitBossMusic(s);
    expect(s.store.get(KEY).bossMode).toBe(false);
  });
});

describe('music manager with all audio present', () => {
  function unlockedScene() {
    const s = makeScene(new Set([MUSIC_KEY, BOSS_MUSIC_KEY]));
    s.sound.locked = false;
    s.sound.play = vi.fn();
    s.tweens.add = vi.fn(() => ({}));
    s.load = { audio: vi.fn() };
    return s;
  }

  it('starts the normal track and cross-fades to the boss track and back', () => {
    const s = unlockedScene();
    syncMusic(s);
    const manager = s.store.get(KEY);
    manager.tracks[0].play = vi.fn(() => {
      manager.tracks[0].isPlaying = true;
    });
    syncMusic(s);
    expect(manager.tracks[0].play).toHaveBeenCalled();

    manager.bossTrack.play = vi.fn(() => {
      manager.bossTrack.isPlaying = true;
    });
    enterBossMusic(s);
    expect(manager.bossMode).toBe(true);
    expect(manager.bossTrack.play).toHaveBeenCalled();
    expect(s.tweens.add).toHaveBeenCalled();
    syncMusic(s);

    exitBossMusic(s);
    expect(manager.bossMode).toBe(false);
  });

  it('preloads only missing music and sfx, and plays cached sfx', () => {
    const s = unlockedScene();
    s.cache.audio.exists = () => false;
    preloadMusic(s);
    preloadSfx(s);
    expect(s.load.audio).toHaveBeenCalledWith(MUSIC_KEY, expect.any(String));
    expect(s.load.audio).toHaveBeenCalledWith(BOSS_MUSIC_KEY, expect.any(String));
    s.cache.audio.exists = () => true;
    playSfx(s, 'coin');
    expect(s.sound.play).toHaveBeenCalledWith('sfx-coin', expect.any(Object));
    playSfx(s, 'nope');
    expect(s.sound.play).toHaveBeenCalledTimes(1);
  });
});
