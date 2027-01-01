import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  bossArtFiles,
  bossBodyGeometry,
  bossFrameReady,
  bossLoadOrder,
  createBossArtLoader,
  isBossSpriteId,
  nextBossTier,
} from '../src/bossArt.js';
import { CFG } from '../src/config.js';
import { BOSS_SPRITES, ENEMY_SPRITES } from '../src/enemies.js';

const { variants, everyNWaves } = CFG.boss;

describe('boss art loading order', () => {
  it('finds the next boss tier from the start wave', () => {
    expect(nextBossTier(1, 10)).toBe(1);
    expect(nextBossTier(10, 10)).toBe(1);
    expect(nextBossTier(11, 10)).toBe(2);
    expect(nextBossTier(21, 10)).toBe(3);
  });

  it('loads the warden first on a fresh run, covering every variant once', () => {
    const order = bossLoadOrder(1, everyNWaves, variants);
    expect(order[0]).toBe('warden');
    expect(new Set(order).size).toBe(variants.length);
  });

  it('loads the wave-20 boss first for a wave-11 continue, then later tiers, then earlier', () => {
    const order = bossLoadOrder(11, everyNWaves, variants);
    expect(order[0]).toBe(variants[1].id);
    expect(order[1]).toBe(variants[2].id);
    expect(order.at(-1)).toBe(variants[0].id);
    expect(new Set(order).size).toBe(variants.length);
  });

  it('clamps a start wave past the final boss to the last variant', () => {
    expect(bossLoadOrder(500, everyNWaves, variants)[0]).toBe(variants.at(-1).id);
  });
});

describe('boss art files', () => {
  it('lists the idle_s sheet first and every frame exactly once', () => {
    for (const id of Object.keys(BOSS_SPRITES)) {
      const files = bossArtFiles(id);
      expect(files[0]).toMatchObject({ kind: 'sheet', key: ENEMY_SPRITES[id].key });
      expect(files).toHaveLength(Object.keys(BOSS_SPRITES[id]).length);
      expect(new Set(files.map((f) => f.key)).size).toBe(files.length);
    }
  });

  it('does not spawn the warden from the squat warden_idle_s.png frame (AF-0329)', () => {
    expect(BOSS_SPRITES.warden.idle_s.key).toBe('boss-warden-idle-s');
    expect(BOSS_SPRITES.warden.idle_s.path).not.toContain('warden_idle_s.png');
  });

  it('marks boss ids but not normal enemies', () => {
    expect(isBossSpriteId('warden')).toBe(true);
    expect(isBossSpriteId('monster')).toBe(false);
  });

  it('reports frame readiness from the texture manager', () => {
    const loaded = new Set([BOSS_SPRITES.warden.idle_s.key]);
    const textures = { exists: (k) => loaded.has(k) };
    expect(bossFrameReady(textures, 'warden', 'idle_s')).toBe(true);
    expect(bossFrameReady(textures, 'warden', 'enrage')).toBe(false);
    expect(bossFrameReady(textures, 'warden', 'nope')).toBe(false);
    expect(bossFrameReady(textures, 'ghost', 'idle_s')).toBe(false);
  });
});

describe('boss hitbox is the same with art and fallback', () => {
  it('has a world-space hit radius and centre equal to cfg.hitRadius', () => {
    const cfg = CFG.boss;
    const art = bossBodyGeometry(cfg, true);
    const fallback = bossBodyGeometry(cfg, false);
    expect(art.radius * art.baseScale).toBeCloseTo(cfg.hitRadius);
    expect(fallback.radius * fallback.baseScale).toBeCloseTo(cfg.hitRadius);
    expect(art.offset + art.radius).toBe(128);
    expect(fallback.offset + fallback.radius).toBe(cfg.radius);
  });
});

describe('background boss art loader', () => {
  const makeTextures = () => {
    const keys = new Set();
    return {
      keys,
      exists: (k) => keys.has(k),
      addImage: (k) => keys.add(k),
      addSpriteSheet: (k) => keys.add(k),
    };
  };
  const flush = () => new Promise((r) => setTimeout(r, 0));

  it('loads in queue order, honouring the concurrency cap', async () => {
    const textures = makeTextures();
    const started = [];
    const loader = createBossArtLoader({
      textures,
      concurrency: 2,
      loadImage: (p) => {
        started.push(p);
        return Promise.resolve({});
      },
    });
    const files = ['a', 'b', 'c'].map((k) => ({ kind: 'image', key: k, path: k }));
    expect(loader.queue(files)).toBe(3);
    expect(started).toEqual(['a', 'b']);
    await flush();
    expect(started).toEqual(['a', 'b', 'c']);
    expect([...textures.keys]).toEqual(['a', 'b', 'c']);
    expect(loader.pendingCount).toBe(0);
  });

  it('requests a key once across repeated queues (quit and replay), no duplicate adds', async () => {
    const textures = makeTextures();
    const added = [];
    textures.addImage = (k) => {
      added.push(k);
      textures.keys.add(k);
    };
    let release;
    const gate = new Promise((r) => {
      release = r;
    });
    const requested = [];
    const loader = createBossArtLoader({
      textures,
      loadImage: (p) => {
        requested.push(p);
        return gate.then(() => ({}));
      },
    });
    const files = [{ kind: 'image', key: 'a', path: 'a' }];
    expect(loader.queue(files)).toBe(1);
    expect(loader.queue(files)).toBe(0); // second run while the first is in flight
    release();
    await flush();
    expect(loader.queue(files)).toBe(0); // already loaded
    expect(requested).toEqual(['a']);
    expect(added).toEqual(['a']);
  });

  it('adds sheets as spritesheets and retries a failed key on the next queue', async () => {
    const textures = makeTextures();
    let fail = true;
    const loader = createBossArtLoader({
      textures,
      loadImage: () => (fail ? Promise.reject(new Error('net')) : Promise.resolve({})),
    });
    const sheet = { kind: 'sheet', key: 's', path: 's', frameWidth: 256, frameHeight: 256 };
    loader.queue([sheet]);
    await flush();
    expect(textures.exists('s')).toBe(false);
    expect(loader.pendingCount).toBe(0);
    fail = false;
    expect(loader.queue([sheet])).toBe(1);
    await flush();
    expect(textures.exists('s')).toBe(true);
  });
});

describe('GameScene wiring', () => {
  const src = readFileSync('src/scenes/GameScene.js', 'utf8');
  const preload = src.slice(src.indexOf('  preload() {'), src.indexOf('  create(data'));
  it('preload no longer queues boss sprites', () => {
    expect(preload).not.toContain('BOSS_SPRITES');
    expect(preload).toContain('isBossSpriteId(id)');
    expect(preload).toContain('BOSS_BACKGROUND');
  });
  it('create queues the background boss load', () => {
    expect(src).toMatch(/this\.queueBossArt\(\);/);
  });
});
