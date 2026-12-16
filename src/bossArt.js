import { BOSS_SPRITES, ENEMY_SPRITES } from './enemies.js';

// AF-0094: boss art (~14.7 MB for all ten variants) is loaded in the background
// after a run starts instead of blocking the first frame. These helpers are the
// pure/testable part; GameScene owns the Phaser loader calls.

// Variant ids whose ENEMY_SPRITES sheet is a boss `idle_s` frame.
export const BOSS_VARIANT_IDS = Object.keys(BOSS_SPRITES);
const BOSS_ID_SET = new Set(BOSS_VARIANT_IDS);

export const isBossSpriteId = (id) => BOSS_ID_SET.has(id);

// First boss wave at or after `startWave`, as a 1-based boss tier.
export function nextBossTier(startWave, everyNWaves) {
  return Math.max(1, Math.ceil(Math.max(1, startWave) / everyNWaves));
}

// Variant ids in load order: the next boss's variant first, then the later
// tiers in order, then the ones already behind us. `variants` is
// CFG.boss.variants; tiers past the last repeat the final variant.
export function bossLoadOrder(startWave, everyNWaves, variants) {
  const first = Math.min(nextBossTier(startWave, everyNWaves) - 1, variants.length - 1);
  const ids = variants.map((v) => v.id).filter((id) => id && BOSS_ID_SET.has(id));
  const order = [];
  for (let i = 0; i < variants.length; i += 1) {
    const id = variants[(first + i) % variants.length].id;
    if (id && BOSS_ID_SET.has(id) && !order.includes(id)) order.push(id);
  }
  return order.length ? order : ids;
}

// Files for one variant: the idle_s spritesheet first (it decides art vs
// fallback), then every other frame as a plain image.
export function bossArtFiles(variantId) {
  const frames = BOSS_SPRITES[variantId];
  if (!frames) return [];
  const sheet = ENEMY_SPRITES[variantId];
  const files = [{ kind: 'sheet', ...sheet }];
  for (const [name, def] of Object.entries(frames)) {
    if (name === 'idle_s') continue;
    files.push({ kind: 'image', key: def.key, path: def.path });
  }
  return files;
}

// True when `frame` of the variant is defined and its texture is loaded.
export function bossFrameReady(textures, variantId, frame) {
  const def = BOSS_SPRITES[variantId]?.[frame];
  return Boolean(def && textures.exists(def.key));
}

// Body circle for the boss, identical in world space with art and fallback.
export function bossBodyGeometry(cfg, withArt, artScale = 0.68, artCenter = 128) {
  const baseScale = withArt ? artScale : 1;
  const radius = withArt ? cfg.hitRadius / baseScale : cfg.hitRadius;
  const center = withArt ? artCenter : cfg.radius;
  return { baseScale, radius, offset: center - radius };
}

const loadImageElement = (path) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`failed to load ${path}`));
    img.src = path;
  });

// Background boss-art loader. It deliberately bypasses the per-scene Phaser
// loader: that loader aborts its queue when GameScene shuts down, but requests
// already in flight still complete and add their textures, so a quick
// quit-and-replay re-queued them and logged "Texture key already in use". Here
// the pending set is process-wide (the texture manager is game-wide), so a key
// is requested once whichever run asks for it, and a failed request is dropped
// from the set so the next run retries it. Boss rendering checks
// `textures.exists` per frame (bossFrameReady), so late or failed art falls
// back to the drawn boss.
export function createBossArtLoader({ textures, loadImage = loadImageElement, concurrency = 6 }) {
  const pending = new Set();
  const waiting = [];
  let active = 0;

  const pump = () => {
    while (active < concurrency && waiting.length) {
      const file = waiting.shift();
      active += 1;
      loadImage(file.path)
        .then((img) => {
          if (textures.exists(file.key)) return;
          if (file.kind === 'sheet') {
            textures.addSpriteSheet(file.key, img, {
              frameWidth: file.frameWidth,
              frameHeight: file.frameHeight,
            });
          } else {
            textures.addImage(file.key, img);
          }
        })
        .catch(() => {})
        .finally(() => {
          pending.delete(file.key);
          active -= 1;
          pump();
        });
    }
  };

  return {
    // Queues files in order, skipping loaded or already-requested keys.
    // Returns the number newly queued.
    queue(files) {
      let added = 0;
      for (const file of files) {
        if (textures.exists(file.key) || pending.has(file.key)) continue;
        pending.add(file.key);
        waiting.push(file);
        added += 1;
      }
      pump();
      return added;
    },
    get pendingCount() {
      return pending.size;
    },
  };
}

let shared = null;
export function bossArtLoader(textures) {
  if (!shared || shared.textures !== textures) {
    shared = { textures, loader: createBossArtLoader({ textures }) };
  }
  return shared.loader;
}
