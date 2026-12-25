import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  bossHitCues,
  markerAllowed,
  markerCap,
  markerFrame,
  markerLabel,
  markerPosition,
} from '../src/bossHitFx.js';
import { CFG } from '../src/config.js';
import { liveCount } from '../src/hitFx.js';
import { Save } from '../src/save.js';
import GameScene from '../src/scenes/GameScene.js';

// AF-0235: boss hit confirmation. Pure decisions first, then the real scene methods.

vi.mock('phaser', () => {
  class Scene {}
  const stub = {
    Scene,
    Math: { Distance: { Between: (x1, y1, x2, y2) => Math.hypot(x1 - x2, y1 - y2) } },
    Display: {},
    Utils: {},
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
const fx = CFG.boss.hitFx;

describe('boss hit cue helpers', () => {
  it('maps each hit type to its cues', () => {
    expect(bossHitCues({ hitWeak: true, shieldUp: true })).toEqual({
      pain: false,
      ring: true,
      marker: true,
    });
    expect(bossHitCues({ hitWeak: true, shieldUp: false }).ring).toBe(true);
    expect(bossHitCues({ hitWeak: false, shieldUp: false })).toEqual({
      pain: true,
      ring: false,
      marker: false,
    });
    expect(bossHitCues({ hitWeak: false, shieldUp: true })).toEqual({
      pain: false,
      ring: false,
      marker: false,
    });
  });

  it('allows one marker per 150 ms and caps live text at 4, or 2 on Low', () => {
    expect(fx.marker.minGapMs).toBe(150);
    expect(markerAllowed(1000, 900, fx)).toBe(false);
    expect(markerAllowed(1050, 900, fx)).toBe(true);
    expect(markerCap(false, fx)).toBe(4);
    expect(markerCap(true, fx)).toBe(2);
  });

  it('builds the label from the weak-point multiplier', () => {
    expect(markerLabel(CFG.boss.weakPoint.damageMult)).toBe('x2.5');
    expect(markerLabel(3)).toBe('x3');
  });

  it('keeps the marker below the boss bar and inside the canvas', () => {
    const bar = CFG.boss.bar;
    const p = markerPosition(-50, 10, 800, fx);
    expect(p.x).toBe(fx.marker.edgePad);
    expect(p.y - fx.marker.rise).toBeGreaterThanOrEqual(fx.marker.minY);
    expect(fx.marker.minY).toBeGreaterThan(bar.nameY + 20);
    expect(markerPosition(900, 400, 800, fx).x).toBe(800 - fx.marker.edgePad);
    expect(markerPosition(400, 300, 800, fx).y).toBe(300 - fx.marker.offsetY);
  });

  it('rises and fades the marker', () => {
    expect(markerFrame(0, fx)).toEqual({ rise: 0, alpha: 1 });
    const end = markerFrame(fx.marker.lifeMs, fx);
    expect(end.rise).toBe(fx.marker.rise);
    expect(end.alpha).toBe(0);
  });

  it('keeps the pain flash within the judge limits', () => {
    expect(fx.pain.alpha).toBeLessThanOrEqual(0.35);
    expect(fx.pain.lifeMs).toBeLessThanOrEqual(90);
  });
});

function obj() {
  const o = { active: true, visible: true, text: '' };
  for (const n of [
    'setDepth',
    'setPosition',
    'setStrokeStyle',
    'setAlpha',
    'setRadius',
    'setOrigin',
    'setY',
  ]) {
    o[n] = () => o;
  }
  o.setActive = (on) => {
    o.active = on;
    return o;
  };
  o.setVisible = (on) => {
    o.visible = on;
    return o;
  };
  o.setText = (t) => {
    o.text = t;
    return o;
  };
  o.destroy = vi.fn();
  return o;
}

function makeScene(now = { now: 1000 }) {
  const made = [];
  const make = () => {
    const o = obj();
    made.push(o);
    return o;
  };
  const scene = {
    add: { ellipse: make, circle: make, text: make },
    time: now,
    scale: { width: 800 },
    bossHitConfirm: P.bossHitConfirm,
  };
  for (const n of [
    'initBossHitFx',
    'spawnBossPain',
    'spawnBossWeakRing',
    'spawnBossMarker',
    'updateBossHitFx',
    'destroyBossHitFx',
  ]) {
    scene[n] = P[n];
  }
  scene.initBossHitFx();
  return { scene, made, clock: now };
}

describe('boss hit FX on the scene', () => {
  afterEach(() => Save.setQuality('auto'));

  it('a body hit with the shield down shows only the pain ellipse, once', () => {
    Save.setQuality('high');
    const { scene } = makeScene();
    scene.bossHitConfirm(10, 200, 'body');
    scene.bossHitConfirm(20, 200, 'body');
    expect(scene.bossPain.active).toBe(true);
    expect(scene.bossHitFxStats.pain).toBe(2); // restarted, still one object
    expect(liveCount(scene.bossWeakRings)).toBe(0);
    expect(liveCount(scene.bossMarkers)).toBe(0);
  });

  it('a shielded non-weak hit shows nothing', () => {
    Save.setQuality('high');
    const { scene, made } = makeScene();
    scene.bossHitConfirm(10, 200, 'shield');
    expect(made).toHaveLength(0);
  });

  it('a weak hit shows the ring and the marker text, not the ellipse', () => {
    Save.setQuality('high');
    const { scene } = makeScene();
    scene.bossHitConfirm(300, 200, 'weak');
    expect(scene.bossPain).toBeNull();
    expect(liveCount(scene.bossWeakRings)).toBe(1);
    expect(scene.bossMarkers.map((t) => t.text)).toEqual(['x2.5']);
  });

  it('rate limits markers to one per 150 ms and caps live text at 4', () => {
    Save.setQuality('high');
    const { scene, clock } = makeScene();
    scene.bossHitConfirm(300, 200, 'weak');
    clock.now += 100;
    scene.bossHitConfirm(300, 200, 'weak');
    expect(liveCount(scene.bossMarkers)).toBe(1);
    for (let i = 0; i < 10; i++) {
      clock.now += 150;
      scene.bossHitConfirm(300, 200, 'weak');
    }
    expect(liveCount(scene.bossMarkers)).toBe(4);
    expect(scene.bossHitFxStats.markerPeak).toBe(4);
    expect(liveCount(scene.bossWeakRings)).toBeLessThanOrEqual(fx.ring.max);
  });

  it('on Low draws only the text, capped at 2', () => {
    Save.setQuality('low');
    const { scene, clock } = makeScene();
    for (let i = 0; i < 10; i++) {
      clock.now += 150;
      scene.bossHitConfirm(300, 200, 'weak');
      scene.bossHitConfirm(300, 200, 'body');
    }
    expect(scene.bossPain).toBeNull();
    expect(scene.bossWeakRings).toHaveLength(0);
    expect(liveCount(scene.bossMarkers)).toBe(2);
  });

  it('draws no random numbers, expires effects and destroys them', () => {
    Save.setQuality('high');
    const random = vi.spyOn(Math, 'random');
    const { scene, made } = makeScene();
    scene.bossHitConfirm(300, 200, 'weak');
    scene.bossHitConfirm(300, 200, 'body');
    scene.updateBossHitFx(16);
    expect(random).not.toHaveBeenCalled();
    random.mockRestore();
    scene.updateBossHitFx(2000);
    expect(scene.bossPain.active).toBe(false);
    expect(liveCount(scene.bossWeakRings) + liveCount(scene.bossMarkers)).toBe(0);
    scene.destroyBossHitFx();
    for (const o of made) expect(o.destroy).toHaveBeenCalled();
  });

  it('boss HP, shield and phase numbers are the same with and without the FX', () => {
    const run = (withFx) => {
      Save.setQuality('high');
      const { scene } = makeScene();
      const calls = [];
      const full = {
        ...scene,
        bossHitFx: withFx ? P.bossHitFx : () => {},
        tweens: { add: () => {} },
        cameras: { main: { shake: () => {} } },
        updateBossBar: () => {},
        recordBossHit: () => {},
        bossShieldShatter: () => {},
        killBoss: () => calls.push('kill'),
        bossTryPhaseChange: () => calls.push('phase'),
      };
      full.add = { ...scene.add, circle: () => ({ ...obj(), setDepth: () => ({}) }) };
      const boss = {
        x: 400,
        y: 300,
        hp: 1000,
        maxHp: 1000,
        shield: 30,
        shieldUp: true,
        variant: { core: 0xffffff },
        weakPoints: [{ x: 460, y: 300 }],
      };
      const out = [];
      for (const [x, y] of [
        [400, 300],
        [400, 300],
        [460, 300],
        [400, 300],
        [460, 300],
      ]) {
        P.damageBoss.call(full, boss, x, y, 12);
        out.push([boss.hp, boss.shield, boss.shieldUp]);
      }
      return { out, calls };
    };
    expect(run(true)).toEqual(run(false));
  });
});
