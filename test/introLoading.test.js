import { EventEmitter } from 'node:events';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { attachLoadingIndicator } from '../src/scenes/IntroScene.js';

// Importing real Phaser needs a canvas (absent under happy-dom).
vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Scenes: { Events: { SHUTDOWN: 'shutdown' } },
    Scale: { Events: { RESIZE: 'resize' } },
    BlendModes: {},
  };
  return { default: stub, ...stub };
});

function makeScene({ queued }) {
  const made = [];
  const obj = (kind) => {
    const o = {
      kind,
      destroyed: false,
      text: '',
      scaleX: 1,
      setOrigin: () => o,
      setDepth: () => o,
      setStrokeStyle: () => o,
      setScale: (x) => {
        o.scaleX = x;
        return o;
      },
      setText: (t) => {
        o.text = t;
        return o;
      },
      destroy: () => {
        o.destroyed = true;
      },
    };
    made.push(o);
    return o;
  };
  const load = new EventEmitter();
  load.off = load.removeListener.bind(load);
  load.list = { size: queued };
  load.progress = 0;
  const events = new EventEmitter();
  const scene = {
    load,
    events,
    scale: { width: 844, height: 390 },
    add: {
      rectangle: () => obj('rect'),
      text: (_x, _y, t) => {
        const o = obj('text');
        o.text = t;
        return o;
      },
    },
  };
  return { scene, load, events, made };
}

describe('attachLoadingIndicator', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  it('draws nothing when no files are queued (warm cache / restart)', () => {
    const { scene, made } = makeScene({ queued: 0 });
    attachLoadingIndicator(scene);
    vi.advanceTimersByTime(1000);
    expect(made).toHaveLength(0);
  });

  it('does not flash when the load finishes quickly', () => {
    const { scene, load, made } = makeScene({ queued: 3 });
    attachLoadingIndicator(scene);
    vi.advanceTimersByTime(50);
    load.emit('complete');
    vi.advanceTimersByTime(1000);
    expect(made).toHaveLength(0);
  });

  it('shows a bar that follows load progress and is destroyed on complete', () => {
    const { scene, load, made } = makeScene({ queued: 3 });
    attachLoadingIndicator(scene);
    vi.advanceTimersByTime(500);
    const label = made.find((o) => o.kind === 'text');
    const fill = made[made.length - 1];
    expect(label.text).toMatch(/^LOADING/);
    load.progress = 0.5;
    load.emit('progress', 0.5);
    expect(fill.scaleX).toBe(0.5);
    expect(label.text).toContain('50%');
    load.progress = 7;
    load.emit('progress', 7);
    expect(fill.scaleX).toBe(1);
    load.emit('complete');
    expect(made.length).toBeGreaterThan(0);
    expect(made.every((o) => o.destroyed)).toBe(true);
    expect(load.listenerCount('progress')).toBe(0);
  });

  it('moves within a file using per-file download progress', () => {
    const { scene, load, made } = makeScene({ queued: 2 });
    load.totalToLoad = 2;
    attachLoadingIndicator(scene);
    vi.advanceTimersByTime(500);
    const fill = made[made.length - 1];
    load.emit('fileprogress', { key: 'a' }, 0.5);
    expect(fill.scaleX).toBe(0.25);
    load.emit('load', { key: 'a' });
    load.progress = 0.5;
    load.emit('progress', 0.5);
    expect(fill.scaleX).toBe(0.5);
  });

  it('cleans up on scene shutdown', () => {
    const { scene, events, made } = makeScene({ queued: 1 });
    attachLoadingIndicator(scene);
    vi.advanceTimersByTime(500);
    events.emit('shutdown');
    expect(made.every((o) => o.destroyed)).toBe(true);
  });
});
