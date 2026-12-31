import { beforeEach, describe, expect, it, vi } from 'vitest';
import { enterBossMusic, syncMusic } from '../src/audio.js';
import { Save } from '../src/save.js';
import GameScene from '../src/scenes/GameScene.js';

// AF-0280: the pause freezes the scene clock (and the music timers on it) while
// the tracks keep playing. Unpausing must re-sync the music to the real state.

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: { Clamp: (v, lo, hi) => Math.min(Math.max(v, lo), hi) },
    Display: {},
    Utils: {},
    Input: { Keyboard: { JustDown: () => false } },
    Sound: { Events: { UNLOCKED: 'unlocked' } },
  };
  return { default: stub, ...stub };
});
vi.mock('../src/skins.js', () => ({ DEFAULT_SKIN_ID: 'default', getSkin: () => null }));

const P = GameScene.prototype;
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
      t.seek = 0;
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
    now: 1000,
    paused: false,
    live: (kind) => events.filter((e) => e.kind === kind && !e.removed && e.callback),
    delayedCall: (d, cb) => mk('call', d, cb),
    addEvent: (o) => mk('event', o.delay, o.callback),
  };
}

function makeScene() {
  const view = () => ({ setVisible: () => {} });
  const scene = {
    scene: { key: 'GameScene' },
    registry: { get: (k) => store.get(k), set: (k, v) => store.set(k, v) },
    cache: { audio: { exists: () => true } },
    sound: { locked: false, add: () => makeTrack(), once() {} },
    tweens: { killTweensOf() {}, add: () => ({}), pauseAll() {}, resumeAll() {} },
    time: makeClock(),
    physics: { pause() {}, resume() {} },
    touch: { setPaused: () => {} },
    keys: { dash: {} },
    paused: false,
    gameOver: false,
    freezeStartedAt: null,
    cheatBg: view(),
    cheatTitle: view(),
    cheatInput: view(),
    cheatHint: view(),
    cancelSlowMo: () => {},
    setPauseMenuVisible: () => {},
    shieldActive: false,
    tempMod: null,
  };
  for (const m of ['togglePause', 'beginFreeze', 'endFreeze']) scene[m] = P[m];
  return scene;
}

const manager = () => store.get('backgroundMusicManager');
const playing = () => manager().tracks.filter((t) => t.isPlaying);

beforeEach(() => {
  store.clear();
  const settings = Save.get().settings;
  settings.musicEnabled = true;
  settings.musicVolume = 0.5;
});

describe('music after unpausing', () => {
  it('restarts a track that ended during a long pause, with one timer pair', () => {
    const s = makeScene();
    syncMusic(s);
    const m = manager();
    s.togglePause(); // pause: the clock (and timers) freeze
    m.tracks[0].stop(); // the track ran out while paused
    expect(playing()).toHaveLength(0);

    s.togglePause(); // unpause

    expect(playing()).toHaveLength(1);
    expect(playing()[0].volume).toBe(m.volume);
    expect(s.time.live('call')).toHaveLength(2); // one crossfade + one end timer
    expect(m.fading).toBe(false);
  });

  it('a short pause keeps one timer pair rescheduled from the seek, no second crossfade', () => {
    const s = makeScene();
    syncMusic(s);
    const m = manager();
    s.togglePause();
    m.tracks[0].seek = 20;
    s.togglePause();
    expect(playing()).toHaveLength(1);
    expect(m.tracks[1].isPlaying).toBe(false);
    const live = s.time.live('call');
    expect(live).toHaveLength(2);
    expect(live[0]).toBe(m.timer);
    expect(live[1]).toBe(m.endTimer);
    expect(m.timer.delay).toBe(40000 - 2600);
  });

  it('unpausing during a crossfade lets it finish: one track at volume, fading false', () => {
    const s = makeScene();
    syncMusic(s);
    const m = manager();
    s.time.live('call')[0].callback(); // crossfade starts
    expect(m.fading).toBe(true);
    s.togglePause();
    s.togglePause();
    for (let i = 0; i < 60 && m.fadeTimer; i++) m.fadeTimer.callback();
    expect(m.fading).toBe(false);
    expect(playing()).toHaveLength(1);
    expect(playing()[0].volume).toBe(m.volume);
  });

  it('bossMode: unpause does not raise the normal tracks', () => {
    const s = makeScene();
    syncMusic(s);
    enterBossMusic(s);
    const m = manager();
    // the boss-entry fade tweens are not modelled: apply their end state
    for (const t of m.tracks) t.setVolume(0);
    m.bossTrack.setVolume(m.volume);
    s.togglePause();
    s.togglePause();
    for (const t of m.tracks) expect(t.volume).toBe(0);
    expect(m.bossTrack.isPlaying).toBe(true);
    expect(m.bossTrack.volume).toBe(m.volume);
  });

  it('music disabled: unpause starts nothing', () => {
    const s = makeScene();
    syncMusic(s);
    Save.get().settings.musicEnabled = false;
    syncMusic(s); // the Settings toggle stops the music
    s.togglePause();
    s.togglePause();
    expect(playing()).toHaveLength(0);
    expect(manager().bossTrack.isPlaying).toBe(false);
  });
});
