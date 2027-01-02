import { FRAME_PREFIX, framesBuilt } from './buttonFrames.js';
import { getMod, getWeapon } from './catalog.js';
import { CFG } from './config.js';
import { ENEMY_BODY_CENTER } from './enemyBodyCenter.js';
import { getQualityOverride, isLowQuality } from './quality.js';
import { Save } from './save.js';
import { installSeededRandom } from './testing/seededRandom.js';

// Read-only introspection + test-only control surface for the Playwright E2E
// suite and the autodev play harness (docs/autodev/DESIGN.md §5).
//
// Everything here is inert unless the page is opened with `?e2e=1`: real players
// never get `window.__arena`, a seeded Math.random, or the control actions.

function queryParam(name) {
  if (typeof window === 'undefined' || !window.location) return null;
  try {
    return new URLSearchParams(window.location.search).get(name);
  } catch {
    return null;
  }
}

// Returns true only when the page was opened with an explicit `?e2e=1` flag.
// Values of `0`/`false` (or a missing param) keep the hook disabled so real
// players never get the introspection surface.
export function isE2EEnabled() {
  const v = queryParam('e2e');
  return v !== null && v !== '0' && v !== 'false';
}

// The `?seed=<int>` value when e2e mode is on, else null.
export function getE2ESeed() {
  if (!isE2EEnabled()) return null;
  const raw = queryParam('seed');
  if (raw === null || raw === '') return null;
  const n = Number.parseInt(raw, 10);
  return Number.isFinite(n) ? n : null;
}

// `?e2e=1&renderer=headless`: run Phaser without drawing (logic + physics only)
// so the play harness can simulate stats-only runs much faster than real time.
// `renderer=canvas` and `renderer=webgl` force that renderer. Any other value (or
// none) leaves the game's own choice (src/rendererChoice.js).
export function getE2ERendererType(Phaser) {
  if (!isE2EEnabled()) return null;
  const renderer = queryParam('renderer');
  if (renderer === 'headless') return Phaser.HEADLESS;
  if (renderer === 'canvas') return Phaser.CANVAS;
  if (renderer === 'webgl') return Phaser.WEBGL;
  return null;
}

// `?e2e=1&fps=30`: cap the game loop so browser tests cost less (AF-0224). Null
// without the switch, so the boot config is then untouched.
//
// Phaser 3.90 steps only once the added animation-frame time reaches 1000/limit
// and carries no remainder over, so `limit: 30` waits for a third frame whenever two
// add up to just under 33.3 ms: about 22 steps/s at 60 Hz and 20.8 under
// Playwright's 16 ms clock. 10% headroom (limit 33) steps every second frame.
export function getE2EFpsConfig() {
  if (!isE2EEnabled()) return null;
  const fps = Number(queryParam('fps'));
  return Number.isInteger(fps) && fps > 0 ? { limit: Math.floor(fps * 1.1) } : null;
}

// Must run before Phaser boots so every random roll in the run is seeded.
export function installE2ERandom() {
  const seed = getE2ESeed();
  if (seed === null) return false;
  installSeededRandom(seed);
  return true;
}

const MAX_ERRORS = 50;

// Captures page errors and console.error calls into a ring buffer the harness
// can read without a CDP console listener.
function captureErrors() {
  const errors = [];
  const push = (msg) => {
    errors.push({ t: Date.now(), msg: String(msg).slice(0, 500) });
    if (errors.length > MAX_ERRORS) errors.shift();
  };
  window.addEventListener('error', (e) => push(e.message || e.error));
  window.addEventListener('unhandledrejection', (e) => push(`unhandledrejection: ${e.reason}`));
  const origError = console.error.bind(console);
  console.error = (...args) => {
    push(args.map((a) => (a instanceof Error ? a.message : String(a))).join(' '));
    origError(...args);
  };
  return errors;
}

// AF-0112: centroid (in frame px) of the pixels whose alpha is above 32 in RGBA data.
export function opaqueCentroid(px, width, height) {
  let sx = 0;
  let sy = 0;
  let n = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3] > 32) {
        sx += x + 0.5;
        sy += y + 0.5;
        n++;
      }
    }
  }
  return { x: sx / n, y: sy / n };
}

// AF-0191: bounding box of the opaque pixels (alpha > 32) in a frame, in frame px.
export function opaqueBounds(px, width, height) {
  let x0 = width;
  let y0 = height;
  let x1 = -1;
  let y1 = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (px[(y * width + x) * 4 + 3] > 32) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  return { x0, y0, x1: x1 + 1, y1: y1 + 1 };
}

function activeGameScene(game) {
  const gs = game.scene.getScene('GameScene');
  return gs?.scene.isActive() ? gs : null;
}

// Reads minimal, read-only state from the live GameScene (when running) so the
// Playwright E2E suite can assert real gameplay instead of canvas pixels. The
// richer `snapshot` (player, enemies, boss, pickups…) comes from
// GameScene.snapshotForTests().
function readGameState(game) {
  const gs = activeGameScene(game);
  if (!gs) return null;
  const base = {
    score: gs.score,
    wave: gs.wave,
    enemyCount: gs.enemies ? gs.enemies.countActive(true) : 0,
    gameOver: gs.gameOver,
  };
  return typeof gs.snapshotForTests === 'function' ? { ...base, ...gs.snapshotForTests() } : base;
}

// Switches to `key` from whatever is running, stopping every other active
// scene so menus don't keep running (music, input) behind a harness run.
function startScene(game, key, data) {
  const active = game.scene.getScenes(true);
  if (!active.length) {
    game.scene.start(key, data);
    return;
  }
  for (const s of active.slice(1)) {
    if (s.scene.key !== key) s.scene.stop();
  }
  active[0].scene.start(key, data);
}

function makeControl(game) {
  return {
    // Writes the loadout (if given) and starts a fresh run at `startWave`.
    startRun({ loadout, startWave = 1 } = {}) {
      if (loadout) {
        const s = Save.get();
        const weapons = loadout.weapons || s.loadout.weapons;
        const mods = loadout.mods || s.loadout.mods;
        // Test runs may use any catalog item: grant ownership first so
        // setLoadout's ownership checks accept the choice.
        Save.set((prev) => ({
          ...prev,
          ownedWeapons: [...new Set([...prev.ownedWeapons, ...weapons.filter(Boolean)])],
          ownedMods: [...new Set([...prev.ownedMods, ...mods.filter(Boolean)])],
          ownedSkins: loadout.skin
            ? [...new Set([...(prev.ownedSkins || ['default']), loadout.skin])]
            : prev.ownedSkins,
        }));
        Save.setLoadout(weapons, mods, loadout.skin);
      }
      startScene(game, 'GameScene', { startWave });
      return true;
    },
    // Persists the TOUCH setting the way the Settings row does (no reload).
    setTouchControls(value) {
      Save.setTouchControls(value);
      return true;
    },
    // AF-0250: makes `textures.exists(key)` answer false, as if the art were missing.
    hideTexture(key) {
      const exists = game.textures.exists.bind(game.textures);
      game.textures.exists = (k) => k !== key && exists(k);
    },
    startScene(key, data) {
      startScene(game, key, data);
      return true;
    },
    jumpToWave(n) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.jumpToWave(n);
      return true;
    },
    // AF-0369: replaces the wave's barrels with these [{x, y}] spots.
    placeBarrels(spots) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.placeBarrels(gs.wave, spots);
      return true;
    },
    // AF-0369: fires a real player bullet at barrel `i` from 120 px away on its left
    // (or its right, near the left edge). Returns false if there is no such barrel.
    shootBarrel(i) {
      const gs = activeGameScene(game);
      const b = gs?.barrels?.[i];
      if (!b) return false;
      const left = b.x - 120 >= 30;
      gs.player.sprite.setPosition(left ? b.x - 120 : b.x + 120, b.y);
      gs.aimAngle = left ? 0 : Math.PI;
      gs.fireBullet(gs.time.now);
      return true;
    },
    // Counts one boss kill in the current run's stats (AF-0073 flush e2e).
    creditBossKill() {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.runStats.bosses += 1;
      return true;
    },
    // Sets the run score and redraws the HUD (AF-0252 banner probe: long scores).
    setScore(n) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.score = n;
      gs.updateHUD(gs.time.now);
      return true;
    },
    addCoins(n) {
      const gs = activeGameScene(game);
      if (gs) gs.addCheatCoins(n);
      else Save.addToWallet(n);
      return true;
    },
    // Bot input. `aim` is an angle in radians (or null to keep the last one);
    // `dash`/`switchWeapon` are one-shot and consumed by the next frame.
    // Pass null to hand control back to keyboard/mouse/touch.
    input(input) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.setTestInput(input);
      return true;
    },
    // Narrow test-only controls for the poison puddle hitbox check (AF-0033):
    // drop a puddle, park the player, and read the real Arcade body geometry
    // (the snapshot reports the drawn circle, which cannot show a body offset).
    spawnPoisonPuddle(x, y) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.createPoisonPuddle(x, y, gs.time.now);
      return true;
    },
    placePlayer(x, y) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.player.sprite.setPosition(x, y);
      gs.player.sprite.body?.reset(x, y);
      gs.player.invulnerableUntil = 0;
      return true;
    },
    // AF-0190: park the player on a spot WITHOUT clearing i-frames (placePlayer
    // resets them), to hold it inside the boss overlap between contact hits.
    holdPlayerAt(x, y) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.player.sprite.setPosition(x, y);
      gs.player.sprite.body?.reset(x, y);
      return true;
    },
    hazardBodies() {
      const gs = activeGameScene(game);
      if (!gs?.hazards) return [];
      return gs.hazards
        .getChildren()
        .filter((h) => h.active && h.body)
        .map((h) => ({ cx: h.body.center.x, cy: h.body.center.y, halfWidth: h.body.halfWidth }));
    },
    // Gift-mod check (AF-0084): grant a specific gift mod through the real
    // activate path, hurt the player through the real damage path, or set hp.
    grantGiftMod(id) {
      const gs = activeGameScene(game);
      const mod = getMod(id);
      if (!gs || !mod) return false;
      gs.activateTempMod(mod);
      return true;
    },
    hurtPlayer(amount = 1) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.player.invulnerableUntil = 0;
      gs.damagePlayer(amount, 'test');
      return true;
    },
    // AF-0236 / AF-0190: raise the real shield, or set the Phoenix charges, so a
    // spec can check absorbed hits, boss contact and a revive. `fromPickup` marks
    // it as a gold-star shield (unused hits pay a reward at expiry).
    grantShield(fromPickup = false) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.activateShield(fromPickup);
      return true;
    },
    setPhoenixCharges(count) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.phoenixCharges = count;
      return true;
    },
    clearEnemies() {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.enemies.getChildren().forEach((e) => {
        e.destroy();
      });
      gs.enemyProjectiles.clear(true, true);
      return true;
    },
    setPlayerHp(hp) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.player.hp = hp;
      return true;
    },
    // Test-only projectile/coin probes for the body-vs-drawn-centre check
    // (AF-0103). Everything is parked (zero velocity) so bodies can be compared
    // with the drawn shapes after real physics steps.
    spawnProbeShot(x, y, radius) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.fireEnemyShot(
        { x, y, type: 'probe' },
        0,
        0,
        gs.time.now,
        radius,
        0xff0000,
        0xffffff,
        0,
        60000,
        1,
      );
      return true;
    },
    // AF-0249: spawns the gold-star pickup, freezes its tweens, parks it at
    // x,y with the given angle (deg) and scale. Reads the drawn centre (the
    // rendered path centroid, polygon points minus displayOrigin, transformed
    // like Phaser's renderer does) next to the real Arcade body centre.
    probeShieldStar(x, y, angle = 0, scale = 1) {
      const gs = activeGameScene(game);
      if (!gs) return null;
      gs.despawnShieldBonus();
      gs.spawnShieldBonus();
      const star = gs.shieldPickup;
      if (!star) return null;
      star.pulseTween?.stop();
      star.rotateTween?.stop();
      star.setPosition(x, y).setAngle(angle).setScale(scale);
      star.body.reset(x, y);
      star.body.updateFromGameObject();
      const pts = star.geom.points;
      let cx = 0;
      let cy = 0;
      for (const p of pts) {
        cx += p.x;
        cy += p.y;
      }
      cx = (cx / pts.length - star.displayOriginX) * star.scaleX;
      cy = (cy / pts.length - star.displayOriginY) * star.scaleY;
      const r = star.rotation;
      const bounds = star.getBounds();
      return {
        posX: star.x,
        posY: star.y,
        bodyX: star.body.center.x,
        bodyY: star.body.center.y,
        bodyR: star.body.halfWidth,
        drawnX: star.x + cx * Math.cos(r) - cy * Math.sin(r),
        drawnY: star.y + cx * Math.sin(r) + cy * Math.cos(r),
        boundsX: bounds.centerX,
        boundsY: bounds.centerY,
      };
    },
    clearProbeShots() {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.enemyProjectiles.clear(true, true);
      return true;
    },
    spawnProbeCoin(kind, x, y) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      if (kind === 'big') gs.spawnBigCoin(x, y, 5);
      else {
        gs.spawnCoins(x, y, 1);
        gs.coins.getChildren().at(-1).body.setVelocity(0, 0);
      }
      return true;
    },
    // AF-0285 tween-leak staging: `n` parked enemy shots / big coins, either on
    // the player (a hit / a collect) or far away, with a short life so they
    // expire or time out through the real update paths.
    spawnLeakShots(n, { lifetimeMs = 60000, atPlayer = false } = {}) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      const px = gs.player.sprite.x;
      const py = gs.player.sprite.y;
      for (let i = 0; i < n; i++) {
        const x = atPlayer ? px : 60 + (i % 10) * 20;
        const y = atPlayer ? py : 60 + Math.floor(i / 10) * 20;
        const at = { x, y, type: 'probe' };
        gs.fireEnemyShot(at, 0, 0, gs.time.now, 6, 0xff0000, 0xffffff, 0, lifetimeMs, 0);
      }
      return true;
    },
    spawnLeakCoins(n, { lifeMs = null, atPlayer = false } = {}) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      const px = gs.player.sprite.x;
      const py = gs.player.sprite.y;
      for (let i = 0; i < n; i++) {
        gs.spawnBigCoin(atPlayer ? px : 700 - i * 20, atPlayer ? py : 80, 5);
        if (lifeMs != null) gs.coins.getChildren().at(-1).lifeMs = lifeMs;
      }
      return true;
    },
    clearBossShots() {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.clearBossProjectiles(true);
      return true;
    },
    // Read-only: the live tween count and how many tweens target a destroyed
    // object (no scene or inactive).
    tweenAudit() {
      const gs = activeGameScene(game);
      if (!gs) return null;
      const all = gs.tweens.getTweens();
      const dead = all.filter((t) => t.targets.some((o) => !o.scene || !o.active));
      return {
        total: all.length,
        orphans: dead.length,
        // Never-ending pulses on a destroyed target; a finite tween (a fading
        // text) may still be draining when its text is destroyed, and ends itself.
        infiniteOrphans: dead.filter((t) => t.isInfinite || t.data?.some((d) => d.repeat === -1))
          .length,
        kinds: dead.map((t) =>
          t.targets
            .map((o) =>
              o.sourceType !== undefined
                ? 'shot'
                : o.value !== undefined
                  ? 'coin'
                  : o.constructor?.name,
            )
            .join('+'),
        ),
        shots: gs.enemyProjectiles.countActive(true),
        coins: gs.coins.countActive(true),
      };
    },
    // AF-0365: `n` real shots (fireWeaponShot) in one call, i.e. on one frame clock.
    fireShots(n = 1) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      for (let i = 0; i < n; i++) gs.fireWeaponShot(gs.time.now);
      return true;
    },
    fireProbeBullet() {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.fireBullet(gs.time.now);
      return true;
    },
    // Spawns one swarmer for the enemy body-vs-art check (AF-0102).
    spawnProbeEnemy(x, y) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      const before = new Set(gs.enemies.getChildren());
      gs.createSwarmer(x, y);
      // Tag the new swarmer so probeEnemyBodies ignores natural wave spawns
      // (they can be mid-flip, with a stale body centre).
      for (const o of gs.enemies.getChildren()) if (!before.has(o)) o.isProbe = true;
      return true;
    },
    // Art centroid (world) vs real body centre of the tagged probe swarmer, with facing.
    probeEnemyBodies() {
      const gs = activeGameScene(game);
      if (!gs) return [];
      const c = ENEMY_BODY_CENTER.monster;
      return gs.enemies
        .getChildren()
        .filter((o) => o.active && o.body && o.isProbe && o.type === 'swarmer')
        .map((o) => ({
          flipX: o.flipX,
          bodyX: o.body.center.x,
          bodyY: o.body.center.y,
          artX: o.x + ((o.flipX ? 64 - c.x : c.x) - 32) * o.scaleX,
          artY: o.y + (c.y - 32) * o.scaleY,
        }));
    },
    // Real Arcade body centre next to the drawn centre, per probe kind.
    probeBodies() {
      const gs = activeGameScene(game);
      if (!gs) return [];
      const read = (kind, group) =>
        group
          .getChildren()
          .filter((o) => o.active && o.body)
          .map((o) => ({
            kind,
            drawnX: o.x,
            drawnY: o.y,
            cx: o.body.center.x,
            cy: o.body.center.y,
            radius: o.body.halfWidth,
            // Remaining game-time life; null = the coin never expires.
            ...(kind === 'coin' && { lifeMs: o.lifeMs ?? null }),
          }));
      return [
        ...read('bullet', gs.bullets),
        ...read('shot', gs.enemyProjectiles),
        ...read('coin', gs.coins),
      ];
    },
    refillPlayerHp() {
      const gs = activeGameScene(game);
      if (!gs) return false;
      // The maximum lives in runtime, not on the player (AF-0228).
      gs.player.hp = gs.runtime.maxHp;
      return true;
    },
    playerBodyCenter() {
      const gs = activeGameScene(game);
      const body = gs?.player.sprite.body;
      return body ? { x: body.center.x, y: body.center.y } : null;
    },
    // AF-0135 pause/tween freeze probe: engine pause flags plus the wave banner,
    // so a spec can check that tweens follow the game clock while frozen.
    probePause() {
      const gs = activeGameScene(game);
      if (!gs) return null;
      return {
        paused: gs.paused,
        pauseIndex: gs.pauseIndex,
        timePaused: gs.time.paused,
        tweensPaused: gs.tweens.paused,
        cheatPrompt: gs.cheatPromptActive,
        bannerText: gs.waveBanner ? gs.waveBanner.text : null,
        bannerAlpha: gs.waveBanner ? gs.waveBanner.alpha : null,
      };
    },
    togglePause() {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.togglePause();
      return true;
    },
    // No-op in production builds (cheats are DEV-only); returns whether it opened.
    openCheat() {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.openCheat();
      return gs.cheatPromptActive === true;
    },
    closeCheat() {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.closeCheat();
      return true;
    },
    // Staging for the renderer checks (AF-0225): stop the wave spawner (the
    // wave stays open), place an enemy in a tinted state, freeze the scene.
    holdSpawns() {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.activeSpawnEvent?.remove(false);
      gs.activeSpawnEvent = null;
      return true;
    },
    // `type` names a GameScene creator (e.g. 'Firecaster', 'Bomber'). `windup` holds its
    // warning flash; `hurt` halves its hp so the damage tint shows; `hp` sets its hp.
    spawnFoe(type, x, y, { windup = false, hurt = false, hp = 0 } = {}) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      const before = new Set(gs.enemies.getChildren());
      gs[`create${type}`](x, y);
      const enemy = gs.enemies.getChildren().find((e) => !before.has(e));
      if (!enemy) return false;
      enemy.isProbe = true;
      if (windup) {
        enemy.windupEndsAt = gs.time.now + 600_000; // firecaster
        if (type === 'Bomber') enemy.explodingAt = gs.time.now + 600_000;
      }
      if (hp > 0) enemy.hp = enemy.maxHp = hp;
      if (hurt) {
        enemy.hp = enemy.maxHp / 2;
        gs.applyDamageTint(enemy);
      }
      return true;
    },
    // The staged enemies with their tints; `clear` removes the tints (frozen
    // scene only), giving the same picture untinted for comparison.
    foes({ clear = false } = {}) {
      // Not activeGameScene: a frozen (paused) scene is not "active".
      const gs = game.scene.getScene('GameScene');
      if (!gs?.enemies) return [];
      return gs.enemies
        .getChildren()
        .filter((e) => e.active && e.isProbe)
        .map((e) => {
          const tint = e.tintTopLeft;
          if (clear) e.clearTint();
          const b = e.getBounds();
          const body = e.body && { w: e.body.width, h: e.body.height, r: e.body.halfWidth };
          return { tint, fill: e.tintFill === true, x: b.x, y: b.y, w: b.width, h: b.height, body };
        });
    },
    // AF-0226: kills the staged enemies through the real damage path and returns
    // how many kill-burst shards are then alive.
    killFoes() {
      const gs = activeGameScene(game);
      if (!gs) return null;
      for (const e of gs.enemies.getChildren().slice()) {
        if (e.isProbe) gs.damageEnemy(e, e.x, e.y, 999);
      }
      return gs.killShards.filter((shard) => shard.active).length;
    },
    // AF-0233: damages the staged enemies through the real damage path (a hit or a
    // kill, by `amount`) and returns the live hit/kill FX counts right after.
    hitFoes(amount = 1) {
      const gs = activeGameScene(game);
      if (!gs) return null;
      for (const e of gs.enemies.getChildren().slice()) {
        if (e.isProbe) gs.damageEnemy(e, e.x - 20, e.y, amount);
      }
      return gs.snapshotForTests().fx;
    },
    // AF-0364: a Plasma bullet hits the first staged enemy through the real
    // onBulletHitEnemy (the splash and its damage). Returns the splash radius, or null.
    plasmaHit() {
      const gs = activeGameScene(game);
      if (!gs) return null;
      const enemy = gs.enemies.getChildren().find((e) => e.active && e.isProbe);
      const aoeRadius = getWeapon('plasma')?.fire.bulletMods.aoeRadius;
      if (!enemy || !aoeRadius) return null;
      const bullet = {
        x: enemy.x - 10,
        y: enemy.y,
        bulletMods: { aoeRadius },
        countedHit: true,
        destroy() {},
      };
      gs.onBulletHitEnemy(bullet, enemy);
      return aoeRadius;
    },
    // Makes the live boss use one power now, whatever its variant and phase.
    castBossPower(name) {
      const gs = activeGameScene(game);
      if (!gs?.boss) return false;
      // updateBoss runs the charge from its windup time; it has no cast method.
      if (name === 'charge') {
        gs.boss.chargeWindupUntil = gs.time.now + CFG.boss.powers.charge.windupMs;
      } else gs.castBossPower(gs.boss, name, gs.time.now);
      return true;
    },
    // AF-0235: forces one hit on the live boss. kind: 'weak' (at the first weak
    // node), 'body' (at the boss, the shield is dropped first) or 'shield' (at the
    // boss, the shield is raised first). Returns the numbers before and after.
    hitBoss(kind = 'body', amount = 1) {
      const gs = activeGameScene(game);
      const boss = gs?.boss;
      if (!boss?.active) return null;
      const pick = () => ({ hp: boss.hp, shield: boss.shield, shieldUp: boss.shieldUp });
      if (kind === 'body') boss.shieldUp = false;
      if (kind === 'shield') boss.shieldUp = true;
      const node = boss.weakPoints[0];
      const at = kind === 'weak' && node ? node : { x: boss.x, y: boss.y };
      const before = pick();
      gs.damageBoss(boss, at.x, at.y, amount);
      return {
        before,
        after: pick(),
        phase: boss.phaseIndex,
        bossFx: gs.snapshotForTests().bossFx,
      };
    },
    // AF-0162: fires one Sniper laser (the real fireLaser) at the boss's first weak
    // node. The player is placed 220 px out on the node's radial line, `offset` px
    // sideways; a large offset misses the node but still crosses the body. Returns
    // the boss numbers before and after and where the hit spark was drawn.
    laserAtNode(offset = 0, far = false) {
      const gs = activeGameScene(game);
      const boss = gs?.boss;
      const node = boss?.weakPoints?.[0];
      if (!boss?.active || !node) return null;
      const out = Math.atan2(node.y - boss.y, node.x - boss.x);
      // far: the player stands on the opposite side of the boss, so the node is
      // behind the body centre as seen from the shooter (near-side rule, no hit).
      const s = far ? -1 : 1;
      const px = node.x + s * Math.cos(out) * 220 - Math.sin(out) * offset;
      const py = node.y + s * Math.sin(out) * 220 + Math.cos(out) * offset;
      gs.player.sprite.setPosition(px, py);
      gs.aimAngle = far ? out : out + Math.PI;
      const pick = () => ({ hp: boss.hp, shield: boss.shield, shieldUp: boss.shieldUp });
      const before = pick();
      // far: the other nodes (the opposite one is on the near side) are set aside
      // for the shot, so only the far node can decide the result.
      const all = boss.weakPoints;
      if (far) boss.weakPoints = [node];
      gs.fireLaser(gs.time.now);
      boss.weakPoints = all;
      return {
        before,
        after: pick(),
        player: { x: px, y: py },
        boss: { x: boss.x, y: boss.y },
        node: { x: node.x, y: node.y },
        bossFx: gs.snapshotForTests().bossFx,
      };
    },
    // AF-0139: stages one throw of the equipped weapon at `count` enemies of
    // `type` in a line east of the player (`gap` px apart, the first `dist` px
    // away), logging each damage call. Read the result with throwReport().
    stageThrow({ type = 'Tank', count = 1, dist = 250, gap = 40 } = {}) {
      const gs = activeGameScene(game);
      if (!gs) return false;
      gs.activeSpawnEvent?.remove(false);
      gs.activeSpawnEvent = null;
      gs.enemies.getChildren().forEach((e) => {
        e.destroy();
      });
      const y = gs.player.sprite.y;
      const x0 = gs.player.sprite.x + dist;
      const foes = [];
      for (let i = 0; i < count; i++) {
        const before = new Set(gs.enemies.getChildren());
        gs[`create${type}`](x0 + i * gap, y);
        const e = gs.enemies.getChildren().find((o) => !before.has(o));
        if (e) {
          e.isProbe = true;
          foes.push(e);
        }
      }
      const log = {
        t0: gs.time.now,
        foes,
        hits: foes.map(() => []),
        killedAt: foes.map(() => null),
      };
      const real = gs.damageEnemy;
      gs.damageEnemy = function (enemy, sx, sy, amount) {
        const i = foes.indexOf(enemy);
        const dealt = real.call(this, enemy, sx, sy, amount);
        if (i >= 0 && dealt > 0) {
          log.hits[i].push(Math.round(this.time.now - log.t0));
          if (!enemy.active && log.killedAt[i] === null) {
            log.killedAt[i] = Math.round(this.time.now - log.t0);
          }
        }
        return dealt;
      };
      gs.throwLog = log;
      gs.aimAngle = 0;
      gs.fireBullet(gs.time.now);
      return true;
    },
    throwReport() {
      const gs = activeGameScene(game);
      const log = gs?.throwLog;
      if (!log) return null;
      return {
        hits: log.hits.map((h) => h.length),
        hitTimes: log.hits,
        killedAt: log.killedAt,
        hp: log.foes.map((e) => (e.active ? e.hp : 0)),
      };
    },
    // A paused scene is still drawn but never updated.
    freeze(on = true) {
      const gs = game.scene.getScene('GameScene');
      if (!gs) return false;
      if (on) gs.scene.pause();
      else gs.scene.resume();
      return true;
    },
    // Returns and clears the gameplay event buffer (kills, damage, waves…).
    drainEvents() {
      const gs = activeGameScene(game);
      if (!gs?.testEvents) return [];
      return gs.testEvents.splice(0, gs.testEvents.length);
    },
  };
}

// Collects the on-screen text boxes of every active scene (visible, non-empty
// Text objects, including those nested in containers) so the menu crawler can
// flag overlapping or off-canvas labels without spending vision tokens.
function readTextLayout(game) {
  const out = [];
  const buttons = [];
  const tabs = [];
  const plates = [];
  const badges = [];
  forEachVisible(game, (obj, scene) => {
    const plate = obj.getData?.('plate');
    if (plate) {
      plates.push({ scene: scene.scene.key, ...plate, depth: obj.depth });
      return;
    }
    if (obj.getData?.('badge')) {
      const b = obj.getBounds();
      badges.push({
        scene: scene.scene.key,
        x: b.x,
        y: b.y,
        w: b.width,
        h: b.height,
        alpha: obj.alpha,
        tint: obj.tintTopLeft,
      });
      return;
    }
    const buttonId = obj.getData?.('touchButton');
    if (buttonId) {
      const b = obj.getBounds();
      buttons.push({
        scene: scene.scene.key,
        id: buttonId,
        x: Math.round(b.x),
        y: Math.round(b.y),
        w: Math.round(b.width),
        h: Math.round(b.height),
      });
      return;
    }
    const tab = obj.getData?.('tab');
    if (tab) {
      const b = obj.getBounds();
      tabs.push({
        scene: scene.scene.key,
        x: Math.round(b.x),
        y: Math.round(b.y),
        w: Math.round(b.width),
        h: Math.round(b.height),
        color: tab.label.style.color,
        underlineW: tab.underline.visible ? Math.round(tab.underline.width) : 0,
      });
      return;
    }
    if (obj.type !== 'Text') return;
    const text = String(obj.text || '').trim();
    if (!text) return;
    const b = obj.getBounds();
    out.push({
      scene: scene.scene.key,
      text: text.slice(0, 60),
      x: Math.round(b.x),
      y: Math.round(b.y),
      w: Math.round(b.width),
      h: Math.round(b.height),
      depth: obj.depth,
      fs: obj.style?.fontSize,
      color: obj.style?.color,
      labelOf: obj.getData?.('touchLabelOf') || undefined,
    });
  });
  return {
    width: game.scale.width,
    height: game.scale.height,
    texts: out,
    buttons,
    tabs,
    plates,
    badges,
  };
}

// Calls fn(obj, scene) for every visible display object of every active scene,
// descending into containers.
function forEachVisible(game, fn) {
  const visit = (obj, scene) => {
    if (!obj || obj.visible === false || obj.alpha === 0) return;
    if (obj.type === 'Container' && obj.list) {
      for (const child of obj.list) visit(child, scene);
      return;
    }
    fn(obj, scene);
  };
  for (const scene of game.scene.getScenes(true)) {
    for (const obj of scene.children.list) visit(obj, scene);
  }
}

// Phaser draws this placeholder when an object's texture key was never loaded
// (missing file, typo, failed request). Players see it as a plain rectangle.
const MISSING_TEXTURE_KEY = '__MISSING';

// Lists visible objects showing the missing-texture placeholder.
export function readMissingTextures(game) {
  const out = [];
  forEachVisible(game, (obj, scene) => {
    if (obj.texture?.key !== MISSING_TEXTURE_KEY) return;
    out.push({
      scene: scene.scene.key,
      type: obj.type,
      name: obj.name || '',
      x: Math.round(obj.x),
      y: Math.round(obj.y),
    });
  });
  return out;
}

// AF-0214: the composed button-frame textures and the images showing them.
function readButtonFrames(game) {
  const shown = [];
  forEachVisible(game, (obj, scene) => {
    const key = obj.texture?.key;
    if (!key?.startsWith(FRAME_PREFIX) || obj.parentContainer?.visible === false) return;
    shown.push({ scene: scene.scene.key, key, width: obj.width, height: obj.height });
  });
  const textures = game.textures.getTextureKeys().filter((k) => k.startsWith(FRAME_PREFIX));
  return { built: framesBuilt(), textures, shown };
}

// AF-0250: the logo images on screen (bounds, tint flag).
function readLogos(game) {
  const logos = [];
  forEachVisible(game, (obj, scene) => {
    if (obj.texture?.key !== 'logo') return;
    const b = obj.getBounds();
    logos.push({
      scene: scene.scene.key,
      x: b.x,
      y: b.y,
      w: b.width,
      h: b.height,
      tinted: Boolean(obj.isTinted),
    });
  });
  return logos;
}

// AF-0251: the HUD icons on screen: heart pips, shield icon, coin icon and the
// coin number (texture, frame, tint, bounds).
function readHudIcons(game) {
  // Also while the scene is paused (frozen specs read the flash).
  const gs = game.scene.getScene('GameScene');
  if (!gs?.hpPips) return null;
  const info = (obj) => {
    if (!obj) return null;
    const b = obj.getBounds();
    return {
      texture: obj.texture?.key ?? null,
      frame: obj.frame?.name ?? null,
      tint: obj.tintTopLeft ?? null,
      tinted: Boolean(obj.isTinted),
      visible: Boolean(obj.visible),
      x: b.x,
      y: b.y,
      w: b.width,
      h: b.height,
    };
  };
  return {
    hearts: (gs.hpPips ?? []).map(info),
    shield: info(gs.shieldIcon),
    coinIcon: info(gs.hudCoinIcon),
    coinText: { ...info(gs.hudCoins), text: gs.hudCoins?.text ?? null },
  };
}

// Installs `window.__arena` when the e2e flag is set. Observation is read-only;
// `control` only exists in e2e mode and is used by the play harness.
export function installTestHooks(game) {
  if (!isE2EEnabled()) return;
  const errors = captureErrors();
  // Counts Phaser RESIZE events (AF-0048: one window resize must emit <= 1).
  let resizeCount = 0;
  game.scale?.on?.('resize', () => {
    resizeCount += 1;
  });
  // Not `game.loop.frame`: with an fps cap that also counts the skipped frames.
  let steps = 0;
  game.events?.on?.('poststep', () => {
    steps += 1;
  });
  window.__arena = {
    get resizeCount() {
      return resizeCount;
    },
    // Size info for the responsive-canvas checks: logical game size, the canvas
    // as laid out (CSS px), the displayed height Phaser reports, and the live
    // GameScene HUD scale (null outside a run).
    viewportInfo() {
      const rect = game.canvas.getBoundingClientRect();
      return {
        game: { width: game.scale.width, height: game.scale.height },
        rect: { width: rect.width, height: rect.height },
        displayHeight: game.scale.displaySize.height,
        hudScale: activeGameScene(game)?.hudScale ?? null,
      };
    },
    get ready() {
      return true;
    },
    get seed() {
      return getE2ESeed();
    },
    // Game steps since boot, so a test can wait for steps instead of milliseconds.
    get steps() {
      return steps;
    },
    get activeSceneKeys() {
      return game.scene.getScenes(true).map((s) => s.scene.key);
    },
    get state() {
      return readGameState(game);
    },
    get save() {
      try {
        // Deep clone so tests cannot accidentally mutate the live save cache.
        return JSON.parse(JSON.stringify(Save.get()));
      } catch {
        return null;
      }
    },
    get errors() {
      return errors.slice();
    },
    textLayout() {
      return readTextLayout(game);
    },
    missingTextures() {
      return readMissingTextures(game);
    },
    buttonFrames() {
      return readButtonFrames(game);
    },
    logos() {
      return readLogos(game);
    },
    hudIcons() {
      return readHudIcons(game);
    },
    // AF-0252: read-only bounds of the boss banner plate and text next to the HUD
    // lines it must clear (null while no plated banner is up).
    bannerInfo() {
      const gs = activeGameScene(game);
      if (!gs?.bannerArt?.length || !gs.waveBanner) return null;
      const box = (o) => {
        if (!o) return null;
        const b = o.getBounds();
        return { l: b.x, r: b.right, t: b.y, b: b.bottom };
      };
      const plate = gs.bannerArt.slice(0, 3).map(box);
      return {
        plate: {
          l: Math.min(...plate.map((p) => p.l)),
          r: Math.max(...plate.map((p) => p.r)),
          t: plate[0].t,
          b: plate[0].b,
        },
        text: box(gs.waveBanner),
        fontSize: gs.waveBanner.style.fontSize,
        score: box(gs.hudScore),
        wave: box(gs.hudWave),
        combo: box(gs.hudCombo),
        coins: box(gs.hudCoins),
        menu: box(gs.menuButton?.zone ?? gs.menuButton),
      };
    },
    // AF-0267: read-only boss physics body in world space (null without a boss).
    bossBodyInfo() {
      const gs = activeGameScene(game);
      const b = gs?.boss;
      if (!b?.active || !b.body) return null;
      return {
        radius: b.body.width / 2,
        cx: b.body.center.x,
        cy: b.body.center.y,
        x: b.x,
        y: b.y,
        scale: b.scaleX,
        alpha: b.alpha,
        hasSpriteArt: b.hasSpriteArt,
        step: window.__arena.steps,
      };
    },
    // AF-0267: whether a texture is loaded (read-only).
    textureLoaded(key) {
      return game.textures.exists(key);
    },
    // AF-0173: read-only boss bar geometry (null while the bar is hidden).
    bossBarInfo() {
      const gs = activeGameScene(game);
      if (!gs?.bossBarBg?.visible) return null;
      const b = gs.bossBarBg.getBounds();
      const box = (o) => ({ x: o.x, w: o.displayWidth, visible: o.visible });
      return {
        bg: { x: b.x, y: b.y, w: b.width, h: b.height },
        hp: box(gs.bossHpFill),
        shield: box(gs.bossShieldFill),
        scaleX: { hp: gs.bossHpFill.scaleX, shield: gs.bossShieldFill.scaleX },
      };
    },
    // Every direction × pose of the equipped skin, checked up front (a walk
    // frame shows only every other 140 ms, so screenshots alone miss gaps).
    missingPlayerFrames() {
      return activeGameScene(game)?.missingPlayerFrames() ?? { missing: [], fallback: [] };
    },
    control: makeControl(game),
    // AF-0226: the quality in effect and the `?quality=` URL override.
    quality() {
      return { low: isLowQuality(), override: getQualityOverride() };
    },
    // AF-0112: draws Arcade bodies (the same overlay as `arcade.debug`) for screenshots.
    showPhysicsDebug() {
      const world = activeGameScene(game)?.physics.world;
      if (!world) return false;
      if (!world.debugGraphic) world.createDebugGraphic();
      world.drawDebug = true;
      return true;
    },
    // AF-0191: shrink/grow the logical canvas (fires the live RESIZE path).
    resizeGameTo(w, h) {
      game.scale.setGameSize(w, h);
    },
    // AF-0191: world-px bounding box of the drawn player's opaque pixels, plus the
    // canvas size, so a spec can assert the art never leaves the canvas.
    playerVisibleBounds() {
      const gs = activeGameScene(game);
      const sprite = gs?.player?.sprite;
      if (!sprite?.body) return null;
      const img = sprite.texture.getSourceImage();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, img.width, img.height).data;
      const b = opaqueBounds(px, img.width, img.height);
      const wx = (u) => sprite.x + (u - img.width / 2) * sprite.scaleX;
      const wy = (v) => sprite.y + (v - img.height / 2) * sprite.scaleY;
      return {
        left: wx(b.x0),
        right: wx(b.x1),
        top: wy(b.y0),
        bottom: wy(b.y1),
        width: gs.scale.width,
        height: gs.scale.height,
      };
    },
    // AF-0112: player body centre vs the opaque-pixel centroid of the drawn frame.
    // Real Arcade geometry plus the texture's pixels; all values are world px.
    playerBodyProbe(facing = 'south', pose = 'idle') {
      const gs = activeGameScene(game);
      const sprite = gs?.player?.sprite;
      if (!sprite?.body) return null;
      gs.player.facing = facing; // stays until the player moves, so screenshots hold the frame
      sprite.setTexture(gs.playerFrameKey(facing, pose));
      sprite.body.updateCenter();
      const img = sprite.texture.getSourceImage();
      const canvas = document.createElement('canvas');
      canvas.width = img.width;
      canvas.height = img.height;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0);
      const px = ctx.getImageData(0, 0, img.width, img.height).data;
      const { x: cx, y: cy } = opaqueCentroid(px, img.width, img.height);
      // Origin 0.5: frame pixel (u, v) draws at sprite + (u - w/2, v - h/2) * scale.
      const drawnX = sprite.x + (cx - img.width / 2) * sprite.scaleX;
      const drawnY = sprite.y + (cy - img.height / 2) * sprite.scaleY;
      return { bodyX: sprite.body.center.x, bodyY: sprite.body.center.y, drawnX, drawnY };
    },
  };
}
