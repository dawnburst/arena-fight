// Low-quality mode (AF-0226): which quality the game draws at, and the slow-frame
// detection behind Auto. Low drops decoration only; gameplay, hitboxes and timing
// are the same in both. Thresholds are in CFG.quality.
import { CFG } from './config.js';
import { Save } from './save.js';

export const QUALITY_MODES = ['auto', 'high', 'low'];

const CANVAS_RENDERER = 1; // Phaser.CANVAS
const RUNNING = 5; // Phaser.Scenes.RUNNING
const STEP_EVENT = 'step'; // Phaser.Core.Events.STEP
const HIDDEN_EVENT = 'hidden'; // Phaser.Core.Events.HIDDEN

// A saved value this build does not know reads as auto. The save is not rewritten.
export function normalizeQuality(value) {
  return QUALITY_MODES.includes(value) ? value : 'auto';
}

// `?quality=low|high|auto` wins over the saved setting and is never stored. It
// works without `e2e=1`: it only changes what is drawn.
export function qualityOverride(search) {
  const value = new URLSearchParams(search).get('quality')?.toLowerCase();
  return QUALITY_MODES.includes(value) ? value : null;
}

export function resolveLowQuality({ override, setting, canvas, slow }) {
  const mode = override ?? normalizeQuality(setting);
  if (mode === 'auto') return canvas || slow;
  return mode === 'low';
}

// Judges frame times in windows of `windowMs`. A window is bad when it averages
// under `minFps`, or when frames longer than `stallMs` take more than
// `maxStallShare` of its time (a few long freezes count, however fast the other
// frames are). `badWindows` bad ones among the last `ofWindows` mean slow, and
// slow stays until reset().
export function createSlowFrameDetector(cfg = CFG.quality.detect) {
  let last = null;
  let settleLeft = cfg.settleMs;
  let frames = 0;
  let sum = 0;
  let stalled = 0;
  let history = [];
  let slow = false;

  // A break in play: drop the unfinished window and let the next frames settle.
  function interrupt() {
    last = null;
    settleLeft = cfg.settleMs;
    clearWindow();
  }

  function clearWindow() {
    frames = 0;
    sum = 0;
    stalled = 0;
  }

  // One raw frame time in ms. Frames over `maxFrameMs` are a pause or a
  // throttled background tab, not the machine's speed.
  function push(ms) {
    if (slow || !(ms > 0)) return slow;
    if (ms > cfg.maxFrameMs) {
      interrupt();
      return slow;
    }
    if (settleLeft > 0) {
      settleLeft -= ms;
      return slow;
    }
    frames += 1;
    sum += ms;
    if (ms > cfg.stallMs) stalled += ms;
    if (sum < cfg.windowMs) return slow;
    const fps = (frames * 1000) / sum;
    history.push(fps < cfg.minFps || stalled / sum > cfg.maxStallShare);
    if (history.length > cfg.ofWindows) history.shift();
    slow = history.filter(Boolean).length >= cfg.badWindows;
    clearWindow();
    return slow;
  }

  return {
    push,
    interrupt,
    // A frame's timestamp; the frame time is the gap since the one before.
    tick(time) {
      const before = last;
      last = time;
      return before === null ? slow : push(time - before);
    },
    reset() {
      interrupt();
      history = [];
      slow = false;
    },
    get slow() {
      return slow;
    },
  };
}

let game = null;
let override = null;
let detector = createSlowFrameDetector();

export function isLowQuality() {
  return resolveLowQuality({
    override,
    setting: Save.get().settings?.quality,
    canvas: game?.renderer?.type === CANVAS_RENDERER,
    slow: detector.slow,
  });
}

export function getQualityOverride() {
  return override;
}

// Changing the setting starts detection over.
export function setQualitySetting(mode) {
  Save.setQuality(mode);
  detector.reset();
}

// Only a running, unpaused GameScene is measured: loading, pause, the cheat
// prompt, menus and hidden tabs say nothing about how fast the game plays.
function inPlay(target) {
  const gs = target.scene.getScene('GameScene');
  if (!gs || gs.sys.settings.status !== RUNNING) return false;
  if (gs.paused || gs.gameOver || gs.cheatPromptActive) return false;
  return !(typeof document !== 'undefined' && document.hidden);
}

// `monitor: false` (the e2e frame cap) turns the frame-time detection off; the
// Canvas rule still applies, as it depends only on the renderer.
export function installQuality(
  target,
  { search = window.location.search, monitor = true, detect = CFG.quality.detect } = {},
) {
  game = target;
  override = qualityOverride(search);
  detector = createSlowFrameDetector(detect);
  if (!monitor) return;
  target.events.on(STEP_EVENT, (time) => {
    if (detector.slow) return;
    if (inPlay(target)) detector.tick(time);
    else detector.interrupt();
  });
  target.events.on(HIDDEN_EVENT, () => detector.interrupt());
}
