import { describe, expect, it, vi } from 'vitest';
import GameScene from '../src/scenes/GameScene.js';

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: {},
    Display: {},
    Utils: {},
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

// Scene double: the real pause/cheat methods run against a Clock whose `now`
// keeps advancing while paused (Phaser 3.90 sets Clock.now before its pause check).
function makeScene() {
  const view = () => ({ setVisible: () => {} });
  const scene = {
    time: { now: 1000, paused: false },
    physics: { pause: vi.fn(), resume: vi.fn() },
    tweens: { pauseAll: vi.fn(), resumeAll: vi.fn() },
    scene: { start: vi.fn() },
    keys: { dash: {} },
    paused: false,
    gameOver: false,
    cheatPromptActive: false,
    preCheatPaused: false,
    shieldActive: false,
    shieldEndsAt: 0,
    tempMod: null,
    tempModEndsAt: 0,
    freezeStartedAt: null,
    cheatBg: view(),
    cheatTitle: view(),
    cheatInput: view(),
    cheatHint: view(),
    cancelSlowMo: () => {},
    input: { setDefaultCursor: () => {} },
    leaving: false,
    tutorial: true,
    setPauseMenuVisible: vi.fn(),
    refreshCheatInput: () => {},
  };
  for (const m of [
    'togglePause',
    'openCheat',
    'closeCheat',
    'restartRun',
    'leaveRun',
    'finalizeRun',
    'beginFreeze',
    'endFreeze',
  ]) {
    scene[m] = P[m];
  }
  return scene;
}

const withBuffs = (s) => {
  s.shieldActive = true;
  s.shieldEndsAt = s.time.now + 20000;
  s.tempMod = { id: 'x' };
  s.tempModEndsAt = s.time.now + 30000;
  return s;
};

describe('pause keeps shield and gift time', () => {
  it('shifts both deadlines by the paused span on resume', () => {
    const s = withBuffs(makeScene());
    s.togglePause();
    s.time.now += 10000;
    s.togglePause();
    expect(s.shieldEndsAt).toBe(1000 + 20000 + 10000);
    expect(s.tempModEndsAt).toBe(1000 + 30000 + 10000);
    expect(s.paused).toBe(false);
  });

  it('changes nothing when no buff is active', () => {
    const s = makeScene();
    s.togglePause();
    s.time.now += 5000;
    s.togglePause();
    expect(s.shieldEndsAt).toBe(0);
    expect(s.tempModEndsAt).toBe(0);
    expect(s.freezeStartedAt).toBeNull();
  });

  it('shifts once across pause -> cheat open/close -> resume', () => {
    const s = withBuffs(makeScene());
    s.togglePause();
    s.time.now += 3000;
    s.openCheat();
    s.time.now += 4000;
    s.closeCheat();
    expect(s.paused).toBe(true);
    expect(s.shieldEndsAt).toBe(21000); // still frozen: not shifted yet
    s.time.now += 3000;
    s.togglePause();
    expect(s.shieldEndsAt).toBe(1000 + 20000 + 10000);
    expect(s.tempModEndsAt).toBe(1000 + 30000 + 10000);
  });

  it('preserves remaining time across a cheat prompt from live play', () => {
    const s = withBuffs(makeScene());
    s.openCheat();
    s.time.now += 6000;
    s.closeCheat();
    expect(s.shieldEndsAt - s.time.now).toBe(20000);
    expect(s.tempModEndsAt - s.time.now).toBe(30000);
    expect(s.time.paused).toBe(false);
  });

  it('restart while paused clears the freeze marker', () => {
    const s = withBuffs(makeScene());
    s.togglePause();
    s.restartRun();
    expect(s.freezeStartedAt).toBeNull();
    expect(s.paused).toBe(false);
    expect(s.time.paused).toBe(false);
  });
});

describe('pause keeps a live combo', () => {
  const withCombo = (s) => {
    s.comboMultiplier = 5;
    s.lastKillAt = s.time.now - 1000;
    return s;
  };

  it('shifts lastKillAt by the paused span on resume', () => {
    const s = withCombo(makeScene());
    s.togglePause();
    s.time.now += 10000;
    s.togglePause();
    expect(s.lastKillAt).toBe(0 + 10000);
  });

  it('shifts once across pause -> cheat open/close -> resume', () => {
    const s = withCombo(makeScene());
    s.togglePause();
    s.time.now += 3000;
    s.openCheat();
    s.time.now += 4000;
    s.closeCheat();
    expect(s.lastKillAt).toBe(0);
    s.time.now += 3000;
    s.togglePause();
    expect(s.lastKillAt).toBe(10000);
  });

  it('keeps the combo window across a cheat prompt from live play', () => {
    const s = withCombo(makeScene());
    s.openCheat();
    s.time.now += 6000;
    s.closeCheat();
    expect(s.lastKillAt).toBe(6000);
  });
});

describe('combo window after a shifted resume', () => {
  it('breaks at comboResetMs - e after resume, not before', () => {
    const s = makeScene();
    s.runtime = { comboResetMs: 2500 };
    s.breakCombo = vi.fn();
    s.comboMultiplier = 5;
    s.lastKillAt = s.time.now - 1000; // e = 1000 ms into the window
    s.togglePause();
    s.time.now += 30000;
    s.togglePause();
    const resumeAt = s.time.now;
    P.maybeDecayCombo.call(s, resumeAt + 1500 - 1);
    expect(s.breakCombo).not.toHaveBeenCalled();
    P.maybeDecayCombo.call(s, resumeAt + 1500 + 1);
    expect(s.breakCombo).toHaveBeenCalledTimes(1);
  });
});

describe('pause keeps the heart delay (AF-0239)', () => {
  const withHeal = (s) => {
    s.healPlan = { enabled: true, dueAt: s.time.now + 22000 };
    return s;
  };

  it('shifts the due time by the paused span, so the delay does not drain', () => {
    const s = withHeal(makeScene());
    s.togglePause();
    s.time.now += 30000; // longer than the whole 20-25 s delay
    s.togglePause();
    expect(s.healPlan.dueAt - s.time.now).toBe(22000);
  });

  it('shifts once across pause -> cheat open/close -> resume', () => {
    const s = withHeal(makeScene());
    s.togglePause();
    s.time.now += 3000;
    s.openCheat();
    s.time.now += 4000;
    s.closeCheat();
    expect(s.healPlan.dueAt).toBe(23000); // still frozen: not shifted yet
    s.time.now += 3000;
    s.togglePause();
    expect(s.healPlan.dueAt).toBe(1000 + 22000 + 10000);
  });

  it('leaves a pending-free plan (null due time) and a missing plan alone', () => {
    const s = makeScene();
    s.healPlan = { enabled: false, dueAt: null };
    s.togglePause();
    s.time.now += 5000;
    s.togglePause();
    expect(s.healPlan.dueAt).toBeNull();
    s.healPlan = null;
    s.togglePause();
    s.time.now += 5000;
    expect(() => s.togglePause()).not.toThrow();
  });
});
