import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import AimReticle, { reticlePosition } from '../src/input/aimReticle.js';

// AF-0195: pure reticle placement for the touch aim crosshair.
describe('reticlePosition', () => {
  it('places the point distance px away along the angle', () => {
    const p = reticlePosition(400, 300, 0, 160, 800, 600, 10);
    expect(p.x).toBeCloseTo(560);
    expect(p.y).toBeCloseTo(300);
    const q = reticlePosition(400, 300, Math.PI / 2, 160, 800, 600, 10);
    expect(q.x).toBeCloseTo(400);
    expect(q.y).toBeCloseTo(460);
  });

  it('clamps the point inside the arena bounds with a margin', () => {
    const p = reticlePosition(780, 20, -Math.PI / 4, 160, 800, 600, 12);
    expect(p.x).toBe(788);
    expect(p.y).toBe(12);
    const q = reticlePosition(10, 590, (3 * Math.PI) / 4, 160, 800, 600, 12);
    expect(q.x).toBe(12);
    expect(q.y).toBe(588);
  });
});

function fakeGraphics() {
  const g = { visible: false, alpha: 1, rects: 0, x: 0, y: 0 };
  for (const m of ['setDepth']) g[m] = () => g;
  g.setVisible = (v) => {
    g.visible = v;
    return g;
  };
  g.setAlpha = (a) => {
    g.alpha = a;
    return g;
  };
  g.setPosition = (x, y) => {
    g.x = x;
    g.y = y;
    return g;
  };
  g.clear = () => {
    g.rects = 0;
  };
  g.fillStyle = () => {};
  g.fillRect = () => {
    g.rects++;
  };
  g.destroy = () => {};
  return g;
}

describe('AimReticle', () => {
  const scene = {
    scale: { displaySize: { height: 390 } },
    add: { graphics: fakeGraphics },
  };

  it('is 28-36 CSS px across on a 390 px tall phone', () => {
    const r = new AimReticle(scene);
    expect(r.size * (390 / 600)).toBeGreaterThanOrEqual(28);
    expect(r.size * (390 / 600)).toBeLessThanOrEqual(36);
  });

  it('is soft: held alpha at most 0.6, core colour not pure white, subtle outline', () => {
    const T = CFG.touch.crosshair;
    expect(T.activeAlpha).toBeLessThanOrEqual(0.6);
    expect(T.color).not.toBe(0xffffff);
    expect(T.outlineAlpha).toBeLessThanOrEqual(0.35);
    expect(T.fadeOutMs).toBeLessThanOrEqual(300);
  });

  it('shows while held, fades out after release, then is hidden for good', () => {
    const r = new AimReticle(scene);
    const p = { x: 400, y: 300 };
    r.update(16, p, 0, false, 800, 600, 8);
    expect(r.visible).toBe(false); // never shown before the first aim
    r.update(16, p, 0, true, 800, 600, 8);
    expect(r.visible).toBe(true);
    expect(r.alpha).toBe(CFG.touch.crosshair.activeAlpha);
    expect(r.reticle.x).toBeCloseTo(560);
    expect(r.line.rects).toBeGreaterThan(0);
    r.update(16, p, 0, false, 800, 600, 8);
    expect(r.visible).toBe(true); // mid-fade
    expect(r.alpha).toBeLessThan(CFG.touch.crosshair.activeAlpha);
    for (let i = 0; i < 60; i++) r.update(16, p, 0, false, 800, 600, 8);
    expect(r.visible).toBe(false);
    expect(r.line.visible).toBe(false);
    expect(r.alpha).toBe(0);
    r.update(16, p, 0, true, 800, 600, 8); // a new aim brings it back
    expect(r.visible).toBe(true);
    r.hide();
    expect(r.visible).toBe(false);
    r.destroy();
  });
});
