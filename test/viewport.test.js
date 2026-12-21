import { describe, expect, it, vi } from 'vitest';

// Phaser can't be imported under happy-dom (its canvas feature-detection crashes),
// so stub the only Phaser surface viewport.js touches: the Scale constants.
vi.mock('phaser', () => ({
  default: {
    Scale: {
      NONE: 0,
      FIT: 3,
      CENTER_BOTH: 1,
      Events: {
        RESIZE: 'resize',
        ENTER_FULLSCREEN: 'enterfullscreen',
        LEAVE_FULLSCREEN: 'leavefullscreen',
      },
    },
  },
}));

const Phaser = (await import('phaser')).default;
const {
  fullscreenPreferred,
  mobileGameSize,
  resolveInitialScaleConfig,
  installViewport,
  MOBILE_MIN_WIDTH,
  MOBILE_MAX_WIDTH,
} = await import('../src/viewport.js');

describe('mobileGameSize', () => {
  it('holds height at 600 and matches the window aspect', () => {
    // 16:9-ish landscape phone.
    const { width, height } = mobileGameSize(1600, 720);
    expect(height).toBe(600);
    expect(width).toBe(Math.round(600 * (1600 / 720)));
  });

  it('a 4:3 window yields the base 800x600', () => {
    expect(mobileGameSize(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('clamps an extreme-wide aspect to the max width', () => {
    const { width } = mobileGameSize(5000, 600);
    expect(width).toBe(MOBILE_MAX_WIDTH);
  });

  it('clamps a sub-base aspect to the min width', () => {
    // round(600 * 500/600) = 500, below the floor.
    const { width } = mobileGameSize(500, 600);
    expect(width).toBe(MOBILE_MIN_WIDTH);
  });

  it('falls back to a sane size for degenerate window dimensions', () => {
    expect(mobileGameSize(0, 0)).toEqual({ width: 800, height: 600 });
    expect(mobileGameSize(Number.NaN, Number.NaN)).toEqual({ width: 800, height: 600 });
  });

  it('honours custom height/clamp options', () => {
    const { width, height } = mobileGameSize(1000, 500, { height: 400, maxWidth: 700 });
    expect(height).toBe(400);
    expect(width).toBe(700); // round(400 * 2) = 800, clamped to 700
  });
});

describe('resolveInitialScaleConfig', () => {
  it('desktop stays NONE at the fixed 800x600', () => {
    expect(resolveInitialScaleConfig(false)).toEqual({
      mode: Phaser.Scale.NONE,
      width: 800,
      height: 600,
    });
  });

  it('mobile uses FIT + CENTER_BOTH with an aspect-matched width', () => {
    const cfg = resolveInitialScaleConfig(true, { innerWidth: 1200, innerHeight: 600 });
    expect(cfg.mode).toBe(Phaser.Scale.FIT);
    expect(cfg.autoCenter).toBe(Phaser.Scale.CENTER_BOTH);
    expect(cfg.height).toBe(600);
    expect(cfg.width).toBe(1200);
  });
});

describe('fullscreenPreferred', () => {
  it('defaults on for touch/mobile and off for desktop when unset', () => {
    expect(fullscreenPreferred(null, true)).toBe(true);
    expect(fullscreenPreferred(undefined, true)).toBe(true);
    expect(fullscreenPreferred(null, false)).toBe(false);
    expect(fullscreenPreferred(undefined, false)).toBe(false);
  });

  it('an explicit choice wins on any device', () => {
    expect(fullscreenPreferred(false, true)).toBe(false);
    expect(fullscreenPreferred(true, false)).toBe(true);
  });
});

describe('hudScaleFor', () => {
  it('is exactly 1 when not in touch mode, whatever the displayed height', async () => {
    const { hudScaleFor } = await import('../src/viewport.js');
    expect(hudScaleFor(false, 390)).toBe(1);
    expect(hudScaleFor(false, 100)).toBe(1);
  });

  it('scales by 600 / displayHeight on touch, clamped to [1, touchScaleMax]', async () => {
    const { hudScaleFor } = await import('../src/viewport.js');
    const { CFG } = await import('../src/config.js');
    expect(hudScaleFor(true, 390)).toBeCloseTo(600 / 390, 6); // 844x390 phone
    expect(hudScaleFor(true, 600)).toBe(1);
    expect(hudScaleFor(true, 900)).toBe(1); // tablet / big screen never shrinks
    expect(hudScaleFor(true, 200)).toBe(CFG.hud.touchScaleMax); // capped
  });

  it('falls back to 1 for missing or invalid heights', async () => {
    const { hudScaleFor } = await import('../src/viewport.js');
    for (const h of [undefined, null, 0, -5, Number.NaN]) expect(hudScaleFor(true, h)).toBe(1);
  });
});

describe('menuFontScale', () => {
  it('is exactly 1 when not in touch mode, whatever the displayed height', async () => {
    const { menuFontScale } = await import('../src/viewport.js');
    expect(menuFontScale(false, 390)).toBe(1);
    expect(menuFontScale(false, 100)).toBe(1);
  });

  it('on a 390 px phone display scales up but stays within [1, 1.3]', async () => {
    const { menuFontScale } = await import('../src/viewport.js');
    const { CFG } = await import('../src/config.js');
    expect(CFG.menu.touchFontScaleMax).toBe(1.3);
    const s = menuFontScale(true, 390);
    expect(s).toBeGreaterThan(1);
    expect(s).toBeLessThanOrEqual(1.3);
    expect(menuFontScale(true, 500)).toBeCloseTo(1.2, 6); // 600 / 500, under the cap
  });

  it('never shrinks when the display is taller than the 600 canvas', async () => {
    const { menuFontScale } = await import('../src/viewport.js');
    expect(menuFontScale(true, 600)).toBe(1);
    expect(menuFontScale(true, 900)).toBe(1);
  });

  it('falls back to 1 for missing or invalid heights', async () => {
    const { menuFontScale } = await import('../src/viewport.js');
    for (const h of [undefined, null, 0, -5, Number.NaN]) expect(menuFontScale(true, h)).toBe(1);
  });
});

describe('installViewport (touch) parent-bounds refresh', () => {
  // Stub of the Phaser ScaleManager surface applyMobileSize touches. `calls`
  // records ordering so we can assert getParentBounds precedes setGameSize.
  function makeScale(parentChanged) {
    const calls = [];
    const scale = {
      width: 800,
      height: 600,
      calls,
      on: vi.fn(),
      getParentBounds: vi.fn(() => {
        calls.push('getParentBounds');
        return parentChanged.value;
      }),
      setGameSize: vi.fn((w, h) => {
        calls.push('setGameSize');
        scale.width = w;
        scale.height = h;
      }),
      refresh: vi.fn(() => calls.push('refresh')),
    };
    return scale;
  }

  function resizeTo(w, h) {
    window.innerWidth = w;
    window.innerHeight = h;
    window.dispatchEvent(new Event('resize'));
  }

  it('reads the parent bounds before setGameSize when the logical size changes', () => {
    const parentChanged = { value: true };
    const scale = makeScale(parentChanged);
    window.innerWidth = 800;
    window.innerHeight = 600;
    installViewport({ scale }, { touch: true });
    scale.calls.length = 0;
    resizeTo(700, 500); // logical 840x600 -> differs from 800x600
    expect(scale.calls.indexOf('getParentBounds')).toBeGreaterThanOrEqual(0);
    expect(scale.calls.indexOf('getParentBounds')).toBeLessThan(scale.calls.indexOf('setGameSize'));
    expect(scale.setGameSize).toHaveBeenLastCalledWith(840, 600);
  });

  it('refreshes once when only the parent changed (same logical size)', () => {
    const parentChanged = { value: true };
    const scale = makeScale(parentChanged);
    window.innerWidth = 800;
    window.innerHeight = 600;
    installViewport({ scale }, { touch: true });
    scale.setGameSize.mockClear();
    scale.refresh.mockClear();
    resizeTo(400, 300); // same 4:3 aspect -> logical size stays 800x600
    expect(scale.setGameSize).not.toHaveBeenCalled();
    expect(scale.refresh).toHaveBeenCalledTimes(1);
  });

  it('does neither refresh nor setGameSize when nothing changed', () => {
    const parentChanged = { value: false };
    const scale = makeScale(parentChanged);
    window.innerWidth = 800;
    window.innerHeight = 600;
    installViewport({ scale }, { touch: true });
    scale.setGameSize.mockClear();
    scale.refresh.mockClear();
    resizeTo(800, 600);
    expect(scale.getParentBounds).toHaveBeenCalled();
    expect(scale.setGameSize).not.toHaveBeenCalled();
    expect(scale.refresh).not.toHaveBeenCalled();
  });

  it('does not add a second refresh when setGameSize already ran', () => {
    const parentChanged = { value: true };
    const scale = makeScale(parentChanged);
    window.innerWidth = 800;
    window.innerHeight = 600;
    installViewport({ scale }, { touch: true });
    scale.refresh.mockClear();
    resizeTo(700, 500);
    expect(scale.refresh).not.toHaveBeenCalled();
  });
});

describe('visibleViewportSize / containerBox (AF-0193)', async () => {
  const { visibleViewportSize, containerBox } = await import('../src/viewport.js');

  it('prefers visualViewport over the (toolbar-inflated) window size', () => {
    const win = { innerWidth: 844, innerHeight: 390, visualViewport: { width: 780, height: 320 } };
    expect(visibleViewportSize(win)).toEqual({ width: 780, height: 320 });
  });

  it('falls back to the window size without a usable visualViewport', () => {
    expect(visibleViewportSize({ innerWidth: 844, innerHeight: 390 })).toEqual({
      width: 844,
      height: 390,
    });
    const bad = { innerWidth: 700, innerHeight: 500, visualViewport: { width: 0, height: NaN } };
    expect(visibleViewportSize(bad)).toEqual({ width: 700, height: 500 });
  });

  it('subtracts safe-area insets and adds the visual viewport offset', () => {
    const box = containerBox(
      { width: 800, height: 300 },
      { top: 0, right: 47, bottom: 21, left: 47 },
      { left: 2, top: 3 },
    );
    expect(box).toEqual({ left: 49, top: 3, width: 706, height: 279 });
  });

  it('ignores invalid insets and never returns a zero size', () => {
    expect(containerBox({ width: 10, height: 10 }, { left: -5, top: NaN })).toEqual({
      left: 0,
      top: 0,
      width: 10,
      height: 10,
    });
    expect(containerBox({ width: 10, height: 10 }, { left: 20, right: 20 }).width).toBe(1);
  });
});

describe('fullscreen and pinch-zoom handling (AF-0193)', async () => {
  const { containerBox, visibleViewportSize, visualViewportOffset } = await import(
    '../src/viewport.js'
  );

  it('containerBox ignores insets and offsets in fullscreen', () => {
    const box = containerBox(
      { width: 844, height: 390 },
      { top: 0, right: 47, bottom: 21, left: 47 },
      { left: 5, top: 5 },
      true,
    );
    expect(box).toEqual({ left: 0, top: 0, width: 844, height: 390 });
  });

  it('ignores the visual viewport while pinch-zoomed', () => {
    const win = {
      innerWidth: 844,
      innerHeight: 390,
      visualViewport: { width: 300, height: 140, scale: 2.8, offsetLeft: 40, offsetTop: 20 },
    };
    expect(visibleViewportSize(win)).toEqual({ width: 844, height: 390 });
    expect(visualViewportOffset(win)).toEqual({ left: 0, top: 0 });
  });

  it('uses the visual viewport and its offset at scale 1', () => {
    const win = {
      innerWidth: 844,
      innerHeight: 390,
      visualViewport: { width: 800, height: 340, scale: 1, offsetLeft: 3, offsetTop: 4 },
    };
    expect(visibleViewportSize(win)).toEqual({ width: 800, height: 340 });
    expect(visualViewportOffset(win)).toEqual({ left: 3, top: 4 });
  });
});
