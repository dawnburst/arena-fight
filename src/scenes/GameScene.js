import Phaser from 'phaser';
import { evaluateAchievements } from '../achievements.js';
import { assetPath } from '../assetPath.js';
import {
  enterBossMusic,
  exitBossMusic,
  playSfx,
  preloadMusic,
  preloadSfx,
  syncMusic,
} from '../audio.js';
import {
  ARENA_BACKGROUNDS,
  BOSS_BACKGROUND,
  backgroundKey,
  backgroundPath,
  resolveBackground,
} from '../backgrounds.js';
import {
  bossArtFiles,
  bossArtLoader,
  bossBodyGeometry,
  bossFrameReady,
  bossLoadOrder,
  isBossSpriteId,
} from '../bossArt.js';
import { bossStateLabel, chargeStop, pickGravityWellCenter } from '../bossGeometry.js';
import {
  bossHitCues,
  markerAllowed,
  markerCap,
  markerFrame,
  markerLabel,
  markerPosition,
} from '../bossHitFx.js';
import {
  addEmblem,
  addPlate,
  BANNER_EMBLEM_SIZE,
  BANNER_FONT_PX,
  BAR_EMBLEM_SIZE,
  layoutPlate,
  PLATE_DISPLAY_H,
  PLATE_DISPLAY_W,
  plateLayout,
  preloadBossPlate,
} from '../bossPlate.js';
import { bossMaxHp } from '../bossStats.js';
import {
  addButtonFrame,
  FRAME_OUTSET,
  preloadButtonFrames,
  prepareButtonFrames,
  showButtonFrame,
} from '../buttonFrames.js';
import { buildRuntimeStats, getWeapon, MODS, WEAPONS } from '../catalog.js';
import { coinChain, comboHudAlpha, comboSfxPlan } from '../comboFx.js';
import { CFG } from '../config.js';
import { DECOY_TYPE, MISSILE_TYPE } from '../deathCause.js';
import { BOSS_SPRITES, ENEMY_SPRITES, RUNE_PROWLER_SPRITES } from '../enemies.js';
import { ENEMY_BODY_CENTER, enemyBodyOffsetX } from '../enemyBodyCenter.js';
import { bossBlasts, particleFrame, planExplosion, ringFrameAt } from '../explosion.js';
import { cameraFlash, cameraShake, reducedEffects, slowMoAllowed } from '../fx.js';
import { acquire, isHeavyKill, liveCount, ringFrame, sparkAngles, sparkCount } from '../hitFx.js';
import { createHitStop, requestHitStop } from '../hitStop.js';
import {
  COIN_ICON_SIZE,
  coinGroupLayout,
  coinTexture,
  hasHudIcons,
  heartTexture,
  preloadHudIcons,
  sharpenHudIcons,
  shieldIconSize,
  shieldTexture,
} from '../hudIcons.js';
import { assistAngle } from '../input/aimAssist.js';
import AimReticle from '../input/aimReticle.js';
import { ORIENTATION_PORTRAIT_EVENT } from '../input/orientationLock.js';
import TouchControls, { PICKUP_CLEARANCE } from '../input/touchControls.js';
import { touchActive } from '../input/touchMode.js';
import { arrowAimAngle } from '../keyAim.js';
import {
  advanceStreak,
  messageAlpha,
  messageStyle,
  newStreak,
  noteKill,
  pickSlot,
  popScale,
  rectsOverlap,
} from '../killMessage.js';
import { createFlashLimiter, flashFrame, glowAlpha, planFlash } from '../lightFlash.js';
import { fatalFrame, playerHitCue, tickFrame, tickRects } from '../playerHitFx.js';
import { createPlayerRim } from '../playerRim.js';
import { isLowQuality } from '../quality.js';
import { Save } from '../save.js';
import { ejectsShell, planShell, shellAlpha, shellCap, shellState, stepShell } from '../shell.js';
import { DEFAULT_SKIN_ID, getSkin } from '../skins.js';
import { drawSniperAimLine } from '../sniperAim.js';
import { planSplat, splatAlpha, splatCap } from '../splat.js';
import {
  addKill as addPowerKill,
  boltAlpha,
  boltCap,
  boltDamage,
  boltDelay,
  fillFraction,
  pickTargets,
  planBolt,
  isFull as powerIsFull,
} from '../superPower.js';
import { isE2EEnabled } from '../testHooks.js';
import { TUTORIAL_SCRIPT, TutorialController, tutorialBody } from '../tutorial.js';
import { fullscreenSupported, hudScaleFor, toggleFullscreen } from '../viewport.js';
import {
  beamFirstNode,
  nearestOnSegment,
  nearSideNodes,
  segmentCircleT,
  sweptNodeHit,
} from '../weakPointSweep.js';
import {
  addTouchButton,
  attachLoadingIndicator,
  coverBackground,
  hasCommandModifier,
} from './sceneUtils.js';

// Praise shown when a tutorial step is completed.
const TUTORIAL_PRAISE = ['Good job!', 'Great!', 'Nice!', 'Well done!', 'Awesome!', 'Perfect!'];
// Pause after each completed step before the next instruction appears.
const TUTORIAL_STEP_DELAY_MS = 2000;

const PLAYER_DIRECTIONS = [
  'east',
  'southeast',
  'south',
  'southwest',
  'west',
  'northwest',
  'north',
  'northeast',
];
const PLAYER_POSES = ['idle', 'walk1', 'walk2', 'dash', 'hit', 'death'];
const PLAYER_BODY_SCALE = 0.78;
const PLAYER_WEAPON_SCALE = 0.34;
const PLAYER_WEAPON_OFFSET = 8;
// Stand-in for the arrow keys in movement when Keys mode gives them to aiming.
const NO_ARROWS = { left: {}, right: {}, up: {}, down: {} };
const PLAYER_BULLET_OFFSET = 28;
// Hard cap on a boomerang's flight (ms after the throw) if it is never caught.
const BOOMERANG_MAX_LIFETIME_MS = 2500;
// AF-0112: the 18x26 body is centred on the drawn character (opaque-pixel
// centroid of the 64x64 frames is about (31.8, 31.4); body centre is (32, 31)).
// See scripts/probe/player-hitbox.mjs.
const PLAYER_HITBOX = { width: 18, height: 26, offsetX: 23, offsetY: 18 };
// AF-0191: the world-bounds clamp applies to the small body above, so the 64 px
// frame used to hang off-canvas at the walls. PLAYER_ART_MARGIN is the smallest
// transparent margin (frame px, alpha > 32) on each side across every gameplay
// frame (8 directions x idle/walk/dash/hit, default body + all skins), measured
// from public/assets/player. PLAYER_BOUNDS_INSET is the resulting distance (world
// px) the body must keep from each canvas edge so the visible pixels stay inside.
const PLAYER_FRAME_SIZE = 64;
const PLAYER_ART_MARGIN = { left: 0, right: 1, top: 3, bottom: 2 };
const PLAYER_BOUNDS_INSET = {
  left: (PLAYER_HITBOX.offsetX - PLAYER_ART_MARGIN.left) * PLAYER_BODY_SCALE,
  right:
    (PLAYER_FRAME_SIZE - PLAYER_ART_MARGIN.right - (PLAYER_HITBOX.offsetX + PLAYER_HITBOX.width)) *
    PLAYER_BODY_SCALE,
  top: (PLAYER_HITBOX.offsetY - PLAYER_ART_MARGIN.top) * PLAYER_BODY_SCALE,
  bottom:
    (PLAYER_FRAME_SIZE -
      PLAYER_ART_MARGIN.bottom -
      (PLAYER_HITBOX.offsetY + PLAYER_HITBOX.height)) *
    PLAYER_BODY_SCALE,
};
const ENEMY_MONSTER_SCALE = 0.58;
const DASHER_MONSTER_SCALE = 0.64;
const FIRECASTER_SCALE = 0.58;
const DEFAULT_ENEMY_SCALE = 0.58;
const ENEMY_HITBOX_MULT = 1.35;
const RUNE_PROWLER_SCALE = 0.27;
// Kill-burst shards render above gameplay/FX (enemies 4, bullets/boss FX ≤4.7)
// but below the HUD (≥20) so they never cover score/combo readouts.
const KILL_SHARD_DEPTH = 7;
const HIT_FX_DEPTH = 7.2; // above the kill shards, below the HUD
const BOSS_HIT_FX_DEPTH = 4.7; // pain ellipse and weak ring: just over the boss hit spark
const BOSS_MARKER_DEPTH = 7.3; // weak-hit xN text: over the hit FX, below the boss bar (20+)
const ENEMY_TYPE_ORDER = [
  'sniper',
  'teleporter',
  'shielded',
  'summoner',
  'healer',
  'slime',
  'egg',
  'bomber',
  'splitter',
  'tank',
  'firecaster',
  'dasher',
];
const CHEATS_ENABLED = import.meta.env.DEV;
// Shares the Store/Loadout icon key scheme so item textures are reused once loaded.
const loadoutIconKey = (id) => `store-item-${id}`;
const weaponHeldKey = (id) => `weapon-held-${id}`;
const OVERLORD_MISSILE_KEY = 'boss-overlord-missile';
const OVERLORD_MISSILE_PATH = assetPath('assets/enemies/boss/overlord/overlord_missile.png');

// Boss bar width for a canvas `w` px wide: CFG.boss.bar.width, shrunk (centred)
// so the bar plus its 3 px frame keeps `sideClearance` px free each side for the
// touch MENU button and the right-aligned Combo / "N left" text.
function bossBarWidth(w) {
  const bar = CFG.boss.bar;
  return Math.max(0, Math.min(bar.width, w - 2 * (bar.sideClearance + 3)));
}

// Reduce effects (AF-0237): every camera shake and flash goes through src/fx.js.
const shakeCamera = (scene, ms, intensity) =>
  cameraShake(scene.cameras.main, ms, intensity, reducedEffects());
const flashCamera = (scene, ms, rgb, force = false) =>
  cameraFlash(scene.cameras.main, ms, rgb, force, reducedEffects());

// Next time a fire timer comes due. A shot that fell due inside this frame
// (0 <= time - due < delta) keeps its sub-frame overshoot, so the real cadence
// matches the catalog interval instead of rounding up to whole frames. After
// idle, a hitch, a weapon swap or without a delta, the timer restarts from
// `time`. Never schedules in the past: at most one shot per frame, no catch-up.
function nextFireDue(due, time, delta, interval) {
  const late = time - due;
  if (delta > 0 && late >= 0 && late < delta && due + interval > time) return due + interval;
  return time + interval;
}

let shellSceneCounter = 0; // AF-0367: lets a test tell a restarted scene from the old one

export default class GameScene extends Phaser.Scene {
  constructor() {
    super('GameScene');
  }

  preload() {
    // The equipped skin decides which body frames the player uses. The default
    // frames are always loaded so any skin can fall back to them per-pose.
    this.equippedSkin = getSkin(Save.get().loadout?.skin);
    for (const direction of PLAYER_DIRECTIONS) {
      for (const pose of PLAYER_POSES) {
        const key = this.defaultFrameKey(direction, pose);
        if (!this.textures.exists(key)) {
          this.load.image(key, assetPath(`assets/player/body/${direction}-${pose}.png`));
        }
      }
    }
    // Load the equipped skin's own frame set only once its art exists
    // (assetsReady). Placeholder skins reuse the default frames with a tint.
    const skin = this.equippedSkin;
    if (skin && skin.id !== DEFAULT_SKIN_ID && skin.assetsReady) {
      for (const direction of PLAYER_DIRECTIONS) {
        for (const pose of PLAYER_POSES) {
          const key = this.skinFrameKey(skin.id, direction, pose);
          if (!this.textures.exists(key)) {
            this.load.image(
              key,
              assetPath(`assets/player/skins/${skin.id}/${direction}-${pose}.png`),
            );
          }
        }
      }
    }
    if (!this.textures.exists('player-rifle')) {
      this.load.image('player-rifle', assetPath('assets/player/rifle.png'));
    }
    const weaponLoadout = Save.get().loadout || {};
    const equippedWeaponIds = weaponLoadout.weapons || [weaponLoadout.weapon || 'pistol'];
    for (const id of equippedWeaponIds.filter(Boolean)) {
      const key = weaponHeldKey(id);
      if (!this.textures.exists(key)) {
        this.load.image(key, assetPath(`assets/player/weapons/${id}.png`));
      }
    }
    for (const background of [...ARENA_BACKGROUNDS, BOSS_BACKGROUND]) {
      const key = backgroundKey(background.id);
      if (!this.textures.exists(key)) {
        this.load.image(key, backgroundPath(background));
      }
    }
    // Boss variant art is loaded in the background from create() (AF-0094).
    for (const [id, sprite] of Object.entries(ENEMY_SPRITES)) {
      if (isBossSpriteId(id)) continue;
      if (!this.textures.exists(sprite.key)) {
        this.load.spritesheet(sprite.key, sprite.path, {
          frameWidth: sprite.frameWidth,
          frameHeight: sprite.frameHeight,
        });
      }
    }
    for (const sprite of Object.values(RUNE_PROWLER_SPRITES)) {
      if (!this.textures.exists(sprite.key)) this.load.image(sprite.key, sprite.path);
    }
    if (!this.textures.exists(OVERLORD_MISSILE_KEY)) {
      this.load.image(OVERLORD_MISSILE_KEY, OVERLORD_MISSILE_PATH);
    }
    // HUD loadout icons: reuse the store/loadout icon key scheme so textures are
    // shared once loaded.
    const save = Save.get();
    const loadoutIds = [
      ...(save.loadout?.weapons || [save.loadout?.weapon]),
      ...(save.loadout?.mods || []),
    ].filter(Boolean);
    // Also preload every giftable mod icon (gifts grant unequipped mods from
    // MODS), so the gift HUD icon shows instead of the emoji fallback.
    const iconIds = new Set([...loadoutIds, ...MODS.map((m) => m.id)]);
    for (const id of iconIds) {
      const def = [...WEAPONS, ...MODS].find((it) => it.id === id);
      if (!def) continue;
      const key = loadoutIconKey(id);
      if (!this.textures.exists(key)) {
        this.load.image(key, assetPath(`assets/items/${id}.png`));
      }
    }
    preloadButtonFrames(this);
    preloadHudIcons(this);
    preloadBossPlate(this);
    preloadMusic(this);
    preloadSfx(this);
    attachLoadingIndicator(this);
  }

  create(data = {}) {
    this.bannerArt = []; // AF-0252 boss plate + emblem images behind the banner
    this.bannerUnitW = 0;
    this.bannerBasePx = BANNER_FONT_PX;
    this.bannerLayout = null;
    this.bossNameEmblem = null;
    this.demo = !!data.demo;
    this.demoEnemyId = data.demoEnemyId || 'swarmer';
    this.demoReturn = data.returnScene || 'MonstersScene';
    this.demoReturnData = data.returnData;
    // Tutorial mode: a real (waved) run where the player can't die and every
    // onboarding hint is forced. Distinct from `demo` (the Monsters sandbox,
    // which freezes wave progression and scoring).
    this.tutorial = !!data.tutorial;
    // E2E / play-harness mode (`?e2e=1`): bot input + gameplay event buffer.
    // Both stay null for real players, so every hook below is a no-op.
    this.e2e = isE2EEnabled();
    this.testInput = null;
    this.testEvents = this.e2e ? [] : null;
    // Harness-only boss hit counters per wave (null for real players).
    this.bossHitStats = this.e2e ? {} : null;
    this.hitAimedWeak = false;
    // Checkpoint continue: start the climb at an arbitrary wave (default 1).
    // Difficulty/boss cadence key off this.wave, so a mid-game start is scaled.
    this.startWave = Math.max(1, Math.floor(data.startWave) || 1);
    this.coinCarry = 0;
    this.queueBossArt();
    syncMusic(this);
    // Live arena dimensions: 800x600 on desktop, wider (height fixed at 600) on
    // mobile. Spawn/clamp/HUD code reads these so it self-adjusts after a resize.
    this.arenaW = this.scale.width;
    this.arenaH = this.scale.height;
    this.physics.world.setBounds(0, 0, this.arenaW, this.arenaH);

    const save = Save.get();
    const selectedBackground = resolveBackground(save.settings?.backgroundId);
    // The player's chosen background stays the base layer at all times; boss waves
    // cross-fade a hell-arena overlay on top (see enter/exitBossBackground).
    this.selectedBackgroundKey = backgroundKey(selectedBackground.id);
    this.bgImage = coverBackground(this, this.selectedBackgroundKey).setDepth(-20);
    this.bossBgImage = null;
    this.bossBackgroundActive = false;
    this.playerRim = null;
    const weaponIds = save.loadout?.weapons || [save.loadout?.weapon || 'pistol', null];
    this.weapons = [
      getWeapon(weaponIds[0] || 'pistol'),
      weaponIds[1] ? getWeapon(weaponIds[1]) : null,
    ];
    this.activeWeaponIndex = 0;
    this.weaponDef = this.weapons[0];

    this.tempMod = null;
    this.tempModEndsAt = 0;
    this.tempModHpDebt = 0; // HP the gift's max-HP penalty clamped away; refunded at expiry (AF-0084)
    this.tempModHpBonus = 0; // HP a max-HP gift added; soaks hits first, removed at expiry (AF-0163)
    this.tempModHpBase = 0; // HP the player had when that gift landed (expiry ceiling)
    this.tempPhoenixActive = false;
    this.computeRuntime();
    this.phoenixCharges = this.modStats.phoenixCharges;

    this.score = 0;
    this.wave = 0;
    this.comboMultiplier = 1;
    this.lastKillAt = 0;
    this.dashReadyAnnounced = true;
    this.enemySpeedThisWave = CFG.enemy.speed;
    this.pendingSpawns = 0;
    // Total enemies scheduled for the current normal wave; drives the wave
    // progress bar/counter (remaining = pendingSpawns + live enemies).
    this.waveTotalEnemies = 0;
    this.paused = false;
    this.gameOver = false;
    this.leaving = false;

    // Bullet-time (slow-motion) state; see triggerSlowMo()/endSlowMo().
    this.slowMoActive = false;
    this.slowMoTimer = null;

    this.coinsThisRun = 0;
    this.burstShotsRemaining = 0;
    this.burstNextAt = 0;
    this.lastLaserSfxAt = -Infinity;

    // Per-run breakdown surfaced on the game-over summary screen.
    this.runStats = {
      startTime: 0, // set when the first wave starts (after create() boot work)
      killsByType: {},
      bosses: 0,
      longestCombo: 1,
      shotsFired: 0,
      shotsHit: 0,
      bossNoHit: false,
    };
    this.bossHitTaken = false;

    this.aimAngle = 0;
    this.lastMoveDir = { x: 1, y: 0 };

    this.shieldActive = false;
    this.shieldHitsRemaining = 0;
    this.shieldFromPickup = false; // gold-star shield (rewards unused hits) vs Phoenix shield
    this.shieldEndsAt = 0;
    this.shieldRing = null;
    this.shieldPickup = null;
    this.shieldDespawnEvent = null;
    this.shieldWarnEvent = null;
    this.shieldPickupOverlap = null;

    this.giftPickup = null;
    this.giftDespawnEvent = null;
    this.giftWarnEvent = null;
    this.giftPickupOverlap = null;

    this.cheatPromptActive = false;
    this.cheatBuffer = '';
    this.preCheatPaused = false;
    this.freezeStartedAt = null;
    this.activeSpawnEvent = null;
    this.nextWaveDelayedCall = null;
    // Reset with the other spawn guards: the scene instance is reused across
    // scene.start(), so a run that ended/restarted mid inter-wave gap (with this
    // flag still true and its clearing timer shut down) would otherwise leave
    // maybeStartNextWave() permanently short-circuited — waves never advance.
    this.nextWaveScheduled = false;

    this.boss = null;
    this.bossActive = false;
    this.bossSpawning = false;
    this.bossShadow = null;
    this.bossShadowEvent = null;
    this.bossEffects = []; // timed boss attacks (beam sweep, gravity well, red dots)

    this.player = {
      sprite: null,
      barrel: null,
      hp: this.runtime.maxHp,
      nextFireAt: 0,
      dashEndsAt: 0,
      dashReadyAt: 0,
      invulnerableUntil: 0,
      dashDir: { x: 0, y: 0 },
      facing: 'south',
      hitUntil: 0,
      shootUntil: 0,
    };

    this.spawnPlayer();

    this.bullets = this.physics.add.group();
    this.enemyProjectiles = this.physics.add.group();
    this.hazards = this.physics.add.group();
    this.enemies = this.physics.add.group();
    this.coins = this.physics.add.group();

    this.physics.add.overlap(this.player.sprite, this.coins, this.onPlayerCoin, null, this);

    this.keys = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
      // AZERTY: the W/A-position keys send keyCode Z/Q.
      upAlt: Phaser.Input.Keyboard.KeyCodes.Z,
      leftAlt: Phaser.Input.Keyboard.KeyCodes.Q,
      dash: Phaser.Input.Keyboard.KeyCodes.SPACE,
      pauseP: Phaser.Input.Keyboard.KeyCodes.P,
      pauseEsc: Phaser.Input.Keyboard.KeyCodes.ESC,
      switchWeapon: Phaser.Input.Keyboard.KeyCodes.C,
    });
    this.cursors = this.input.keyboard.createCursorKeys();
    // AF-0238: Keys control mode. Read once per run (the Settings row sits outside a run).
    this.keyAim = Save.get().settings?.keyAim === true;

    // Touch controls: built only on touch devices. When null, every input path
    // below falls back to keyboard/mouse exactly as before.
    this.touchMode = touchActive();
    this.touch = this.touchMode
      ? new TouchControls(this, {
          hasSwitch: !!this.weapons[1],
          hasPower: this.superPowerOn(),
        })
      : null;
    // AF-0195: aim crosshair, touch only (desktop has the mouse cursor).
    this.aimReticle = this.touch ? new AimReticle(this) : null;

    // Desktop (mouse) only: swap to the sniper-target reticle while in the arena.
    // crosshair is the fallback if the image fails to load. Reset on shutdown so
    // the custom cursor never leaks into the menu scenes (shared canvas element).
    if (!this.touchMode) {
      this.input.setDefaultCursor(
        `url(${assetPath('assets/cursor/snipper_target_cursor.png')}) 24 24, crosshair`,
      );
    }

    // Reflow live (no restart) when the canvas resizes — mobile rotate or a
    // fullscreen toggle. Cleaned up on shutdown so it never fires on a dead scene.
    this.scale.on(Phaser.Scale.Events.RESIZE, this.handleResize, this);
    this.watchTouchInterrupts();
    // AF-0073: persist the run's progress when the page is hidden, so a reload,
    // tab close or mobile discard no longer loses it.
    this.runId = Save.newRunId();
    // In-memory only: badges a flush unlocked, still owed to the game-over reveal.
    this.unannouncedAchievements = [];
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') this.flushRun();
    };
    const onPageHide = () => this.flushRun();
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', onPageHide);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', onPageHide);
      if (this.boss) this.cancelBossAction(this.boss);
      // Belt-and-suspenders: never let the boss track leak into a menu scene.
      exitBossMusic(this);
      this.exitBossBackground(true);
      this.destroyBossNameEmblem();
      this.destroyBannerArt();
      this.touch?.destroy();
      this.aimReticle?.destroy();
      this.scale.off(Phaser.Scale.Events.RESIZE, this.handleResize, this);
      this.unwatchTouchInterrupts();
      this.input.setDefaultCursor('default');
      this.destroyKillShards();
      this.destroyHitFx();
      this.destroyExplosions();
      this.destroyLightFlashes();
      this.destroySplats();
      this.destroyShells();
      this.destroySuperPower();
      this.destroyBossHitFx();
      this.destroyComboFx();
      this.destroyKillMessage();
      this.destroyPlayerHitFx();
      this.cancelSlowMo();
    });

    this.physics.add.overlap(this.bullets, this.enemies, this.onBulletHitEnemy, null, this);
    this.physics.add.overlap(this.player.sprite, this.enemies, this.onPlayerHitEnemy, null, this);
    this.physics.add.overlap(
      this.player.sprite,
      this.enemyProjectiles,
      this.onPlayerHitEnemyProjectile,
      null,
      this,
    );
    this.physics.add.overlap(this.player.sprite, this.hazards, this.onPlayerHitHazard, null, this);

    this.createEnemyAnimations();
    // Generated textures need a renderer; the e2e play harness may boot Phaser
    // HEADLESS (logic only), where generateTexture would throw.
    if (this.game.renderer) {
      this.createBoomerangTexture();
      if (!hasHudIcons(this)) this.createHeartTextures();
      if (!hasHudIcons(this)) this.createShieldIconTexture();
    }
    this.initKillBurst();
    this.initHitFx();
    this.initExplosions();
    this.initLightFlashes();
    this.initSplats();
    this.initShells();
    this.initSuperPower();
    this.shellSceneId = ++shellSceneCounter;
    this.initBossHitFx();
    this.initPlayerHitFx();
    this.initHitStop();
    this.createHUD();
    this.initComboFx();
    this.initKillMessage();

    this.input.keyboard.on('keydown', this.onKeyDown, this);
    // AF-0288: macOS sends no keyup for a key pressed while Cmd is held, so Cmd+D
    // would leave D (or an arrow, which fires in Keys mode) "down" and the player
    // walking or shooting alone. The Meta keyup is the one event that still
    // arrives, so it clears every key. Meta only: no reset on keydown or on
    // Ctrl/Alt/Shift. The plugin removes its listeners on scene shutdown.
    this.input.keyboard.on('keyup', this.onKeyUp, this);
    this.input.on('pointerdown', this.onPointerDown, this);

    if (this.demo) {
      this.startDemo();
    } else if (this.tutorial) {
      this.startTutorial();
    } else {
      this.runStats.startTime = this.time.now;
      playSfx(this, 'gameStart');
      this.beginAtWave(this.startWave);
      this.scheduleNextShieldBonus();
      this.scheduleNextGift();
    }
  }

  // ── Interactive tutorial ────────────────────────────────────────────────
  // A fully scripted, step-by-step lesson launched only from the menu's
  // TUTORIAL action — never on START. Each step: freeze the arena and show an
  // explanation → player acknowledges → player performs the action in the live
  // arena →
  // advance. The player cannot die; normal waves and random pickups are off.

  startTutorial() {
    Save.markTutorialSeen();
    this.tut = new TutorialController(TUTORIAL_SCRIPT);
    this.tutorialFinished = false;
    this.tutorialFrozen = false;
    this.tutorialAwaitingAck = false;
    this.enemySpeedThisWave = 0; // tutorial targets are stationary dummies
    // Keep the combo alive for the whole lesson so the combo step is reliable.
    this.runtime.comboResetMs = 999999;
    this.createTutorialUI();
    this.enterTutorialStep();
  }

  createTutorialUI() {
    const style = { fontFamily: 'ui-monospace, Menlo, Consolas, monospace', color: '#ffffff' };
    const cx = this.arenaW / 2;
    const cy = this.arenaH / 2;
    const w = 600;
    const h = 232;
    this.tutPanel = this.add
      .rectangle(cx, cy, w, h, 0x05140a, 0.93)
      .setStrokeStyle(2, 0x80d8ff, 0.9)
      .setDepth(1600)
      .setVisible(false);
    this.tutTitle = this.add
      .text(cx, cy - 80, '', { ...style, fontSize: '22px', color: '#80d8ff' })
      .setOrigin(0.5)
      .setDepth(1601)
      .setVisible(false);
    this.tutBody = this.add
      .text(cx, cy - 18, '', { ...style, fontSize: '15px', align: 'center' })
      .setOrigin(0.5)
      .setDepth(1601)
      .setVisible(false);
    this.tutPrompt = this.add
      .text(cx, cy + 84, '', { ...style, fontSize: '13px', color: '#ffd54f' })
      .setOrigin(0.5)
      .setDepth(1601)
      .setVisible(false);
    this.tutObjective = this.add
      .text(cx, this.arenaH - 96, '', {
        ...style,
        fontSize: '15px',
        color: '#cdeffd',
        backgroundColor: '#000000cc',
        padding: { x: 12, y: 7 },
      })
      .setOrigin(0.5, 1)
      .setDepth(40)
      .setVisible(false);
  }

  // Begin a step: freeze the arena and show its explanation panel.
  enterTutorialStep() {
    const step = this.tut.current();
    if (!step) {
      this.finishTutorial();
      return;
    }
    this.clearTutorialEntities();
    this.tutorialFrozen = true;
    this.physics.pause();
    this.tutObjective.setVisible(false);
    const continueHint = this.touchMode
      ? 'tap to continue'
      : 'press SPACE / ENTER / click to continue';
    this.showTutorialPanel(
      step.title,
      tutorialBody(step, this.keyAim && !this.touchMode),
      continueHint,
    );
    this.tutorialAwaitingAck = true;
  }

  showTutorialPanel(title, body, prompt) {
    this.tutPanel.setVisible(true);
    this.tutTitle.setText(title).setVisible(true);
    this.tutBody.setText(body).setVisible(true);
    this.tutPrompt.setText(prompt).setVisible(true);
  }

  hideTutorialPanel() {
    this.tutPanel.setVisible(false);
    this.tutTitle.setVisible(false);
    this.tutBody.setVisible(false);
    this.tutPrompt.setVisible(false);
  }

  // Player dismissed the current panel.
  acknowledgeTutorial() {
    if (!this.tutorialAwaitingAck) return;
    this.tutorialAwaitingAck = false;
    if (this.tutorialFinished) {
      this.exitToMainMenu();
      return;
    }
    const phase = this.tut.acknowledge();
    if (phase === 'done') {
      this.finishTutorial();
      return;
    }
    // Begin the action phase: unfreeze and set up the step's scenario.
    // The frozen update skipped the dash and switch checks, so a Space press or
    // button tap that just dismissed the panel is still pending; consume it.
    Phaser.Input.Keyboard.JustDown(this.keys.dash);
    this.touch?.consumeDash();
    this.touch?.consumeSwitch();
    this.hideTutorialPanel();
    this.physics.resume();
    this.tutorialFrozen = false;
    this.setupTutorialGoal(this.tut.current());
  }

  // Reset per-step trackers and spawn whatever the goal needs.
  setupTutorialGoal(step) {
    this.tutorialKills = 0;
    this.tutorialCoins = 0;
    this.tutorialDashed = false;
    this.tutorialGiftGot = false;
    this.tutorialShieldGot = false;
    this.tutorialMoveDist = 0;
    this.comboMultiplier = 1;
    this.tutorialLastPos = { x: this.player.sprite.x, y: this.player.sprite.y };
    this.tutObjective.setText(`➤ ${step.task}`).setVisible(true);

    const cx = this.arenaW / 2;
    const cy = this.arenaH / 2;
    switch (step.goal.type) {
      case 'kill':
        this.spawnTutorialTarget(cx, cy - 150);
        break;
      case 'combo':
        this.spawnComboTargets(step.goal.amount);
        break;
      case 'coin': {
        // Drop the player in the bottom-left corner so they have to walk across
        // to the coin cluster in the middle of the screen to collect it.
        const startX = 70;
        const startY = this.arenaH - 70;
        this.player.sprite.body.reset(startX, startY);
        this.tutorialLastPos = { x: startX, y: startY };
        this.spawnCoins(cx, cy, Math.max(1, step.goal.amount));
        // Tutorial coins must wait for the player instead of timing out, so the
        // step is always completable. Clear the despawn countdown set by
        // spawnCoins (mirrors keepTutorialPickup for gift/shield pickups).
        this.coins.getChildren().forEach((coin) => {
          coin.lifeMs = null;
        });
        break;
      }
      case 'gift':
        this.spawnGift();
        this.keepTutorialPickup('gift'); // stop it despawning, KEEP the overlap
        break;
      case 'shield':
        this.spawnShieldBonus();
        this.keepTutorialPickup('shield');
        break;
      default:
        break; // move / dash / ack need no scenario
    }
  }

  // Cancel a pickup's despawn/warn timers so it waits for the player, while
  // leaving its collection overlap intact (clearGiftTimers/clearShieldPickupTimers
  // also destroy the overlap, which would make the pickup uncollectable).
  keepTutorialPickup(kind) {
    if (kind === 'gift') {
      this.giftDespawnEvent?.remove(false);
      this.giftDespawnEvent = null;
      this.giftWarnEvent?.remove(false);
      this.giftWarnEvent = null;
    } else {
      this.shieldDespawnEvent?.remove(false);
      this.shieldDespawnEvent = null;
      this.shieldWarnEvent?.remove(false);
      this.shieldWarnEvent = null;
    }
  }

  // A stationary swarmer used as a shooting target during the tutorial.
  spawnTutorialTarget(x, y) {
    this.createSwarmer(x, y);
    const enemy = this.enemies.getChildren()[this.enemies.getChildren().length - 1];
    if (enemy) enemy.speed = 0;
  }

  // Spread `n` stationary targets in a ring around the arena centre.
  spawnComboTargets(n) {
    const cx = this.arenaW / 2;
    const cy = this.arenaH / 2;
    for (let i = 0; i < n; i++) {
      const a = (Math.PI * 2 * i) / n - Math.PI / 2;
      this.spawnTutorialTarget(cx + Math.cos(a) * 150, cy + Math.sin(a) * 120);
    }
  }

  // Poll the current goal. Returns true when satisfied.
  checkTutorialGoal(step) {
    switch (step.goal.type) {
      case 'move': {
        const p = this.player.sprite;
        this.tutorialMoveDist += Math.hypot(
          p.x - this.tutorialLastPos.x,
          p.y - this.tutorialLastPos.y,
        );
        this.tutorialLastPos = { x: p.x, y: p.y };
        return this.tutorialMoveDist >= step.goal.amount;
      }
      case 'kill':
        return this.tutorialKills >= step.goal.amount;
      case 'dash':
        return this.tutorialDashed;
      case 'combo':
        // Require all targets to be destroyed (the combo rises as they fall).
        return this.tutorialKills >= step.goal.amount;
      case 'coin':
        return this.tutorialCoins >= step.goal.amount;
      case 'gift':
        return this.tutorialGiftGot;
      case 'shield':
        return this.tutorialShieldGot;
      default:
        return false;
    }
  }

  // Per-frame tutorial driver (called from update during the action phase).
  updateTutorial() {
    if (this.tutorialFrozen || this.tutorialFinished) return;
    const step = this.tut.current();
    if (!step || this.tut.phase !== 'act') return;
    if (this.checkTutorialGoal(step)) {
      this.completeTutorialStep(step);
      return;
    }
    // Combo step: if the targets are gone but the player hasn't destroyed enough
    // yet, top them back up so there's always something to shoot.
    if (step.goal.type === 'combo' && this.enemies.countActive(true) === 0) {
      const remaining = step.goal.amount - (this.tutorialKills || 0);
      if (remaining > 0) this.spawnComboTargets(remaining);
    }
  }

  completeTutorialStep(step) {
    this.tut.complete();
    this.tutObjective.setVisible(false);
    this.clearTutorialEntities();
    this.showTutorialToast(step.success);
    // The arena stays live during this 2s praise window: the player can keep
    // moving until the next explanation panel (which freezes the game) appears.
    // Uniform 2s pause (showing the praise) after every completed step before
    // the next instruction appears.
    this.time.delayedCall(TUTORIAL_STEP_DELAY_MS, () => this.enterTutorialStep());
  }

  // A cheerful praise word (line 1) over the step's detail (line 2).
  showTutorialToast(detail) {
    const praise = Phaser.Utils.Array.GetRandom(TUTORIAL_PRAISE);
    const cx = this.arenaW / 2;
    const cy = this.arenaH / 2;
    const big = this.add
      .text(cx, cy - 140, praise, {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: '30px',
        color: '#69f0ae',
      })
      .setOrigin(0.5)
      .setDepth(1602);
    const small = this.add
      .text(cx, cy - 108, detail, {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: '15px',
        color: '#cdeffd',
      })
      .setOrigin(0.5)
      .setDepth(1602);
    this.tweens.add({
      targets: [big, small],
      y: '-=24',
      alpha: { from: 1, to: 0 },
      delay: 600,
      duration: 1100,
      ease: 'Quad.out',
      onComplete: () => {
        big.destroy();
        small.destroy();
      },
    });
  }

  finishTutorial() {
    this.clearTutorialEntities();
    this.tutorialFinished = true;
    this.tutorialFrozen = true;
    this.physics.pause();
    this.tutObjective.setVisible(false);
    const prompt = this.touchMode
      ? 'tap to return to the menu'
      : 'press SPACE / ENTER / click to return to the menu';
    this.showTutorialPanel(
      'TUTORIAL COMPLETE',
      "You've learned the basics:\nmove, fire, dash, combo, coins, gift, shield, bosses.\nReturn to the menu and start your first run!",
      prompt,
    );
    this.tutorialAwaitingAck = true;
  }

  // Wipe the arena between steps so each scenario starts clean.
  clearTutorialEntities() {
    this.enemies
      .getChildren()
      .slice()
      .forEach((e) => {
        this.cleanupEnemyExtras(e);
        e.destroy();
      });
    this.coins
      .getChildren()
      .slice()
      .forEach((c) => {
        c.destroy();
      });
    this.bullets
      .getChildren()
      .slice()
      .forEach((b) => {
        b.visual?.destroy();
        b.destroy();
      });
    if (this.giftPickup) this.despawnGift();
    if (this.shieldPickup) this.despawnShieldBonus();
    if (this.shieldActive) this.endShield();
  }

  // Monsters-menu sandbox: spawn one of a chosen monster so the player can watch
  // it. Player takes no damage, no coins/score, and the monster respawns on death.
  startDemo() {
    this.wave = 1;
    this.enemySpeedThisWave = CFG.enemy.speed;
    // Below the centred coin counter (y 7..~30), so it never draws under it.
    this.demoCaption = this.add
      .text(this.arenaW / 2, 44, `DEMO: ${this.demoEnemyId.toUpperCase()}  ·  Esc to exit`, {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: '14px',
        color: '#b9d7b3',
      })
      .setOrigin(0.5, 0)
      .setDepth(30);
    this.spawnDemoEnemy();
  }

  spawnDemoEnemy() {
    if (this.gameOver || !this.demo) return;
    // Honor each monster's maxAlive cap in the sandbox too (e.g. summoners),
    // otherwise respawn-on-kill lets them pile up unbounded.
    const cfg = CFG[this.demoEnemyId];
    if (cfg?.maxAlive && this.countEnemiesByType(this.demoEnemyId) >= cfg.maxAlive) return;
    const { x, y } = this.pickSpawnEdge();
    this.createEnemyByType(this.demoEnemyId, x, y);
  }

  scheduleDemoRespawn() {
    this.time.delayedCall(700, () => this.spawnDemoEnemy());
  }

  // Builds this.modStats and this.runtime from the equipped mods, optionally
  // including a temporary gifted mod. phoenixCharges is managed separately so
  // recomputing mid-run never resets a used revive.
  computeRuntime(extraModId = null) {
    const loadoutMods = (Save.get().loadout?.mods || []).filter(Boolean);
    const ids = extraModId ? [...loadoutMods, extraModId] : loadoutMods;
    const m = buildRuntimeStats(ids);
    this.modStats = m;
    this.runtime = {
      maxHp: Math.max(1, CFG.player.hp + m.maxHpDelta),
      playerSpeed: CFG.player.speed * m.moveSpeedMult,
      dashSpeed: CFG.player.dashSpeed * m.dashSpeedMult,
      dashCooldownMs: CFG.player.dashCooldownMs * m.dashCooldownMult,
      bulletSpeed: CFG.bullet.speed * m.bulletSpeedMult,
      bulletLifetimeMs: CFG.bullet.lifetimeMs * m.bulletLifetimeMult,
      fireRateMult: m.fireRateMult,
      coinDropMult: m.coinDropMult,
      magnetRadius: CFG.coin.magnetRadius * m.magnetRangeMult,
      comboResetMs: CFG.combo.resetMs + m.comboResetMsDelta,
      luckyChance: m.luckyChance,
      giftRateMult: m.giftRateMult,
    };
  }

  spawnPlayer() {
    const cx = this.arenaW / 2;
    const cy = this.arenaH / 2;

    const sprite = this.add.sprite(cx, cy, this.playerFrameKey('south', 'idle'));
    sprite.setScale(PLAYER_BODY_SCALE);
    sprite.setDepth(5);
    // Placeholder skins (no art yet) recolour the default frames with a tint.
    // The tint is a sprite property and persists across setTexture() pose swaps.
    const skin = this.equippedSkin;
    if (skin && !skin.assetsReady && skin.tint != null) sprite.setTint(skin.tint);
    this.physics.add.existing(sprite);
    sprite.body.setCollideWorldBounds(true);
    sprite.body.setSize(PLAYER_HITBOX.width, PLAYER_HITBOX.height);
    sprite.body.setOffset(PLAYER_HITBOX.offsetX, PLAYER_HITBOX.offsetY);
    // Player-only bounds: inset so the drawn art, not just the body, stays on canvas.
    this.playerBounds = new Phaser.Geom.Rectangle();
    this.updatePlayerBounds();
    sprite.body.setBoundsRectangle(this.playerBounds);

    const barrel = this.add.image(cx, cy, 'player-rifle');
    barrel.setOrigin(0.28, 0.54);
    barrel.setScale(PLAYER_WEAPON_SCALE);
    barrel.setDepth(6);

    this.player.sprite = sprite;
    this.player.barrel = barrel;
    this.setBarrelTexture(this.weaponDef);
  }

  setBarrelTexture(weaponDef) {
    const key = weaponHeldKey(weaponDef?.id);
    this.player.barrel.setTexture(this.textures.exists(key) ? key : 'player-rifle');
  }

  defaultFrameKey(direction, pose) {
    return `player-${direction}-${pose}`;
  }

  skinFrameKey(skinId, direction, pose) {
    return `player-skin-${skinId}-${direction}-${pose}`;
  }

  // Resolve the texture key for the equipped skin, falling back to the default
  // frame for any pose whose skin art is missing (or for placeholder skins,
  // which have no frame set yet and render tinted default frames instead).
  playerFrameKey(direction, pose) {
    const skin = this.equippedSkin;
    if (skin && skin.id !== DEFAULT_SKIN_ID && skin.assetsReady) {
      const key = this.skinFrameKey(skin.id, direction, pose);
      if (this.textures.exists(key)) return key;
    }
    return this.defaultFrameKey(direction, pose);
  }

  // AF-0094: fetch boss art after the run has started, next boss's variant
  // first. The shared loader skips textures that exist or are already being
  // fetched, so a quit-and-replay only requests what is missing. Boss rendering
  // checks textures.exists (bossFrameReady), so it never needs this finished.
  queueBossArt() {
    if (this.demo || this.tutorial) return;
    const files = bossLoadOrder(this.startWave, CFG.boss.everyNWaves, CFG.boss.variants).flatMap(
      bossArtFiles,
    );
    bossArtLoader(this.textures).queue(files);
  }

  createEnemyAnimations() {
    for (const [id, sprite] of Object.entries(ENEMY_SPRITES)) {
      if (isBossSpriteId(id)) continue; // boss idle_s is a static frame, loaded late
      // AF-0321: a sheet that failed to download has no texture; an animation made
      // from it would be frameless and make play() throw.
      if (!this.textures.exists(sprite.key)) continue;
      if (!this.anims.exists(sprite.key)) {
        this.anims.create({
          key: sprite.key,
          frames: this.anims.generateFrameNumbers(sprite.key, {
            start: 0,
            end: (sprite.frames ?? 4) - 1,
          }),
          frameRate: 6,
          repeat: -1,
        });
      }
    }
  }

  createBoomerangTexture() {
    if (this.textures.exists('boomerang-bullet')) return;
    const g = this.add.graphics();
    const points = [
      { x: 4, y: 7 },
      { x: 16, y: 15 },
      { x: 28, y: 7 },
      { x: 25, y: 13 },
      { x: 16, y: 22 },
      { x: 7, y: 13 },
    ];
    g.fillStyle(0x29b6f6, 1);
    g.fillPoints(points, true);
    g.lineStyle(2, 0xe1f5fe, 1);
    g.strokePoints(points, true);
    g.generateTexture('boomerang-bullet', 32, 32);
    g.destroy();
  }

  // White heart textures for the HP pips: 'hp-heart' (filled) for remaining HP and
  // 'hp-heart-empty' (outline only) for lost HP. Both share one polygon so the empty
  // outline matches the filled shape exactly. Drawn white so renderHpPips can tint.
  createHeartTextures() {
    if (this.textures.exists('hp-heart')) return;
    // Sample a parametric heart curve into a closed polygon.
    const steps = 48;
    const raw = [];
    for (let i = 0; i <= steps; i++) {
      const t = (i / steps) * Math.PI * 2;
      raw.push({
        x: 16 * Math.sin(t) ** 3,
        y: -(13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)),
      });
    }
    // Normalize into a padded, centered 28x28 box.
    const size = 28;
    const pad = 3;
    const xs = raw.map((p) => p.x);
    const ys = raw.map((p) => p.y);
    const minX = Math.min(...xs);
    const minY = Math.min(...ys);
    const scale = (size - pad * 2) / Math.max(Math.max(...xs) - minX, Math.max(...ys) - minY);
    const offX = (size - (Math.max(...xs) - minX) * scale) / 2;
    const offY = (size - (Math.max(...ys) - minY) * scale) / 2;
    const points = raw.map((p) => ({
      x: offX + (p.x - minX) * scale,
      y: offY + (p.y - minY) * scale,
    }));

    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillPoints(points, true);
    g.generateTexture('hp-heart', size, size);
    g.clear();
    g.lineStyle(3, 0xffffff, 1);
    g.strokePoints(points, true);
    g.generateTexture('hp-heart-empty', size, size);
    g.destroy();
  }

  // White heater-shield texture for the shield-timer HUD icon. Drawn white so the
  // HUD can tint it to CFG.shieldBonus.color; using a real polygon (instead of an
  // emoji) keeps the icon identical across platforms and fonts.
  createShieldIconTexture() {
    if (this.textures.exists('shield-icon')) return;
    // Classic heater-shield outline in a 24x28 box: flat top, sides curving to a
    // point at the bottom.
    const points = [
      { x: 3, y: 3 },
      { x: 21, y: 3 },
      { x: 21, y: 13 },
      { x: 12, y: 26 },
      { x: 3, y: 13 },
    ];
    const g = this.add.graphics();
    g.fillStyle(0xffffff, 1);
    g.fillPoints(points, true);
    g.generateTexture('shield-icon', 24, 28);
    g.destroy();
  }

  onPointerDown() {
    // A tap dismisses the tutorial explanation panel (works on touch too).
    if (this.tutorial && this.tutorialAwaitingAck) {
      this.acknowledgeTutorial();
      return;
    }
    // On touch, taps drive the virtual sticks/buttons; don't also recall
    // boomerangs (they auto-return via returningAfterMs).
    if (this.touchMode) return;
    if (this.paused || this.gameOver || this.cheatPromptActive) return;
    this.recallBoomerangs();
  }

  recallBoomerangs() {
    this.bullets.getChildren().forEach((bullet) => {
      if (bullet.isBoomerang && !bullet.recalled) {
        bullet.recalled = true;
        bullet.bulletReturned = true;
      }
    });
  }

  createHUD() {
    const style = {
      fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
      fontSize: '16px',
      color: '#ffffff',
    };
    // HP is shown as discrete pips (see renderHpPips), not text. hpPipsX is the
    // left edge of the pip row; it shifts right on touch to clear the MENU button.
    this.hpPips = [];
    this.hpPipsX = 10;
    this.updateHudScale();
    this.hudScore = this.add.text(10, 28, '', style).setDepth(CFG.hud.depth);
    this.hudWave = this.add
      .text(this.arenaW - 10, 8, '', style)
      .setOrigin(1, 0)
      .setDepth(CFG.hud.depth);
    // Origin is the right-middle of the text line so the milestone pop (AF-0234)
    // grows around the line and never past its neighbours; at scale 1 the line
    // sits where it always did (top at y 28).
    this.hudCombo = this.add
      .text(this.arenaW - 10, 28, '', style)
      .setOrigin(1, 0.5)
      .setDepth(CFG.hud.depth);
    this.hudCombo.setY(28 + this.hudCombo.height / 2);

    // Wave progress: a small "N left" counter + a thin bar under the Wave/Combo
    // labels (top-right). Positioned in layoutHud(), updated in updateWaveProgress().
    const wp = CFG.hud.waveProgress;
    this.hudWaveLeft = this.add
      .text(this.arenaW - 10, 48, '', {
        ...style,
        fontSize: `${12 * this.hudScale}px`,
        color: '#9ccc65',
        stroke: wp.textStrokeColor,
        strokeThickness: wp.textStroke * this.hudScale,
      })
      .setOrigin(1, 0)
      .setDepth(CFG.hud.depth)
      .setVisible(false);
    this.waveBarBg = this.add
      .rectangle(0, 0, wp.barWidth, wp.barHeight, wp.bgColor, wp.bgAlpha)
      .setStrokeStyle(1, wp.barOutlineColor, wp.barOutlineAlpha)
      .setOrigin(0, 0.5)
      .setDepth(CFG.hud.depth)
      .setVisible(false);
    this.waveBarFill = this.add
      .rectangle(0, 0, wp.barWidth, wp.barHeight, wp.fillColor)
      .setOrigin(0, 0.5)
      .setDepth(CFG.hud.depth + 0.1) // above waveBarBg
      .setVisible(false);

    this.hudCoins = this.add
      .text(this.arenaW / 2, CFG.hud.coins.y, '', {
        ...style,
        color: '#ffd54f',
        fontStyle: CFG.hud.coins.fontStyle,
        stroke: CFG.hud.coins.textStrokeColor,
        strokeThickness: CFG.hud.coins.textStroke,
      })
      .setOrigin(0.5, 0)
      .setDepth(CFG.hud.depth);

    // AF-0251: gold coin art left of the live number; without the sheet the text
    // keeps its "¢" glyph and no icon exists.
    sharpenHudIcons(this);
    const coinArt = coinTexture(this);
    this.hudCoinIcon = coinArt
      ? this.add
          .image(0, 0, ...coinArt)
          .setOrigin(0, 0.5)
          .setDisplaySize(COIN_ICON_SIZE, COIN_ICON_SIZE)
          .setDepth(CFG.hud.depth)
      : null;

    this.buildPauseMenu(style);

    this.dashCdText = this.add
      .text(this.arenaW / 2, this.arenaH - 18, '', {
        ...style,
        fontSize: '12px',
        color: '#ffd54f',
      })
      .setOrigin(0.5, 1)
      .setDepth(CFG.hud.depth);

    this.hudWeapon = this.add
      .text(10, this.arenaH - 8, '', {
        ...style,
        fontSize: '12px',
        color: '#bbbbbb',
      })
      .setOrigin(0, 1)
      .setDepth(CFG.hud.depth);

    // Left column under HP/score: keeps top-center clear for the boss HP bar.
    // A drawn shield icon sits left of the countdown text (a real texture reads
    // consistently across platforms where an emoji glyph would not).
    this.shieldIcon = this.add
      .image(10, 48, ...shieldTexture(this))
      .setOrigin(0, 0)
      .setDisplaySize(...shieldIconSize(this, this.hudScale))
      .setTint(CFG.shieldBonus.color)
      .setScrollFactor(0)
      .setDepth(CFG.hud.depth)
      .setVisible(false);

    this.shieldHud = this.add
      .text(30, 48, '', {
        ...style,
        fontSize: `${14 * this.hudScale}px`,
        color: '#ffd54f',
      })
      .setOrigin(0, 0)
      .setDepth(CFG.hud.depth)
      .setVisible(false);

    const GIFT_ICON_SIZE = 28;
    this.giftIconSize = GIFT_ICON_SIZE;
    this.giftIcon = this.add
      .image(10, 64, '__DEFAULT')
      .setOrigin(0, 0)
      .setDisplaySize(GIFT_ICON_SIZE, GIFT_ICON_SIZE)
      .setScrollFactor(0)
      .setDepth(CFG.hud.depth)
      .setVisible(false);

    this.giftHud = this.add
      .text(44, 66, '', {
        ...style,
        fontSize: `${14 * this.hudScale}px`,
        color: '#ff80ab',
      })
      .setOrigin(0, 0)
      .setDepth(CFG.hud.depth)
      .setVisible(false);

    // Bottom-left loadout icons: the equipped weapon(s) and mods as small
    // pictures above the weapon text label. The active weapon is highlighted.
    this.createLoadoutIcons(style);

    const bar = CFG.boss.bar;
    const barW = bossBarWidth(this.arenaW);
    const barLeft = this.arenaW / 2 - barW / 2;
    this.bossBarBg = this.add
      .rectangle(this.arenaW / 2, bar.y, barW + 6, bar.height + 6, 0x000000, 0.6)
      .setStrokeStyle(2, 0xffffff, 0.5)
      .setDepth(20)
      .setVisible(false);
    this.bossHpFill = this.add
      .rectangle(barLeft, bar.y, barW, bar.height, 0xd32f2f)
      .setOrigin(0, 0.5)
      .setDepth(21)
      .setVisible(false);
    this.bossShieldFill = this.add
      .rectangle(barLeft, bar.y - bar.height / 2 - 4, barW, 5, CFG.boss.shieldColor)
      .setOrigin(0, 0.5)
      .setDepth(21)
      .setVisible(false);
    this.bossName = this.add
      .text(this.arenaW / 2, bar.nameY, '', {
        ...style,
        fontSize: '18px',
        color: '#ff5252',
        stroke: bar.label.stroke,
        strokeThickness: bar.label.strokeThickness,
        shadow: { ...bar.label.shadow, fill: true, stroke: true },
      })
      .setOrigin(0.5)
      .setDepth(21)
      .setVisible(false);
    this.bossPips = this.add
      .text(this.arenaW / 2 + barW / 2, bar.nameY, '', {
        ...style,
        fontSize: '13px',
        color: '#ffd54f',
        stroke: bar.label.stroke,
        strokeThickness: bar.label.pipStrokeThickness,
        shadow: { ...bar.label.shadow, fill: true, stroke: true },
      })
      .setOrigin(1, 0.5)
      .setDepth(21)
      .setVisible(false);

    if (CHEATS_ENABLED) {
      this.cheatBg = this.add
        .rectangle(this.arenaW / 2, this.arenaH / 2, 460, 180, 0x000000, 0.85)
        .setStrokeStyle(2, 0xffd54f)
        .setVisible(false);
      this.cheatTitle = this.add
        .text(this.arenaW / 2, this.arenaH / 2 - 52, 'CHEAT CONSOLE', {
          ...style,
          fontSize: '22px',
          color: '#ffd54f',
        })
        .setOrigin(0.5)
        .setVisible(false);
      this.cheatInput = this.add
        .text(this.arenaW / 2, this.arenaH / 2, '_', {
          ...style,
          fontSize: '24px',
        })
        .setOrigin(0.5)
        .setVisible(false);
      this.cheatHint = this.add
        .text(
          this.arenaW / 2,
          this.arenaH / 2 + 52,
          'wave 10  ·  coins 500  ·  enter confirm  ·  esc cancel',
          { ...style, fontSize: '12px', color: '#999' },
        )
        .setOrigin(0.5)
        .setVisible(false);
    }

    // Touch players have no keyboard, so a top-left MENU button opens the pause
    // overlay; the overlay's own buttons (Resume / Restart / Settings / Quit) are
    // all tappable zones, so no separate touch buttons are needed.
    if (this.touchMode) {
      this.menuButton = addTouchButton(this, {
        x: 8,
        y: 6,
        width: 80,
        height: 38,
        label: 'MENU',
        fontSize: '14px',
        onClick: () => {
          if (this.demo) this.scene.start(this.demoReturn, this.demoReturnData);
          else this.togglePause();
        },
      });
      // Keep the left HUD (HP pips + score) clear of the MENU button.
      this.hpPipsX = 96;
      this.hudScore.setX(96);
    }

    this.createPowerHud?.(style);
    this.layoutHud();
    this.updateHUD();
  }

  // Builds the bottom-left loadout strip: a framed icon per equipped weapon
  // (1–2) followed by a framed icon per equipped mod (0–2). Positioning is done
  // in layoutLoadoutIcons so the strip reflows on resize without rebuilding.
  createLoadoutIcons(style) {
    const SIZE = 34;
    const makeSlot = (id, accent) => {
      const key = loadoutIconKey(id);
      const hasIcon = this.textures.exists(key);
      const frame = this.add
        .rectangle(0, 0, SIZE, SIZE, 0x000000, 0.45)
        .setStrokeStyle(2, accent, 0.9)
        .setOrigin(0.5)
        .setDepth(15);
      const icon = this.add
        .image(0, 0, hasIcon ? key : '__DEFAULT')
        .setDisplaySize(SIZE - 6, SIZE - 6)
        .setOrigin(0.5)
        .setDepth(16)
        .setVisible(hasIcon);
      const label = hasIcon
        ? null
        : this.add
            .text(0, 0, (id[0] || '?').toUpperCase(), {
              ...style,
              fontSize: '16px',
            })
            .setOrigin(0.5)
            .setDepth(16);
      return { frame, icon, label, accent };
    };

    this.loadoutWeaponSlots = [];
    for (const weapon of this.weapons) {
      if (weapon) this.loadoutWeaponSlots.push(makeSlot(weapon.id, 0x4fc3f7));
    }
    this.loadoutModSlots = [];
    for (const id of (Save.get().loadout?.mods || []).filter(Boolean)) {
      this.loadoutModSlots.push(makeSlot(id, 0xffb74d));
    }

    this.updateLoadoutIconHighlight();
    this.layoutLoadoutIcons();
  }

  // Lays the loadout strip left-to-right above the weapon text label, weapons
  // first then a small gap then mods. Anchored to the live arena height.
  layoutLoadoutIcons() {
    const h = this.arenaH;
    const SIZE = 34;
    const GAP = 4;
    const GROUP_GAP = 12;
    const cy = h - 28 - SIZE / 2;
    let cx = 10 + SIZE / 2;
    const place = (slot) => {
      slot.frame.setPosition(cx, cy);
      slot.icon.setPosition(cx, cy);
      slot.label?.setPosition(cx, cy);
      cx += SIZE + GAP;
    };
    for (const slot of this.loadoutWeaponSlots || []) place(slot);
    if (this.loadoutModSlots?.length) cx += GROUP_GAP;
    for (const slot of this.loadoutModSlots || []) place(slot);
  }

  // Brightens the active weapon's frame/icon and dims the inactive one so the
  // player can see at a glance which weapon [C] is currently firing.
  updateLoadoutIconHighlight() {
    (this.loadoutWeaponSlots || []).forEach((slot, i) => {
      const active = i === this.activeWeaponIndex;
      slot.frame.setStrokeStyle(2, slot.accent, active ? 1 : 0.3);
      slot.frame.setFillStyle(0x000000, active ? 0.55 : 0.3);
      slot.icon.setAlpha(active ? 1 : 0.4);
      slot.label?.setAlpha(active ? 1 : 0.4);
    });
  }

  // Positions the top-left column (score + shield icon/countdown + gift
  // icon/countdown). Normally it sits at the very top (y=28), but the full-width
  // boss HP bar occupies that band during boss waves, so while the boss bar is
  // visible we drop the column below the boss name label to keep both readable.
  // Called from layoutHud and whenever the boss bar is shown/hidden.
  layoutLeftHud() {
    const yBase = this.bossBarBg?.visible ? CFG.boss.bar.nameY + 16 : 28;
    // Score shares the HP-pip left edge (shifted right on touch to clear MENU).
    this.hudScore?.setPosition(this.hpPipsX ?? 10, yBase);
    // The shield row grows with hudScale (touch only); the gift row drops below it.
    const s = this.hudScale ?? 1;
    this.shieldIcon?.setPosition(10, yBase + 20);
    this.shieldHud?.setPosition(10 + shieldIconSize(this, s)[0] + 6, yBase + 20);
    this.giftIcon?.setPosition(10, yBase + 20 + 16 * s);
    this.giftHud?.setPosition(44, yBase + 22 + 16 * s);
  }

  // Touch-only HUD scale from the displayed (CSS) canvas height; 1 on desktop.
  // Returns true when the value changed.
  updateHudScale() {
    const prev = this.hudScale;
    this.hudScale = hudScaleFor(this.touchMode, this.scale?.displaySize?.height);
    return this.hudScale !== prev;
  }

  // Re-applies hudScale to the scalable HUD pieces (status lines, "N left").
  applyHudScale() {
    const s = this.hudScale ?? 1;
    this.hudWaveLeft?.setFontSize(`${12 * s}px`);
    this.hudWaveLeft?.setStroke(
      CFG.hud.waveProgress.textStrokeColor,
      CFG.hud.waveProgress.textStroke * s,
    );
    this.shieldIcon?.setDisplaySize(...shieldIconSize(this, s));
    this.shieldHud?.setFontSize(`${14 * s}px`);
    this.giftHud?.setFontSize(`${14 * s}px`);
  }

  // Repositions every center/right/bottom-anchored HUD element from the live
  // arena size. Left-anchored items (HP/score at x=10) never move. Called once at
  // the end of createHUD and again from handleResize so the HUD reflows on a
  // mobile rotate / fullscreen toggle without rebuilding anything.
  layoutHud() {
    const w = this.arenaW;
    const h = this.arenaH;
    this.hudWave?.setPosition(w - 10, 8);
    this.hudCombo?.setPosition(w - 10, 28 + this.hudCombo.height / 2);
    this.hudWaveLeft?.setPosition(w - 10, 48);
    const wp = CFG.hud.waveProgress;
    const barY = 48 + 22 * (this.hudScale ?? 1); // sits under the (scaled) counter
    this.waveBarBg?.setPosition(w - 10 - wp.barWidth, barY);
    this.waveBarFill?.setPosition(w - 10 - wp.barWidth, barY);
    this.layoutCoinHud();
    this.layoutPauseMenu();
    this.dashCdText?.setPosition(w / 2, h - 18);
    this.hudWeapon?.setPosition(10, h - 8);
    this.layoutLeftHud();
    this.layoutLoadoutIcons();
    this.tutPanel?.setPosition(w / 2, h / 2);
    this.tutTitle?.setPosition(w / 2, h / 2 - 80);
    this.tutBody?.setPosition(w / 2, h / 2 - 18);
    this.tutPrompt?.setPosition(w / 2, h / 2 + 84);
    this.tutObjective?.setPosition(w / 2, h - 96);

    const bar = CFG.boss.bar;
    const barW = bossBarWidth(w);
    const barLeft = w / 2 - barW / 2;
    // Resize (not just move): the fills animate via scaleX of the base width.
    this.bossBarBg?.setSize(barW + 6, bar.height + 6).setPosition(w / 2, bar.y);
    this.bossHpFill?.setSize(barW, bar.height).setPosition(barLeft, bar.y);
    this.bossShieldFill?.setSize(barW, 5).setPosition(barLeft, bar.y - bar.height / 2 - 4);
    this.bossName?.setPosition(w / 2, bar.nameY);
    this.bossPips?.setPosition(w / 2 + barW / 2, bar.nameY);

    if (this.cheatBg) {
      this.cheatBg.setPosition(w / 2, h / 2);
      this.cheatTitle.setPosition(w / 2, h / 2 - 52);
      this.cheatInput.setPosition(w / 2, h / 2);
      this.cheatHint.setPosition(w / 2, h / 2 + 52);
    }
    if (this.bannerArt.length) this.layoutBannerArt();
    else this.waveBanner?.setPosition(w / 2, 60);
    this.layoutBossNameEmblem();
    this.demoCaption?.setPosition(w / 2, 44);
    this.layoutKillMessage();
    this.layoutPowerHud();
  }

  // Resizes the player-only bounds rectangle to the current arena (AF-0191).
  updatePlayerBounds() {
    const i = PLAYER_BOUNDS_INSET;
    this.playerBounds.setTo(
      i.left,
      i.top,
      this.arenaW - i.left - i.right,
      this.arenaH - i.top - i.bottom,
    );
  }

  // Pulls the player body back inside the (new) bounds after a resize.
  clampPlayerToBounds() {
    const body = this.player?.sprite?.body;
    if (!body || !this.playerBounds) return;
    const b = this.playerBounds;
    const x = Phaser.Math.Clamp(body.x, b.x, Math.max(b.x, b.right - body.width));
    const y = Phaser.Math.Clamp(body.y, b.y, Math.max(b.y, b.bottom - body.height));
    if (x !== body.x || y !== body.y) {
      this.player.sprite.x += x - body.x;
      this.player.sprite.y += y - body.y;
      body.updateFromGameObject();
    }
  }

  // Live resize handler (mobile rotate / fullscreen toggle). Updates the arena
  // dimensions, world bounds, background fit, HUD and touch-control anchors in
  // place — no scene restart, so an in-progress run is never lost.
  handleResize() {
    this.arenaW = this.scale.width;
    this.arenaH = this.scale.height;
    this.physics.world.setBounds(0, 0, this.arenaW, this.arenaH);
    if (this.playerBounds) {
      this.updatePlayerBounds();
      this.clampPlayerToBounds();
    }
    if (this.bgImage) coverBackground(this, this.bgImage.texture.key, this.bgImage);
    if (this.bossBgImage) coverBackground(this, this.bossBgImage.texture.key, this.bossBgImage);
    if (this.updateHudScale()) this.applyHudScale();
    this.layoutHud();
    if (this.hpPips && this.player && this.runtime) this.renderHpPips(); // rebuilds pips on scale change
    this.touch?.layout();
    this.aimReticle?.layout();
  }

  update(time, delta) {
    if (this.gameOver) return;
    if (this.cheatPromptActive) return;

    this.touch?.setDashCooling(time < this.player.dashReadyAt);
    this.touch?.setPowerReady(this.power?.full === true);
    this.touch?.update();

    if (
      Phaser.Input.Keyboard.JustDown(this.keys.pauseP) ||
      Phaser.Input.Keyboard.JustDown(this.keys.pauseEsc) ||
      this.touch?.consumePause()
    ) {
      if (this.demo) {
        this.scene.start(this.demoReturn, this.demoReturnData);
        return;
      }
      if (this.tutorial) {
        this.exitToMainMenu();
        return;
      }
      // While the settings sub-panel is open, P/Esc backs out to the button list
      // instead of resuming the game outright.
      if (this.paused && this.pauseView === 'settings') {
        this.closePauseSettings();
      } else {
        this.togglePause();
      }
    }

    if (this.paused) return;

    // Hit-stop (AF-0237): a frozen frame skips the simulation; the last one restores time.
    if (this.hitStop?.step()) {
      this.updateHUD(time);
      return;
    }

    // While a tutorial explanation panel (or the completion panel) is up the
    // arena is frozen; only the aim indicator and HUD update.
    if (this.tutorial && this.tutorialFrozen) {
      this.updateAim();
      this.updateHUD(time);
      return;
    }

    if (
      Phaser.Input.Keyboard.JustDown(this.keys.switchWeapon) ||
      this.touch?.consumeSwitch() ||
      this.consumeTestInput('switchWeapon')
    ) {
      this.switchWeapon(time);
    }

    if (
      this.consumePowerRequest() ||
      this.touch?.consumePower() ||
      this.consumeTestInput('power')
    ) {
      this.releaseSuperPower();
    }

    this.updateAim();
    this.handleMovementAndDash(time);
    this.handleFire(time, delta);
    this.updatePlayerVisuals(time);
    this.updateEnemies();
    this.updateBossEffects(time);
    this.updateBullets(time, delta);
    this.updateEnemyProjectiles(time);
    this.updateHazards(time);
    this.updateCoins(time, delta);
    this.updateKillShards(delta);
    this.updateHitFx(delta);
    this.updateExplosions(delta);
    this.updateLightFlashes(delta);
    this.updateSplats(delta);
    this.updateShells(delta);
    this.updateSuperPower(delta);
    this.updateKillMessage(delta);
    this.updateBossHitFx(delta);
    this.updatePlayerHitFx(delta);
    this.updateCoinGlints(delta);
    this.despawnExpiredBullets(time);
    this.maybeDecayCombo(time);
    this.updateShield(time);
    this.updateTempMod(time);
    this.maybeStartNextWave();
    if (this.tutorial) this.updateTutorial();
    this.updateHUD(time);
  }

  updateBullets(time, delta = 0) {
    this.bullets.getChildren().forEach((bullet) => {
      const mods = bullet.bulletMods;
      if (!mods) return;
      if (bullet.isBoomerang) {
        const autoReturn =
          mods.returningAfterMs && time - bullet.bulletBornAt >= mods.returningAfterMs;
        // On recall or after the return delay, home back to the player's current
        // position so the boomerang always comes back to the player.
        if (bullet.recalled || autoReturn) {
          bullet.bulletReturned = true;
          const px = this.player.sprite.x;
          const py = this.player.sprite.y;
          const dx = px - bullet.x;
          const dy = py - bullet.y;
          const dist = Math.hypot(dx, dy) || 1;
          const returnSpeed = bullet.bulletSpeed * (bullet.recalled ? 1.9 : 1.2);
          bullet.body.setVelocity((dx / dist) * returnSpeed, (dy / dist) * returnSpeed);
          if (dist < 20) {
            bullet.destroy();
            return;
          }
        }
        if (bullet.visual) {
          bullet.visual.x = bullet.x;
          bullet.visual.y = bullet.y;
          bullet.visual.rotation += 0.45;
        }
        return;
      }
      if (mods.returningAfterMs && !bullet.bulletReturned) {
        if (time - bullet.bulletBornAt >= mods.returningAfterMs) {
          bullet.bulletReturned = true;
          bullet.body.setVelocity(-bullet.body.velocity.x, -bullet.body.velocity.y);
        }
      }
      if (bullet.isHomingSecond) {
        const target = this.nearestEnemy(bullet.x, bullet.y);
        if (target) {
          const dx = target.x - bullet.x;
          const dy = target.y - bullet.y;
          const len = Math.hypot(dx, dy) || 1;
          const vx = bullet.body.velocity.x;
          const vy = bullet.body.velocity.y;
          // Time-correct only frames slower than 60 Hz; exactly 0.08 at 60 Hz and above.
          const d = Math.min(delta, 50);
          const turn = Math.max(0.08, 1 - 0.92 ** (d / 16.667));
          const tx = (dx / len) * bullet.bulletSpeed;
          const ty = (dy / len) * bullet.bulletSpeed;
          bullet.body.setVelocity(vx * (1 - turn) + tx * turn, vy * (1 - turn) + ty * turn);
        }
      }
    });
  }

  nearestEnemy(x, y) {
    let best = null;
    let bestD = Infinity;
    this.enemies.getChildren().forEach((e) => {
      const d = Phaser.Math.Distance.Squared(x, y, e.x, e.y);
      if (d < bestD) {
        bestD = d;
        best = e;
      }
    });
    return best;
  }

  updateCoins(time, delta) {
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    const magnetRadius = this.runtime.magnetRadius;
    const gravityRadius = magnetRadius * CFG.coin.gravityRadiusMult;
    const magnetRadiusSq = magnetRadius * magnetRadius;
    const gravityRadiusSq = gravityRadius * gravityRadius;
    const maxSpeed = CFG.coin.maxSpeed;
    this.coins.getChildren().forEach((coin) => {
      // Small kill-drop coins despawn after CFG.coin.lifetimeMs so the arena does
      // not fill up with uncollected coins. Big boss-reward coins have no
      // lifeMs (null) and never time out. The countdown runs on live-frame
      // deltas only, so a pause or other freeze does not consume coin life.
      if (coin.lifeMs != null) {
        coin.lifeMs -= Math.min(delta, 100);
        const remaining = coin.lifeMs;
        if (remaining <= 0) {
          coin.destroy();
          return;
        }
        if (remaining <= CFG.coin.warnLastMs) {
          coin.setAlpha(0.3 + 0.7 * Math.abs(Math.sin(time / 90)));
        }
      }
      const dx = px - coin.x;
      const dy = py - coin.y;
      const distSq = dx * dx + dy * dy;
      if (distSq <= gravityRadiusSq) {
        const dist = Math.sqrt(distSq) || 1;
        const inMagnetRange = distSq <= magnetRadiusSq;
        const pullSpeed = inMagnetRange ? CFG.coin.magnetSpeed : CFG.coin.gravitySpeed;
        const turn = inMagnetRange ? CFG.coin.magnetTurn : CFG.coin.gravityTurn;
        let vx = coin.body.velocity.x * CFG.coin.drag;
        let vy = coin.body.velocity.y * CFG.coin.drag;
        const targetVx = (dx / dist) * pullSpeed;
        const targetVy = (dy / dist) * pullSpeed;
        vx += (targetVx - vx) * turn;
        vy += (targetVy - vy) * turn;
        const sp = Math.hypot(vx, vy);
        if (sp > maxSpeed) {
          vx = (vx / sp) * maxSpeed;
          vy = (vy / sp) * maxSpeed;
        }
        coin.body.setVelocity(vx, vy);
      } else {
        coin.body.setVelocity(
          coin.body.velocity.x * CFG.coin.drag,
          coin.body.velocity.y * CFG.coin.drag,
        );
      }
    });
  }

  // Keys mode (AF-0238): the 8-direction angle of the held arrows, else null.
  keyAimAngle() {
    if (!this.keyAim) return null;
    const c = this.cursors;
    return arrowAimAngle(c.left.isDown, c.right.isDown, c.up.isDown, c.down.isDown);
  }

  updateAim() {
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    if (this.testInput) {
      if (this.testInput.aim != null) this.aimAngle = this.testInput.aim;
    } else if (this.touch) {
      // Aim comes from the right stick only; keep the last angle when released.
      // (activePointer is ambiguous under multitouch.)
      const angle = this.touch.getAim();
      if (angle != null) {
        // AF-0196: light assist toward an enemy near the thumb's direction. The
        // reused cfg object avoids a per-frame allocation.
        if (!this.aimAssistCfg) this.aimAssistCfg = { ...CFG.touch.aimAssist };
        const cfg = this.aimAssistCfg;
        cfg.arenaW = this.arenaW;
        cfg.arenaH = this.arenaH;
        this.aimAngle = assistAngle(angle, this.player.sprite, this.enemies.getChildren(), cfg);
      } else if (this.aimAngle == null) this.aimAngle = 0;
    } else {
      const ptr = this.input.activePointer;
      this.aimAngle = this.keyAimAngle() ?? Math.atan2(ptr.worldY - py, ptr.worldX - px);
    }
    this.player.barrel.x = px + Math.cos(this.aimAngle) * PLAYER_WEAPON_OFFSET;
    this.player.barrel.y = py + Math.sin(this.aimAngle) * PLAYER_WEAPON_OFFSET + 1;
    this.player.barrel.rotation = this.aimAngle;
    this.player.barrel.setFlipY(Math.cos(this.aimAngle) < 0);
    this.aimReticle?.update(
      this.game.loop.delta,
      { x: px, y: py },
      this.aimAngle,
      this.touch.isFiring(),
      this.arenaW,
      this.arenaH,
      PLAYER_WEAPON_OFFSET,
    );
  }

  updatePlayerVisuals(time) {
    const body = this.player.sprite.body;
    const moving = Math.abs(body.velocity.x) > 1 || Math.abs(body.velocity.y) > 1;
    if (moving) {
      this.player.facing = this.directionFromVector(body.velocity.x, body.velocity.y);
    }

    let pose = 'idle';
    if (this.gameOver) pose = 'death';
    else if (time < this.player.hitUntil) pose = 'hit';
    else if (time < this.player.dashEndsAt) pose = 'dash';
    else if (moving) pose = Math.floor(time / 140) % 2 === 0 ? 'walk1' : 'walk2';

    this.player.sprite.setTexture(this.playerFrameKey(this.player.facing, pose));

    const shooting = time < this.player.shootUntil;
    this.player.barrel.setScale(PLAYER_WEAPON_SCALE * (shooting ? 1.08 : 1));
  }

  onKeyUp(event) {
    if (event.key === 'Meta') this.input.keyboard.resetKeys();
  }

  directionFromVector(x, y) {
    const angle = Math.atan2(y, x);
    const wrapped = Phaser.Math.Angle.Wrap(angle + Math.PI / 8);
    const index = Math.floor(Phaser.Math.Angle.Normalize(wrapped) / (Math.PI / 4));
    return PLAYER_DIRECTIONS[index % PLAYER_DIRECTIONS.length];
  }

  handleMovementAndDash(time) {
    let vx;
    let vy;
    if (this.testInput) {
      vx = this.testInput.moveX || 0;
      vy = this.testInput.moveY || 0;
    } else if (this.touch) {
      const m = this.touch.getMove();
      vx = m.x;
      vy = m.y;
    } else {
      const k = this.keys;
      // Keys mode: the arrows aim, so only WASD (ZQSD) moves.
      const c = this.keyAim ? NO_ARROWS : this.cursors;
      const left = k.left.isDown || k.leftAlt.isDown || c.left.isDown;
      const right = k.right.isDown || c.right.isDown;
      const up = k.up.isDown || k.upAlt.isDown || c.up.isDown;
      const down = k.down.isDown || c.down.isDown;
      vx = (right ? 1 : 0) - (left ? 1 : 0);
      vy = (down ? 1 : 0) - (up ? 1 : 0);
    }

    if (vx !== 0 || vy !== 0) {
      const len = Math.hypot(vx, vy);
      vx /= len;
      vy /= len;
      this.lastMoveDir = { x: vx, y: vy };
    }

    if (
      Phaser.Input.Keyboard.JustDown(this.keys.dash) ||
      this.touch?.consumeDash() ||
      this.consumeTestInput('dash')
    ) {
      this.tryDash(time, vx, vy);
    }

    const body = this.player.sprite.body;
    if (time < this.player.dashEndsAt) {
      body.setVelocity(
        this.player.dashDir.x * this.runtime.dashSpeed,
        this.player.dashDir.y * this.runtime.dashSpeed,
      );
    } else {
      body.setVelocity(vx * this.runtime.playerSpeed, vy * this.runtime.playerSpeed);
    }
  }

  tryDash(time, intentX, intentY) {
    if (time < this.player.dashReadyAt) return;

    let dx = intentX;
    let dy = intentY;
    if (dx === 0 && dy === 0) {
      dx = Math.cos(this.aimAngle);
      dy = Math.sin(this.aimAngle);
    }
    this.player.dashDir = { x: dx, y: dy };
    this.player.dashEndsAt = time + CFG.player.dashDurationMs;
    this.player.dashReadyAt = time + this.runtime.dashCooldownMs;
    // Never shorten i-frames already granted (post-hit / shield-block window).
    this.player.invulnerableUntil = Math.max(
      this.player.invulnerableUntil || 0,
      this.player.dashEndsAt,
    );
    this.tutorialDashed = true;
    playSfx(this, 'dash');

    this.tweens.add({
      targets: this.player.sprite,
      alpha: 0.4,
      duration: CFG.player.dashDurationMs / 2,
      yoyo: true,
      onComplete: () => {
        this.player.sprite.setAlpha(1);
      },
    });
  }

  handleFire(time, delta) {
    let firing;
    if (this.testInput) firing = !!this.testInput.fire;
    else if (this.touch) firing = this.touch.isFiring();
    else firing = this.input.activePointer.isDown || this.keyAimAngle() !== null;
    if (!firing && this.burstShotsRemaining === 0) return;

    const weapon = this.weaponDef;
    const burst = weapon.fire.burst;
    const rateMult = this.runtime.fireRateMult;

    // Burst weapons: pace shots independently of pointer state
    if (burst) {
      if (this.burstShotsRemaining === 0) {
        if (!firing) return;
        if (time < this.player.nextFireAt) return;
        // Arm the salvo; the first shot fires this same frame.
        this.burstShotsRemaining = burst.count;
        this.burstNextAt = this.player.nextFireAt;
      }
      if (time < this.burstNextAt) return;
      const due = this.burstNextAt;
      this.fireWeaponShot(time);
      this.burstShotsRemaining -= 1;
      if (this.burstShotsRemaining === 0) {
        this.player.nextFireAt = nextFireDue(due, time, delta, burst.cooldownMs * rateMult);
      } else {
        this.burstNextAt = nextFireDue(due, time, delta, burst.intraDelayMs);
      }
      return;
    }

    const due = this.player.nextFireAt;
    if (time < due) return;

    const weaponMods = weapon.fire.bulletMods;
    if (weaponMods?.hitscan) {
      this.fireLaser(time);
    } else {
      for (const offsetDeg of weapon.fire.angles) {
        this.fireBullet(time, offsetDeg);
      }
      this.spawnMuzzleFlash();
      this.ejectShell();
      this.playWeaponSfx(time);
    }
    this.player.nextFireAt = nextFireDue(due, time, delta, weapon.fire.rateMs * rateMult);
  }

  fireLaser(time) {
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    const angle = this.aimAngle;
    const dirX = Math.cos(angle);
    const dirY = Math.sin(angle);
    const reach = this.arenaW + this.arenaH;
    const ex = px + dirX * reach;
    const ey = py + dirY * reach;

    this.player.shootUntil = time + 90;

    const dmg = this.weaponDef.fire.bulletMods?.damage || 1;
    const pad = CFG.bullet.radius + 4;
    let hitAny = false;
    const targets = this.enemies.getChildren().slice();
    for (const enemy of targets) {
      if (!enemy.active) continue;
      const r = (enemy.body?.radius ? enemy.body.radius : 12) + pad;
      if (this.pointToSegmentDistance(enemy.x, enemy.y, px, py, ex, ey) <= r) {
        if (enemy.type === 'boss') {
          // AF-0162: the beam segment is tested against the weak-point nodes (first
          // node only, once per shot) and the spark is drawn on the boss, not at
          // the player. Shielded enemies below keep the player as their direction.
          const hit = this.laserBossHit(enemy, px, py, ex, ey);
          this.hitAimedWeak = !!this.testInput?.aimWeak;
          const dealt = this.damageBoss(
            enemy,
            hit.x,
            hit.y,
            dmg,
            hit.weak,
            CFG.boss.weakPoint.laserDamageMult,
          );
          this.hitAimedWeak = false;
          if (dealt > 0) hitAny = true;
        } else if (this.damageEnemy(enemy, px, py, dmg) > 0) hitAny = true;
      }
    }
    // One shot per laser; one hit if any target took damage (piercing counts once).
    if (!this.demo) {
      this.runStats.shotsFired += 1;
      if (hitAny) this.runStats.shotsHit += 1;
    }
    this.maybeStartNextWave();

    playSfx(this, 'laser', 0.7);

    const beam = this.add.graphics().setDepth(4.6);
    beam.lineStyle(6, 0x29b6f6, 0.3);
    beam.lineBetween(px, py, ex, ey);
    beam.lineStyle(3, 0x4fc3f7, 0.85);
    beam.lineBetween(px, py, ex, ey);
    beam.lineStyle(1, 0xffffff, 1);
    beam.lineBetween(px, py, ex, ey);
    this.tweens.add({ targets: beam, alpha: 0, duration: 150, onComplete: () => beam.destroy() });
  }

  // Where a hitscan beam A -> B meets the boss: the first near-side weak-point node
  // along it (nearSideNodes; x CFG.boss.weakPoint.laserDamageMult, shield
  // bypassed), else the point it enters the body, so the spark is
  // drawn on the boss. Pure geometry in src/weakPointSweep.js.
  laserBossHit(boss, ax, ay, bx, by) {
    const node = beamFirstNode({
      ax,
      ay,
      bx,
      by,
      // Near side only, like bullets (see nearSideNodes in weakPointSweep.js).
      nodes: nearSideNodes(boss.weakPoints, boss.x, boss.y, ax, ay, bx, by),
      radius: CFG.boss.weakPoint.hitRadius,
    });
    if (node) return { x: node.x, y: node.y, weak: true };
    const radius = CFG.boss.hitRadius; // world units (body.radius is unscaled art units)
    const t = segmentCircleT(ax, ay, bx, by, boss.x, boss.y, radius);
    if (t !== null) return { x: ax + (bx - ax) * t, y: ay + (by - ay) * t, weak: false };
    // The laser's reach is wider than the body: draw the spark on the body edge,
    // on the side the beam passes.
    const near = nearestOnSegment(boss.x, boss.y, ax, ay, bx, by);
    const d = Math.hypot(near.x - boss.x, near.y - boss.y) || 1;
    const k = Math.min(1, radius / d);
    return { x: boss.x + (near.x - boss.x) * k, y: boss.y + (near.y - boss.y) * k, weak: false };
  }

  // A bullet that overlapped the boss this step: the first weak-point node on its
  // path from the previous to the current body centre, carried CFG sweepAheadPx
  // further (the body overlap fires before a node is within hitRadius of the
  // bullet). Null when no node is on the path. Call before the bullet is destroyed.
  bulletNodeHit(bullet, boss) {
    const body = bullet.body;
    if (!body || !boss.weakPoints.length) return null;
    const half = body.halfWidth;
    return sweptNodeHit({
      px: body.prev.x + half,
      py: body.prev.y + half,
      x: body.position.x + half,
      y: body.position.y + half,
      nodes: boss.weakPoints,
      radius: CFG.boss.weakPoint.hitRadius,
      ahead: CFG.boss.weakPoint.sweepAheadPx,
    });
  }

  pointToSegmentDistance(px, py, ax, ay, bx, by) {
    const abx = bx - ax;
    const aby = by - ay;
    const apx = px - ax;
    const apy = py - ay;
    const lenSq = abx * abx + aby * aby || 1;
    const t = Phaser.Math.Clamp((apx * abx + apy * aby) / lenSq, 0, 1);
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    return Math.hypot(px - cx, py - cy);
  }

  fireWeaponShot(time) {
    for (const offsetDeg of this.weaponDef.fire.angles) {
      this.fireBullet(time, offsetDeg);
    }
    this.spawnMuzzleFlash();
    this.ejectShell();
    this.playWeaponSfx(time);
  }

  switchWeapon(time) {
    if (!this.weapons[1]) return;
    this.activeWeaponIndex = this.activeWeaponIndex === 0 ? 1 : 0;
    this.weaponDef = this.weapons[this.activeWeaponIndex];
    this.updateLoadoutIconHighlight();
    this.setBarrelTexture(this.weaponDef);
    this.burstShotsRemaining = 0;
    this.player.nextFireAt = time + CFG.player.weaponSwapDelayMs;
    this.showFloatingText(
      this.player.sprite.x,
      this.player.sprite.y - 30,
      this.weaponDef.name,
      '#4fc3f7',
    );
    this.updateHUD(time);
  }

  playWeaponSfx(time) {
    if (!['beam', 'plasma'].includes(this.weaponDef.id)) return;
    if (time - this.lastLaserSfxAt < 120) return;
    this.lastLaserSfxAt = time;
    playSfx(this, 'laser', this.weaponDef.id === 'beam' ? 0.45 : 0.8);
  }

  fireBullet(time, offsetDeg = 0) {
    if (!this.demo) this.runStats.shotsFired += 1;
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    const angle = this.aimAngle + (offsetDeg * Math.PI) / 180;
    const mods = this.weaponDef.fire.bulletMods || {};
    const sizeMult = mods.sizeMult || 1;
    const radius = CFG.bullet.radius * sizeMult;
    const speedMult = mods.speedMult || 1;
    const speed = this.runtime.bulletSpeed * speedMult;
    const lifetime = mods.lifetimeMsOverride
      ? mods.lifetimeMsOverride
      : this.runtime.bulletLifetimeMs;
    // Over the dark hell arena on boss waves, the standard dark bullet would
    // nearly disappear — switch to the light boss color (read per shot from the
    // same flag that drives the background swap).
    const baseColor = this.bossBackgroundActive ? CFG.bullet.bossColor : CFG.bullet.color;
    const color = mods.aoeRadius ? 0xff7043 : baseColor;

    this.player.shootUntil = time + 90;
    const spawnX = px + Math.cos(angle) * PLAYER_BULLET_OFFSET;
    const spawnY = py + Math.sin(angle) * PLAYER_BULLET_OFFSET;

    const bullet = this.add.circle(spawnX, spawnY, radius, color);
    // Dark-gray standard bullets need a thin light outline to stay readable over
    // darker arena backgrounds. AoE/boomerang bullets carry their own distinct look.
    if (!mods.aoeRadius && !mods.boomerang) {
      bullet.setStrokeStyle(1, 0xe0e0e0, 0.85);
    }
    this.physics.add.existing(bullet);
    this.bullets.add(bullet);
    bullet.body.setCircle(radius);
    bullet.body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
    bullet.expiresAt = time + lifetime;
    bullet.bulletMods = mods;
    bullet.bulletSpeed = speed;
    bullet.bulletAngle = angle;
    bullet.bulletBornAt = time;
    bullet.bulletReturned = false;
    bullet.isHomingSecond = !!mods.homingSecondShot && offsetDeg > 0;
    bullet.isBoomerang = !!mods.boomerang;
    bullet.recalled = false;
    if (this.bossHitStats) bullet.aimedWeak = !!this.testInput?.aimWeak;

    if (bullet.isBoomerang) {
      bullet.setVisible(false);
      const visual = this.add.image(spawnX, spawnY, 'boomerang-bullet').setDepth(4.7);
      visual.setScale((radius / 8) * 0.9);
      bullet.visual = visual;
      bullet.once('destroy', () => {
        if (bullet.visual) bullet.visual.destroy();
      });
    }
  }

  despawnExpiredBullets(time) {
    this.bullets.getChildren().forEach((bullet) => {
      // Boomerangs must be allowed to travel past the screen edge and fly back,
      // so they only despawn on lifetime expiry, never on leaving the bounds.
      // A returning boomerang outlives the ordinary lifetime so its return pass
      // is not lost; BOOMERANG_MAX_LIFETIME_MS is the hard cap if never caught.
      if (bullet.isBoomerang) {
        const hardCap = time >= bullet.bulletBornAt + BOOMERANG_MAX_LIFETIME_MS;
        if (hardCap || (time >= bullet.expiresAt && !bullet.bulletReturned)) {
          bullet.destroy();
        }
        return;
      }
      if (
        time >= bullet.expiresAt ||
        bullet.x < -20 ||
        bullet.x > this.arenaW + 20 ||
        bullet.y < -20 ||
        bullet.y > this.arenaH + 20
      ) {
        bullet.destroy();
      }
    });
  }

  updateEnemyProjectiles(time) {
    this.enemyProjectiles.getChildren().forEach((projectile) => {
      if (
        time >= projectile.expiresAt ||
        projectile.x < -30 ||
        projectile.x > this.arenaW + 30 ||
        projectile.y < -30 ||
        projectile.y > this.arenaH + 30
      ) {
        projectile.destroy();
      }
    });
  }

  updateHazards(time) {
    this.hazards.getChildren().forEach((hazard) => {
      if (time >= hazard.expiresAt) {
        hazard.destroy();
      }
    });
  }

  pickSpawnEdge() {
    const side = Phaser.Math.Between(0, 3);
    const margin = 24;
    if (side === 0) return { x: Phaser.Math.Between(0, this.arenaW), y: -margin };
    if (side === 1) return { x: this.arenaW + margin, y: Phaser.Math.Between(0, this.arenaH) };
    if (side === 2) return { x: Phaser.Math.Between(0, this.arenaW), y: this.arenaH + margin };
    return { x: -margin, y: Phaser.Math.Between(0, this.arenaH) };
  }

  spawnEnemy() {
    const { x, y } = this.pickSpawnEdge();
    const type = this.pickEnemyType();
    this.createEnemyByType(type, x, y);
    this.pendingSpawns -= 1;
    if (this.pendingSpawns <= 0) {
      this.pendingSpawns = 0;
      this.activeSpawnEvent = null;
    }
  }

  pickEnemyType() {
    for (const type of ENEMY_TYPE_ORDER) {
      const cfg = CFG[type];
      if (!cfg) continue;
      if (this.wave < cfg.appearFromWave) continue;
      if (cfg.maxAlive && this.countEnemiesByType(type) >= cfg.maxAlive) continue;
      if (Math.random() < cfg.spawnRatio) return type;
    }
    return 'swarmer';
  }

  createEnemyByType(type, x, y) {
    if (type === 'dasher') this.createDasher(x, y);
    else if (type === 'firecaster') this.createFirecaster(x, y);
    else if (type === 'tank') this.createTank(x, y);
    else if (type === 'splitter') this.createSplitter(x, y);
    else if (type === 'splitter-child') this.createSplitterChild(x, y);
    else if (type === 'bomber') this.createBomber(x, y);
    else if (type === 'healer') this.createHealer(x, y);
    else if (type === 'summoner') this.createSummoner(x, y);
    else if (type === 'shielded') this.createShielded(x, y);
    else if (type === 'teleporter') this.createTeleporter(x, y);
    else if (type === 'sniper') this.createSniper(x, y);
    else if (type === 'egg') this.createEgg(x, y);
    else if (type === 'slime') this.createSlime(x, y);
    else this.createSwarmer(x, y);
  }

  countEnemiesByType(type) {
    return this.enemies.getChildren().filter((enemy) => enemy.type === type).length;
  }

  createSwarmer(x, y) {
    const enemy = this.createEnemySprite(x, y, 'monster', CFG.enemy, ENEMY_MONSTER_SCALE);
    enemy.speed = this.enemySpeedThisWave;
    enemy.hp = CFG.enemy.hp;
    enemy.maxHp = CFG.enemy.hp;
    enemy.type = 'swarmer';
  }

  createEnemySprite(x, y, spriteId, cfg, scale = DEFAULT_ENEMY_SCALE, tint = null) {
    const spriteDef = ENEMY_SPRITES[spriteId];
    const enemy = this.add.sprite(x, y, spriteDef.key, 0);
    this.physics.add.existing(enemy);
    this.enemies.add(enemy);
    const bodyRadius = cfg.radius * ENEMY_HITBOX_MULT;
    enemy.body.setCircle(bodyRadius);
    // Art centroid per sprite; fall back to the old frame point for unknown art.
    const bodyCenter = ENEMY_BODY_CENTER[spriteId] ?? { x: 32, y: 38 };
    enemy.body.setOffset(
      enemyBodyOffsetX(bodyCenter.x, bodyRadius, false),
      bodyCenter.y - bodyRadius,
    );
    enemy.bodyCenterX = bodyCenter.x;
    enemy.bodyRadius = bodyRadius;
    enemy.setScale(scale);
    enemy.setDepth(4);
    if (tint) enemy.setTint(tint);
    // AF-0321: with a missing sheet the sprite keeps Phaser's placeholder texture.
    if (this.anims.get(spriteDef.key)?.frames.length > 0) enemy.play(spriteDef.key);
    return enemy;
  }

  // Faces an enemy and keeps its circle body on the (mirrored) art centroid.
  // The body is only touched when the facing actually changes.
  faceEnemy(enemy, flipped) {
    if (enemy.flipX === flipped) return;
    enemy.setFlipX(flipped);
    if (enemy.bodyCenterX === undefined) return;
    enemy.body.offset.x = enemyBodyOffsetX(enemy.bodyCenterX, enemy.bodyRadius, flipped);
  }

  createDasher(x, y) {
    const enemy = this.createEnemySprite(
      x,
      y,
      'monster',
      CFG.dasher,
      DASHER_MONSTER_SCALE,
      CFG.dasher.color,
    );
    enemy.speed = this.enemySpeedThisWave * CFG.dasher.walkSpeedFactor;
    enemy.hp = CFG.dasher.hp;
    enemy.maxHp = CFG.dasher.hp;
    enemy.type = 'dasher';
    enemy.baseTint = CFG.dasher.color;
    enemy.windupEndsAt = 0;
    enemy.dashEndsAt = 0;
    enemy.nextDashAt =
      this.time.now +
      Phaser.Math.Between(CFG.dasher.dashCooldownMinMs, CFG.dasher.dashCooldownMaxMs);
  }

  createFirecaster(x, y) {
    const enemy = this.createEnemySprite(x, y, 'firecaster', CFG.firecaster, FIRECASTER_SCALE);
    const speedWave = Math.min(this.wave, CFG.waves.speedCapWave);
    enemy.speed =
      CFG.firecaster.speed + CFG.waves.enemySpeedGrowth * Math.max(0, speedWave - 1) * 0.45;
    enemy.hp = CFG.firecaster.hp;
    enemy.maxHp = CFG.firecaster.hp;
    enemy.type = 'firecaster';
    enemy.baseTint = 0xffffff;
    enemy.windupEndsAt = 0;
    enemy.nextFireAt =
      this.time.now +
      Phaser.Math.Between(CFG.firecaster.fireCooldownMinMs, CFG.firecaster.fireCooldownMaxMs);
    enemy.strafeDir = Math.random() < 0.5 ? -1 : 1;
  }

  createTank(x, y) {
    const enemy = this.createEnemySprite(x, y, 'tank', CFG.tank, 0.82);
    enemy.speed = CFG.tank.speed;
    enemy.hp = CFG.tank.hp;
    enemy.maxHp = CFG.tank.hp;
    enemy.type = 'tank';
  }

  createSplitter(x, y) {
    const enemy = this.createEnemySprite(x, y, 'splitter', CFG.splitter, 0.62);
    enemy.speed = CFG.splitter.speed;
    enemy.hp = CFG.splitter.hp;
    enemy.maxHp = CFG.splitter.hp;
    enemy.type = 'splitter';
  }

  createSplitterChild(x, y) {
    const enemy = this.createEnemySprite(
      x,
      y,
      'splitter',
      {
        radius: CFG.splitter.childRadius,
      },
      0.38,
    );
    enemy.speed = CFG.splitter.childSpeed;
    enemy.hp = CFG.splitter.childHp;
    enemy.maxHp = CFG.splitter.childHp;
    enemy.type = 'splitter-child';
  }

  createBomber(x, y) {
    const enemy = this.createEnemySprite(x, y, 'bomber', CFG.bomber, 0.62);
    enemy.speed = CFG.bomber.speed;
    enemy.hp = CFG.bomber.hp;
    enemy.maxHp = CFG.bomber.hp;
    enemy.type = 'bomber';
    enemy.explodingAt = 0;
  }

  createHealer(x, y) {
    const enemy = this.createEnemySprite(x, y, 'healer', CFG.healer, 0.58);
    enemy.speed = CFG.healer.speed;
    enemy.hp = CFG.healer.hp;
    enemy.maxHp = CFG.healer.hp;
    enemy.type = 'healer';
    enemy.nextHealAt = this.time.now + CFG.healer.healCooldownMs;
  }

  createSummoner(x, y) {
    const enemy = this.createEnemySprite(x, y, 'summoner', CFG.summoner, 0.6);
    enemy.speed = CFG.summoner.speed;
    enemy.hp = CFG.summoner.hp;
    enemy.maxHp = CFG.summoner.hp;
    enemy.type = 'summoner';
    enemy.nextSummonAt = this.time.now + CFG.summoner.summonCooldownMs;
  }

  createShielded(x, y) {
    const enemy = this.createEnemySprite(x, y, 'shielded', CFG.shielded, 0.68);
    enemy.speed = CFG.shielded.speed;
    enemy.hp = CFG.shielded.hp;
    enemy.maxHp = CFG.shielded.hp;
    enemy.type = 'shielded';
    enemy.facingAngle = 0;
  }

  createTeleporter(x, y) {
    const enemy = this.createEnemySprite(x, y, 'teleporter', CFG.teleporter, 0.58);
    enemy.speed = CFG.teleporter.speed;
    enemy.hp = CFG.teleporter.hp;
    enemy.maxHp = CFG.teleporter.hp;
    enemy.type = 'teleporter';
    enemy.blinkAt = this.time.now + CFG.teleporter.blinkCooldownMs;
    enemy.windupEndsAt = 0;
  }

  createSniper(x, y) {
    const enemy = this.createEnemySprite(x, y, 'sniper', CFG.sniper, 0.6);
    enemy.speed = CFG.sniper.speed;
    enemy.hp = CFG.sniper.hp;
    enemy.maxHp = CFG.sniper.hp;
    enemy.type = 'sniper';
    enemy.nextShotAt = this.time.now + CFG.sniper.cooldownMs;
    enemy.aimEndsAt = 0;
    enemy.aimLine = null;
    enemy.aimDir = { x: 1, y: 0 };
  }

  createEgg(x, y) {
    const pad = 70;
    const sx = Phaser.Math.Clamp(x, pad, this.arenaW - pad);
    const sy = Phaser.Math.Clamp(y, pad, this.arenaH - pad);
    const enemy = this.createEnemySprite(sx, sy, 'egg', CFG.egg, 0.7);
    enemy.speed = 0;
    enemy.hp = CFG.egg.hp;
    enemy.maxHp = CFG.egg.hp;
    enemy.type = 'egg';
    enemy.nextHatchAt = this.time.now + CFG.egg.hatchCooldownMs;
    enemy.body.setVelocity(0, 0);
  }

  createSlime(x, y) {
    const enemy = this.createEnemySprite(x, y, 'slime', CFG.slime, 0.62);
    enemy.speed = CFG.slime.speed;
    enemy.hp = CFG.slime.hp;
    enemy.maxHp = CFG.slime.hp;
    enemy.type = 'slime';
    enemy.nextPuddleAt = this.time.now + CFG.slime.puddleCooldownMs;
  }

  // --- Boss: The Warden ------------------------------------------------------

  startBossWave(n) {
    this.bossActive = true;
    // Reset the no-hit tracker so a clean boss kill unlocks "Untouchable".
    this.bossHitTaken = false;
    this.pendingSpawns = 0;
    this.activeSpawnEvent = null;
    const tier = Math.floor(n / CFG.boss.everyNWaves);
    const variant = this.bossVariant(tier);
    const finalBoss = n >= CFG.boss.finalWave;
    this.showWaveBanner(
      `${finalBoss ? '☠ FINAL BOSS' : '⚠ BOSS'} — ${variant.name.toUpperCase()}`,
      '#ff5252',
      '30px',
      variant.id,
    );
    shakeCamera(this, 250, 0.006);
    playSfx(this, 'bossSpawn');
    // Swap to the intense boss soundtrack as the telegraph begins, so the music
    // ramps with the warning rather than after the boss materializes.
    enterBossMusic(this);
    // Swap the field to the hostile hell arena in lockstep with the boss music.
    this.enterBossBackground();
    this.showBossShadow(tier);
  }

  // Cross-fades the dark "hell arena" overlay in over the player's selected
  // background when a boss wave begins. The base background (this.bgImage) stays
  // underneath (hidden once the overlay is opaque, AF-0291), so reverting is just fading this overlay back out. Idempotent and
  // re-entrant: entering while already active simply keeps the overlay shown.
  enterBossBackground() {
    this.bossBackgroundActive = true;
    this.showPlayerRim();
    const key = backgroundKey(BOSS_BACKGROUND.id);
    if (!this.bossBgImage) {
      this.bossBgImage = coverBackground(this, key).setDepth(-19).setAlpha(0);
    } else {
      coverBackground(this, key, this.bossBgImage).setVisible(true);
    }
    this.tweens.killTweensOf(this.bossBgImage);
    if (isLowQuality()) {
      this.bossBgImage.setAlpha(1); // no full-screen cross-fade
      this.bgImage?.setVisible(false); // fully covered: skip the wasted draw (AF-0291)
      return;
    }
    if (this.bossBgImage.alpha >= 1) {
      this.bgImage?.setVisible(false);
      return;
    }
    // The base stays drawn until the overlay is opaque, never before.
    this.bgImage?.setVisible(true);
    const overlay = this.bossBgImage;
    this.tweens.add({
      targets: overlay,
      alpha: 1,
      duration: CFG.boss.transitionMs,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        if (this.bossBgImage === overlay && this.bossBackgroundActive) {
          this.bgImage?.setVisible(false);
        }
      },
    });
  }

  // Hard-pixel outline that keeps the dark player body findable on the dark hell
  // floor (AF-0052). Tied to bossBackgroundActive; config-driven via CFG.boss.playerRim.
  showPlayerRim() {
    if (this.playerRim || !this.player?.sprite) return;
    this.playerRim = createPlayerRim(this, this.player.sprite, CFG.boss.playerRim);
  }

  hidePlayerRim() {
    this.playerRim?.destroy();
    this.playerRim = null;
  }

  // Reverts to the player's selected background when the boss ends (death,
  // jumpToWave, player death mid-boss, or scene shutdown). Idempotent: safe to
  // call when no boss background is active. `immediate` skips the fade for
  // teardown paths where the scene is going away.
  exitBossBackground(immediate = false) {
    this.bossBackgroundActive = false;
    this.hidePlayerRim();
    // Show the base before the overlay fades or goes, so no frame shows neither.
    this.bgImage?.setVisible(true);
    if (!this.bossBgImage) return;
    this.tweens.killTweensOf(this.bossBgImage);
    if (immediate || isLowQuality()) {
      this.bossBgImage.destroy();
      this.bossBgImage = null;
      return;
    }
    this.tweens.add({
      targets: this.bossBgImage,
      alpha: 0,
      duration: CFG.boss.transitionMs,
      ease: 'Sine.easeInOut',
      onComplete: () => {
        this.bossBgImage?.destroy();
        this.bossBgImage = null;
      },
    });
  }

  // Telegraph the boss with a harmless shadow at its spawn spot, giving the
  // player time to move away before the boss materializes there.
  showBossShadow(tier) {
    this.bossSpawning = true;
    const x = this.arenaW / 2;
    const y = CFG.boss.anchorY;
    const shadow = this.add.circle(x, y, CFG.boss.radius, 0x000000, 0.45).setDepth(3.6);
    shadow.setStrokeStyle(3, 0x000000, 0.7);
    this.tweens.add({
      targets: shadow,
      alpha: { from: 0.15, to: 0.5 },
      scale: { from: 0.7, to: 1.05 },
      duration: 360,
      yoyo: true,
      repeat: -1,
    });
    this.bossShadow = shadow;
    this.bossShadowEvent = this.time.delayedCall(CFG.boss.shadowMs, () => {
      this.bossShadowEvent = null;
      this.clearBossShadow();
      if (this.gameOver) return;
      this.createBoss(tier);
    });
  }

  clearBossShadow() {
    this.bossSpawning = false;
    if (this.bossShadowEvent) {
      this.bossShadowEvent.remove(false);
      this.bossShadowEvent = null;
    }
    if (this.bossShadow) {
      this.bossShadow.destroy();
      this.bossShadow = null;
    }
  }

  // Variant archetype for a boss tier (clamped; tiers past the last repeat the
  // final boss, which keeps scaling up via the difficulty knobs).
  bossVariant(tier) {
    const v = CFG.boss.variants;
    return v[Phaser.Math.Clamp(tier - 1, 0, v.length - 1)];
  }

  // Attack cooldowns shrink as the boss tier rises (floored).
  bossCadence(tier) {
    return Math.max(CFG.boss.cadenceScaleMin, 1 - CFG.boss.cadenceScalePerTier * (tier - 1));
  }

  bossProjSpeed(base, tier) {
    return base + CFG.boss.projSpeedPerTier * (tier - 1);
  }

  bossPowerCooldown(boss, name) {
    return (
      CFG.boss.powers[name].cooldownMs *
      this.bossCadence(boss.tier) *
      CFG.boss.phaseCadenceScale[boss.phaseIndex]
    );
  }

  createBoss(tier) {
    const cfg = CFG.boss;
    const variant = this.bossVariant(tier);
    const x = this.arenaW / 2;
    const y = cfg.anchorY;
    const now = this.time.now;

    // Art only once its idle_s texture is loaded; otherwise the drawn fallback.
    const hasSpriteArt = Boolean(
      variant.id && BOSS_SPRITES[variant.id] && bossFrameReady(this.textures, variant.id, 'idle_s'),
    );
    const boss = hasSpriteArt
      ? this.add.sprite(x, y, BOSS_SPRITES[variant.id].idle_s.key)
      : this.add.circle(x, y, cfg.radius, variant.body);
    if (!hasSpriteArt) boss.setStrokeStyle(5, variant.accent, 0.95);
    boss.setDepth(4);
    this.physics.add.existing(boss);
    this.enemies.add(boss);
    const geom = bossBodyGeometry(cfg, hasSpriteArt);
    boss.baseScale = geom.baseScale;
    boss.body.setCircle(geom.radius);
    boss.body.setOffset(geom.offset, geom.offset);

    boss.type = 'boss';
    boss.tier = tier;
    boss.bossTier = tier; // kept for reward/back-compat
    boss.variant = variant;
    boss.wave = this.wave;
    boss.maxHp = bossMaxHp(tier);
    boss.hp = boss.maxHp;
    boss.maxShield = cfg.baseShield + cfg.shieldPerTier * (tier - 1);
    boss.shield = boss.maxShield;
    boss.shieldUp = true;
    boss.phaseIndex = 0;
    boss.phaseChangingUntil = now + cfg.introMs;
    boss.inIntro = true; // labels the entrance window in damageContext (AF-0294)
    boss.speed = 0;
    boss.spiralPhase = 0;
    boss.hasSpriteArt = Boolean(hasSpriteArt);
    boss.visualUntil = 0;
    boss.actionEvent = null;

    boss.core = this.add.circle(x, y, 18, variant.core, 0.95).setDepth(4.3);
    boss.core.setVisible(!hasSpriteArt);
    boss.shieldRingGfx = this.add.circle(x, y, cfg.hitRadius - 2).setDepth(4.1);
    boss.shieldRingGfx.setStrokeStyle(3, cfg.shieldColor, 0.85);
    boss.shieldRingGfx.setFillStyle(cfg.shieldColor, 0.08);
    boss.weakPoints = [];
    boss.telegraph = null;

    boss.powerNextAt = {};
    this.resetBossPowerTimers(boss, now + cfg.introMs);
    boss.chargeWindupUntil = 0;
    boss.chargeEndsAt = 0;
    boss.chargeDir = { x: 0, y: 0 };

    this.configureBossPhase(boss);
    this.boss = boss;
    this.showBossBar(boss);

    // Entrance: scale + alpha in (position stays put). The scale is visual only:
    // Arcade multiplies a body by its game object's scale, so the body circle is
    // re-sized each tween update to stay at the rest radius, centred on the boss.
    boss.setScale(boss.baseScale * 1.5);
    this.holdBossBodyAtRest(boss);
    boss.setAlpha(0.2);
    boss.core.setAlpha(0.2);
    this.tweens.add({
      targets: [boss, boss.core],
      alpha: 1,
      duration: cfg.introMs,
      ease: 'Quad.out',
    });
    this.tweens.add({
      targets: boss,
      scale: boss.baseScale,
      duration: cfg.introMs,
      ease: 'Back.out',
      onUpdate: () => this.holdBossBodyAtRest(boss),
      onComplete: () => this.holdBossBodyAtRest(boss),
    });

    return boss;
  }

  // AF-0267: keeps the boss contact circle at the rest radius and centred on the
  // boss while its scale differs from `baseScale` (the entrance tween). The body
  // size is radius * scale, so the local radius shrinks by baseScale / scale; the
  // circle centre (geom.offset + geom.radius) never moves, so it stays on x, y.
  holdBossBodyAtRest(boss) {
    if (!boss.body) return;
    const geom = bossBodyGeometry(CFG.boss, boss.hasSpriteArt);
    const k = boss.scaleX > 0 ? boss.baseScale / boss.scaleX : 1;
    // The tiny bias keeps float error from dropping Arcade's floor(width / 2) a
    // whole pixel below the rest radius (and the centre a pixel off); at rest k
    // is 1 and the body is exactly bossBodyGeometry.
    const radius = k === 1 ? geom.radius : geom.radius * k * (1 + 1e-6);
    const offset = geom.offset + geom.radius - radius;
    boss.body.setCircle(radius, offset, offset);
  }

  // Stagger each power's first/next cast so the boss doesn't unload everything
  // on the same frame. Only powers the variant uses ever fire (gated per phase).
  resetBossPowerTimers(boss, from) {
    const offsets = {
      summon: 800,
      barrage: 1500,
      spiral: 1200,
      aimedVolley: 1800,
      charge: 3000,
      nova: 2400,
      shieldSlam: 5000,
    };
    for (const name of Object.keys(CFG.boss.powers)) {
      boss.powerNextAt[name] = from + (offsets[name] || 1000);
    }
  }

  configureBossPhase(boss) {
    const want = boss.variant.weakPointsByPhase[boss.phaseIndex];
    while (boss.weakPoints.length < want) {
      const node = this.add
        .circle(boss.x, boss.y, CFG.boss.weakPoint.nodeRadius, CFG.boss.weakPoint.color)
        .setDepth(4.4);
      node.setStrokeStyle(2, 0xffffff, 0.9);
      boss.weakPoints.push(node);
    }
    while (boss.weakPoints.length > want) {
      boss.weakPoints.pop().destroy();
    }
  }

  updateBoss(boss, px, py, now) {
    this.positionBossParts(boss, now);
    this.keepEnemiesOutsideBoss(boss);
    this.updateBossBar(boss);
    this.updateBossSprite(boss, px, py, now);

    if (now < boss.phaseChangingUntil) {
      boss.body.setVelocity(0, 0);
      return;
    }
    boss.inIntro = false;

    const charge = CFG.boss.powers.charge;

    // Mid-charge: keep the launched velocity, do nothing else, unless this
    // frame's step would carry the boss centre past the arena edge: stop at the
    // edge so the slam below lands in view (never a frame outside the bounds).
    if (now < boss.chargeEndsAt) {
      const dt = this.game.loop.delta / 1000;
      const stop = chargeStop({
        x: boss.x + boss.body.velocity.x * dt,
        y: boss.y + boss.body.velocity.y * dt,
        arenaW: this.arenaW,
        arenaH: this.arenaH,
        pad: charge.edgePad,
      });
      if (!stop) return;
      boss.body.reset(stop.x, stop.y);
      boss.chargeEndsAt = now;
    }
    if (boss.chargeEndsAt !== 0) {
      boss.chargeEndsAt = 0;
      this.bossSlam(boss);
      boss.powerNextAt.charge = now + this.bossPowerCooldown(boss, 'charge');
    }

    // Charge windup: stand still and telegraph, then launch.
    if (boss.chargeWindupUntil > 0) {
      boss.body.setVelocity(0, 0);
      this.drawBossTelegraph(boss, px, py);
      if (now >= boss.chargeWindupUntil) {
        boss.chargeWindupUntil = 0;
        if (boss.telegraph) {
          boss.telegraph.destroy();
          boss.telegraph = null;
        }
        const dx = px - boss.x;
        const dy = py - boss.y;
        const len = Math.hypot(dx, dy) || 1;
        const speed = this.bossProjSpeed(charge.speed, boss.tier);
        boss.chargeDir = { x: dx / len, y: dy / len };
        boss.body.setVelocity(boss.chargeDir.x * speed, boss.chargeDir.y * speed);
        boss.chargeEndsAt = now + charge.durationMs;
        if (boss.hasSpriteArt && bossFrameReady(this.textures, boss.variant.id, 'charge_release')) {
          boss.visualUntil = boss.chargeEndsAt;
          this.setBossSpriteFrame(boss, 'charge_release');
        }
      }
      return;
    }

    // Drift toward the top, tracking the player horizontally.
    const moveSpeed =
      CFG.boss.phaseMoveSpeed[boss.phaseIndex] + CFG.boss.moveSpeedPerTier * (boss.tier - 1);
    const tx = Phaser.Math.Clamp(px, CFG.boss.edgeMargin, this.arenaW - CFG.boss.edgeMargin);
    const ty = CFG.boss.anchorY;
    const dx = tx - boss.x;
    const dy = ty - boss.y;
    const len = Math.hypot(dx, dy) || 1;
    if (len > 6) boss.body.setVelocity((dx / len) * moveSpeed, (dy / len) * moveSpeed);
    else boss.body.setVelocity(0, 0);

    // Do not consume another power's cooldown while an art telegraph is waiting
    // to release. It will remain ready and cast on a later update.
    if (boss.actionEvent) return;

    // Cast whichever powers this variant uses in the current phase.
    for (const name of boss.variant.phasePowers[boss.phaseIndex]) {
      if (now < (boss.powerNextAt[name] ?? 0)) continue;
      if (name === 'charge') {
        boss.chargeWindupUntil = now + charge.windupMs;
        if (
          boss.hasSpriteArt &&
          bossFrameReady(this.textures, boss.variant.id, 'charge_telegraph')
        ) {
          boss.visualUntil = boss.chargeWindupUntil;
          this.setBossSpriteFrame(boss, 'charge_telegraph');
        }
        boss.powerNextAt.charge = now + this.bossPowerCooldown(boss, 'charge'); // reset on slam
        return;
      }
      if (name === 'shieldSlam') {
        if (boss.shieldUp) {
          boss.powerNextAt.shieldSlam = now + 1000; // retry soon once the shield is down
          continue;
        }
        this.castBossPower(boss, name, now);
      } else {
        this.castBossPower(boss, name, now);
      }
      boss.powerNextAt[name] = now + this.bossPowerCooldown(boss, name);
    }
  }

  // Summoned minions must never sit inside the large boss body, where the
  // player's shots would hit the boss first and leave them unreachable. Push
  // any overlapping enemy out to the boss's edge each frame.
  keepEnemiesOutsideBoss(boss) {
    const minDist = CFG.boss.hitRadius + 16;
    this.enemies.getChildren().forEach((e) => {
      if (e === boss) return;
      const dx = e.x - boss.x;
      const dy = e.y - boss.y;
      const d = Math.hypot(dx, dy);
      if (d < minDist) {
        const a = d < 1 ? Math.random() * Math.PI * 2 : Math.atan2(dy, dx);
        e.x = boss.x + Math.cos(a) * minDist;
        e.y = boss.y + Math.sin(a) * minDist;
      }
    });
  }

  castBossPower(boss, name, now) {
    const id = boss.variant.id;
    if (
      boss.hasSpriteArt &&
      bossFrameReady(this.textures, id, `${name}_telegraph`) &&
      bossFrameReady(this.textures, id, `${name}_release`)
    ) {
      return this.playBossPowerArt(boss, name, now);
    }
    return this.executeBossPower(boss, name, now);
  }

  executeBossPower(boss, name, now) {
    if (name === 'summon') return this.bossSummon(boss);
    if (name === 'barrage') return this.bossBarrage(boss, now);
    if (name === 'spiral') return this.bossSpiral(boss, now);
    if (name === 'aimedVolley') return this.bossAimedVolley(boss, now);
    if (name === 'nova') return this.bossNova(boss);
    if (name === 'beamSweep') return this.bossBeamSweep(boss, now);
    if (name === 'mirrorClones') return this.bossMirrorClones(boss, now);
    if (name === 'gravityWell') return this.bossGravityWell(boss);
    if (name === 'dotField') return this.bossDotField();
    if (name === 'missiles') return this.bossMissiles(boss, now);
    if (name === 'shieldSlam') return this.bossShieldSlam(boss);
  }

  positionBossParts(boss, now) {
    boss.core.setPosition(boss.x, boss.y);
    boss.shieldRingGfx.setPosition(boss.x, boss.y);
    boss.shieldRingGfx.setVisible(boss.shieldUp);
    const wp = CFG.boss.weakPoint;
    const orbitSpeed =
      CFG.boss.phaseOrbitSpeed[boss.phaseIndex] + CFG.boss.orbitSpeedPerTier * (boss.tier - 1);
    const baseAngle = (now / 1000) * orbitSpeed * (Math.PI / 180);
    const n = Math.max(1, boss.weakPoints.length);
    boss.weakPoints.forEach((node, i) => {
      const a = baseAngle + (i / n) * Math.PI * 2;
      node.setPosition(
        boss.x + Math.cos(a) * wp.orbitRadius,
        boss.y + Math.sin(a) * wp.orbitRadius,
      );
    });
  }

  setBossSpriteFrame(boss, frame) {
    const sprite = BOSS_SPRITES[boss.variant.id]?.[frame];
    if (!sprite || !this.textures.exists(sprite.key)) return;
    if (boss.active && boss.texture.key !== sprite.key) boss.setTexture(sprite.key);
  }

  bossFacing(dx, dy) {
    const horizontal = dx > 8 ? 'e' : dx < -8 ? 'w' : '';
    const vertical = dy > 8 ? 's' : dy < -8 ? 'n' : '';
    return `${vertical}${horizontal}` || 's';
  }

  updateBossSprite(boss, px, py, now) {
    if (!boss.hasSpriteArt || now < boss.visualUntil) return;
    if (boss.phaseIndex === 2) {
      this.setBossSpriteFrame(boss, 'enrage');
      return;
    }

    const moving = boss.body.speed > 4;
    const dx = moving ? boss.body.velocity.x : px - boss.x;
    const dy = moving ? boss.body.velocity.y : py - boss.y;
    const facing = this.bossFacing(dx, dy);
    if (moving && facing === 's') {
      this.setBossSpriteFrame(boss, `walk_s_${Math.floor(now / 180) % 4}`);
      return;
    }
    this.setBossSpriteFrame(boss, `idle_${facing}`);
  }

  playBossPowerArt(boss, name, now) {
    const telegraphMs = 260;
    const releaseMs = 220;
    boss.visualUntil = now + telegraphMs + releaseMs;
    this.setBossSpriteFrame(boss, `${name}_telegraph`);
    boss.actionEvent = this.time.delayedCall(telegraphMs, () => {
      boss.actionEvent = null;
      if (!boss.active || this.boss !== boss || !this.bossActive || this.gameOver) return;
      this.setBossSpriteFrame(boss, `${name}_release`);
      this.executeBossPower(boss, name, this.time.now);
    });
  }

  cancelBossAction(boss) {
    if (!boss?.actionEvent) return;
    boss.actionEvent.remove(false);
    boss.actionEvent = null;
  }

  // Harness only: counts hits on the shielded boss, split by whether the
  // bullet was fired while the bot targeted a weak point.
  recordBossHit(hitWeak) {
    if (!this.bossHitStats[this.wave]) {
      this.bossHitStats[this.wave] = { body: 0, weak: 0, aimedBody: 0, aimedWeak: 0 };
    }
    const c = this.bossHitStats[this.wave];
    c.body += 1;
    if (hitWeak) c.weak += 1;
    if (this.hitAimedWeak) {
      c.aimedBody += 1;
      if (hitWeak) c.aimedWeak += 1;
    }
  }

  // `weak` (AF-0016/0162) is the verdict of the caller's swept bullet or beam test;
  // left undefined (splash, test hook) the source point is tested against the nodes.
  // `mult` is the weak-point damage multiplier of the source (default
  // CFG.boss.weakPoint.damageMult; the Sniper laser passes laserDamageMult).
  damageBoss(boss, sourceX, sourceY, amount, weak, mult) {
    const wp = CFG.boss.weakPoint;
    const weakMult = mult ?? wp.damageMult;
    let hitWeak = weak === true;
    if (weak === undefined) {
      for (const node of boss.weakPoints) {
        if (Phaser.Math.Distance.Between(sourceX, sourceY, node.x, node.y) <= wp.hitRadius) {
          hitWeak = true;
          break;
        }
      }
    }
    if (this.bossHitStats && boss.shieldUp) this.recordBossHit(hitWeak);

    if (hitWeak) {
      boss.hp -= amount * weakMult;
      this.weakMarkerMult = weakMult; // read by the hit marker text
      this.bossHitFx(sourceX, sourceY, wp.color, 'weak');
      playSfx(this, 'bossHit');
    } else if (boss.shieldUp) {
      boss.shield -= amount;
      this.bossHitFx(sourceX, sourceY, CFG.boss.shieldColor, 'shield');
      if (boss.shield <= 0) {
        boss.shield = 0;
        boss.shieldUp = false;
        this.bossShieldShatter(boss);
      } else {
        playSfx(this, 'enemyHit');
      }
      this.updateBossBar(boss);
      return amount;
    } else {
      boss.hp -= amount;
      this.bossHitFx(sourceX, sourceY, boss.variant.core, 'body');
    }

    if (boss.hp <= 0) {
      boss.hp = 0;
      this.killBoss(boss);
      return amount;
    }
    if (!hitWeak) playSfx(this, 'enemyHit');
    this.bossTryPhaseChange(boss);
    this.updateBossBar(boss);
    return amount;
  }

  bossTryPhaseChange(boss) {
    const frac = boss.hp / boss.maxHp;
    const [t2, t3] = CFG.boss.phaseThresholds;
    let target = 0;
    if (frac <= t3) target = 2;
    else if (frac <= t2) target = 1;
    if (target <= boss.phaseIndex) return;

    boss.phaseIndex = target;
    this.recordTestEvent('bossPhase', { phase: target, variant: boss.variant?.name });
    playSfx(this, 'bossPhase');
    const now = this.time.now;
    boss.phaseChangingUntil = now + CFG.boss.transitionMs;
    boss.inIntro = false;
    boss.shield = boss.maxShield;
    boss.shieldUp = true;
    this.configureBossPhase(boss);
    boss.chargeWindupUntil = 0;
    boss.chargeEndsAt = 0;
    this.cancelBossAction(boss);
    if (boss.telegraph) {
      boss.telegraph.destroy();
      boss.telegraph = null;
    }
    this.resetBossPowerTimers(boss, now + CFG.boss.transitionMs);
    if (boss.hasSpriteArt && target === 2) {
      boss.visualUntil = now + CFG.boss.transitionMs;
      this.setBossSpriteFrame(boss, 'enrage');
    }
    flashCamera(this, 220, [120, 30, 160]);
    shakeCamera(this, 220, 0.006);
  }

  // Enemy types the boss may summon: only kinds that have already appeared in
  // earlier waves (appearFromWave strictly below the boss's own wave). So a
  // wave-20 boss can summon wave-1..19 enemies, but nothing from wave 20+.
  // The list below is fixed, not derived from appearFromWave: healer, summoner
  // and egg are omitted, and a new enemy type must be added here
  // to be summonable (see CODEBASE.md, Wave-gated summons).
  // The healer/summoner/egg exclusion is deliberate (owner decision 2026-12-25, AF-0124).
  bossSummonPool(wave) {
    const candidates = [
      'swarmer',
      'tank',
      'firecaster',
      'splitter',
      'bomber',
      'slime',
      'teleporter',
      'shielded',
      'sniper',
      'dasher',
    ];
    const pool = candidates.filter((t) => (CFG[t]?.appearFromWave ?? 1) < wave);
    return pool.length ? pool : ['swarmer'];
  }

  bossSummon(boss) {
    const p = CFG.boss.powers.summon;
    const pool = this.bossSummonPool(boss.wave);
    const adds = this.enemies.getChildren().filter((e) => e !== boss).length;
    const room = Math.max(0, p.maxAdds - adds);
    const want = p.count + Math.floor((boss.tier - 1) / 3); // a few more at higher tiers
    const toSpawn = Math.min(want, room);
    for (let i = 0; i < toSpawn; i++) {
      const type = pool[Math.floor(Math.random() * pool.length)];
      const a = Math.random() * Math.PI * 2;
      const dist = CFG.boss.hitRadius + 20 + Math.random() * 40; // spawn outside the boss body
      const x = Phaser.Math.Clamp(boss.x + Math.cos(a) * dist, 40, this.arenaW - 40);
      const y = Phaser.Math.Clamp(boss.y + Math.sin(a) * dist, 40, this.arenaH - 40);
      this.createEnemyByType(type, x, y);
    }
    const flash = this.add.circle(boss.x, boss.y, CFG.boss.radius + 20, p.glow, 0.18).setDepth(3.5);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 1.4,
      duration: 360,
      onComplete: () => flash.destroy(),
    });
  }

  // Full-circle radial spread. Bullet count and speed grow with tier.
  bossBarrage(boss, now) {
    const p = CFG.boss.powers.barrage;
    const count = p.count + (boss.tier - 1);
    const speed = this.bossProjSpeed(p.speed, boss.tier);
    const baseAngle = Math.random() * Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = baseAngle + (i / count) * Math.PI * 2;
      this.fireEnemyShot(
        boss,
        Math.cos(a),
        Math.sin(a),
        now,
        p.radius,
        boss.variant.proj,
        0xffffff,
        speed,
        p.lifetimeMs,
        p.damage,
      );
    }
    this.bossMuzzleFlash(boss, boss.variant.proj);
  }

  // Rotating arms: each cast steps the emission angle, so repeated casts trace a
  // spiral the player must weave through.
  bossSpiral(boss, now) {
    const p = CFG.boss.powers.spiral;
    boss.spiralPhase += p.stepDeg * (Math.PI / 180);
    const speed = this.bossProjSpeed(p.speed, boss.tier);
    for (let i = 0; i < p.count; i++) {
      const a = boss.spiralPhase + (i / p.count) * Math.PI * 2;
      this.fireEnemyShot(
        boss,
        Math.cos(a),
        Math.sin(a),
        now,
        p.radius,
        boss.variant.accent,
        boss.variant.proj,
        speed,
        p.lifetimeMs,
        p.damage,
      );
    }
    this.bossMuzzleFlash(boss, boss.variant.accent);
  }

  // Tight fan of fast shots aimed at the player's current position.
  bossAimedVolley(boss, now) {
    const p = CFG.boss.powers.aimedVolley;
    const aim = Math.atan2(this.player.sprite.y - boss.y, this.player.sprite.x - boss.x);
    const speed = this.bossProjSpeed(p.speed, boss.tier);
    const spread = p.spreadDeg * (Math.PI / 180);
    for (let i = 0; i < p.count; i++) {
      const t = p.count > 1 ? i / (p.count - 1) - 0.5 : 0;
      const a = aim + t * spread;
      this.fireEnemyShot(
        boss,
        Math.cos(a),
        Math.sin(a),
        now,
        p.radius,
        boss.variant.core,
        0xfff8e1,
        speed,
        p.lifetimeMs,
        p.damage,
      );
    }
    this.bossMuzzleFlash(boss, boss.variant.core);
  }

  // Telegraphed area-denial blast centred on the boss: an expanding outline,
  // then a damaging shockwave after a short windup.
  bossNova(boss) {
    const p = CFG.boss.powers.nova;
    const cx = boss.x;
    const cy = boss.y;
    // Static outline at the true damage radius from frame 0; only the inner
    // fill grows, so the danger edge is readable at the cast.
    const outline = this.add
      .circle(cx, cy, p.radius, 0xff5252, 0)
      .setStrokeStyle(2, 0xff5252, 0.6)
      .setDepth(4.15);
    const tele = this.add.circle(cx, cy, p.radius, 0xff5252, 0.06).setDepth(4.15);
    this.tweens.add({ targets: tele, scale: { from: 0.2, to: 1 }, duration: p.windupMs });
    this.time.delayedCall(p.windupMs, () => {
      outline.destroy();
      tele.destroy();
      if (!boss.active || this.boss !== boss || !this.bossActive || this.gameOver) return;
      const burst = this.add.circle(cx, cy, p.radius, 0xff5252, 0.22).setDepth(4.2);
      this.tweens.add({
        targets: burst,
        alpha: 0,
        scale: 1.15,
        duration: 260,
        onComplete: () => burst.destroy(),
      });
      const d = Phaser.Math.Distance.Between(cx, cy, this.player.sprite.x, this.player.sprite.y);
      if (d <= p.radius) this.damagePlayer(p.damage, 'boss:nova');
      shakeCamera(this, 120, 0.006);
    });
  }

  // Timed boss attacks register here and are ticked each frame until done.
  updateBossEffects(time) {
    if (!this.bossEffects.length) return;
    this.bossEffects = this.bossEffects.filter((eff) => {
      const done = eff.tick(time);
      if (done) eff.destroy?.();
      return !done;
    });
  }

  clearBossEffects() {
    for (const eff of this.bossEffects) eff.destroy?.();
    this.bossEffects = [];
  }

  // Hexweaver phase 1: long beams that rotate around the boss; standing in one hurts.
  bossBeamSweep(boss, now) {
    const p = CFG.boss.powers.beamSweep;
    const gfx = this.add.graphics().setDepth(3.9);
    const start = now;
    // Aim the gaps at the player, not a beam. The beams are evenly spaced by
    // `step`, so place the player's current direction exactly between two beams
    // at spawn. The sweep still rotates toward them, but never starts on top of
    // them — they get a fair chance to move out of the way.
    const step = (Math.PI * 2) / p.beams;
    const angToPlayer = Math.atan2(this.player.sprite.y - boss.y, this.player.sprite.x - boss.x);
    const startAngle = angToPlayer + step / 2;
    const sweepRad = p.sweepDegPerSec * (Math.PI / 180);
    const len = this.arenaW + this.arenaH;
    this.bossEffects.push({
      tick: (t) => {
        if (!boss.active || t - start >= p.durationMs) return true;
        const b = boss;
        const ang = startAngle + ((t - start) / 1000) * sweepRad;
        const px = this.player.sprite.x;
        const py = this.player.sprite.y;
        gfx.clear();
        for (let k = 0; k < p.beams; k++) {
          const a = ang + (k / p.beams) * Math.PI * 2;
          const ex = b.x + Math.cos(a) * len;
          const ey = b.y + Math.sin(a) * len;
          gfx.lineStyle(4, b.variant.accent, 0.85);
          gfx.lineBetween(b.x, b.y, ex, ey);
          if (this.pointToSegmentDistance(px, py, b.x, b.y, ex, ey) <= p.hitWidth) {
            this.damagePlayer(p.damage, 'boss:beamSweep');
          }
        }
        return false;
      },
      destroy: () => gfx.destroy(),
    });
  }

  // Hexweaver phase 3: a vortex that drags the player toward its damaging core
  // for a few seconds; the player can fight the pull. It spawns away from the
  // player (never on top of them) and shows a harmless gray warning for a second
  // before it turns active and starts pulling/damaging.
  bossGravityWell(boss) {
    const p = CFG.boss.powers.gravityWell;
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    const margin = p.radius * 0.5;
    const { x: cx, y: cy } = pickGravityWellCenter({
      px,
      py,
      arenaW: this.arenaW,
      arenaH: this.arenaH,
      spawnDist: p.spawnDist,
      margin,
    });
    // Telegraph: gray, harmless ring + core that cannot hit the player yet.
    const ring = this.add
      .circle(cx, cy, p.radius, 0x9e9e9e, 0.1)
      .setStrokeStyle(3, 0xcfcfcf, 0.7)
      .setDepth(3.7);
    const core = this.add.circle(cx, cy, 16, 0xbdbdbd, 0.5).setDepth(3.75);
    this.time.delayedCall(p.telegraphMs, () => {
      if (!this.bossActive) {
        ring.destroy();
        core.destroy();
        return;
      }
      // Switch to the live colours, then begin pulling and damaging.
      ring.setFillStyle(boss.variant.accent, 0.12);
      ring.setStrokeStyle(3, boss.variant.accent, 0.7);
      core.setFillStyle(boss.variant.core, 0.55);
      const start = this.time.now;
      this.bossEffects.push({
        tick: (t) => {
          if (!this.bossActive || t - start >= p.durationMs) return true;
          core.rotation += 0.2;
          const ppx = this.player.sprite.x;
          const ppy = this.player.sprite.y;
          const dx = cx - ppx;
          const dy = cy - ppy;
          const d = Math.hypot(dx, dy) || 1;
          this.player.sprite.body.velocity.x += (dx / d) * p.pullSpeed;
          this.player.sprite.body.velocity.y += (dy / d) * p.pullSpeed;
          if (d <= p.damageRadius) this.damagePlayer(p.damage, 'boss:gravityWell');
          return false;
        },
        destroy: () => {
          ring.destroy();
          core.destroy();
        },
      });
    });
  }

  // Phantom phase 3: 4 dots in a square around the player. They warn (transparent)
  // then flash red and damage for a short window.
  bossDotField() {
    const p = CFG.boss.powers.dotField;
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    const offsets = [
      [-1, -1],
      [1, -1],
      [-1, 1],
      [1, 1],
    ];
    for (const [ox, oy] of offsets) {
      const x = Phaser.Math.Clamp(px + ox * p.spread, 30, this.arenaW - 30);
      const y = Phaser.Math.Clamp(py + oy * p.spread, 30, this.arenaH - 30);
      this.spawnDot(x, y);
    }
  }

  spawnDot(x, y) {
    const p = CFG.boss.powers.dotField;
    const dot = this.add
      .circle(x, y, p.radius, 0xff1744, 0.12)
      .setStrokeStyle(2, 0xff1744, 0.45)
      .setDepth(3.7);
    this.time.delayedCall(p.telegraphMs, () => {
      if (!this.bossActive) {
        dot.destroy();
        return;
      }
      dot.setFillStyle(0xff1744, 0.6);
      dot.setStrokeStyle(2, 0xff5252, 0.95);
      const start = this.time.now;
      this.bossEffects.push({
        tick: (t) => {
          if (!this.bossActive || t - start >= p.activeMs) return true;
          const d = Phaser.Math.Distance.Between(x, y, this.player.sprite.x, this.player.sprite.y);
          if (d <= p.radius) this.damagePlayer(p.damage, 'boss:dotField');
          return false;
        },
        destroy: () => dot.destroy(),
      });
    });
  }

  // Hexweaver phase 2: illusory clones that fire and vanish when shot or after a
  // few seconds. Only the real boss takes HP damage.
  bossMirrorClones(boss, now) {
    const p = CFG.boss.powers.mirrorClones;
    for (let i = 0; i < p.count; i++) {
      const a = (i / p.count) * Math.PI * 2 + Math.random();
      const dist = CFG.boss.hitRadius + 40;
      const x = Phaser.Math.Clamp(boss.x + Math.cos(a) * dist, 60, this.arenaW - 60);
      const y = Phaser.Math.Clamp(boss.y + Math.sin(a) * dist, 60, this.arenaH - 60);
      this.createDecoy(x, y, boss, now);
    }
    this.bossMuzzleFlash(boss, boss.variant.accent);
  }

  createDecoy(x, y, boss, now) {
    const p = CFG.boss.powers.mirrorClones;
    const decoy = this.add
      .sprite(x, y, RUNE_PROWLER_SPRITES.s.key)
      .setScale(RUNE_PROWLER_SCALE)
      .setDepth(4);
    this.physics.add.existing(decoy);
    this.enemies.add(decoy);
    const sourceRadius = p.radius / RUNE_PROWLER_SCALE;
    decoy.body.setCircle(sourceRadius);
    decoy.body.setOffset(128 - sourceRadius, 128 - sourceRadius);
    decoy.type = DECOY_TYPE;
    decoy.hp = 1;
    decoy.maxHp = 1;
    decoy.speed = 70;
    decoy.proj = boss.variant.proj;
    decoy.expiresAt = now + p.lifetimeMs;
    decoy.nextFireAt = now + p.fireCooldownMs;
    decoy.pulseTween = this.tweens.add({
      targets: decoy,
      alpha: { from: 0.5, to: 0.95 },
      yoyo: true,
      repeat: -1,
      duration: 500,
    });
  }

  updateDecoy(decoy, px, py, now) {
    if (now >= decoy.expiresAt) {
      this.cleanupEnemyExtras(decoy);
      decoy.destroy();
      this.maybeStartNextWave();
      return;
    }
    this.keepRange(decoy, px, py, 150, 260, decoy.speed);
    const facing = this.bossFacing(px - decoy.x, py - decoy.y);
    const frame = RUNE_PROWLER_SPRITES[facing] ?? RUNE_PROWLER_SPRITES.s;
    if (decoy.texture.key !== frame.key) decoy.setTexture(frame.key);
    if (now >= decoy.nextFireAt) {
      decoy.nextFireAt = now + CFG.boss.powers.mirrorClones.fireCooldownMs;
      const aim = Math.atan2(py - decoy.y, px - decoy.x);
      this.fireEnemyShot(
        decoy,
        Math.cos(aim),
        Math.sin(aim),
        now,
        6,
        decoy.proj,
        0xffffff,
        230,
        2600,
        1,
      );
    }
  }

  // Overlord: homing missiles with a capped turn rate (out-maneuverable), each
  // destroyed by a single shot.
  bossMissiles(boss, now) {
    const p = CFG.boss.powers.missiles;
    const baseAngle = Math.atan2(this.player.sprite.y - boss.y, this.player.sprite.x - boss.x);
    for (let i = 0; i < p.count; i++) {
      const spread = ((i - (p.count - 1) / 2) * 40 * Math.PI) / 180;
      this.createMissile(boss, baseAngle + spread, now);
    }
    this.bossMuzzleFlash(boss, boss.variant.core);
  }

  createMissile(boss, angle, now) {
    const p = CFG.boss.powers.missiles;
    const x = boss.x + Math.cos(angle) * (CFG.boss.hitRadius + 8);
    const y = boss.y + Math.sin(angle) * (CFG.boss.hitRadius + 8);
    const missile = this.add.image(x, y, OVERLORD_MISSILE_KEY).setDepth(4);
    missile.rotation = angle;
    this.physics.add.existing(missile);
    this.enemies.add(missile);
    missile.body.setCircle(p.radius);
    missile.body.setOffset(missile.width / 2 - p.radius, missile.height / 2 - p.radius);
    missile.type = MISSILE_TYPE;
    missile.hp = 1;
    missile.maxHp = 1;
    missile.angle2 = angle;
    missile.expiresAt = now + p.lifetimeMs;
    missile.body.setVelocity(Math.cos(angle) * p.speed, Math.sin(angle) * p.speed);
  }

  updateMissile(missile, px, py, now) {
    if (now >= missile.expiresAt) {
      missile.destroy();
      this.maybeStartNextWave();
      return;
    }
    const p = CFG.boss.powers.missiles;
    const dt = this.game.loop.delta / 1000;
    const desired = Math.atan2(py - missile.y, px - missile.x);
    const maxStep = p.turnDegPerSec * (Math.PI / 180) * dt;
    const diff = Phaser.Math.Angle.Wrap(desired - missile.angle2);
    missile.angle2 += Phaser.Math.Clamp(diff, -maxStep, maxStep);
    missile.body.setVelocity(
      Math.cos(missile.angle2) * p.speed,
      Math.sin(missile.angle2) * p.speed,
    );
    missile.rotation = missile.angle2;
  }

  bossMuzzleFlash(boss, color) {
    if (isLowQuality()) return; // decoration: the shots themselves show the cast
    const flash = this.add.circle(boss.x, boss.y, CFG.boss.radius, color, 0.22).setDepth(4.2);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 1.3,
      duration: 240,
      onComplete: () => flash.destroy(),
    });
  }

  drawBossTelegraph(boss, px, py) {
    if (!boss.telegraph) boss.telegraph = this.add.graphics().setDepth(3.8);
    const dx = px - boss.x;
    const dy = py - boss.y;
    const len = Math.hypot(dx, dy) || 1;
    boss.telegraph.clear();
    boss.telegraph.lineStyle(3, 0xff1744, 0.6);
    boss.telegraph.lineBetween(
      boss.x,
      boss.y,
      boss.x + (dx / len) * 900,
      boss.y + (dy / len) * 900,
    );
  }

  bossSlam(boss) {
    const charge = CFG.boss.powers.charge;
    const r = charge.slamRadius;
    const ring = this.add.circle(boss.x, boss.y, r, CFG.boss.shieldColor, 0.22).setDepth(4.2);
    this.tweens.add({
      targets: ring,
      alpha: 0,
      scale: 1.3,
      duration: 300,
      onComplete: () => ring.destroy(),
    });
    const d = Phaser.Math.Distance.Between(
      boss.x,
      boss.y,
      this.player.sprite.x,
      this.player.sprite.y,
    );
    if (d <= r) this.damagePlayer(charge.slamDamage, 'boss:charge');
    shakeCamera(this, 150, 0.008);
  }

  bossShieldSlam(boss) {
    boss.shield = boss.maxShield;
    boss.shieldUp = true;
    const ring = this.add
      .circle(boss.x, boss.y, CFG.boss.hitRadius + 10)
      .setStrokeStyle(4, CFG.boss.shieldColor, 0.9)
      .setDepth(4.2);
    this.tweens.add({
      targets: ring,
      scale: { from: 1.4, to: 1 },
      alpha: { from: 1, to: 0 },
      duration: 300,
      onComplete: () => ring.destroy(),
    });
    this.updateBossBar(boss);
  }

  bossShieldShatter(boss) {
    const ring = this.add
      .circle(boss.x, boss.y, CFG.boss.hitRadius)
      .setStrokeStyle(4, CFG.boss.shieldColor, 0.9)
      .setDepth(4.2);
    this.tweens.add({
      targets: ring,
      scale: { from: 1, to: 1.5 },
      alpha: { from: 1, to: 0 },
      duration: 300,
      onComplete: () => ring.destroy(),
    });
    shakeCamera(this, 120, 0.004);
    requestHitStop(this, 'bossShield');
    playSfx(this, 'enemyDeath');
    this.updateBossBar(boss);
  }

  // `kind` is 'weak' | 'shield' | 'body' (AF-0235): the cue pass runs after the
  // unchanged colour spark, and reads the hit only (no damage numbers).
  bossHitFx(x, y, color, kind) {
    this.lastBossSpark = { x, y, kind: kind || null }; // read by the test snapshot only
    if (kind) this.bossHitConfirm(x, y, kind);
    const spark = this.add.circle(x, y, 5, color, 0.9).setDepth(4.6);
    this.tweens.add({
      targets: spark,
      alpha: 0,
      scale: 1.8,
      duration: 160,
      onComplete: () => spark.destroy(),
    });
  }

  bossDeathBurst(x, y) {
    const accent = this.boss?.variant?.core ?? 0xff5252;
    const rings = isLowQuality() ? 0 : 3; // decoration; the death frames stay
    for (let i = 0; i < rings; i++) {
      const ring = this.add
        .circle(x, y, 30 + i * 24, i % 2 ? CFG.boss.shieldColor : accent, 0.3)
        .setDepth(4.5);
      this.tweens.add({
        targets: ring,
        alpha: 0,
        scale: 2.2,
        duration: 520 + i * 120,
        ease: 'Quad.out',
        onComplete: () => ring.destroy(),
      });
    }
    shakeCamera(this, 300, 0.01);
  }

  killBoss(boss) {
    // Several hits in one frame (shotgun pellets, beam) can each see hp <= 0;
    // the kill, its score bonus and runStats.bosses must happen once per boss.
    if (boss.killed) return;
    boss.killed = true;
    const ex = boss.x;
    const ey = boss.y;
    this.playBossDeathAnimation(boss);
    this.cleanupEnemyExtras(boss);
    boss.destroy();
    // The boss kill is the one climactic beat that earns a bullet-time slow-mo.
    this.triggerSlowMo();
    this.onEnemyKilled('boss', ex, ey);
  }

  playBossDeathAnimation(boss) {
    const spriteFrames = BOSS_SPRITES[boss.variant.id];
    if (!spriteFrames?.death_0 || !this.textures.exists(spriteFrames.death_0.key)) return;
    const death = this.add
      .sprite(boss.x, boss.y, spriteFrames.death_0.key)
      .setScale(boss.baseScale)
      .setDepth(4.55);
    const sequence = ['death_1', 'death_2', 'death_3'];
    sequence.forEach((frame, index) => {
      this.time.delayedCall((index + 1) * 130, () => {
        if (death.active && this.textures.exists(spriteFrames[frame].key)) {
          death.setTexture(spriteFrames[frame].key);
        }
      });
    });
    this.time.delayedCall((sequence.length + 1) * 130, () => death.destroy());
  }

  clearBossAdds() {
    this.enemies
      .getChildren()
      .slice()
      .forEach((e) => {
        this.cleanupEnemyExtras(e);
        e.destroy();
      });
  }

  // On a real boss kill, drop in-flight enemy bullets so a dead boss cannot
  // hurt the player or reset the combo. Mirrors clearBossAdds: every bullet
  // when adds are cleared, else only the boss's own. Destroyed immediately
  // (no hit-capable leftovers, no orphans).
  clearBossProjectiles(all) {
    for (const p of this.enemyProjectiles.getChildren().slice()) {
      if (all || p.sourceType === 'boss') p.destroy();
    }
  }

  payBossReward(x, y) {
    const tier = this.boss?.bossTier || 1;
    const r = CFG.boss.reward;
    const value = r.baseCoins + r.coinsPerTier * (tier - 1);
    // Drop the reward as one big coin the player must collect (not auto-credited).
    this.spawnBigCoin(x, y, value);
    this.showFloatingText(x, y - 30, 'BOSS DOWN', '#ffd54f');
  }

  showBossBar(boss) {
    this.bossName.setText(`${boss.variant.name.toUpperCase()}  ·  LV ${boss.bossTier}`);
    this.bossBarBg.setVisible(true);
    this.bossHpFill.setVisible(true);
    this.bossShieldFill.setVisible(true);
    this.bossName.setVisible(true);
    this.bossPips.setVisible(true);
    // AF-0252: emblem left of the name for the whole fight. The banner plate (a
    // fading intro) never shares the screen with the bar, so it goes first.
    this.destroyBannerArt();
    this.destroyBossNameEmblem();
    this.bossNameEmblem = addEmblem(
      this,
      boss.variant.id,
      0,
      0,
      BAR_EMBLEM_SIZE,
      this.bossName.depth,
    );
    this.layoutBossNameEmblem();
    // Drop the score/shield/gift column below the boss bar so it stays readable.
    this.layoutLeftHud();
    this.updateBossBar(boss);
  }

  updateBossBar(boss) {
    if (!this.bossBarBg.visible) return;
    const hpFrac = Phaser.Math.Clamp(boss.hp / boss.maxHp, 0, 1);
    const shieldFrac = Phaser.Math.Clamp(boss.shield / boss.maxShield, 0, 1);
    this.bossHpFill.scaleX = hpFrac;
    this.bossShieldFill.scaleX = shieldFrac;
    this.bossShieldFill.setVisible(boss.shieldUp && shieldFrac > 0);
    this.bossPips.setText(`PHASE ${boss.phaseIndex + 1}/3`);
  }

  hideBossBar() {
    this.bossBarBg.setVisible(false);
    this.bossHpFill.setVisible(false);
    this.bossShieldFill.setVisible(false);
    this.bossName.setVisible(false);
    this.bossPips.setVisible(false);
    this.destroyBossNameEmblem();
    // Restore the score/shield/gift column to its normal top-left position.
    this.layoutLeftHud();
  }

  teardownBossState() {
    // Resolve back to normal music on every boss-end path (boss death, jumpToWave).
    exitBossMusic(this);
    // Cross-fade the field back to the player's selected background in lockstep.
    this.exitBossBackground();
    this.clearBossShadow();
    this.clearBossEffects();
    this.boss = null;
    this.bossActive = false;
    this.hideBossBar();
  }

  updateEnemies() {
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    const now = this.time.now;
    // Copy: an update can destroy enemies, and Phaser splices them out of the
    // live array, which would skip the next entry.
    this.enemies
      .getChildren()
      .slice()
      .forEach((enemy) => {
        if (!enemy.active) return;
        if (enemy.type === 'boss') {
          this.updateBoss(enemy, px, py, now);
          return;
        }
        if (enemy.type === 'missile') {
          this.updateMissile(enemy, px, py, now);
          return;
        }
        if (enemy.type === 'decoy') {
          this.updateDecoy(enemy, px, py, now);
          return;
        }
        this.faceEnemy(enemy, px < enemy.x);
        if (enemy.type === 'dasher') {
          this.updateDasher(enemy, px, py, now);
        } else if (enemy.type === 'firecaster') {
          this.updateFirecaster(enemy, px, py, now);
        } else if (enemy.type === 'bomber') {
          this.updateBomber(enemy, px, py, now);
        } else if (enemy.type === 'healer') {
          this.updateHealer(enemy, px, py, now);
        } else if (enemy.type === 'summoner') {
          this.updateSummoner(enemy, px, py, now);
        } else if (enemy.type === 'shielded') {
          this.updateShielded(enemy, px, py);
        } else if (enemy.type === 'teleporter') {
          this.updateTeleporter(enemy, px, py, now);
        } else if (enemy.type === 'sniper') {
          this.updateSniper(enemy, px, py, now);
        } else if (enemy.type === 'egg') {
          this.updateEgg(enemy, now);
        } else if (enemy.type === 'slime') {
          this.updateSlime(enemy, px, py, now);
        } else {
          this.chasePlayer(enemy, px, py, enemy.speed);
        }
      });
  }

  chasePlayer(enemy, px, py, speed) {
    const dx = px - enemy.x;
    const dy = py - enemy.y;
    const len = Math.hypot(dx, dy) || 1;
    enemy.body.setVelocity((dx / len) * speed, (dy / len) * speed);
    return { dx, dy, len, nx: dx / len, ny: dy / len };
  }

  updateDasher(enemy, px, py, now) {
    if (enemy.dashEndsAt > now) {
      return;
    }
    if (enemy.dashEndsAt !== 0) {
      enemy.dashEndsAt = 0;
      enemy.nextDashAt =
        now + Phaser.Math.Between(CFG.dasher.dashCooldownMinMs, CFG.dasher.dashCooldownMaxMs);
    }
    if (enemy.windupEndsAt > 0) {
      enemy.body.setVelocity(0, 0);
      const flashOn = Math.floor((enemy.windupEndsAt - now) / CFG.dasher.windupFlashMs) % 2 === 0;
      enemy.setTint(flashOn ? 0xffffff : enemy.baseTint);
      if (now >= enemy.windupEndsAt) {
        enemy.windupEndsAt = 0;
        enemy.setTint(enemy.baseTint);
        const dx = px - enemy.x;
        const dy = py - enemy.y;
        const len = Math.hypot(dx, dy) || 1;
        enemy.body.setVelocity(
          (dx / len) * CFG.dasher.dashSpeed,
          (dy / len) * CFG.dasher.dashSpeed,
        );
        enemy.dashEndsAt = now + CFG.dasher.dashDurationMs;
      }
      return;
    }
    if (now >= enemy.nextDashAt) {
      enemy.windupEndsAt = now + CFG.dasher.windupMs;
      enemy.body.setVelocity(0, 0);
      return;
    }
    const dx = px - enemy.x;
    const dy = py - enemy.y;
    const len = Math.hypot(dx, dy) || 1;
    enemy.body.setVelocity((dx / len) * enemy.speed, (dy / len) * enemy.speed);
  }

  updateFirecaster(enemy, px, py, now) {
    const dx = px - enemy.x;
    const dy = py - enemy.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;

    if (enemy.windupEndsAt > 0) {
      enemy.body.setVelocity(0, 0);
      const flashOn =
        Math.floor((enemy.windupEndsAt - now) / CFG.firecaster.windupFlashMs) % 2 === 0;
      if (flashOn) enemy.setTint(CFG.firecaster.windupTint);
      else enemy.clearTint();
      if (now >= enemy.windupEndsAt) {
        enemy.windupEndsAt = 0;
        enemy.clearTint();
        this.fireEnemyFireball(enemy, nx, ny, now);
        enemy.nextFireAt =
          now +
          Phaser.Math.Between(CFG.firecaster.fireCooldownMinMs, CFG.firecaster.fireCooldownMaxMs);
      }
      return;
    }

    const inwardVel = this.enemyInwardVelocity(enemy, enemy.speed);
    // No windup while outside the arena: its fireball would be culled at birth.
    if (!inwardVel && now >= enemy.nextFireAt && len <= CFG.firecaster.maxRange + 80) {
      enemy.windupEndsAt = now + CFG.firecaster.windupMs;
      enemy.body.setVelocity(0, 0);
      return;
    }

    let moveX = 0;
    let moveY = 0;
    if (len > CFG.firecaster.maxRange) {
      moveX += nx * enemy.speed;
      moveY += ny * enemy.speed;
    } else if (len < CFG.firecaster.minRange) {
      moveX -= nx * enemy.speed;
      moveY -= ny * enemy.speed;
    } else {
      moveX += -ny * CFG.firecaster.strafeSpeed * enemy.strafeDir;
      moveY += nx * CFG.firecaster.strafeSpeed * enemy.strafeDir;
      if (Math.random() < 0.004) enemy.strafeDir *= -1;
    }
    if (inwardVel) enemy.body.setVelocity(inwardVel.x, inwardVel.y);
    else enemy.body.setVelocity(moveX, moveY);
  }

  updateBomber(enemy, px, py, now) {
    const { len } = this.chasePlayer(enemy, px, py, enemy.speed);
    if (!enemy.explodingAt && len <= CFG.bomber.triggerRadius) {
      enemy.explodingAt = now + CFG.bomber.windupMs;
      enemy.body.setVelocity(0, 0);
    }
    if (enemy.explodingAt) {
      enemy.body.setVelocity(0, 0);
      const flashOn = Math.floor((enemy.explodingAt - now) / CFG.bomber.flashMs) % 2 === 0;
      if (flashOn) enemy.setTint(CFG.bomber.windupTint);
      else this.applyDamageTint(enemy); // untinted, or the damage tint when hurt
      if (now >= enemy.explodingAt) {
        this.explodeEnemy(enemy.x, enemy.y, CFG.bomber.explosionRadius, true, enemy);
        requestHitStop(this, 'bomber');
        enemy.destroy();
        if (this.demo) this.scheduleDemoRespawn();
        this.maybeStartNextWave();
      }
    }
  }

  updateHealer(enemy, px, py, now) {
    this.keepRange(enemy, px, py, CFG.healer.minRange, CFG.healer.minRange + 90, enemy.speed);
    if (now < enemy.nextHealAt) return;
    enemy.nextHealAt = now + CFG.healer.healCooldownMs;
    let healed = false;
    this.enemies.getChildren().forEach((target) => {
      if (target === enemy || target.type === 'boss' || target.hp >= target.maxHp) return;
      const d = Phaser.Math.Distance.Between(enemy.x, enemy.y, target.x, target.y);
      if (d <= CFG.healer.healRadius) {
        target.hp = Math.min(target.maxHp, target.hp + CFG.healer.healAmount);
        target.setTint(0x69f0ae);
        this.time.delayedCall(140, () => {
          if (target.active) this.applyDamageTint(target);
        });
        healed = true;
      }
    });
    if (healed) {
      const ring = this.add
        .circle(enemy.x, enemy.y, CFG.healer.healRadius, 0x69f0ae, 0.12)
        .setDepth(3.5);
      this.tweens.add({
        targets: ring,
        alpha: 0,
        scale: 1.1,
        duration: 300,
        onComplete: () => ring.destroy(),
      });
    }
  }

  updateSummoner(enemy, px, py, now) {
    this.keepRange(enemy, px, py, CFG.summoner.minRange, CFG.summoner.minRange + 110, enemy.speed);
    if (now < enemy.nextSummonAt) return;
    enemy.nextSummonAt = now + CFG.summoner.summonCooldownMs;
    // Don't pile up minions: only top up to maxMinionsAlive splitter-children.
    const room = Math.max(
      0,
      CFG.summoner.maxMinionsAlive - this.countEnemiesByType('splitter-child'),
    );
    const toSummon = Math.min(CFG.summoner.summonCount, room);
    if (toSummon <= 0) return;
    for (let i = 0; i < toSummon; i++) {
      const angle = Math.random() * Math.PI * 2;
      this.createSplitterChild(enemy.x + Math.cos(angle) * 26, enemy.y + Math.sin(angle) * 26);
    }
    const flash = this.add.circle(enemy.x, enemy.y, 44, 0xab47bc, 0.18).setDepth(3.5);
    this.tweens.add({
      targets: flash,
      alpha: 0,
      scale: 1.35,
      duration: 360,
      onComplete: () => flash.destroy(),
    });
  }

  updateShielded(enemy, px, py) {
    const { dx, dy, len } = this.chasePlayer(enemy, px, py, enemy.speed);
    enemy.facingAngle = Math.atan2(dy, dx);
    const shieldX = enemy.x + (dx / len) * 16;
    const shieldY = enemy.y + (dy / len) * 16;
    if (!enemy.shieldMark) {
      enemy.shieldMark = this.add.circle(shieldX, shieldY, 5, 0xb0bec5, 0.8).setDepth(5);
    } else {
      enemy.shieldMark.setPosition(shieldX, shieldY);
    }
  }

  updateTeleporter(enemy, px, py, now) {
    if (enemy.windupEndsAt > 0) {
      enemy.body.setVelocity(0, 0);
      const flashOn = Math.floor((enemy.windupEndsAt - now) / 80) % 2 === 0;
      enemy.setTint(flashOn ? 0xe040fb : 0x7c4dff);
      if (now >= enemy.windupEndsAt) {
        const minD = CFG.teleporter.blinkMinDistance;
        const clampX = (x) => Phaser.Math.Clamp(x, 32, this.arenaW - 32);
        const clampY = (y) => Phaser.Math.Clamp(y, 32, this.arenaH - 32);
        // The clamp can pull a destination back onto the player near walls, so
        // re-roll until the clamped spot still respects the minimum distance.
        let destX = null;
        let destY = null;
        for (let i = 0; i < 8; i++) {
          const angle = Math.random() * Math.PI * 2;
          const dist = Phaser.Math.Between(minD, CFG.teleporter.blinkMaxDistance);
          const cx = clampX(px + Math.cos(angle) * dist);
          const cy = clampY(py + Math.sin(angle) * dist);
          if (Math.hypot(cx - px, cy - py) >= minD) {
            destX = cx;
            destY = cy;
            break;
          }
        }
        if (destX === null) {
          // Fallback: step from the player toward the arena centre.
          // At the exact centre there is no direction, so step along +x.
          const tx = this.arenaW / 2 - px;
          const ty = this.arenaH / 2 - py;
          const tl = Math.hypot(tx, ty);
          const ux = tl ? tx / tl : 1;
          const uy = tl ? ty / tl : 0;
          destX = clampX(px + ux * minD);
          destY = clampY(py + uy * minD);
        }
        enemy.x = destX;
        enemy.y = destY;
        enemy.clearTint();
        enemy.windupEndsAt = 0;
        enemy.blinkAt = now + CFG.teleporter.blinkCooldownMs;
      }
      return;
    }
    if (now >= enemy.blinkAt) {
      enemy.windupEndsAt = now + CFG.teleporter.windupMs;
      return;
    }
    this.chasePlayer(enemy, px, py, enemy.speed);
  }

  updateSniper(enemy, px, py, now) {
    const { dx, dy, len, nx, ny } = this.keepRange(
      enemy,
      px,
      py,
      CFG.sniper.minRange,
      CFG.sniper.maxRange,
      enemy.speed,
    );
    if (enemy.aimEndsAt > 0) {
      enemy.body.setVelocity(0, 0);
      if (enemy.aimLine) {
        drawSniperAimLine(enemy.aimLine, enemy.x, enemy.y, enemy.aimDir);
      }
      if (now >= enemy.aimEndsAt) {
        this.fireEnemyShot(
          enemy,
          enemy.aimDir.x,
          enemy.aimDir.y,
          now,
          CFG.sniper.shotRadius,
          0xff1744,
          0xffebee,
          CFG.sniper.shotSpeed,
          CFG.sniper.shotLifetimeMs,
          CFG.sniper.shotDamage,
        );
        if (enemy.aimLine) enemy.aimLine.destroy();
        enemy.aimLine = null;
        enemy.aimEndsAt = 0;
        enemy.nextShotAt = now + CFG.sniper.cooldownMs;
      }
      return;
    }
    if (now >= enemy.nextShotAt && len <= CFG.sniper.maxRange + 120) {
      enemy.aimDir = { x: dx / len || nx, y: dy / len || ny };
      enemy.aimEndsAt = now + CFG.sniper.aimMs;
      enemy.aimLine = this.add.graphics().setDepth(3.8);
    }
  }

  updateEgg(enemy, now) {
    enemy.body.setVelocity(0, 0);
    if (now < enemy.nextHatchAt) return;
    enemy.nextHatchAt = now + CFG.egg.hatchCooldownMs;
    for (let i = 0; i < CFG.egg.hatchCount; i++) {
      const angle = Math.random() * Math.PI * 2;
      this.createSplitterChild(enemy.x + Math.cos(angle) * 24, enemy.y + Math.sin(angle) * 24);
    }
    enemy.setTint(0xffd54f);
    this.time.delayedCall(160, () => {
      if (enemy.active) this.applyDamageTint(enemy);
    });
  }

  updateSlime(enemy, px, py, now) {
    this.chasePlayer(enemy, px, py, enemy.speed);
    if (now < enemy.nextPuddleAt) return;
    enemy.nextPuddleAt = now + CFG.slime.puddleCooldownMs;
    this.createPoisonPuddle(enemy.x, enemy.y, now);
  }

  keepRange(enemy, px, py, minRange, maxRange, speed) {
    const dx = px - enemy.x;
    const dy = py - enemy.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = dx / len;
    const ny = dy / len;
    if (len > maxRange) enemy.body.setVelocity(nx * speed, ny * speed);
    else if (len < minRange) enemy.body.setVelocity(-nx * speed, -ny * speed);
    else enemy.body.setVelocity(-ny * speed * 0.55, nx * speed * 0.55);
    const inwardVel = this.enemyInwardVelocity(enemy, speed);
    if (inwardVel) enemy.body.setVelocity(inwardVel.x, inwardVel.y);
    return { dx, dy, len, nx, ny };
  }

  // Range-holding enemies can be spawned or retreat past the bullet cull lines, where they are
  // unhittable and stall the wave. While outside the arena rect inset by CFG.arena.enemyInset,
  // returns a velocity toward the nearest point inside the inset at `speed`; otherwise null.
  enemyInwardVelocity(enemy, speed) {
    const inset = CFG.arena.enemyInset;
    const tx = Math.min(Math.max(enemy.x, inset), this.arenaW - inset);
    const ty = Math.min(Math.max(enemy.y, inset), this.arenaH - inset);
    const dx = tx - enemy.x;
    const dy = ty - enemy.y;
    if (dx === 0 && dy === 0) return null;
    const len = Math.hypot(dx, dy);
    return { x: (dx / len) * speed, y: (dy / len) * speed };
  }

  fireEnemyFireball(enemy, dirX, dirY, time) {
    this.fireEnemyShot(
      enemy,
      dirX,
      dirY,
      time,
      CFG.enemyFireball.radius,
      CFG.enemyFireball.color,
      CFG.enemyFireball.coreColor,
      CFG.enemyFireball.speed,
      CFG.enemyFireball.lifetimeMs,
      CFG.enemyFireball.damage,
    );
  }

  fireEnemyShot(enemy, dirX, dirY, time, radius, color, coreColor, speed, lifetimeMs, damage) {
    const spawnX = enemy.x + dirX * 18;
    const spawnY = enemy.y + dirY * 18;
    const fireball = this.add.circle(spawnX, spawnY, radius, color);
    fireball.setStrokeStyle(2, coreColor, 0.9);
    fireball.setDepth(4.5);
    this.physics.add.existing(fireball);
    this.enemyProjectiles.add(fireball);
    fireball.body.setCircle(radius);
    fireball.body.setVelocity(dirX * speed, dirY * speed);
    fireball.expiresAt = time + lifetimeMs;
    fireball.damage = damage;
    fireball.sourceType = enemy.type;
    const pulse = this.tweens.add({
      targets: fireball,
      scale: { from: 0.9, to: 1.18 },
      alpha: { from: 0.95, to: 0.75 },
      yoyo: true,
      repeat: -1,
      duration: 180,
    });
    // Phaser never removes an infinite tween whose target was destroyed (AF-0285).
    // remove() on the kept handle (not killTweensOf) leaves other tweens of the
    // object alone; destroys happen in update/physics, never inside TweenManager.step.
    fireball.once('destroy', () => pulse.remove());
  }

  explodeEnemy(x, y, radius, damagesPlayer, source = null) {
    this.spawnExplosion(x, y, radius);
    // AF-0370: a bomber the storm kills never hurts the player (`stormStriking`).
    if (damagesPlayer && !this.stormStriking) {
      const d = Phaser.Math.Distance.Between(x, y, this.player.sprite.x, this.player.sprite.y);
      if (d <= radius) this.damagePlayer(CFG.bomber.explosionDamage, 'explosion:bomber');
    }
    // The blast also damages other enemies within range (the boss is immune).
    const rSq = radius * radius;
    this.enemies
      .getChildren()
      .slice()
      .forEach((e) => {
        if (e === source || !e.active || e.type === 'boss') return;
        if (Phaser.Math.Distance.Squared(x, y, e.x, e.y) <= rSq) {
          this.damageEnemy(e, x, y, CFG.bomber.explosionDamage);
        }
      });
  }

  // Phoenix revive: a gold shockwave that destroys nearby (non-boss) enemies.
  phoenixBlast() {
    const px = this.player.sprite.x;
    const py = this.player.sprite.y;
    const radius = CFG.player.phoenixBlastRadius;
    const blast = this.add.circle(px, py, radius, 0xffd54f, 0.35).setDepth(4.3);
    this.tweens.add({
      targets: blast,
      alpha: 0,
      scale: 1.4,
      duration: 320,
      onComplete: () => blast.destroy(),
    });
    const rSq = radius * radius;
    this.enemies
      .getChildren()
      .slice()
      .forEach((e) => {
        if (!e.active || e.type === 'boss') return;
        if (Phaser.Math.Distance.Squared(px, py, e.x, e.y) <= rSq) {
          this.damageEnemy(e, px, py, CFG.player.phoenixBlastDamage);
        }
      });
    shakeCamera(this, 160, 0.006);
  }

  createPoisonPuddle(x, y, time) {
    const slime = CFG.slime;
    const puddle = this.add
      .circle(x, y, slime.puddleRadius, slime.puddleFillColor, slime.puddleFillAlpha)
      .setStrokeStyle(slime.puddleStrokeWidth, slime.puddleStrokeColor, slime.puddleStrokeAlpha)
      .setDepth(2.5);
    this.physics.add.existing(puddle);
    this.hazards.add(puddle);
    puddle.body.setCircle(CFG.slime.puddleRadius);
    puddle.expiresAt = time + CFG.slime.puddleLifetimeMs;
    puddle.damage = CFG.slime.puddleDamage;
    puddle.nextDamageAt = 0;
  }

  // Set the run's starting point and kick off the first wave. Shared by the
  // initial run boot (new game / checkpoint continue) and the jumpToWave cheat
  // so the "start at wave N" logic stays in one place. Enemy difficulty scales
  // off this.wave, so a mid-game start is correctly difficult. `n` is the wave
  // the player will be ON after this call (startNextWave increments from n-1).
  beginAtWave(n) {
    this.wave = Math.max(1, Math.floor(n)) - 1;
    this.startNextWave();
  }

  startNextWave() {
    this.wave += 1;
    const n = this.wave;
    this.recordTestEvent('waveStart', { wave: n, boss: this.isBossWave(n) });
    // Enemy speed scales with the wave but stops growing past speedCapWave.
    const speedWave = Math.min(n, CFG.waves.speedCapWave);
    this.enemySpeedThisWave = CFG.enemy.speed + CFG.waves.enemySpeedGrowth * (speedWave - 1);

    if (this.isBossWave(n)) {
      this.startBossWave(n);
      return;
    }

    const count = CFG.waves.baseCount + CFG.waves.growthPerWave * (n - 1);
    this.pendingSpawns = count;
    this.waveTotalEnemies = count; // baseline for the wave progress bar

    this.activeSpawnEvent = this.time.addEvent({
      delay: CFG.waves.spawnIntervalMs,
      repeat: count - 1,
      callback: () => this.spawnEnemy(),
    });

    this.showWaveBanner(`WAVE ${n}`);
    // Wave 1 already gets the run-start sting; only later waves use the wave fanfare.
    if (n > 1) playSfx(this, 'waveStart');
  }

  // AF-0252: a boss banner (emblemId given) is drawn on the boss plate with the
  // boss's emblem in the socket; the plate and emblem ride the same alpha tween as
  // the text. Missing art leaves the plain text banner.
  showWaveBanner(text, color = '#ffffff', fontSize = '32px', emblemId = null) {
    if (this.waveBanner) this.waveBanner.destroy();
    this.destroyBannerArt();
    this.waveBanner = this.add
      .text(this.arenaW / 2, 60, text, {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize,
        color,
        stroke: CFG.hud.waveBanner.stroke,
        strokeThickness: CFG.hud.waveBanner.strokeThickness,
        shadow: { ...CFG.hud.waveBanner.shadow, fill: true, stroke: true },
      })
      .setOrigin(0.5)
      .setDepth(CFG.hud.depth);
    if (emblemId) this.addBannerArt(emblemId);
    this.tweens.add({
      targets: [this.waveBanner, ...this.bannerArt],
      alpha: 0,
      duration: 1200,
      delay: 600,
      onComplete: () => {
        if (this.waveBanner) {
          this.waveBanner.destroy();
          this.waveBanner = null;
        }
        this.destroyBannerArt();
      },
    });
  }

  addBannerArt(emblemId) {
    const depth = CFG.hud.depth - 0.5;
    const top = this.waveBanner.y - PLATE_DISPLAY_H / 2;
    const plate = addPlate(this, 0, top, PLATE_DISPLAY_W, depth);
    if (!plate.length) return;
    const emblem = addEmblem(this, emblemId, 0, this.waveBanner.y, BANNER_EMBLEM_SIZE, depth + 0.1);
    this.bannerArt = emblem ? [...plate, emblem] : plate;
    // Width of the text per font px, so a shrunken banner is laid out from it.
    const px = Number.parseFloat(this.waveBanner.style.fontSize) || BANNER_FONT_PX;
    this.bannerUnitW = this.waveBanner.width / px;
    this.bannerBasePx = px;
    this.layoutBannerArt();
  }

  // x range the plate may cover: right of "Score: 9999999" (and the touch MENU
  // button and hearts, which sit left of the score) and left of the widest "Wave:"
  // / "Combo:" lines and the wave bar. Measured from the live HUD text, so it
  // follows the HUD scale and the arena width.
  bannerSpan() {
    const style = this.hudScore?.style;
    const measure = (str) => {
      if (!style) return str.length * 10;
      const t = this.make.text({
        x: 0,
        y: 0,
        text: str,
        style: { fontFamily: style.fontFamily, fontSize: style.fontSize },
        add: false,
      });
      const w = t.width;
      t.destroy();
      return w;
    };
    const margin = 6;
    const left = (this.hudScore?.x ?? 10) + measure('Score: 9999999') + margin;
    const rightW = Math.max(
      measure('Wave: 100'),
      measure(`Combo: x${Math.max(99, CFG.combo.maxMultiplier)}`),
      CFG.hud.waveProgress.barWidth,
    );
    return { minLeft: left, maxRight: this.arenaW - 10 - rightW - margin };
  }

  // Sizes and places the plate, emblem and text from the live arena width (also
  // the resize path). Long names shrink the banner font to fit inside the plate.
  layoutBannerArt() {
    if (!this.bannerArt.length || !this.waveBanner) return;
    const cx = this.arenaW / 2;
    const span = this.bannerSpan();
    const lay = plateLayout(cx, this.bannerUnitW * this.bannerBasePx, span.minLeft, span.maxRight);
    const px = Math.floor(this.bannerBasePx * lay.scale);
    if (px !== Number.parseFloat(this.waveBanner.style.fontSize)) {
      this.waveBanner.setFontSize(`${px}px`);
    }
    this.waveBanner.setPosition(lay.textX, this.waveBanner.y);
    layoutPlate(
      this.bannerArt.slice(0, 3),
      lay.left,
      this.waveBanner.y - PLATE_DISPLAY_H / 2,
      lay.width,
    );
    // Emblem centred in the socket (display x ~ 36 of the plate's left edge).
    this.bannerArt[3]?.setPosition(lay.left + 36, this.waveBanner.y);
    this.bannerLayout = lay;
  }

  destroyBannerArt() {
    for (const o of this.bannerArt) o.destroy();
    this.bannerArt = [];
  }

  layoutBossNameEmblem() {
    const e = this.bossNameEmblem;
    if (!e) return;
    const gap = 6;
    e.setPosition(
      this.arenaW / 2 - this.bossName.width / 2 - gap - BAR_EMBLEM_SIZE / 2,
      CFG.boss.bar.nameY,
    );
  }

  destroyBossNameEmblem() {
    this.bossNameEmblem?.destroy();
    this.bossNameEmblem = null;
  }

  isBossWave(n) {
    return CFG.boss.everyNWaves > 0 && n % CFG.boss.everyNWaves === 0;
  }

  maybeStartNextWave() {
    if (this.gameOver) return;
    if (this.demo || this.tutorial) return; // sandbox / scripted tutorial: no wave progression
    if (this.bossSpawning) return; // a boss shadow is telegraphing; hold the wave
    if (this.pendingSpawns > 0) return;
    if (this.enemies.countActive(true) > 0) return;
    if (this.nextWaveScheduled) return;

    this.recordTestEvent('waveClear', { wave: this.wave });
    this.payWaveClearBonus();
    // Boss waves get their own defeat fanfare, so skip the generic clear jingle.
    if (this.wave > 0 && !this.isBossWave(this.wave)) playSfx(this, 'waveClear');

    this.nextWaveScheduled = true;
    this.nextWaveDelayedCall = this.time.delayedCall(CFG.waves.interWaveDelayMs, () => {
      this.nextWaveScheduled = false;
      this.nextWaveDelayedCall = null;
      this.startNextWave();
    });
  }

  onBulletHitEnemy(bullet, enemy) {
    const mods = bullet.bulletMods || {};
    // Piercing bullets linger inside the large boss body across many physics
    // steps; throttle re-hits so they do not deal runaway damage.
    if (mods.piercing && enemy.type === 'boss') {
      if (bullet.bossHitAt && this.time.now - bullet.bossHitAt < CFG.boss.pierceHitCooldownMs) {
        return;
      }
      bullet.bossHitAt = this.time.now;
    } else if (mods.piercing) {
      // AF-0139: any other enemy is re-hit at most once per CFG.bullet.pierceRehitMs
      // per projectile (game time, so pause and slow-mo behave). The map dies
      // with the bullet.
      const now = this.time.now;
      if (!bullet.pierceHitAt) bullet.pierceHitAt = new Map();
      const last = bullet.pierceHitAt.get(enemy);
      if (last !== undefined && now - last < CFG.bullet.pierceRehitMs) return;
      bullet.pierceHitAt.set(enemy, now);
    }
    // Boss only: the swept node test needs the body, so it runs before destroy().
    const nodeHit = enemy.type === 'boss' ? this.bulletNodeHit(bullet, enemy) : null;
    if (!mods.piercing) {
      bullet.destroy();
    }
    const ex = enemy.x;
    const ey = enemy.y;
    const bx = nodeHit ? nodeHit.x : bullet.x;
    const by = nodeHit ? nodeHit.y : bullet.y;
    this.hitAimedWeak = !!bullet.aimedWeak;
    const damage =
      enemy.type === 'boss' && enemy.active
        ? this.damageBoss(enemy, bx, by, 1, !!nodeHit)
        : this.damageEnemy(enemy, bx, by, 1);
    this.hitAimedWeak = false;
    if (damage <= 0) return;
    if (!this.demo && !bullet.countedHit) {
      bullet.countedHit = true;
      this.runStats.shotsHit += 1;
    }

    if (mods.aoeRadius) {
      const r = mods.aoeRadius;
      const rSq = r * r;
      this.spawnExplosion(ex, ey, r);
      // Copy: a splash kill splices the enemy out of the live array.
      this.enemies
        .getChildren()
        .slice()
        .forEach((e) => {
          const d = Phaser.Math.Distance.Squared(ex, ey, e.x, e.y);
          if (d <= rSq) {
            // A shield must be judged from the shooter's side (the impact point),
            // not from the hit enemy's own centre (a zero-length, always-east
            // angle). Other enemies and bosses keep the centre as their source.
            if (e.type === 'shielded') this.damageEnemy(e, bx, by, 1);
            else this.damageEnemy(e, ex, ey, 1);
          }
        });
    } else if (enemy.active) {
      return;
    }

    this.maybeStartNextWave();
  }

  damageEnemy(enemy, sourceX, sourceY, amount) {
    if (!enemy.active) return 0;
    if (enemy.type === 'boss') return this.damageBoss(enemy, sourceX, sourceY, amount);
    let damage = amount;
    let frontBlocked = false;
    if (enemy.type === 'shielded') {
      const hitAngle = Math.atan2(sourceY - enemy.y, sourceX - enemy.x);
      const diff = Math.abs(Phaser.Math.Angle.Wrap(hitAngle - enemy.facingAngle));
      if (diff < Math.PI / 2) {
        damage *= CFG.shielded.frontDamageMult;
        frontBlocked = true;
      }
    }
    enemy.hp -= damage;
    if (enemy.hp > 0) {
      this.flashEnemyHit(enemy, frontBlocked);
      this.spawnHitSparks(enemy.x, enemy.y, sourceX, sourceY);
      playSfx(this, 'enemyHit');
      return damage;
    }
    const ex = enemy.x;
    const ey = enemy.y;
    const type = enemy.type;
    const maxHp = enemy.maxHp;
    this.cleanupEnemyExtras(enemy);
    enemy.destroy();
    this.onEnemyKilled(type, ex, ey);
    if (!this.demo && isHeavyKill(type, maxHp)) this.spawnDeathRing(ex, ey);
    return damage;
  }

  // Brief hit flash, then settle to the enemy's persistent visual state.
  flashEnemyHit(enemy, frontBlocked = false) {
    if (!frontBlocked) {
      this.flashEnemyFill(enemy);
      return;
    }
    enemy.setTint(0xb0bec5);
    if (enemy.hitSettleEvent) enemy.hitSettleEvent.remove(false);
    enemy.hitSettleEvent = this.time.delayedCall(90, () => {
      enemy.hitSettleEvent = null;
      this.applyDamageTint(enemy);
    });
  }

  // AF-0339: light silhouette fill (CFG.hitFx.enemyFlash). Rate limited per enemy; a
  // hit inside the flash or the interval does nothing, so it is never extended or
  // restarted. Skipped in any windup (the windup tint is never overwritten), with
  // reduce effects. No random numbers, no Quality check.
  flashEnemyFill(enemy) {
    const cfg = CFG.hitFx.enemyFlash;
    const now = this.time.now;
    if (reducedEffects()) return;
    if (enemy.windupEndsAt > 0 || enemy.explodingAt > 0) return;
    if (enemy.lastHitFlashAt !== undefined && now - enemy.lastHitFlashAt < cfg.minIntervalMs) {
      return;
    }
    enemy.lastHitFlashAt = now;
    enemy.setTintFill(cfg.color);
    this.recordTestEvent('hitFlash', { enemy: enemy.type });
    if (enemy.hitSettleEvent) enemy.hitSettleEvent.remove(false);
    enemy.hitSettleEvent = this.time.delayedCall(cfg.durationMs, () => {
      enemy.hitSettleEvent = null;
      if (!enemy.active) return;
      if (enemy.windupEndsAt > 0 || enemy.explodingAt > 0) return;
      this.applyDamageTint(enemy);
    });
  }

  // Multi-HP enemies keep a "broken" tint that deepens as their HP drops, so
  // damage stays visible until they die. Others restore their normal look.
  applyDamageTint(enemy) {
    if (!enemy.active) return;
    if (enemy.maxHp > 1 && enemy.hp > 0 && enemy.hp < enemy.maxHp) {
      const t = Phaser.Math.Clamp(1 - enemy.hp / enemy.maxHp, 0, 1);
      const c = Phaser.Display.Color.Interpolate.RGBWithRGB(
        255,
        255,
        255,
        140,
        50,
        40,
        100,
        Math.round(t * 100),
      );
      enemy.setTint(Phaser.Display.Color.GetColor(c.r, c.g, c.b));
      return;
    }
    if (enemy.type === 'dasher') {
      enemy.setTint(enemy.baseTint);
      return;
    }
    enemy.clearTint();
  }

  cleanupEnemyExtras(enemy) {
    this.cancelBossAction(enemy);
    if (enemy.pulseTween) {
      enemy.pulseTween.remove();
      enemy.pulseTween = null;
    }
    if (enemy.shieldMark) enemy.shieldMark.destroy();
    if (enemy.aimLine) enemy.aimLine.destroy();
    if (enemy.core) enemy.core.destroy();
    if (enemy.shieldRingGfx) enemy.shieldRingGfx.destroy();
    if (enemy.telegraph) enemy.telegraph.destroy();
    if (enemy.weakPoints) {
      for (const node of enemy.weakPoints) node.destroy();
      enemy.weakPoints = [];
    }
  }

  onEnemyKilled(type, x, y) {
    if (this.demo) {
      this.scheduleDemoRespawn();
      return;
    }
    if (this.tutorial) this.tutorialKills = (this.tutorialKills || 0) + 1;
    this.recordTestEvent('kill', { enemy: type, x: Math.round(x), y: Math.round(y) });
    this.hitStop?.noteKill(this.time.now);
    this.noteKillMessage();
    this.chargeSuperPower?.();
    requestHitStop(this, type);
    if (type === 'boss') {
      this.runStats.bosses += 1;
      if (!this.bossHitTaken) this.runStats.bossNoHit = true;
    } else {
      this.runStats.killsByType[type] = (this.runStats.killsByType[type] || 0) + 1;
      playSfx(this, 'enemyDeath');
    }
    this.killEnemyScoring(x, y);
    // Bosses keep their dedicated bossDeathBurst; every other kill pops shards
    // tinted to the enemy, sized by the now-updated combo multiplier.
    if (type !== 'boss') this.spawnKillBurst(x, y, type);
    if (type !== 'boss') this.spawnSplat(x, y, type);
    if (type === 'splitter') {
      for (let i = 0; i < CFG.splitter.childCount; i++) {
        const angle = (Math.PI * 2 * i) / CFG.splitter.childCount;
        this.createSplitterChild(x + Math.cos(angle) * 18, y + Math.sin(angle) * 18);
      }
    } else if (type === 'bomber') {
      this.explodeEnemy(x, y, CFG.bomber.explosionRadius, true);
    } else if (type === 'boss') {
      playSfx(this, 'bossDefeat');
      this.payBossReward(x, y);
      // Flat bonus on top of the per-kill score, never multiplied by combo.
      this.score += CFG.boss.scorePerTier * Math.floor(this.wave / CFG.boss.everyNWaves);
      this.bossDeathBurst(x, y);
      this.spawnBossExplosion(x, y);
      if (CFG.boss.clearAddsOnBossDeath) this.clearBossAdds();
      this.clearBossProjectiles(CFG.boss.clearAddsOnBossDeath);
      // Genuine boss defeat → advance the persistent checkpoint. Recorded here
      // (not in teardownBossState, which jumpToWave/player-death also hit) so
      // only a real kill moves it. setCheckpointWave is monotonic + capped.
      Save.setCheckpointWave(this.wave);
      this.teardownBossState();
    }
  }

  killEnemyScoring(x, y) {
    const prevCombo = this.comboMultiplier;
    this.comboMultiplier = Math.min(this.comboMultiplier + 1, CFG.combo.maxMultiplier);
    if (this.comboMultiplier > prevCombo) this.comboStepFeedback();
    if (this.comboMultiplier > this.runStats.longestCombo) {
      this.runStats.longestCombo = this.comboMultiplier;
    }
    this.lastKillAt = this.time.now;
    this.hudCombo?.setAlpha(1);
    this.score += CFG.combo.scorePerKillBase * this.comboMultiplier;
    this.dropCoinsForKill(x, y);
  }

  // ── Combo and coin feedback (AF-0234) ───────────────────────────────────
  // Sound plan, HUD pop, break colour and the coin glint. Scoring is untouched.
  // The sound plan (src/comboFx.js) always runs; the pop and the glint are
  // decoration and do not exist in Low quality. Tweens and the timer follow the
  // scene clock, so they freeze on pause. Nothing here is random.

  initComboFx() {
    this.comboLastSfxAt = -1e9;
    this.comboSfxCount = { steps: 0, played: 0 };
    this.comboPops = 0;
    this.comboBreaks = 0;
    this.comboPopTween = null;
    this.comboBreakTimer = null;
    this.coinChainState = { step: 0, lastAt: -1e9 };
    this.coinGlints = [];
  }

  // One combo step up: play the planned sound and pop on a milestone.
  comboStepFeedback() {
    const now = this.time.now;
    const plan = comboSfxPlan({
      combo: this.comboMultiplier,
      now,
      lastPlayedAt: this.comboLastSfxAt,
      cap: CFG.combo.effectScaleCap,
      cfg: CFG.combo.milestones,
    });
    this.comboSfxCount.steps++; // what the old rule played: every step
    if (plan.play) {
      this.comboLastSfxAt = now;
      this.comboSfxCount.played++;
      playSfx(this, 'comboUp', 1, plan.rate);
    }
    if (plan.pop) this.popComboText();
  }

  popComboText() {
    if (isLowQuality() || !this.hudCombo) return;
    const m = CFG.combo.milestones;
    this.comboPops++;
    this.comboPopTween?.remove();
    this.hudCombo.setScale(m.popScale);
    this.comboPopTween = this.tweens.add({
      targets: this.hudCombo,
      scale: 1,
      duration: m.popMs,
      ease: 'Quad.out',
      onComplete: () => {
        this.comboPopTween = null;
      },
    });
  }

  // The lost combo flashes red for breakMs. setColor, not a tint: Text ignores
  // tint on Canvas. Kept in Low quality: it says the combo was lost.
  flashComboBreak() {
    if (!this.hudCombo) return;
    const m = CFG.combo.milestones;
    this.comboBreaks++;
    this.comboBreakTimer?.remove(false);
    this.hudCombo.setColor(m.breakColor);
    this.comboBreakTimer = this.time.delayedCall(m.breakMs, () => {
      this.comboBreakTimer = null;
      this.hudCombo?.setColor(m.textColor);
    });
  }

  // `coin` pickup sound at the chained pitch, plus a glint at the pickup point.
  playCoinChain(x, y) {
    const chain = coinChain(this.coinChainState, this.time.now, CFG.coin.chainPitch);
    this.coinChainState = chain;
    playSfx(this, 'coin', 1, chain.rate);
    this.spawnCoinGlint(x, y);
  }

  spawnCoinGlint(x, y) {
    if (isLowQuality() || !this.coinGlints) return;
    const g = CFG.coin.chainPitch.glint;
    const glint = acquire(this.coinGlints, g.max, () =>
      this.add
        .circle(0, 0, g.startRadius, g.color)
        .setDepth(HIT_FX_DEPTH)
        .setActive(false)
        .setVisible(false),
    );
    if (!glint) return;
    glint.life = g.lifeMs;
    glint
      .setPosition(x, y)
      .setRadius(g.startRadius)
      .setAlpha(g.alpha)
      .setActive(true)
      .setVisible(true);
  }

  updateCoinGlints(delta) {
    if (!this.coinGlints) return;
    const g = CFG.coin.chainPitch.glint;
    for (const glint of this.coinGlints) {
      if (!glint.active) continue;
      glint.life -= delta;
      if (glint.life <= 0) {
        glint.setActive(false).setVisible(false);
        continue;
      }
      const t = 1 - glint.life / g.lifeMs;
      glint
        .setRadius(g.startRadius + (g.endRadius - g.startRadius) * t)
        .setAlpha(g.alpha * (1 - t));
    }
  }

  // ── Kill messages (AF-0368, src/killMessage.js) ─────────────────────────
  // One Text, created on first use, shown at a slot that keeps clear of the HUD, the
  // player and the touch controls (pickSlot; the upper slot is below the boss bar and
  // the wave banner, the lower above the dash text). The streak window and the life of
  // the text add the frame delta scaled by the clock (game time), never time.now + X
  // and never a delayedCall, so pause, hit-stop (update skips) and slow-mo hold them.
  // Not shown in the demo (onEnemyKilled returns first) or the tutorial. Text colour and
  // stroke only, no setTint (Canvas). Nothing here is random.

  initKillMessage() {
    this.killStreak = newStreak();
    this.killMsg = null; // { index, age } while a message is up
    this.killMsgText = null;
    this.killMsgSlot = null;
    this.killMsgShown = 0;
  }

  noteKillMessage() {
    if (this.tutorial || this.gameOver || !this.killStreak) return;
    const index = noteKill(this.killStreak);
    if (index < 0) return;
    this.showKillMessage(index);
  }

  showKillMessage(index) {
    if (!this.game.renderer) return;
    const low = isLowQuality();
    const st = messageStyle(index, { low });
    if (!this.killMsgText) {
      this.killMsgText = this.add
        .text(0, 0, '', {
          fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
          fontStyle: 'bold',
        })
        .setOrigin(0.5)
        .setDepth(CFG.killMessage.depth);
    }
    const t = this.killMsgText;
    t.setText(st.text).setColor(st.color).setFontSize(st.fontSize);
    t.setStroke(st.stroke, st.strokeThickness);
    if (st.shadow) {
      t.setShadow(
        st.shadow.offsetX,
        st.shadow.offsetY,
        st.shadow.color,
        st.shadow.blur,
        true,
        true,
      );
    } else {
      t.setShadow(0, 0, '#000000', 0, false, false);
    }
    this.killMsg = { index, age: 0, low };
    this.killMsgShown++;
    this.killMsgSlot = null;
    this.placeKillMessage(true);
    t.setAlpha(1).setVisible(true);
    this.applyKillMessageLook();
  }

  // Player and touch controls the message must keep clear of.
  killMessageBlockers() {
    const rects = [];
    const circles = [];
    const sprite = this.player?.sprite;
    if (sprite) {
      const b = sprite.getBounds();
      rects.push({ x: b.x, y: b.y, w: b.width, h: b.height });
    }
    const touch = this.touch;
    if (touch) {
      for (const hint of [touch.leftHint, touch.rightHint]) {
        circles.push({ x: hint.x, y: hint.y, r: touch.stickRadius });
      }
      for (const btn of touch.buttons) circles.push({ x: btn.x, y: btn.y, r: btn.r });
    }
    return { rects, circles };
  }

  // Puts the text on the first free slot. Re-checked each step while it is up, but it
  // only moves when its current slot is blocked (the player walked into it).
  placeKillMessage(force = false) {
    const t = this.killMsgText;
    if (!t) return;
    const tw = t.width * CFG.killMessage.pop.scale;
    const th = t.height * CFG.killMessage.pop.scale;
    const blockers = this.killMessageBlockers();
    if (!force && this.killMsgSlot) {
      const r = {
        x: this.killMsgSlot.x - tw / 2 - CFG.killMessage.margin,
        y: this.killMsgSlot.y - th / 2 - CFG.killMessage.margin,
        w: tw + 2 * CFG.killMessage.margin,
        h: th + 2 * CFG.killMessage.margin,
      };
      if (!blockers.rects.some((b) => rectsOverlap(r, b))) return;
    }
    this.killMsgSlot = pickSlot(this.arenaW, this.arenaH, tw, th, blockers);
    t.setPosition(Math.round(this.killMsgSlot.x), Math.round(this.killMsgSlot.y));
  }

  // Test introspection: bounds of the HUD pieces, the player and the touch controls.
  killMessageAvoidBounds() {
    const out = {};
    const add = (name, o) => {
      if (!o || o.visible === false) return;
      const b = o.getBounds();
      out[name] = { x: b.x, y: b.y, w: b.width, h: b.height };
    };
    add('combo', this.hudCombo);
    add('wave', this.hudWave);
    add('score', this.hudScore);
    add('coins', this.hudCoins);
    add('left', this.hudWaveLeft);
    add('waveBar', this.waveBarBg);
    add('banner', this.waveBanner);
    for (const [i, o] of (this.bannerArt || []).entries()) add(`bannerArt${i}`, o);
    add('bossBar', this.bossBarBg);
    add('bossName', this.bossName);
    add('power', this.powerBarBg);
    add('demoCaption', this.demoCaption);
    add('player', this.player?.sprite);
    const touch = this.touch;
    if (touch) {
      const circle = (name, c, r) => {
        out[name] = { x: c.x - r, y: c.y - r, w: 2 * r, h: 2 * r };
      };
      circle('touchLeft', touch.leftHint, touch.stickRadius);
      circle('touchRight', touch.rightHint, touch.stickRadius);
      for (const btn of touch.buttons) circle(`touch${btn.key}`, btn, btn.r);
    }
    return out;
  }

  layoutKillMessage() {
    if (this.killMsg) this.placeKillMessage(true);
  }

  applyKillMessageLook() {
    const m = this.killMsg;
    if (!m || !this.killMsgText) return;
    const alpha = messageAlpha(m.age);
    if (alpha === null) {
      this.clearKillMessage();
      return;
    }
    this.killMsgText
      .setAlpha(alpha)
      .setScale(popScale(m.age, { low: m.low, reduced: reducedEffects() }));
  }

  updateKillMessage(delta) {
    if (!this.killStreak) return;
    const dt = delta * (this.time.timeScale ?? 1);
    advanceStreak(this.killStreak, dt);
    if (!this.killMsg) return;
    this.killMsg.age += Math.min(dt, CFG.killMessage.maxStepMs);
    this.placeKillMessage();
    this.applyKillMessageLook();
  }

  clearKillMessage() {
    this.killMsg = null;
    this.killMsgSlot = null;
    this.killMsgText?.setVisible(false);
  }

  destroyKillMessage() {
    this.killMsgText?.destroy();
    this.killMsgText = null;
    this.killMsg = null;
  }

  destroyComboFx() {
    this.comboPopTween?.remove();
    this.comboBreakTimer?.remove(false);
    this.comboPopTween = null;
    this.comboBreakTimer = null;
    if (this.coinGlints) for (const glint of this.coinGlints) glint.destroy();
    this.coinGlints = [];
  }

  // ── Kill-burst shards ───────────────────────────────────────────────────
  // A pooled set of small square game objects that fly outward from a kill and
  // fade out. Simulated manually in updateKillShards() (called after the paused
  // guard in update()) so the effect freezes cleanly on pause / game over.

  initKillBurst() {
    this.killShards = [];
  }

  // Reuse an inactive shard, or grow the pool up to CFG.kill.maxShards. Returns
  // null when the cap is hit so a high-combo burst simply emits fewer shards
  // instead of leaking objects.
  getKillShard() {
    for (const shard of this.killShards) {
      if (!shard.active) return shard;
    }
    if (this.killShards.length >= CFG.kill.maxShards) return null;
    const shard = this.add
      .rectangle(0, 0, CFG.kill.shardSize, CFG.kill.shardSize, 0xffffff)
      .setDepth(KILL_SHARD_DEPTH)
      .setActive(false)
      .setVisible(false);
    this.killShards.push(shard);
    return shard;
  }

  spawnKillBurst(x, y, type) {
    const k = CFG.kill;
    const color = k.shardColors[type] ?? k.defaultColor;
    // Visual scaling is clamped at CFG.combo.effectScaleCap so shard count/size
    // stop growing past x8 even though the multiplier itself can reach x50.
    const step = Math.min(this.comboMultiplier, CFG.combo.effectScaleCap) - 1;
    const count = k.burstBaseCount + k.burstPerCombo * step;
    const size = k.shardSize + k.shardSizePerCombo * step;
    const shown = isLowQuality() ? Math.min(count, CFG.quality.low.shardsPerKill) : count;
    for (let i = 0; i < count; i++) {
      // Every shard is rolled, shown or not (Low, or a full pool), so both
      // qualities leave the seeded random stream in the same place.
      const angle = Math.random() * Math.PI * 2;
      const speed = Phaser.Math.FloatBetween(k.speedMin, k.speedMax);
      const shard = i < shown ? this.getKillShard() : null;
      if (!shard) continue;
      shard.vx = Math.cos(angle) * speed;
      shard.vy = Math.sin(angle) * speed;
      shard.life = k.lifespanMs;
      shard.maxLife = k.lifespanMs;
      shard.setPosition(x, y);
      shard.setFillStyle(color, 1);
      shard.setDisplaySize(size, size);
      shard.setAlpha(1);
      shard.setActive(true).setVisible(true);
    }
  }

  updateKillShards(delta) {
    if (!this.killShards) return;
    const dt = delta / 1000;
    const damp = Math.max(0, 1 - CFG.kill.drag * dt);
    for (const shard of this.killShards) {
      if (!shard.active) continue;
      shard.life -= delta;
      if (shard.life <= 0) {
        shard.setActive(false).setVisible(false);
        continue;
      }
      shard.x += shard.vx * dt;
      shard.y += shard.vy * dt;
      shard.vx *= damp;
      shard.vy *= damp;
      shard.setAlpha(shard.life / shard.maxLife);
    }
  }

  destroyKillShards() {
    if (!this.killShards) return;
    for (const shard of this.killShards) shard.destroy();
    this.killShards = [];
  }

  // ── Hit and kill FX (AF-0233) ───────────────────────────────────────────
  // Muzzle flash, impact sparks and the heavy-death ring. Three small pools, each
  // with its own cap (CFG.hitFx), separate from the kill shards. Plain fills and
  // strokes only (no tint, so Canvas draws them), nothing random, and none of it
  // exists in Low quality. Advanced in updateHitFx() after the paused guard.

  initHitFx() {
    this.hitMuzzle = [];
    this.hitSparks = [];
    this.hitRings = [];
    this.hitFxPeak = 0;
  }

  // One flash per fire event, at the spot the first bullet appears.
  spawnMuzzleFlash() {
    this.spawnMuzzleLight?.(); // AF-0365: its own gates (Low, reduce, 3 per second)
    if (isLowQuality() || !this.hitMuzzle) return;
    const f = CFG.hitFx.muzzle;
    const flash = acquire(this.hitMuzzle, f.max, () =>
      this.add
        .circle(0, 0, f.radius, f.color)
        .setDepth(HIT_FX_DEPTH)
        .setActive(false)
        .setVisible(false),
    );
    if (!flash) return;
    flash.life = f.lifeMs;
    flash
      .setPosition(
        this.player.sprite.x + Math.cos(this.aimAngle) * PLAYER_BULLET_OFFSET,
        this.player.sprite.y + Math.sin(this.aimAngle) * PLAYER_BULLET_OFFSET,
      )
      .setAlpha(f.alpha)
      .setActive(true)
      .setVisible(true);
  }

  // Non-lethal hit on a non-boss enemy: sparks fly the way the hit pushes it.
  spawnHitSparks(x, y, sourceX, sourceY) {
    if (isLowQuality() || !this.hitSparks) return;
    const c = CFG.hitFx.sparks;
    const count = sparkCount(this.enemies.countActive(true), c);
    const angles = sparkAngles(sourceX, sourceY, x, y, count, c.offsets);
    for (const angle of angles) {
      const spark = acquire(this.hitSparks, c.maxSparks, () =>
        this.add
          .rectangle(0, 0, c.size, c.size, c.color)
          .setDepth(HIT_FX_DEPTH)
          .setActive(false)
          .setVisible(false),
      );
      if (!spark) return;
      spark.vx = Math.cos(angle) * c.speed;
      spark.vy = Math.sin(angle) * c.speed;
      spark.life = c.lifeMs;
      spark.setPosition(x, y).setAlpha(1).setActive(true).setVisible(true);
    }
  }

  // Heavy death: one expanding ring on top of the kill shards.
  spawnDeathRing(x, y) {
    if (isLowQuality() || !this.hitRings) return;
    const r = CFG.hitFx.ring;
    const ring = acquire(this.hitRings, r.max, () =>
      this.add
        .circle(0, 0, r.startRadius)
        .setStrokeStyle(r.width, r.color)
        .setDepth(HIT_FX_DEPTH)
        .setActive(false)
        .setVisible(false),
    );
    if (!ring) return;
    ring.life = r.lifeMs;
    ring
      .setPosition(x, y)
      .setRadius(r.startRadius)
      .setAlpha(r.alpha)
      .setActive(true)
      .setVisible(true);
  }

  updateHitFx(delta) {
    if (!this.hitSparks) return;
    const dt = delta / 1000;
    const damp = Math.max(0, 1 - CFG.hitFx.sparks.drag * dt);
    const fade = (item, lifeMs, apply) => {
      if (!item.active) return;
      item.life -= delta;
      if (item.life <= 0) {
        item.setActive(false).setVisible(false);
        return;
      }
      apply(item, lifeMs - item.life);
    };
    for (const flash of this.hitMuzzle) {
      fade(flash, CFG.hitFx.muzzle.lifeMs, (f, age) =>
        f.setAlpha(CFG.hitFx.muzzle.alpha * (1 - age / CFG.hitFx.muzzle.lifeMs)),
      );
    }
    for (const spark of this.hitSparks) {
      fade(spark, CFG.hitFx.sparks.lifeMs, (sp, age) => {
        sp.x += sp.vx * dt;
        sp.y += sp.vy * dt;
        sp.vx *= damp;
        sp.vy *= damp;
        sp.setAlpha(1 - age / CFG.hitFx.sparks.lifeMs);
      });
    }
    for (const ring of this.hitRings) {
      fade(ring, CFG.hitFx.ring.lifeMs, (rg, age) => {
        const frame = ringFrame(age, CFG.hitFx.ring.lifeMs, CFG.hitFx.ring);
        rg.setRadius(frame.radius).setAlpha(frame.alpha);
      });
    }
    const live = liveCount(this.hitMuzzle) + liveCount(this.hitSparks) + liveCount(this.hitRings);
    if (live > this.hitFxPeak) this.hitFxPeak = live;
  }

  destroyHitFx() {
    for (const pool of [this.hitMuzzle, this.hitSparks, this.hitRings]) {
      if (pool) for (const item of pool) item.destroy();
    }
    this.hitMuzzle = [];
    this.hitSparks = [];
    this.hitRings = [];
  }

  // ── Pixel explosions (AF-0364, src/explosion.js) ────────────────────────
  // Bomber blasts, Plasma splashes and the boss death. Pooled flat squares and ring
  // strokes under CFG.explosion caps, drawn below telegraphs and enemy shots. Jitter
  // comes from the plan's local hash (counter + position), never the seeded random
  // stream, and ages advance by frame delta (no scene-clock deadline). Low and Reduce
  // effects shrink it (see planExplosion); it never changes damage.

  initExplosions() {
    this.explosionParts = [];
    this.explosionRings = [];
    this.explosionSerial = 0;
    this.explosionPeak = 0;
    this.explosionExtent = 0;
  }

  // One blast of `radius` px (the real damage radius) centred on x, y.
  spawnExplosion(x, y, radius, delayMs = 0) {
    if (!this.explosionParts || !this.game.renderer) return;
    if (delayMs === 0) this.spawnLightFlash('blast', x, y, radius);
    const c = CFG.explosion;
    const plan = planExplosion({
      x,
      y,
      radius,
      serial: this.explosionSerial++,
      low: isLowQuality(),
      reduced: reducedEffects(),
      delayMs,
    });
    for (const p of plan.particles) {
      const sq = acquire(this.explosionParts, c.maxParticles, () =>
        this.add
          .rectangle(0, 0, 1, 1, 0xffffff)
          .setDepth(c.depth)
          .setActive(false)
          .setVisible(false),
      );
      if (!sq) break;
      sq.plan = p;
      sq.age = -p.delayMs;
      sq.ox = x;
      sq.oy = y;
      sq.stage = -1;
      sq.setActive(true).setVisible(false);
    }
    for (const r of plan.rings) {
      const ring = acquire(this.explosionRings, c.maxRings, () =>
        this.add
          .circle(0, 0, 1)
          .setDepth(c.depth + 0.01)
          .setActive(false)
          .setVisible(false),
      );
      if (!ring) break;
      ring.plan = r;
      ring.age = -r.delayMs;
      ring.ox = x;
      ring.oy = y;
      ring.setStrokeStyle(r.width, r.color).setActive(true).setVisible(false);
    }
  }

  spawnBossExplosion(x, y) {
    for (const b of bossBlasts(x, y, CFG.boss.radius)) {
      this.spawnExplosion(b.x, b.y, b.radius, b.delayMs);
    }
  }

  updateExplosions(delta) {
    if (!this.explosionParts) return;
    for (const sq of this.explosionParts) {
      if (!sq.active) continue;
      sq.age += delta;
      const f = particleFrame(sq.plan, sq.age);
      if (!f) {
        if (sq.age >= sq.plan.lifeMs) sq.setActive(false).setVisible(false);
        continue;
      }
      if (f.color !== sq.stage) {
        sq.stage = f.color;
        sq.setFillStyle(sq.plan.colors[f.color], 1);
      }
      sq.setPosition(Math.round(sq.ox + f.dx), Math.round(sq.oy + f.dy));
      sq.setDisplaySize(f.size, f.size).setAlpha(f.alpha).setVisible(true);
      // Farthest drawn edge from the blast centre (read by the e2e radius check).
      const far = Math.hypot(sq.x - sq.ox, sq.y - sq.oy) + f.size / 2;
      if (far > this.explosionExtent) this.explosionExtent = far;
    }
    for (const ring of this.explosionRings) {
      if (!ring.active) continue;
      ring.age += delta;
      const f = ringFrameAt(ring.plan, ring.age);
      if (!f) {
        if (ring.age >= ring.plan.lifeMs) ring.setActive(false).setVisible(false);
        continue;
      }
      ring.setPosition(ring.ox, ring.oy).setRadius(f.radius).setAlpha(f.alpha).setVisible(true);
      const edge = f.radius + ring.plan.width / 2;
      if (edge > this.explosionExtent) this.explosionExtent = edge;
    }
    const live = liveCount(this.explosionParts) + liveCount(this.explosionRings);
    if (live > this.explosionPeak) this.explosionPeak = live;
  }

  // ── Light flashes (AF-0365) ─────────────────────────────────────────────
  // A soft additive glow (radial-gradient canvas texture, ADD blend) at the muzzle and
  // at blasts, pooled and capped, drawn under enemies, telegraphs and enemy shots. The
  // same ADD blend runs on WebGL and Canvas ('lighter'); the colour is baked into one
  // texture per colour, so Canvas's missing tint support is not needed. Ages advance
  // by frame delta; the 3-per-second window counts on `lightClock`, the sum of the
  // frame deltas (it stops while paused), not on a scene-clock deadline. Low quality
  // drops it, reduce effects drops shots and dims blasts. Nothing random.

  initLightFlashes() {
    this.lightGlows = [];
    this.lightClock = 0;
    this.lightLimiter = createFlashLimiter();
    this.lightStats = { started: 0, denied: 0, peak: 0, maxRadius: 0 };
  }

  lightTexture(color) {
    const key = `light-glow-${color.toString(16)}`;
    if (this.textures.exists(key)) return key;
    const size = 128;
    const tex = this.textures.createCanvas(key, size, size);
    const ctx = tex.getContext();
    const r = (color >> 16) & 255;
    const g = (color >> 8) & 255;
    const b = color & 255;
    const grad = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    grad.addColorStop(0, `rgba(${r},${g},${b},1)`);
    grad.addColorStop(0.35, `rgba(${r},${g},${b},0.45)`);
    grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
    tex.refresh();
    return key;
  }

  spawnMuzzleLight() {
    this.spawnLightFlash(
      'shot',
      this.player.sprite.x + Math.cos(this.aimAngle) * PLAYER_BULLET_OFFSET,
      this.player.sprite.y + Math.sin(this.aimAngle) * PLAYER_BULLET_OFFSET,
    );
  }

  spawnLightFlash(kind, x, y, radius = 0) {
    if (!this.lightGlows || !this.game.renderer) return;
    const plan = planFlash({ kind, radius, low: isLowQuality(), reduced: reducedEffects() });
    if (!plan) return;
    if (!this.lightLimiter.tryStart(kind, this.lightClock)) {
      this.lightStats.denied += 1;
      return;
    }
    const c = CFG.lightFlash;
    const glow = acquire(this.lightGlows, c.maxGlows, () =>
      this.add
        .image(0, 0, this.lightTexture(plan.color))
        .setDepth(c.depth)
        .setBlendMode(Phaser.BlendModes.ADD)
        .setActive(false)
        .setVisible(false),
    );
    if (!glow) return;
    glow.plan = plan;
    glow.age = 0;
    glow.setTexture(this.lightTexture(plan.color));
    glow.setPosition(x, y).setActive(true).setVisible(false);
    this.lightStats.started += 1;
    this.lightStats.maxRadius = Math.max(this.lightStats.maxRadius, plan.radius);
  }

  updateLightFlashes(delta) {
    if (!this.lightGlows) return;
    this.lightClock += delta;
    const canvas = this.game.renderer?.type === Phaser.CANVAS;
    for (const glow of this.lightGlows) {
      if (!glow.active) continue;
      glow.age += delta;
      const f = flashFrame(glow.plan, glow.age);
      if (!f) {
        glow.setActive(false).setVisible(false);
        continue;
      }
      glow
        .setDisplaySize(glow.plan.radius * 2 * f.scale, glow.plan.radius * 2 * f.scale)
        .setAlpha(glowAlpha(f.alpha, canvas))
        .setVisible(true);
    }
    const live = liveCount(this.lightGlows);
    if (live > this.lightStats.peak) this.lightStats.peak = live;
  }

  destroyLightFlashes() {
    if (this.lightGlows) for (const glow of this.lightGlows) glow.destroy();
    this.lightGlows = [];
  }

  // ── Colour splats (AF-0366, src/splat.js) ───────────────────────────────
  // Flat paint where an enemy dies, one colour per type. One pooled Graphics per splat,
  // drawn once at full colour (no tint, so Canvas draws it), faded through the object
  // alpha by frame delta. Depth CFG.splat.depth sits below everything but the backgrounds
  // (coins are depth 0, the poison puddle 2.5). At the cap the oldest is recycled. The
  // boss leaves none. Low quality keeps few small ones; reduce effects keeps fewer,
  // paler ones (it is a still decoration: no motion, no flash). Nothing random.

  initSplats() {
    this.splats = [];
    this.splatSerial = 0;
    this.splatPeak = 0;
  }

  spawnSplat(x, y, type) {
    if (!this.splats || !this.game.renderer) return;
    const low = isLowQuality();
    const reduced = reducedEffects();
    const plan = planSplat({ type, x, y, serial: this.splatSerial++, low, reduced });
    const cap = splatCap({ low, reduced });
    let gfx = null;
    if (liveCount(this.splats) < cap) {
      gfx = acquire(this.splats, CFG.splat.maxSplats, () =>
        this.add.graphics().setDepth(CFG.splat.depth).setActive(false).setVisible(false),
      );
    }
    if (!gfx) {
      // Full: recycle the oldest live one.
      for (const g of this.splats) if (g.active && (!gfx || g.age > gfx.age)) gfx = g;
    }
    if (!gfx) return;
    gfx.clear();
    gfx.fillStyle(plan.color, 1);
    for (const r of plan.rects) gfx.fillRect(r.x, r.y, r.w, r.h);
    gfx.plan = plan;
    gfx.age = 0;
    gfx.splatType = type;
    gfx.splatColor = plan.color;
    gfx.setAlpha(splatAlpha(plan, 0)).setActive(true).setVisible(true);
  }

  updateSplats(delta) {
    if (!this.splats) return;
    for (const g of this.splats) {
      if (!g.active) continue;
      g.age += delta;
      const a = splatAlpha(g.plan, g.age);
      if (a === null) {
        g.clear();
        g.setActive(false).setVisible(false);
        continue;
      }
      g.setAlpha(a);
    }
    const live = liveCount(this.splats);
    if (live > this.splatPeak) this.splatPeak = live;
  }

  // ── Shell casings (AF-0367, src/shell.js) ───────────────────────────────
  // One casing per trigger pull (called next to the muzzle flash, so a multi-pellet pull
  // or a twin-pulse pull is one and a burst salvo one per shot). Pooled flat rectangles
  // (no tint, so Canvas draws them) at depth CFG.shell.depth, under the coins, telegraphs,
  // enemies and shots. Motion and fade advance by frame delta; the throw is a local hash.
  // At the cap a new casing is skipped (the oldest settled ones are still fading).
  // Low keeps a few brief ones; reduce effects keeps fewer that drop and lie still.

  initShells() {
    this.shells = [];
    this.shellSerial = 0;
    this.shellPeak = 0;
  }

  ejectShell() {
    if (!this.shells || !this.game.renderer || !ejectsShell(this.weaponDef.id)) return;
    const low = isLowQuality();
    const reduced = reducedEffects();
    const serial = this.shellSerial++;
    if (liveCount(this.shells) >= shellCap({ low, reduced })) return;
    const plan = planShell({
      weaponId: this.weaponDef.id,
      x: this.player.sprite.x,
      y: this.player.sprite.y,
      aim: this.aimAngle,
      serial,
      low,
      reduced,
    });
    const rect = acquire(this.shells, CFG.shell.maxShells, () =>
      this.add
        .rectangle(0, 0, 1, 1, 0xffffff)
        .setDepth(CFG.shell.depth)
        .setActive(false)
        .setVisible(false),
    );
    if (!rect) return;
    rect.plan = plan;
    rect.st = shellState(plan);
    rect.weaponId = this.weaponDef.id;
    rect
      .setFillStyle(plan.color, 1)
      .setStrokeStyle(1, plan.edgeColor, 1)
      .setSize(plan.w, plan.h)
      .setActive(true);
    this.placeShell(rect);
  }

  placeShell(rect) {
    const st = rect.st;
    rect
      .setPosition(Math.round(st.x), Math.round(st.y - st.z))
      .setRotation(st.rot)
      .setAlpha(shellAlpha(rect.plan, st.age) ?? 0)
      .setVisible(true);
  }

  updateShells(delta) {
    if (!this.shells) return;
    const i = CFG.shell.inset;
    const bounds = { minX: i, maxX: this.arenaW - i, minY: i, maxY: this.arenaH - i };
    for (const rect of this.shells) {
      if (!rect.active) continue;
      stepShell(rect.st, delta, bounds);
      if (shellAlpha(rect.plan, rect.st.age) === null) {
        rect.setActive(false).setVisible(false);
        continue;
      }
      this.placeShell(rect);
    }
    const live = liveCount(this.shells);
    if (live > this.shellPeak) this.shellPeak = live;
  }

  // ── Super power (AF-0370, src/superPower.js) ────────────────────────────
  // A run-local bar filled by kills; when it is full, key E (or the touch ZAP button)
  // strikes the nearest enemies around the player with lightning. Nothing is saved: the bar
  // starts empty in every run and empties at game over. Not in the demo or the tutorial.
  // Targets are nearest first (no random); each bolt waits a staggered, negative age that
  // the frame delta (game time) counts up, so pause, hit-stop and game over freeze it.
  // Damage goes through damageEnemy (bosses: damageBoss with weak = false, capped). The
  // bolts are pooled flat squares (no tint), capped, fewer on Low, quieter with reduce
  // effects; the release uses one camera flash and shake through the fx helpers.

  superPowerOn() {
    return CFG.superPower.enabled && !this.demo && !this.tutorial;
  }

  initSuperPower() {
    this.power = { kills: 0, full: false, released: 0 };
    this.powerRequested = false;
    this.stormQueue = [];
    this.stormBolts = [];
    this.stormSerial = 0;
    this.stormStriking = false;
    this.stormStats = { bolts: 0, struck: 0, peak: 0, lastDamage: 0 };
  }

  consumePowerRequest() {
    const v = this.powerRequested;
    this.powerRequested = false;
    return v;
  }

  chargeSuperPower() {
    if (!this.power || !this.superPowerOn() || this.stormStriking) return;
    this.power.kills = addPowerKill(this.power.kills);
    this.power.full = powerIsFull(this.power.kills);
    this.refreshPowerHud();
  }

  // Fills the bar (test hook).
  fillSuperPower() {
    if (!this.power || !this.superPowerOn()) return false;
    this.power.kills = CFG.superPower.killsToFill;
    this.power.full = true;
    this.refreshPowerHud();
    return true;
  }

  resetSuperPower() {
    if (!this.power) return;
    this.power.kills = 0;
    this.power.full = false;
    this.stormQueue = [];
    for (const g of this.stormBolts) g.setActive(false).setVisible(false);
    this.refreshPowerHud();
  }

  // Releases a full bar on the enemies in range. With nothing in range it does nothing
  // (the bar stays full). Returns the number of targets queued.
  releaseSuperPower() {
    if (!this.power?.full || !this.superPowerOn() || this.gameOver || this.paused) return 0;
    if (this.stormQueue.length) return 0;
    const targets = pickTargets(this.player.sprite, this.enemies.getChildren());
    if (!targets.length) return 0;
    targets.forEach((enemy, n) => {
      this.stormQueue.push({ enemy, age: boltDelay(n), bossBolts: 0 });
    });
    this.power.kills = 0;
    this.power.full = false;
    this.power.released += 1;
    this.refreshPowerHud();
    flashCamera(this, CFG.superPower.flash.ms, CFG.superPower.flash.rgb);
    shakeCamera(this, CFG.superPower.flash.shake.ms, CFG.superPower.flash.shake.intensity);
    playSfx(this, 'bossPhase', 0.7);
    this.recordTestEvent('storm', { targets: targets.length });
    return targets.length;
  }

  // Advances queued bolts by game time and fades the drawn ones. Called after the pause,
  // hit-stop and tutorial-freeze returns in update().
  updateSuperPower(delta) {
    if (!this.stormQueue) return;
    const dt = delta * (this.time.timeScale ?? 1);
    if (this.stormQueue.length) {
      const queue = this.stormQueue;
      this.stormQueue = [];
      for (const item of queue) {
        item.age += dt;
        if (item.age >= 0) this.strikeStorm(item);
        else this.stormQueue.push(item);
      }
    }
    for (const g of this.stormBolts) {
      if (!g.active) continue;
      g.age += dt;
      const a = boltAlpha(g.plan, g.age);
      if (a === null) {
        g.clear();
        g.setActive(false).setVisible(false);
        continue;
      }
      g.setAlpha(a);
    }
    const live = liveCount(this.stormBolts);
    if (live > this.stormStats.peak) this.stormStats.peak = live;
  }

  strikeStorm(item) {
    const enemy = item.enemy;
    if (!enemy.active || enemy.dying) return;
    const x = enemy.x;
    const y = enemy.y;
    const isBoss = enemy.type === 'boss';
    const amount = boltDamage(enemy.type, item.bossBolts);
    if (amount <= 0) return;
    this.drawStormBolt(x, y);
    this.stormStats.struck += 1;
    this.stormStats.lastDamage = amount;
    // Reset in finally: a flag left on would make every later bomber blast harmless.
    this.stormStriking = true;
    try {
      if (isBoss) {
        item.bossBolts += 1;
        this.damageBoss(enemy, x, y, amount, false);
      } else {
        // A bolt from the sky ignores a shield's front: the source sits behind the enemy.
        const back = (enemy.facingAngle ?? 0) + Math.PI;
        this.damageEnemy(enemy, x + Math.cos(back) * 20, y + Math.sin(back) * 20, amount);
      }
    } finally {
      this.stormStriking = false;
    }
    // The boss is struck again, one bolt per stagger step, until its cap.
    if (isBoss && enemy.active && item.bossBolts < CFG.superPower.boss.maxBolts) {
      this.stormQueue.push({ enemy, age: boltDelay(1), bossBolts: item.bossBolts });
    }
  }

  drawStormBolt(x, y) {
    if (!this.game.renderer) return;
    const low = isLowQuality();
    const reduced = reducedEffects();
    const plan = planBolt({ x, y, serial: this.stormSerial++, low, reduced });
    let g = null;
    if (liveCount(this.stormBolts) < boltCap({ low })) {
      g = acquire(this.stormBolts, CFG.superPower.bolt.maxBolts, () =>
        this.add.graphics().setDepth(CFG.superPower.depth).setActive(false).setVisible(false),
      );
    }
    if (!g) {
      // Full: recycle the oldest live bolt.
      for (const o of this.stormBolts) if (o.active && (!g || o.age > g.age)) g = o;
    }
    if (!g) return;
    g.clear();
    const fill = (color, rects) => {
      if (!rects.length) return;
      g.fillStyle(color, 1);
      for (const r of rects) g.fillRect(r.x, r.y, r.w, r.h);
    };
    fill(plan.edgeColor, plan.edge);
    fill(plan.edgeColor, plan.impact);
    fill(plan.coreColor, plan.core);
    g.plan = plan;
    g.age = 0;
    g.setAlpha(boltAlpha(plan, 0)).setActive(true).setVisible(true);
    this.stormStats.bolts += 1;
  }

  // Bottom-centre bar: POWER label, the bar, and READY [E] (READY on touch) when full.
  createPowerHud(style) {
    const H = CFG.superPower.hud;
    this.powerBarBg = this.add
      .rectangle(0, 0, H.barWidth, H.barHeight, H.bgColor, H.bgAlpha)
      .setStrokeStyle(1, H.outlineColor, 0.8)
      .setOrigin(0.5)
      .setDepth(CFG.hud.depth);
    this.powerBarFill = this.add
      .rectangle(0, 0, H.barWidth, H.barHeight, H.fillColor)
      .setOrigin(0, 0.5)
      .setDepth(CFG.hud.depth + 0.1);
    this.powerLabel = this.add
      .text(0, 0, 'POWER', { ...style, fontSize: '11px', color: H.labelColor })
      .setOrigin(1, 0.5)
      .setDepth(CFG.hud.depth);
    this.powerHint = this.add
      .text(0, 0, '', { ...style, fontSize: '11px', color: H.readyLabelColor })
      .setOrigin(0, 0.5)
      .setDepth(CFG.hud.depth);
    const on = this.superPowerOn();
    for (const o of [this.powerBarBg, this.powerBarFill, this.powerLabel, this.powerHint]) {
      o.setVisible(on);
    }
  }

  layoutPowerHud() {
    if (!this.powerBarBg) return;
    const H = CFG.superPower.hud;
    const s = this.hudScale ?? 1;
    const bw = H.barWidth * s;
    const bh = H.barHeight * s;
    const cx = this.arenaW / 2;
    const cy = this.arenaH - H.bottomInset - 7 * s;
    this.powerBarBg.setSize(bw, bh).setPosition(cx, cy);
    this.powerBarFill.setPosition(cx - bw / 2, cy);
    this.powerLabel.setFontSize(`${11 * s}px`).setPosition(cx - bw / 2 - 6, cy);
    this.powerHint.setFontSize(`${11 * s}px`).setPosition(cx + bw / 2 + 6, cy);
    this.refreshPowerHud();
  }

  refreshPowerHud() {
    if (!this.powerBarFill || !this.power) return;
    const H = CFG.superPower.hud;
    const frac = fillFraction(this.power.kills);
    this.powerBarFill.setSize(
      Math.max(0.001, this.powerBarBg.width * frac),
      this.powerBarBg.height,
    );
    this.powerBarFill.setFillStyle(this.power.full ? H.readyColor : H.fillColor);
    this.powerLabel.setColor(this.power.full ? H.readyLabelColor : H.labelColor);
    this.powerHint.setText(this.power.full ? (this.touchMode ? 'READY' : 'READY [E]') : '');
  }

  superPowerSnapshot() {
    const p = this.power || { kills: 0, full: false, released: 0 };
    const btn = this.touch?.powerBtn;
    const bar = this.powerBarBg?.visible ? this.powerBarBg.getBounds() : null;
    return {
      on: this.superPowerOn(),
      kills: p.kills,
      max: CFG.superPower.killsToFill,
      full: p.full,
      released: p.released,
      queued: (this.stormQueue || []).length,
      bolts: liveCount(this.stormBolts || []),
      peak: this.stormStats?.peak || 0,
      started: this.stormStats?.bolts || 0,
      struck: this.stormStats?.struck || 0,
      lastDamage: this.stormStats?.lastDamage || 0,
      depth: CFG.superPower.depth,
      bar: bar ? { x: bar.x, y: bar.y, w: bar.width, h: bar.height } : null,
      hint: this.powerHint?.text || '',
      button:
        btn && this.touch.buttons.includes(btn)
          ? { x: btn.x, y: btn.y, r: btn.r, ready: this.touch.powerReady }
          : null,
    };
  }

  destroySuperPower() {
    if (this.stormBolts) for (const g of this.stormBolts) g.destroy();
    this.stormBolts = [];
    this.stormQueue = [];
  }

  destroyShells() {
    if (this.shells) for (const r of this.shells) r.destroy();
    this.shells = [];
  }

  destroySplats() {
    if (this.splats) for (const g of this.splats) g.destroy();
    this.splats = [];
  }

  destroyExplosions() {
    for (const pool of [this.explosionParts, this.explosionRings]) {
      if (pool) for (const item of pool) item.destroy();
    }
    this.explosionParts = [];
    this.explosionRings = [];
  }

  // ── Boss hit confirmation (AF-0235) ─────────────────────────────────────
  // A red pain ellipse on body hits while the shield is down (one object, a new hit
  // restarts it), a ring plus "xN" text (the hit's multiplier) on weak-point hits, nothing on shielded
  // non-weak hits. Pooled primitives and Text colour only (no tint, so Canvas draws
  // them), nothing random. Low quality keeps just the text, capped lower. Advanced
  // in updateBossHitFx() after the paused guard, so it freezes with the scene.

  initBossHitFx() {
    this.bossPain = null;
    this.bossWeakRings = [];
    this.bossMarkers = [];
    this.bossMarkerLastAt = -1e9;
    this.bossHitFxStats = { pain: 0, rings: 0, markers: 0, markerPeak: 0 };
  }

  bossHitConfirm(x, y, kind) {
    if (!this.bossWeakRings) return;
    const cues = bossHitCues({ hitWeak: kind === 'weak', shieldUp: kind === 'shield' });
    if (cues.pain) this.spawnBossPain(x, y);
    if (cues.ring) this.spawnBossWeakRing(x, y);
    if (cues.marker) this.spawnBossMarker(x, y);
  }

  spawnBossPain(x, y) {
    if (isLowQuality()) return;
    const c = CFG.boss.hitFx.pain;
    if (!this.bossPain) {
      this.bossPain = this.add
        .ellipse(0, 0, c.width, c.height, c.color)
        .setDepth(BOSS_HIT_FX_DEPTH)
        .setActive(false)
        .setVisible(false);
    }
    this.bossPain.life = c.lifeMs;
    this.bossPain.setPosition(x, y).setAlpha(c.alpha).setActive(true).setVisible(true);
    this.bossHitFxStats.pain += 1;
  }

  spawnBossWeakRing(x, y) {
    if (isLowQuality()) return;
    const r = CFG.boss.hitFx.ring;
    const ring = acquire(this.bossWeakRings, r.max, () => {
      // Dark outline wraps the white ring so it contrasts with the yellow node.
      const o = this.add
        .circle(0, 0, r.startRadius)
        .setStrokeStyle(r.width + r.outlineWidth, r.outlineColor)
        .setDepth(BOSS_HIT_FX_DEPTH)
        .setActive(false)
        .setVisible(false);
      o.inner = this.add
        .circle(0, 0, r.startRadius)
        .setStrokeStyle(r.width, r.color)
        .setDepth(BOSS_HIT_FX_DEPTH + 0.01)
        .setVisible(false);
      return o;
    });
    if (!ring) return;
    ring.life = r.lifeMs;
    for (const o of [ring, ring.inner]) {
      o.setPosition(x, y).setRadius(r.startRadius).setAlpha(r.alpha).setVisible(true);
    }
    ring.setActive(true);
    this.bossHitFxStats.rings += 1;
  }

  spawnBossMarker(x, y) {
    const c = CFG.boss.hitFx;
    const now = this.time.now;
    if (!markerAllowed(now, this.bossMarkerLastAt, c)) return;
    const m = c.marker;
    const text = acquire(this.bossMarkers, markerCap(isLowQuality(), c), () =>
      this.add
        .text(0, 0, '', {
          fontFamily: 'monospace',
          fontStyle: 'bold',
          fontSize: m.fontSize,
          color: m.color,
          stroke: m.stroke,
          strokeThickness: m.strokeThickness,
        })
        .setOrigin(0.5)
        .setDepth(BOSS_MARKER_DEPTH)
        .setActive(false)
        .setVisible(false),
    );
    if (!text) return;
    this.bossMarkerLastAt = now;
    const pos = markerPosition(x, y, this.scale?.width ?? CFG.arena.width, c);
    text.life = m.lifeMs;
    text.baseY = pos.y;
    text
      .setText(markerLabel(this.weakMarkerMult ?? CFG.boss.weakPoint.damageMult))
      .setPosition(pos.x, pos.y)
      .setAlpha(1)
      .setActive(true)
      .setVisible(true);
    this.bossHitFxStats.markers += 1;
    const live = liveCount(this.bossMarkers);
    if (live > this.bossHitFxStats.markerPeak) this.bossHitFxStats.markerPeak = live;
  }

  updateBossHitFx(delta) {
    if (!this.bossWeakRings) return;
    const c = CFG.boss.hitFx;
    const pain = this.bossPain;
    if (pain?.active) {
      pain.life -= delta;
      if (pain.life <= 0) pain.setActive(false).setVisible(false);
      else pain.setAlpha(c.pain.alpha * (pain.life / c.pain.lifeMs));
    }
    for (const ring of this.bossWeakRings) {
      if (!ring.active) continue;
      ring.life -= delta;
      if (ring.life <= 0) {
        ring.setActive(false).setVisible(false);
        ring.inner.setVisible(false);
        continue;
      }
      const t = 1 - ring.life / c.ring.lifeMs;
      const radius = c.ring.startRadius + (c.ring.endRadius - c.ring.startRadius) * t;
      const alpha = c.ring.alpha * (1 - t);
      ring.setRadius(radius).setAlpha(alpha);
      ring.inner.setRadius(radius).setAlpha(alpha);
    }
    for (const text of this.bossMarkers) {
      if (!text.active) continue;
      text.life -= delta;
      if (text.life <= 0) {
        text.setActive(false).setVisible(false);
        continue;
      }
      const f = markerFrame(c.marker.lifeMs - text.life, c);
      text.setY(text.baseY - f.rise).setAlpha(f.alpha);
    }
  }

  destroyBossHitFx() {
    this.bossPain?.destroy();
    this.bossPain = null;
    for (const ring of this.bossWeakRings || []) {
      ring.inner?.destroy();
      ring.destroy();
    }
    for (const text of this.bossMarkers || []) text.destroy();
    this.bossWeakRings = [];
    this.bossMarkers = [];
  }

  // ── Player-hit feedback (AF-0236) ───────────────────────────────────────
  // Non-fatal hit: four thin red edge strips (src/playerHitFx.js), under every
  // other object so they cannot hide an enemy or cover the HUD or touch controls.
  // Advanced in updatePlayerHitFx() after the paused guard. Fatal hit (no Phoenix):
  // a white-to-red disc and a ring on the player, driven by a scene tween because
  // update() returns early on gameOver; it ends before endGame's 400 ms delay.
  // Shield-absorbed hits never reach here. Primitives only, nothing random, and
  // Low quality creates neither.

  initPlayerHitFx() {
    this.hitTick = null;
    this.fatalBeat = null;
    this.playerHitFxStats = { ticks: 0, fatals: 0 };
  }

  playerHitConfirm() {
    if (!this.playerHitFxStats) return;
    const cue = playerHitCue({
      hp: this.player.hp,
      phoenix: this.phoenixCharges,
      demo: !!this.demo,
      tutorial: !!this.tutorial,
    });
    if (cue === 'none' || isLowQuality()) return;
    if (cue === 'tick') this.spawnHitTick();
    else this.spawnFatalBeat();
  }

  spawnHitTick() {
    const c = CFG.playerHitFx.tick;
    const rects = tickRects(this.arenaW, this.arenaH, c);
    if (!this.hitTick) {
      this.hitTick = rects.map(() =>
        this.add.rectangle(0, 0, 1, 1, c.color).setOrigin(0, 0).setDepth(c.depth).setVisible(false),
      );
      this.hitTick.life = 0;
    }
    this.hitTick.forEach((r, i) => {
      const g = rects[i];
      r.setPosition(g.x, g.y).setSize(g.w, g.h).setDisplaySize(g.w, g.h);
      r.setAlpha(c.alpha).setVisible(true);
    });
    this.hitTick.life = c.lifeMs;
    this.playerHitFxStats.ticks += 1;
  }

  updatePlayerHitFx(delta) {
    const strips = this.hitTick;
    if (!strips || strips.life <= 0) return;
    const c = CFG.playerHitFx.tick;
    strips.life -= delta;
    if (strips.life <= 0) {
      strips.life = 0;
      for (const r of strips) r.setVisible(false);
      return;
    }
    const alpha = tickFrame(c.lifeMs - strips.life, c).alpha;
    for (const r of strips) r.setAlpha(alpha);
  }

  spawnFatalBeat() {
    const c = CFG.playerHitFx.fatal;
    const { x, y } = this.player.sprite;
    const flash = this.add.circle(x, y, c.flashStartRadius, c.colorFrom).setDepth(c.depth);
    const ring = this.add
      .circle(x, y, c.ringStartRadius)
      .setStrokeStyle(c.ringWidth, c.colorFrom)
      .setDepth(c.depth + 0.01);
    this.fatalBeat = { flash, ring };
    this.playerHitFxStats.fatals += 1;
    const apply = (age) => {
      const f = fatalFrame(age, c);
      flash.setRadius(f.flashRadius).setFillStyle(f.color, f.flashAlpha);
      ring.setRadius(f.ringRadius).setStrokeStyle(c.ringWidth, f.color, f.ringAlpha);
    };
    apply(0);
    this.tweens.addCounter({
      from: 0,
      to: c.durationMs,
      duration: c.durationMs,
      onUpdate: (tween) => apply(tween.getValue()),
      onComplete: () => this.destroyPlayerHitFx(true),
    });
  }

  destroyPlayerHitFx(beatOnly = false) {
    if (this.fatalBeat) {
      this.fatalBeat.flash.destroy();
      this.fatalBeat.ring.destroy();
      this.fatalBeat = null;
    }
    if (beatOnly) return;
    for (const r of this.hitTick || []) r.destroy();
    this.hitTick = null;
  }

  dropCoinsForKill(x, y) {
    // Enemies during a boss fight (the boss's own minions) drop no coins;
    // the boss itself drops one big collectible coin instead (see payBossReward).
    // Tutorial spawns its own coins for the coin step, so kills drop none.
    if (this.bossActive || this.demo || this.tutorial) return;
    // Per-kill coins scale with the combo but are clamped at effectScaleCap so the
    // economy stays balanced while the multiplier can still climb to x50 for score.
    const comboBonus = Math.min(this.comboMultiplier, CFG.combo.effectScaleCap) - 1;
    const base = CFG.store.coinDropPerKillBase + comboBonus;
    // Deterministic fractional carry so coinDropMult pays its full average
    // (Math.round ate +20% at combo x1-x2). The carry is per-run, never saved.
    const raw = base * this.runtime.coinDropMult + this.coinCarry;
    let amount = Math.max(1, Math.floor(raw));
    this.coinCarry = raw - amount;
    if (this.runtime.luckyChance > 0 && Math.random() < this.runtime.luckyChance) {
      amount *= 2;
    }
    this.spawnCoins(x, y, amount);
  }

  spawnCoins(x, y, n) {
    for (let i = 0; i < n; i++) {
      const angle = Math.random() * Math.PI * 2;
      const sp = CFG.coin.dropSpeed * (0.6 + Math.random() * 0.8);
      const coin = this.add.circle(x, y, CFG.coin.radius, CFG.coin.color);
      coin.setStrokeStyle(1, 0xffffff, 0.4);
      this.physics.add.existing(coin);
      this.coins.add(coin);
      coin.body.setCircle(CFG.coin.radius);
      coin.body.setVelocity(Math.cos(angle) * sp, Math.sin(angle) * sp);
      coin.value = 1;
      coin.lifeMs = CFG.coin.lifetimeMs;
    }
  }

  // A single large coin carrying a coin value > 1 (boss reward). Collected like
  // any coin, but credits its full value at once.
  spawnBigCoin(x, y, value) {
    const r = CFG.coin.bigRadius;
    const coin = this.add.circle(x, y, r, CFG.coin.color);
    coin.setStrokeStyle(3, 0xffffff, 0.95).setDepth(3.5);
    this.physics.add.existing(coin);
    this.coins.add(coin);
    coin.body.setCircle(r);
    coin.value = value;
    const pulse = this.tweens.add({
      targets: coin,
      scale: { from: 0.8, to: 1.15 },
      yoyo: true,
      repeat: -1,
      duration: 500,
      ease: 'Sine.inOut',
    });
    coin.once('destroy', () => pulse.remove()); // AF-0285, as fireEnemyShot
  }

  onPlayerCoin(_playerSprite, coin) {
    const value = coin.value || 1;
    const { x: coinX, y: coinY } = coin;
    coin.destroy();
    // Tutorial coins are illustrative: count them for the step but don't touch
    // the real wallet or run total.
    if (this.tutorial) {
      playSfx(this, 'coin');
      this.tutorialCoins = (this.tutorialCoins || 0) + value;
      return;
    }
    this.coinsThisRun += value;
    Save.addToWallet(value);
    if (value > 1) playSfx(this, 'coinBig');
    else this.playCoinChain(coinX, coinY);
    if (value > 1) {
      this.showFloatingText(
        this.player.sprite.x,
        this.player.sprite.y - 30,
        `+${value} ¢`,
        '#ffd54f',
      );
    }
    this.updateHUD(this.time.now);
  }

  onPlayerHitEnemy(_playerSprite, enemy) {
    if (this.demo) return; // sandbox: contact does nothing, keep the monster alive
    // Tutorial: the player can't die and targets must survive contact so they
    // can only be destroyed by shooting (which drives the kill/combo steps).
    if (this.tutorial) return;
    if (this.time.now < this.player.invulnerableUntil) return;

    // The boss is never destroyed by contact; it just damages the player.
    const isBoss = enemy.type === 'boss';

    if (this.shieldActive) {
      if (!isBoss) {
        this.cleanupEnemyExtras(enemy);
        enemy.destroy();
      }
      this.shieldHitsRemaining -= 1;
      this.recordTestEvent('shieldBlock', { source: `contact:${enemy.type}` });
      playSfx(this, 'shieldBlock');
      this.player.invulnerableUntil = this.time.now + (isBoss ? CFG.boss.contactInvulnMs : 200);
      this.tweens.add({
        targets: this.shieldRing,
        alpha: { from: 0.3, to: 1 },
        scale: { from: 1.25, to: 1 },
        duration: 220,
        ease: 'Quad.out',
      });
      if (this.shieldHitsRemaining <= 0) {
        this.endShield();
      }
      this.maybeStartNextWave();
      return;
    }

    if (!isBoss) {
      this.cleanupEnemyExtras(enemy);
      enemy.destroy();
    }
    const contactDamage = this.getEnemyContactDamage(enemy.type);
    this.player.hp -= contactDamage;
    this.lastDamageSource = `contact:${enemy.type}`;
    this.recordTestEvent('damage', {
      source: this.lastDamageSource,
      amount: contactDamage,
      hp: this.player.hp,
      ...this.damageContext(),
    });
    this.bossHitTaken = true;
    this.breakCombo();
    playSfx(this, 'playerHit');
    this.player.invulnerableUntil =
      this.time.now + (isBoss ? CFG.boss.contactInvulnMs : CFG.player.hitFlashMs * 2);
    this.player.hitUntil = this.time.now + CFG.player.hitFlashMs;

    this.tweens.add({
      targets: this.player.sprite,
      alpha: 0.3,
      duration: CFG.player.hitFlashMs,
      yoyo: true,
      onComplete: () => {
        this.player.sprite.setAlpha(1);
        this.player.sprite.setScale(PLAYER_BODY_SCALE);
      },
    });

    shakeCamera(this, 120, 0.005);
    this.playerHitConfirm();

    if (this.player.hp <= 0) {
      if (this.phoenixCharges > 0) {
        this.phoenixCharges -= 1;
        this.player.hp = 1;
        this.tempModHpDebt = 0; // HP lost before a revive is never refunded
        this.tempModHpBonus = 0;
        this.phoenixBlast();
        this.activateShield();
        this.showFloatingText(
          this.player.sprite.x,
          this.player.sprite.y - 30,
          'PHOENIX',
          '#ffd54f',
        );
        this.maybeStartNextWave();
      } else {
        this.endGame();
      }
    } else {
      this.maybeStartNextWave();
    }
  }

  getEnemyContactDamage(type) {
    return CFG[type]?.contactDamage || CFG.enemy.contactDamage;
  }

  onPlayerHitEnemyProjectile(_playerSprite, projectile) {
    // While invulnerable (e.g. dashing), let projectiles pass through instead of
    // being consumed harmlessly, so dashing doesn't delete incoming shots.
    if (this.time.now < this.player.invulnerableUntil) return;
    projectile.destroy();
    this.damagePlayer(
      projectile.damage || CFG.enemyFireball.damage,
      `projectile:${projectile.sourceType || 'unknown'}`,
    );
  }

  onPlayerHitHazard(_playerSprite, hazard) {
    if (this.time.now < hazard.nextDamageAt) return;
    hazard.nextDamageAt = this.time.now + 650;
    this.damagePlayer(hazard.damage || 1, 'hazard:poison');
  }

  damagePlayer(amount, source = 'unknown') {
    if (this.demo || this.tutorial) return; // sandbox / tutorial: player is invulnerable
    if (this.time.now < this.player.invulnerableUntil) return;

    if (this.shieldActive) {
      this.shieldHitsRemaining -= 1;
      playSfx(this, 'shieldBlock');
      this.player.invulnerableUntil = this.time.now + 200;
      this.tweens.add({
        targets: this.shieldRing,
        alpha: { from: 0.3, to: 1 },
        scale: { from: 1.25, to: 1 },
        duration: 220,
        ease: 'Quad.out',
      });
      if (this.shieldHitsRemaining <= 0) {
        this.endShield();
      }
      return;
    }

    this.player.hp -= amount;
    this.lastDamageSource = source;
    this.recordTestEvent('damage', {
      source,
      amount,
      hp: this.player.hp,
      ...this.damageContext(),
    });
    this.bossHitTaken = true;
    this.breakCombo();
    playSfx(this, 'playerHit');
    this.player.invulnerableUntil = this.time.now + CFG.player.hitFlashMs * 2;
    this.player.hitUntil = this.time.now + CFG.player.hitFlashMs;

    this.tweens.add({
      targets: this.player.sprite,
      alpha: 0.3,
      duration: CFG.player.hitFlashMs,
      yoyo: true,
      onComplete: () => {
        this.player.sprite.setAlpha(1);
        this.player.sprite.setScale(PLAYER_BODY_SCALE);
      },
    });

    shakeCamera(this, 120, 0.005);
    this.playerHitConfirm();

    if (this.player.hp <= 0) {
      if (this.phoenixCharges > 0) {
        this.phoenixCharges -= 1;
        this.player.hp = 1;
        this.tempModHpDebt = 0; // HP lost before a revive is never refunded
        this.tempModHpBonus = 0;
        this.phoenixBlast();
        this.activateShield();
        this.showFloatingText(
          this.player.sprite.x,
          this.player.sprite.y - 30,
          'PHOENIX',
          '#ffd54f',
        );
      } else {
        this.endGame();
      }
    }
  }

  showFloatingText(x, y, text, color = '#ffffff') {
    const t = this.add
      .text(x, y, text, {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: '16px',
        color,
      })
      .setOrigin(0.5);
    this.tweens.add({
      targets: t,
      y: y - 40,
      alpha: 0,
      duration: 900,
      ease: 'Quad.out',
      onComplete: () => t.destroy(),
    });
  }

  endGame() {
    this.gameOver = true;
    this.tempModHpDebt = 0;
    this.tempModHpBonus = 0;
    this.recordTestEvent('gameOver', {
      wave: this.wave,
      score: this.score,
      cause: this.lastDamageSource || 'unknown',
    });
    this.cancelSlowMo();
    this.clearKillMessage?.();
    this.resetSuperPower?.();
    this.aimReticle?.hide();
    // Player can die mid-boss; stop the boss track so it doesn't ride into the menu.
    exitBossMusic(this);
    this.exitBossBackground();
    this.destroyBossNameEmblem();
    this.destroyBannerArt();
    if (this.boss) this.cancelBossAction(this.boss);
    playSfx(this, 'lose');
    this.player.sprite.setTexture(this.playerFrameKey(this.player.facing, 'death'));
    this.player.barrel.setVisible(false);
    this.physics.pause();
    if (this.shieldPickup) this.despawnShieldBonus();
    if (this.giftPickup) this.despawnGift();
    if (this.shieldActive) this.endShield();
    const { saved, summary, newAchievements: finalNew } = this.finalizeRun();
    // Flushed badges first (unlock order), then the final ones, de-duplicated.
    const newAchievements = [...new Set([...(this.unannouncedAchievements || []), ...finalNew])];
    this.time.delayedCall(CFG.playerHitFx.deathDelayMs, () => {
      this.scene.start('MainMenuScene', {
        gameOver: true,
        score: this.score,
        wave: this.wave,
        coinsEarned: this.coinsThisRun,
        walletSaved: saved.wallet,
        summary,
        newAchievements,
        cause: this.lastDamageSource,
      });
    });
  }

  // Builds the per-run summary, records the run into Save.stats, then evaluates
  // and persists any newly unlocked achievements. Coins are already credited live
  // during play, so persistCoins is false to avoid double-counting. `runEnded`
  // is false for a mid-run flush, which skips the run-end achievements.
  finalizeRun({ runEnded = true } = {}) {
    const summary = this.buildRunSummary();
    const saved = Save.recordRun({
      wave: this.wave,
      score: this.score,
      coinsEarned: this.coinsThisRun,
      persistCoins: false,
      runId: this.runId,
      longestCombo: summary.longestCombo,
      kills: summary.kills,
      bosses: summary.bosses,
    });
    const newAchievements = evaluateAchievements(
      { run: summary, stats: saved.stats, save: saved },
      saved.achievements,
      { runEnded },
    );
    if (newAchievements.length) Save.unlockAchievements(newAchievements);
    return { saved, summary, newAchievements };
  }

  // Best-effort checkpoint of the run when the page is hidden (tab switch, app
  // backgrounded, pagehide). Idempotent per run via this.runId, never touches the
  // wallet and never pauses the game. Not for the tutorial, demo, game over or an
  // exit already in progress.
  flushRun() {
    if (this.tutorial || this.demo || this.gameOver || this.leaving) return;
    const { newAchievements } = this.finalizeRun({ runEnded: false });
    if (!this.unannouncedAchievements) this.unannouncedAchievements = [];
    this.unannouncedAchievements.push(...newAchievements);
  }

  buildRunSummary() {
    const killsByType = this.runStats.killsByType;
    const kills = Object.values(killsByType).reduce((a, b) => a + b, 0);
    return {
      wave: this.wave,
      score: this.score,
      coinsEarned: this.coinsThisRun,
      durationMs: Math.max(0, this.time.now - this.runStats.startTime),
      killsByType,
      kills,
      bosses: this.runStats.bosses,
      longestCombo: this.runStats.longestCombo,
      shotsFired: this.runStats.shotsFired,
      shotsHit: this.runStats.shotsHit,
      bossNoHit: this.runStats.bossNoHit,
    };
  }

  payWaveClearBonus() {
    if (this.wave < 1) return;
    const bonus = CFG.store.waveClearBase + CFG.store.waveClearPerWave * this.wave;
    let amount = Math.max(1, Math.round(bonus * this.runtime.coinDropMult));
    if (this.runtime.luckyChance > 0 && Math.random() < this.runtime.luckyChance) {
      amount *= 2;
    }
    this.coinsThisRun += amount;
    Save.addToWallet(amount);
    this.showFloatingText(
      this.player.sprite.x,
      this.player.sprite.y - 40,
      `+${amount} ¢`,
      '#ffd54f',
    );
    this.updateHUD(this.time.now);
  }

  maybeDecayCombo(time) {
    if (this.comboMultiplier > 1 && time - this.lastKillAt > this.runtime.comboResetMs) {
      this.breakCombo();
    }
  }

  // Reset the kill-streak multiplier, with a short "deflate" cue if a combo was lost.
  breakCombo() {
    if (this.comboMultiplier > 1) {
      playSfx(this, 'comboBreak');
      this.flashComboBreak();
    }
    this.comboMultiplier = 1;
    this.hudCombo?.setAlpha(1);
  }

  // Time left before the combo resets. Measured from the freeze start while
  // frozen (pause), so it is exact there; hit-stop and slow-mo stop the clock.
  comboMsLeft() {
    return Math.max(
      0,
      Math.round(
        this.runtime.comboResetMs - ((this.freezeStartedAt ?? this.time.now) - this.lastKillAt),
      ),
    );
  }

  // ── Reduce effects and hit-stop (AF-0237) ───────────────────────────────
  // Every shake and flash goes through src/fx.js so Save.settings.reduceEffects (or the
  // ?reduceEffects= URL override) covers them. Hit-stop (src/hitStop.js) freezes the
  // Clock and the Arcade step for CFG.hitStop.frames updates on tank, shielded, bomber
  // and boss-shield kills; it is skipped for crowds, the demo, the tutorial and while
  // paused, over, reduced or in slow-mo, and cancelSlowMo() always restores time.

  initHitStop() {
    this.hitStop = createHitStop({
      cfg: CFG.hitStop,
      host: {
        getScales: () => ({
          clock: this.time.timeScale,
          world: this.physics.world.timeScale,
        }),
        setScales: ({ clock, world }) => {
          this.time.timeScale = clock;
          const w = this.physics.world;
          w.timeScale = world;
          // Drop the time the frozen step collected, so restoring does not catch up.
          if (world === 1) w._elapsed = 0;
        },
      },
    });
  }

  // Drop the whole arena into slow motion for CFG.bulletTime.durationMs (real time)
  // to punch up the boss kill. Slows both the Clock (this.time.timeScale, drives AI
  // cooldowns / spawn timers) and the Arcade physics step (this.physics.world.timeScale
  // > 1 = slower, drives all body movement). Restored via a wall-clock timer since the
  // Clock is slowed while it runs. Never fires when another system owns the game's time
  // state; a fresh trigger restarts any in-flight burst.
  triggerSlowMo() {
    if (this.demo || this.tutorial || this.paused || this.gameOver || this.cheatPromptActive) {
      return;
    }
    // Reduce effects: no time dilation, only the dimmed flash that marks the kill.
    if (!slowMoAllowed(reducedEffects())) {
      flashCamera(this, 160, [90, 140, 220], true);
      return;
    }
    // A hit-stop in flight hands time over: restore it, then slow-mo takes its own scales.
    this.hitStop?.cancel();
    const s = CFG.bulletTime.scale;
    if (this.slowMoTimer != null) globalThis.clearTimeout(this.slowMoTimer);
    this.slowMoActive = true;
    this.time.timeScale = s;
    this.physics.world.timeScale = 1 / s;
    flashCamera(this, 160, [90, 140, 220], true);
    this.slowMoTimer = globalThis.setTimeout(() => this.endSlowMo(), CFG.bulletTime.durationMs);
  }

  // Restore real-time playback.
  endSlowMo() {
    if (!this.slowMoActive) return;
    this.slowMoActive = false;
    this.slowMoTimer = null;
    this.time.timeScale = 1;
    this.physics.world.timeScale = 1;
  }

  // Force real-time playback immediately — used by the paths that own the game's
  // time state (pause, cheat, death, exit, wave jump, shutdown) so a slowed Clock or
  // physics step can never leak into a menu, transition, or the next run.
  cancelSlowMo() {
    this.hitStop?.cancel();
    if (this.slowMoTimer != null) {
      globalThis.clearTimeout(this.slowMoTimer);
      this.slowMoTimer = null;
    }
    this.slowMoActive = false;
    // Called from the scene SHUTDOWN handler, by which point Phaser may have already
    // torn down the clock / physics world — guard so teardown never throws and
    // strands the scene transition.
    if (this.time) this.time.timeScale = 1;
    if (this.physics?.world) this.physics.world.timeScale = 1;
  }

  togglePause() {
    // AF-0172: the run is over (death delay) or already leaving; pausing would
    // freeze the pending game-over transition under a PAUSED overlay. Un-pausing
    // stays allowed so a run can never be left stuck paused.
    if ((this.gameOver || this.leaving) && !this.paused) return;
    this.cancelSlowMo();
    this.paused = !this.paused;
    this.touch?.setPaused(this.paused);
    this.killMsgText?.setVisible(!this.paused && !!this.killMsg); // not under the pause menu
    if (this.paused) this.aimReticle?.hide();
    if (this.paused) {
      this.beginFreeze();
      this.physics.pause();
      this.time.paused = true;
      this.tweens.pauseAll();
      this.setPauseMenuVisible(true);
    } else {
      this.physics.resume();
      this.time.paused = false;
      this.tweens.resumeAll();
      this.endFreeze();
      this.setPauseMenuVisible(false);
      // AF-0280: the tracks kept playing while the music timers were frozen;
      // restart a track that ended and reschedule from the real position.
      syncMusic(this);
      // AF-0170: a Space that activated RESUME (or was held through a P/Esc
      // resume) is still a pending dash edge; consume it so it is not a dash.
      Phaser.Input.Keyboard.JustDown(this.keys.dash);
    }
  }

  // Touch only: turning to portrait or hiding the game stops the loop while
  // `time.now` keeps counting, so pause the run to freeze its timers (AF-0213).
  watchTouchInterrupts() {
    if (!this.touchMode) return;
    this.game.events.on(ORIENTATION_PORTRAIT_EVENT, this.onTouchInterrupt, this);
    this.game.events.on(Phaser.Core.Events.HIDDEN, this.onTouchInterrupt, this);
  }

  unwatchTouchInterrupts() {
    this.game.events.off(ORIENTATION_PORTRAIT_EVENT, this.onTouchInterrupt, this);
    this.game.events.off(Phaser.Core.Events.HIDDEN, this.onTouchInterrupt, this);
  }

  // Only ever pauses; the player resumes from the pause menu.
  onTouchInterrupt() {
    if (this.paused || this.gameOver || this.leaving) return;
    if (this.tutorial || this.demo || this.cheatPromptActive) return;
    this.togglePause();
  }

  // Phaser's Clock keeps advancing `time.now` while paused, so the absolute
  // shield and gift deadlines would drain during a pause or the cheat prompt.
  // The first freeze records its start; the matching unfreeze shifts both
  // deadlines by the whole frozen span (AF-0070).
  beginFreeze() {
    if (this.freezeStartedAt === null) this.freezeStartedAt = this.time.now;
  }

  endFreeze() {
    if (this.freezeStartedAt === null) return;
    const d = Math.max(0, this.time.now - this.freezeStartedAt);
    this.freezeStartedAt = null;
    if (this.shieldActive) this.shieldEndsAt += d;
    if (this.tempMod) this.tempModEndsAt += d;
    // Only maybeDecayCombo reads lastKillAt, so the combo window freezes too (AF-0080).
    this.lastKillAt += d;
    // AF-0345: the game-over "Time" is active play, so the frozen span (pause menu,
    // touch auto-pause, cheat prompt) is not part of the run. Demo and tutorial
    // never set startTime and have no summary.
    if (this.runStats && !this.demo && !this.tutorial) this.runStats.startTime += d;
  }

  // Restart the run from the pause menu. The physics world and time Clock are
  // reused across scene.start(), so their paused flags must be cleared first —
  // otherwise the fresh run boots paused and wave-spawn timers never fire.
  restartRun() {
    this.leaveRun('GameScene');
  }

  // Builds the in-game pause menu (Resume / Restart / Settings / Quit) plus an
  // inline audio-settings sub-panel. Everything is created hidden and laid out
  // from the live arena size in layoutPauseMenu(); shown via setPauseMenuVisible.
  buildPauseMenu(style) {
    const pcfg = CFG.pause;
    this.pauseView = 'menu';
    this.pauseIndex = 0;
    this.pauseObjects = [];

    const add = (obj) => {
      obj.setDepth(pcfg.depth).setVisible(false);
      this.pauseObjects.push(obj);
      return obj;
    };

    // Full-canvas dim backdrop; interactive so taps behind the buttons are
    // swallowed instead of reaching the arena (matters on touch).
    this.pauseBackdrop = add(
      this.add
        .rectangle(0, 0, this.arenaW, this.arenaH, 0x000000, pcfg.backdropAlpha)
        .setOrigin(0)
        .setInteractive(),
    );

    this.pauseTitle = add(
      this.add
        .text(0, 0, 'PAUSED', { ...style, fontSize: '34px', color: '#ffffff' })
        .setOrigin(0.5),
    );

    this.pauseButtons = [
      { label: 'RESUME', action: () => this.togglePause() },
      { label: 'RESTART RUN', action: () => this.restartRun() },
      { label: 'SETTINGS', action: () => this.openPauseSettings() },
      { label: 'QUIT TO MENU', action: () => this.exitToMainMenu() },
    ];

    this.pauseButtonViews = this.pauseButtons.map((def, index) => {
      const bg = add(this.add.graphics());
      const frame = addButtonFrame(this);
      if (frame) add(frame);
      prepareButtonFrames(this, pcfg.buttonWidth, pcfg.buttonHeight, pcfg.accent);
      const label = add(
        this.add.text(0, 0, def.label, { ...style, fontSize: '22px' }).setOrigin(0, 0.5),
      );
      const zone = add(
        this.add
          .zone(0, 0, pcfg.buttonWidth, pcfg.buttonHeight)
          .setOrigin(0)
          .setInteractive({ useHandCursor: true })
          .on('pointerover', () => this.selectPauseButton(index))
          .on('pointerdown', () => this.activatePauseButton(index)),
      );
      return { bg, frame, label, zone };
    });

    this.pauseHint = add(
      this.add
        .text(
          0,
          0,
          this.touchMode
            ? 'tap an option   •   || to resume'
            : '↑/↓ + Enter   •   click   •   P / Esc resume',
          {
            ...style,
            fontSize: '12px',
            color: '#cccccc',
          },
        )
        .setOrigin(0.5),
    );

    // Inline settings sub-panel: Music + Sound toggles and a Back row. Each row is
    // a label + value text + a tappable zone; visible only while pauseView is
    // 'settings'.
    const makeSettingRow = (rowIndex, onClick) => {
      const label = add(this.add.text(0, 0, '', { ...style, fontSize: '20px' }).setOrigin(0, 0.5));
      const value = add(this.add.text(0, 0, '', { ...style, fontSize: '20px' }).setOrigin(1, 0.5));
      const zone = add(
        this.add
          .zone(0, 0, pcfg.buttonWidth, pcfg.buttonHeight)
          .setOrigin(0)
          .setInteractive({ useHandCursor: true })
          .on('pointerover', () => {
            this.pauseIndex = rowIndex;
            this.refreshPauseMenu();
          })
          .on('pointerdown', onClick),
      );
      return { label, value, zone };
    };
    this.pauseSettingsTitle = add(
      this.add
        .text(0, 0, 'SETTINGS', { ...style, fontSize: '22px', color: '#ffd54f' })
        .setOrigin(0.5),
    );
    this.pauseMusicRow = makeSettingRow(0, () => this.togglePauseMusic());
    this.pauseSfxRow = makeSettingRow(1, () => this.togglePauseSfx());
    this.pauseBackRow = makeSettingRow(2, () => this.closePauseSettings());

    this.layoutPauseMenu();
  }

  // Repositions every pause-menu object from the live arena size. Called from
  // layoutHud() so the menu recenters on a mobile rotate / fullscreen toggle.
  layoutPauseMenu() {
    if (!this.pauseObjects) return;
    const pcfg = CFG.pause;
    const cx = this.arenaW / 2;
    const cy = this.arenaH / 2;
    const left = cx - pcfg.buttonWidth / 2;

    this.pauseBackdrop?.setSize(this.arenaW, this.arenaH);
    this.pauseBackdrop?.setPosition(0, 0);
    this.pauseTitle?.setPosition(cx, cy + pcfg.titleOffsetY);

    const rowTop = (i) => cy + pcfg.firstButtonOffsetY + i * (pcfg.buttonHeight + pcfg.buttonGap);
    this.pauseButtonViews?.forEach((view, i) => {
      const top = rowTop(i);
      view.label.setPosition(left + 24, top + pcfg.buttonHeight / 2);
      view.zone.setPosition(left, top);
    });
    this.pauseHint?.setPosition(cx, rowTop(this.pauseButtons.length - 1) + pcfg.buttonHeight + 26);

    // Settings sub-panel rows share the same column geometry as the buttons.
    this.pauseSettingsTitle?.setPosition(cx, cy + pcfg.titleOffsetY + 56);
    const settingRows = [this.pauseMusicRow, this.pauseSfxRow, this.pauseBackRow];
    settingRows.forEach((row, i) => {
      if (!row) return;
      const top = rowTop(i);
      const midY = top + pcfg.buttonHeight / 2;
      row.label.setPosition(left + 24, midY);
      row.value.setPosition(left + pcfg.buttonWidth - 24, midY);
      row.zone.setPosition(left, top);
    });

    if (this.pauseObjects.some((o) => o.visible)) this.refreshPauseMenu();
  }

  setPauseMenuVisible(visible) {
    if (visible) {
      this.pauseView = 'menu';
      this.pauseIndex = 0;
      this.refreshPauseMenu();
    } else {
      for (const obj of this.pauseObjects) {
        obj.setVisible(false);
        obj.input && obj.disableInteractive();
      }
    }
  }

  // Shows the rows for the current pauseView and repaints button highlights and
  // setting values. The single source of truth for pause-overlay visuals.
  refreshPauseMenu() {
    const inMenu = this.pauseView === 'menu';

    this.pauseBackdrop.setVisible(true).setInteractive();
    this.pauseTitle.setVisible(inMenu);
    this.pauseHint.setVisible(inMenu);

    this.pauseButtonViews.forEach((view, i) => {
      view.label.setVisible(inMenu);
      view.bg.setVisible(inMenu);
      view.frame?.setVisible(inMenu);
      view.zone.setVisible(inMenu);
      if (inMenu) view.zone.setInteractive({ useHandCursor: true });
      else view.zone.disableInteractive();
      if (inMenu) this.drawPauseButton(i, i === this.pauseIndex);
    });

    this.pauseSettingsTitle.setVisible(!inMenu);
    const rows = [this.pauseMusicRow, this.pauseSfxRow, this.pauseBackRow];
    const settings = Save.get().settings || {};
    const labels = [
      ['MUSIC', settings.musicEnabled !== false ? 'ON' : 'OFF'],
      ['SOUND', settings.sfxEnabled !== false ? 'ON' : 'OFF'],
      ['‹ BACK', ''],
    ];
    rows.forEach((row, i) => {
      const [labelText, valueText] = labels[i];
      const selected = !inMenu && i === this.pauseIndex;
      row.label.setText(labelText).setVisible(!inMenu);
      row.label.setColor(selected ? '#ffffff' : '#bbbbbb');
      row.value.setText(valueText).setColor(valueText === 'ON' ? '#69f0ae' : '#ff8a80');
      row.value.setVisible(!inMenu && valueText !== '');
      row.zone.setVisible(!inMenu);
      if (!inMenu) row.zone.setInteractive({ useHandCursor: true });
      else row.zone.disableInteractive();
    });
  }

  // Draws a single pause button (selected = accent caret + selected frame +
  // brighter label), mirroring MainMenuScene.selectAction.
  drawPauseButton(index, selected) {
    const pcfg = CFG.pause;
    const view = this.pauseButtonViews[index];
    const w = pcfg.buttonWidth;
    const h = pcfg.buttonHeight;
    const x = this.arenaW / 2 - w / 2;
    const top = this.arenaH / 2 + pcfg.firstButtonOffsetY + index * (h + pcfg.buttonGap);
    view.bg.clear();
    // Whole pixels: the arena centre can fall on a half pixel on a phone.
    view.frame?.setPosition(Math.round(x) - FRAME_OUTSET, Math.round(top) - FRAME_OUTSET);
    const spec = { width: w, height: h, color: pcfg.accent, selected };
    // Graphics button only when the frame art is missing.
    if (!showButtonFrame(this, view.frame, spec)) {
      view.bg.fillStyle(0x101710, selected ? 0.96 : 0.82);
      view.bg.fillRoundedRect(x, top, w, h, 8);
      view.bg.lineStyle(selected ? 4 : 2, pcfg.accent, 1);
      view.bg.strokeRoundedRect(x, top, w, h, 8);
    }
    if (selected) {
      view.bg.fillStyle(pcfg.accent, 1);
      view.bg.fillTriangle(x - 14, top + h / 2, x - 3, top + h / 2 - 7, x - 3, top + h / 2 + 7);
    }
    view.label.setColor(selected ? '#ffffff' : '#dddddd');
  }

  selectPauseButton(index) {
    const next = Phaser.Math.Wrap(index, 0, this.pauseButtons.length);
    if (next !== this.pauseIndex) playSfx(this, 'uiMove');
    this.pauseIndex = next;
    this.pauseButtonViews.forEach((_, i) => {
      this.drawPauseButton(i, i === this.pauseIndex);
    });
  }

  activatePauseButton(index) {
    playSfx(this, 'uiConfirm');
    this.pauseButtons[index]?.action();
  }

  // Keyboard navigation shared by both pause views. Row count depends on the view
  // (4 menu buttons vs. 3 settings rows).
  movePauseSelection(delta) {
    const count = this.pauseView === 'menu' ? this.pauseButtons.length : 3;
    const next = Phaser.Math.Wrap(this.pauseIndex + delta, 0, count);
    if (next !== this.pauseIndex) playSfx(this, 'uiMove');
    this.pauseIndex = next;
    this.refreshPauseMenu();
  }

  activatePauseSelection() {
    if (this.pauseView === 'menu') {
      this.activatePauseButton(this.pauseIndex);
      return;
    }
    // Settings rows: each handler plays its own SFX (toggle confirm / back cancel).
    [() => this.togglePauseMusic(), () => this.togglePauseSfx(), () => this.closePauseSettings()][
      this.pauseIndex
    ]?.();
  }

  openPauseSettings() {
    this.pauseView = 'settings';
    this.pauseIndex = 0;
    this.refreshPauseMenu();
  }

  closePauseSettings() {
    playSfx(this, 'uiCancel');
    this.pauseView = 'menu';
    this.pauseIndex = 0;
    this.refreshPauseMenu();
  }

  togglePauseMusic() {
    const enabled = Save.get().settings?.musicEnabled !== false;
    Save.setMusicEnabled(!enabled);
    syncMusic(this);
    this.refreshPauseMenu();
  }

  togglePauseSfx() {
    const enabled = Save.get().settings?.sfxEnabled !== false;
    Save.setSfxEnabled(!enabled);
    // Audible confirmation when turning sound on (playSfx is a no-op when off).
    playSfx(this, 'uiConfirm');
    this.refreshPauseMenu();
  }

  // A quit has no summary: explicit data, because a bare scene.start keeps the
  // menu's previous game-over data (AF-0277).
  exitToMainMenu() {
    this.leaveRun('MainMenuScene', { gameOver: false });
  }

  // Shared, once-only exit for RESTART RUN and QUIT TO MENU (pause buttons can
  // fire twice in a frame via pointer + keyboard). Records the run like death
  // does (stats + achievements); the coins are already in the wallet. A
  // tutorial or demo is not a real run and writes nothing.
  leaveRun(nextSceneKey, data) {
    if (this.leaving || this.gameOver) return;
    this.leaving = true;
    this.cancelSlowMo();
    this.input.setDefaultCursor('default');
    this.freezeStartedAt = null;
    this.paused = false;
    this.cheatPromptActive = false;
    this.physics.resume();
    this.time.paused = false;
    this.tweens.resumeAll();
    if (!this.tutorial && !this.demo) this.finalizeRun();
    // No data at all (RESTART RUN) stays a bare start, which keeps the start wave.
    if (data === undefined) this.scene.start(nextSceneKey);
    else this.scene.start(nextSceneKey, data);
  }

  scheduleNextShieldBonus() {
    if (this.gameOver || this.tutorial) return;
    const delay = Phaser.Math.Between(
      CFG.shieldBonus.spawnDelayMinMs,
      CFG.shieldBonus.spawnDelayMaxMs,
    );
    this.time.delayedCall(delay, () => this.spawnShieldBonus());
  }

  // Random pickup spawn point. Desktop: exactly one x then one y Between call.
  // Touch: rerolls (capped) away from the on-screen controls / MENU button.
  rollPickupSpot(pad, radius) {
    const roll = () => ({
      x: Phaser.Math.Between(pad, this.arenaW - pad),
      y: Phaser.Math.Between(pad, this.arenaH - pad),
    });
    const first = roll();
    return this.touch ? this.touch.clearSpot(first, roll, radius + PICKUP_CLEARANCE) : first;
  }

  spawnShieldBonus() {
    if (this.gameOver) return;
    if (this.shieldPickup) return;

    const pad = CFG.shieldBonus.edgePadding;
    const { x, y } = this.rollPickupSpot(pad, CFG.shieldBonus.outerRadius);

    const points = this.buildStarPoints(
      CFG.shieldBonus.outerRadius,
      CFG.shieldBonus.innerRadius,
      5,
    );
    const star = this.add.polygon(x, y, points, CFG.shieldBonus.color);
    star.setStrokeStyle(2, 0xffffff, 0.8);
    this.physics.add.existing(star);
    // The points are centred on 0,0 and Phaser draws a polygon at points minus
    // displayOrigin, so a zero origin keeps the art, the rotate/scale pivot and the
    // body all on x,y. Body position is pos + scale * (offset - displayOrigin), so
    // the circle needs offset -R to be centred on the star (AF-0249).
    const R = CFG.shieldBonus.outerRadius;
    star.setDisplayOrigin(0, 0);
    star.body.setCircle(R, -R, -R);
    star.body.setImmovable(true);

    star.pulseTween = this.tweens.add({
      targets: star,
      scale: { from: 0.9, to: 1.15 },
      duration: 600,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    star.rotateTween = this.tweens.add({
      targets: star,
      angle: 360,
      duration: 3000,
      repeat: -1,
    });

    this.shieldPickup = star;

    this.shieldPickupOverlap = this.physics.add.overlap(
      this.player.sprite,
      star,
      this.pickupShieldBonus,
      null,
      this,
    );

    this.shieldWarnEvent = this.time.delayedCall(
      CFG.shieldBonus.lifetimeMs - CFG.shieldBonus.warnLastMs,
      () => {
        if (!this.shieldPickup) return;
        this.tweens.add({
          targets: this.shieldPickup,
          alpha: { from: 1, to: 0.25 },
          duration: 180,
          yoyo: true,
          repeat: -1,
        });
      },
    );

    this.shieldDespawnEvent = this.time.delayedCall(CFG.shieldBonus.lifetimeMs, () => {
      this.despawnShieldBonus();
      this.scheduleNextShieldBonus();
    });
  }

  pickupShieldBonus(_playerSprite, pickup) {
    if (!this.shieldPickup || pickup !== this.shieldPickup) return;

    this.clearShieldPickupTimers();
    this.shieldPickup.pulseTween?.stop();
    this.shieldPickup.rotateTween?.stop();
    this.shieldPickup.destroy();
    this.shieldPickup = null;
    playSfx(this, 'shieldPickup');
    this.recordTestEvent('pickup', { kind: 'shield' });
    this.tutorialShieldGot = true;

    this.activateShield(true);
    this.scheduleNextShieldBonus();
  }

  despawnShieldBonus() {
    if (!this.shieldPickup) return;
    this.clearShieldPickupTimers();
    this.shieldPickup.pulseTween?.stop();
    this.shieldPickup.rotateTween?.stop();
    this.shieldPickup.destroy();
    this.shieldPickup = null;
  }

  clearShieldPickupTimers() {
    if (this.shieldDespawnEvent) {
      this.shieldDespawnEvent.remove(false);
      this.shieldDespawnEvent = null;
    }
    if (this.shieldWarnEvent) {
      this.shieldWarnEvent.remove(false);
      this.shieldWarnEvent = null;
    }
    if (this.shieldPickupOverlap) {
      this.shieldPickupOverlap.destroy();
      this.shieldPickupOverlap = null;
    }
  }

  activateShield(fromPickup = false) {
    this.shieldActive = true;
    this.shieldFromPickup = fromPickup;
    this.shieldHitsRemaining = CFG.shieldBonus.maxHits;
    this.shieldEndsAt = this.time.now + CFG.shieldBonus.durationMs;

    if (this.shieldRing) this.shieldRing.destroy();
    const ringRadius = Math.max(18, CFG.player.radius) + CFG.shieldBonus.ringRadiusPad;
    this.shieldRing = this.add.circle(this.player.sprite.x, this.player.sprite.y, ringRadius);
    this.shieldRing.setStrokeStyle(CFG.shieldBonus.ringWidth, CFG.shieldBonus.ringColor, 0.9);
    this.shieldRing.setFillStyle();
    this.shieldIcon.setVisible(true);
    this.shieldHud.setVisible(true);

    this.tweens.add({
      targets: this.shieldRing,
      scale: { from: 1.8, to: 1 },
      alpha: { from: 0, to: 1 },
      duration: 260,
      ease: 'Quad.out',
    });
  }

  endShield() {
    // Reward leftover protection: the gold-star pickup shield pays coins for
    // each unused hit when it ends (the Phoenix shield does not). No payout in
    // the tutorial.
    if (!this.tutorial && this.shieldFromPickup && this.shieldHitsRemaining > 0) {
      const reward = this.shieldHitsRemaining * CFG.shieldBonus.coinsPerUnusedHit;
      this.coinsThisRun += reward;
      Save.addToWallet(reward);
      this.showFloatingText(
        this.player.sprite.x,
        this.player.sprite.y - 36,
        `SHIELD +${reward} ¢`,
        '#ffd54f',
      );
    }
    this.shieldFromPickup = false;
    this.shieldActive = false;
    this.shieldHitsRemaining = 0;
    this.shieldEndsAt = 0;
    if (this.shieldRing) {
      const ring = this.shieldRing;
      this.shieldRing = null;
      this.tweens.add({
        targets: ring,
        scale: 2.4,
        alpha: 0,
        duration: 220,
        onComplete: () => ring.destroy(),
      });
    }
    this.shieldIcon.setVisible(false);
    this.shieldHud.setVisible(false);
  }

  updateShield(time) {
    if (!this.shieldActive) return;
    if (this.shieldRing) {
      this.shieldRing.x = this.player.sprite.x;
      this.shieldRing.y = this.player.sprite.y;
    }
    if (time >= this.shieldEndsAt) {
      this.endShield();
    }
  }

  scheduleNextGift() {
    if (this.gameOver || this.tutorial) return;
    const base = Phaser.Math.Between(CFG.gift.spawnDelayMinMs, CFG.gift.spawnDelayMaxMs);
    const delay = base * (this.runtime.giftRateMult ?? 1);
    this.time.delayedCall(delay, () => this.spawnGift());
  }

  spawnGift() {
    if (this.gameOver) return;
    if (this.giftPickup) return;

    const pad = CFG.gift.edgePadding;
    const { x, y } = this.rollPickupSpot(pad, CFG.gift.radius);
    const size = CFG.gift.radius * 2;

    const box = this.add.rectangle(x, y, size, size, CFG.gift.color);
    box.setStrokeStyle(3, 0xffffff, 0.9);
    this.physics.add.existing(box);
    box.body.setImmovable(true);
    // Ribbon cross (visual only) kept in sync via the shared pulse tween.
    const ribbonV = this.add.rectangle(x, y, 4, size, 0xffd54f, 0.95);
    const ribbonH = this.add.rectangle(x, y, size, 4, 0xffd54f, 0.95);
    box.ribbons = [ribbonV, ribbonH];

    box.pulseTween = this.tweens.add({
      targets: [box, ribbonV, ribbonH],
      scale: { from: 0.85, to: 1.15 },
      duration: 550,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });

    this.giftPickup = box;

    this.giftPickupOverlap = this.physics.add.overlap(
      this.player.sprite,
      box,
      this.pickupGift,
      null,
      this,
    );

    this.giftWarnEvent = this.time.delayedCall(CFG.gift.lifetimeMs - CFG.gift.warnLastMs, () => {
      if (!this.giftPickup) return;
      this.tweens.add({
        targets: [this.giftPickup, ...this.giftPickup.ribbons],
        alpha: { from: 1, to: 0.25 },
        duration: 180,
        yoyo: true,
        repeat: -1,
      });
    });

    this.giftDespawnEvent = this.time.delayedCall(CFG.gift.lifetimeMs, () => {
      this.despawnGift();
      this.scheduleNextGift();
    });
  }

  pickupGift(_playerSprite, pickup) {
    if (!this.giftPickup || pickup !== this.giftPickup) return;
    this.clearGiftTimers();
    this.destroyGiftPickup();
    playSfx(this, 'modGrant');
    this.recordTestEvent('pickup', { kind: 'gift' });
    this.tutorialGiftGot = true;
    this.grantRandomMod();
    this.scheduleNextGift();
  }

  despawnGift() {
    if (!this.giftPickup) return;
    this.clearGiftTimers();
    this.destroyGiftPickup();
  }

  destroyGiftPickup() {
    if (!this.giftPickup) return;
    this.giftPickup.pulseTween?.stop();
    (this.giftPickup.ribbons || []).forEach((r) => {
      r.destroy();
    });
    this.giftPickup.destroy();
    this.giftPickup = null;
  }

  clearGiftTimers() {
    if (this.giftDespawnEvent) {
      this.giftDespawnEvent.remove(false);
      this.giftDespawnEvent = null;
    }
    if (this.giftWarnEvent) {
      this.giftWarnEvent.remove(false);
      this.giftWarnEvent = null;
    }
    if (this.giftPickupOverlap) {
      this.giftPickupOverlap.destroy();
      this.giftPickupOverlap = null;
    }
  }

  // Grant a random mod the player is NOT already using (loadout or active gift).
  grantRandomMod() {
    const used = new Set((Save.get().loadout?.mods || []).filter(Boolean));
    if (this.tempMod) used.add(this.tempMod.id);
    // In-game gifts never grant Legendary-tier mods.
    const pool = MODS.filter((m) => !used.has(m.id) && m.tier !== 'legendary');
    if (!pool.length) {
      this.showFloatingText(this.player.sprite.x, this.player.sprite.y - 30, 'GIFT!', '#ff80ab');
      return;
    }
    const mod = pool[Phaser.Math.Between(0, pool.length - 1)];
    this.activateTempMod(mod);
  }

  activateTempMod(mod) {
    if (this.tempMod) this.expireTempMod(); // restore the old gift's debt first
    this.clearTempPhoenix();
    this.tempMod = mod;
    this.tempModEndsAt = this.time.now + CFG.gift.durationMs;
    const hpBefore = this.player.hp;
    const maxBefore = this.runtime.maxHp;
    this.computeRuntime(mod.id);
    // A max-HP gift adds that many real HP; they soak hits first and expiry
    // removes whatever is left, so the gift is never a permanent heal (AF-0163).
    this.tempModHpBonus = Math.max(0, this.runtime.maxHp - maxBefore);
    this.tempModHpBase = hpBefore;
    this.player.hp = Math.min(hpBefore + this.tempModHpBonus, this.runtime.maxHp);
    this.tempModHpDebt = Math.max(0, hpBefore - this.player.hp);
    if (mod.id === 'phoenix') {
      this.phoenixCharges += 1;
      this.tempPhoenixActive = true;
    }
    const iconKey = loadoutIconKey(mod.id);
    if (this.textures.exists(iconKey)) {
      this.giftIcon
        .setTexture(iconKey)
        .setDisplaySize(this.giftIconSize, this.giftIconSize)
        .setVisible(true);
    } else {
      this.giftIcon.setVisible(false);
    }
    this.giftHud.setVisible(true);
    this.showFloatingText(
      this.player.sprite.x,
      this.player.sprite.y - 30,
      `+ ${mod.name}`,
      '#ff80ab',
    );
  }

  expireTempMod() {
    if (!this.tempMod) return;
    this.clearTempPhoenix();
    this.tempMod = null;
    this.tempModEndsAt = 0;
    this.computeRuntime();
    // Give back only what the grant clamp removed, capped at the new max.
    this.player.hp = Math.min(this.player.hp + this.tempModHpDebt, this.runtime.maxHp);
    this.tempModHpDebt = 0;
    if (this.tempModHpBonus > 0) {
      // Hits taken ate the bonus first: only the unspent part is removed.
      this.player.hp = Math.max(1, Math.min(this.player.hp, this.tempModHpBase));
      this.tempModHpBonus = 0;
    }
    this.player.hp = Math.min(this.player.hp, this.runtime.maxHp);
    this.giftIcon.setVisible(false);
    this.giftHud.setVisible(false);
  }

  clearTempPhoenix() {
    if (!this.tempPhoenixActive) return;
    this.tempPhoenixActive = false;
    if (this.phoenixCharges > 0) this.phoenixCharges -= 1;
  }

  updateTempMod(time) {
    if (!this.tempMod) return;
    if (time >= this.tempModEndsAt) this.expireTempMod();
  }

  onKeyDown(event) {
    // Tutorial: SPACE / ENTER dismisses the current explanation (or completion)
    // panel and advances the scripted lesson.
    if (
      this.tutorial &&
      this.tutorialAwaitingAck &&
      (event.key === 'Enter' || event.key === ' ' || event.code === 'Space')
    ) {
      event.preventDefault?.();
      if (event.repeat) return; // AF-0170: a held key must not ack twice
      this.acknowledgeTutorial();
      return;
    }
    if (CHEATS_ENABLED && (event.key === '`' || event.code === 'Backquote')) {
      event.preventDefault?.();
      if (this.cheatPromptActive) this.closeCheat();
      else this.openCheat();
      return;
    }
    if (!this.cheatPromptActive && (event.key === 'f' || event.key === 'F')) {
      if (hasCommandModifier(event)) return; // AF-0204: Ctrl/Cmd+F is the browser's
      event.preventDefault?.();
      if (event.repeat) return; // AF-0175: a held F must not flicker fullscreen
      if (fullscreenSupported()) toggleFullscreen(this);
      return;
    }
    // Pause-menu keyboard navigation (arrows / WASD (Z on AZERTY) up-down + Enter/Space). P/Esc
    // resume (and back-out of the settings sub-panel) are handled in update().
    if (this.paused && !this.cheatPromptActive) {
      if (hasCommandModifier(event)) return; // AF-0211: Ctrl/Cmd+S etc. are the browser's
      if (
        event.key === 'ArrowUp' ||
        event.key === 'w' ||
        event.key === 'W' ||
        event.key === 'z' ||
        event.key === 'Z'
      ) {
        event.preventDefault?.();
        this.movePauseSelection(-1);
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 's' || event.key === 'S') {
        event.preventDefault?.();
        this.movePauseSelection(1);
        return;
      }
      if (event.key === 'Enter' || event.key === ' ' || event.code === 'Space') {
        event.preventDefault?.();
        if (event.repeat) return; // AF-0170: a held Enter must not repeat actions
        this.activatePauseSelection();
        return;
      }
    }
    // AF-0370: E releases the super power (Q is the AZERTY move-left key). A request is
    // kept until the next simulated frame, so a keypress during hit-stop is not lost.
    if (
      !this.cheatPromptActive &&
      !this.paused &&
      (event.key === 'e' || event.key === 'E') &&
      !hasCommandModifier(event)
    ) {
      if (!event.repeat) this.powerRequested = true;
      return;
    }
    if (!this.cheatPromptActive) return;
    if (event.key === 'Enter') {
      this.submitCheat();
    } else if (event.key === 'Escape') {
      this.closeCheat();
    } else if (event.key === 'Backspace') {
      if (this.cheatBuffer.length > 0) {
        this.cheatBuffer = this.cheatBuffer.slice(0, -1);
        this.refreshCheatInput();
      }
    } else if (event.key === ' ') {
      event.preventDefault?.();
      if (this.cheatBuffer.length < 24 && !this.cheatBuffer.endsWith(' ')) {
        this.cheatBuffer += ' ';
        this.refreshCheatInput();
      }
    } else if (/^[a-zA-Z0-9]$/.test(event.key) && this.cheatBuffer.length < 24) {
      this.cheatBuffer += event.key.toLowerCase();
      this.refreshCheatInput();
    }
  }

  openCheat() {
    if (!CHEATS_ENABLED) return;
    if (this.gameOver) return;
    this.cancelSlowMo();
    this.cheatPromptActive = true;
    this.cheatBuffer = '';
    this.preCheatPaused = this.paused;
    if (!this.paused) {
      this.beginFreeze();
      this.physics.pause();
      this.time.paused = true;
      this.tweens.pauseAll();
    }
    this.setPauseMenuVisible(false);
    this.cheatBg.setVisible(true);
    this.cheatTitle.setVisible(true);
    this.cheatInput.setVisible(true);
    this.cheatHint.setVisible(true);
    this.refreshCheatInput();
  }

  closeCheat() {
    if (!this.cheatPromptActive) return;
    this.cheatPromptActive = false;
    this.cheatBg.setVisible(false);
    this.cheatTitle.setVisible(false);
    this.cheatInput.setVisible(false);
    this.cheatHint.setVisible(false);
    if (this.preCheatPaused) {
      this.setPauseMenuVisible(true);
    } else {
      this.physics.resume();
      this.time.paused = false;
      this.tweens.resumeAll();
      this.endFreeze();
    }
  }

  submitCheat() {
    if (!CHEATS_ENABLED) return;
    const input = this.cheatBuffer.trim().replace(/\s+/g, ' ');
    this.closeCheat();
    if (!input) return;

    if (/^\d+$/.test(input)) {
      this.jumpToWave(Number.parseInt(input, 10));
      return;
    }

    const [command, value] = input.split(' ');
    const amount = Number.parseInt(value, 10);
    if (!Number.isFinite(amount)) return;

    if (command === 'wave' || command === 'w') {
      this.jumpToWave(amount);
    } else if (command === 'coins' || command === 'coin' || command === 'c') {
      this.addCheatCoins(amount);
    }
  }

  refreshCheatInput() {
    if (!CHEATS_ENABLED || !this.cheatInput) return;
    this.cheatInput.setText(this.cheatBuffer.length ? `> ${this.cheatBuffer}` : '> _');
  }

  addCheatCoins(amount) {
    if (!CHEATS_ENABLED && !this.e2e) return;
    const coins = Math.max(0, Math.min(999999, amount));
    if (coins <= 0) return;
    this.coinsThisRun += coins;
    Save.addToWallet(coins);
    this.showFloatingText(
      this.player.sprite.x,
      this.player.sprite.y - 44,
      `+${coins} ¢`,
      '#ffd54f',
    );
    this.updateHUD(this.time.now);
  }

  jumpToWave(n) {
    if (!CHEATS_ENABLED && !this.e2e) return;
    this.cancelSlowMo();
    if (this.activeSpawnEvent) {
      this.activeSpawnEvent.remove(false);
      this.activeSpawnEvent = null;
    }
    if (this.nextWaveDelayedCall) {
      this.nextWaveDelayedCall.remove(false);
      this.nextWaveDelayedCall = null;
    }
    this.nextWaveScheduled = false;

    if (this.boss) this.cleanupEnemyExtras(this.boss);
    this.teardownBossState();

    this.enemies.clear(true, true);
    this.bullets.clear(true, true);
    this.enemyProjectiles.clear(true, true);
    this.hazards.clear(true, true);

    if (this.waveBanner) {
      this.waveBanner.destroy();
      this.waveBanner = null;
    }
    this.destroyBannerArt();

    this.pendingSpawns = 0;
    this.beginAtWave(n);
  }

  // ── E2E / play-harness hooks (docs/autodev/DESIGN.md §5) ────────────────
  // Only reachable through window.__arena, which exists only with `?e2e=1`.

  // Bot input: { moveX, moveY, aim, fire, dash, switchWeapon } or null to hand
  // control back to keyboard/mouse/touch. dash/switchWeapon are one-shot.
  setTestInput(input) {
    if (!this.e2e) return;
    this.testInput = input ? { ...input } : null;
  }

  consumeTestInput(key) {
    if (!this.testInput?.[key]) return false;
    this.testInput[key] = false;
    return true;
  }

  // Harness-only: player/boss positions and boss state at the moment of a hit
  // (backlog AF-0021). Read-only; returns {} outside the play harness.
  damageContext() {
    if (!this.testEvents) return {};
    const out = { px: Math.round(this.player.sprite.x), py: Math.round(this.player.sprite.y) };
    const boss = this.boss;
    if (boss?.active) {
      const now = this.time.now;
      out.bossX = Math.round(boss.x);
      out.bossY = Math.round(boss.y);
      out.bossState = bossStateLabel(boss, now);
    }
    return out;
  }

  recordTestEvent(type, data = {}) {
    if (!this.testEvents) return;
    this.testEvents.push({ t: Math.round(this.time.now), type, ...data });
    if (this.testEvents.length > 1000) this.testEvents.shift();
  }

  // Player body frames the equipped skin can't show, for the play harness:
  // `missing` frames render as Phaser's placeholder box; `fallback` frames are
  // skin art that failed to load, so the default body is drawn instead.
  missingPlayerFrames() {
    const missing = [];
    const fallback = [];
    const skin = this.equippedSkin;
    const skinned = skin && skin.id !== DEFAULT_SKIN_ID && skin.assetsReady;
    for (const direction of PLAYER_DIRECTIONS) {
      for (const pose of PLAYER_POSES) {
        const key = this.playerFrameKey(direction, pose);
        if (!this.textures.exists(key)) missing.push(key);
        const skinKey = skinned && this.skinFrameKey(skin.id, direction, pose);
        if (skinKey && !this.textures.exists(skinKey)) fallback.push(skinKey);
      }
    }
    return { missing, fallback };
  }

  // Compact, JSON-safe view of the live run for the play harness. Lists are
  // capped (nearest first) so a crowded late wave stays cheap to serialize.
  snapshotForTests() {
    const p = this.player;
    const px = p.sprite?.x ?? 0;
    const py = p.sprite?.y ?? 0;
    const now = this.time.now;
    const r = (v) => Math.round(v);
    const byDistance = (list, cap) =>
      list
        .map((o) => ({ o, d: (o.x - px) ** 2 + (o.y - py) ** 2 }))
        .sort((a, b) => a.d - b.d)
        .slice(0, cap)
        .map(({ o }) => o);

    const enemies = byDistance(
      this.enemies.getChildren().filter((e) => e.active && e.type !== 'boss'),
      64,
    ).map((e) => ({
      type: e.type,
      x: r(e.x),
      y: r(e.y),
      vx: r(e.body?.velocity.x ?? 0),
      vy: r(e.body?.velocity.y ?? 0),
      hp: e.hp,
      radius: r(e.body ? e.body.halfWidth : 12),
    }));
    const enemyProjectiles = byDistance(
      this.enemyProjectiles.getChildren().filter((b) => b.active),
      64,
    ).map((b) => ({
      x: r(b.x),
      y: r(b.y),
      vx: r(b.body?.velocity.x ?? 0),
      vy: r(b.body?.velocity.y ?? 0),
      radius: r(b.body ? b.body.halfWidth : 6),
    }));
    const hazards = this.hazards
      .getChildren()
      .filter((h) => h.active)
      .map((h) => ({ x: r(h.x), y: r(h.y), radius: r(h.radius || h.body?.halfWidth || 20) }));
    const pickups = [];
    if (this.giftPickup?.active) {
      pickups.push({ kind: 'gift', x: r(this.giftPickup.x), y: r(this.giftPickup.y) });
    }
    if (this.shieldPickup?.active) {
      pickups.push({ kind: 'shield', x: r(this.shieldPickup.x), y: r(this.shieldPickup.y) });
    }
    const coins = byDistance(
      this.coins.getChildren().filter((c) => c.active),
      32,
    ).map((c) => ({ x: r(c.x), y: r(c.y) }));

    const b = this.boss?.active ? this.boss : null;
    const boss = b
      ? {
          variant: b.variant?.name,
          tier: b.tier,
          phase: b.phaseIndex,
          hp: b.hp,
          maxHp: b.maxHp,
          shield: b.shield,
          shieldUp: b.shieldUp,
          x: r(b.x),
          y: r(b.y),
          radius: r(b.body ? b.body.halfWidth : CFG.boss.hitRadius || 60),
          weakPoints: (b.weakPoints || [])
            .filter((w) => w.active !== false)
            .map((w) => ({ x: r(w.x), y: r(w.y) })),
        }
      : null;

    return {
      t: r(now),
      paused: this.paused,
      touchMode: !!this.touchMode,
      hasTouchControls: !!this.touch,
      touchAim: this.touch ? this.touch.getAim() : null,
      touchFiring: this.touch ? this.touch.isFiring() : false,
      touchDash: this.touch
        ? {
            cooling: this.touch.dashCooling,
            x: Math.round(this.touch.dashBtn.x),
            y: Math.round(this.touch.dashBtn.y),
            w: this.scale.width,
            h: this.scale.height,
          }
        : null,
      aimReticle: this.aimReticle
        ? {
            visible: this.aimReticle.visible,
            x: r(this.aimReticle.pos.x),
            y: r(this.aimReticle.pos.y),
            alpha: Math.round(this.aimReticle.alpha * 100) / 100,
            size: this.aimReticle.size,
          }
        : null,
      touchStickRadius: this.touch ? Math.round(this.touch.stickRadius * 10) / 10 : 0,
      bossWave: this.isBossWave(this.wave),
      // AF-0291: read-only view of the base and boss-overlay backgrounds.
      background: {
        baseVisible: !!this.bgImage?.visible,
        overlayAlpha: this.bossBgImage ? this.bossBgImage.alpha : null,
      },
      combo: this.comboMultiplier,
      // Measured at the freeze start while frozen, so it is exact during a pause.
      comboMsLeft: this.comboMsLeft(),
      bossHits: this.bossHitStats,
      coinsThisRun: this.coinsThisRun,
      arena: { w: this.arenaW, h: this.arenaH },
      fps: Math.round(this.game.loop.actualFps),
      player: {
        x: r(px),
        y: r(py),
        hp: p.hp,
        maxHp: this.runtime.maxHp,
        dashReady: now >= p.dashReadyAt,
        invulnerable: now < p.invulnerableUntil,
        shield: {
          active: this.shieldActive,
          hits: this.shieldHitsRemaining,
          msLeft: this.shieldActive ? Math.max(0, r(this.shieldEndsAt - now)) : 0,
        },
        weapon: this.weaponDef?.id,
        tempMod: this.tempMod?.id || null,
        tempModHpDebt: this.tempModHpDebt,
        tempModHpBonus: this.tempModHpBonus,
        aim: this.aimAngle,
      },
      keyAim: !!this.keyAim,
      shotsFired: this.runStats.shotsFired,
      enemies,
      enemyProjectiles,
      hazards,
      pickups,
      coins,
      boss,
      pendingSpawns: this.pendingSpawns,
      fx: {
        muzzle: liveCount(this.hitMuzzle || []),
        sparks: liveCount(this.hitSparks || []),
        rings: liveCount(this.hitRings || []),
        peak: this.hitFxPeak || 0,
      },
      lightFx: {
        live: liveCount(this.lightGlows || []),
        peak: this.lightStats?.peak || 0,
        started: this.lightStats?.started || 0,
        denied: this.lightStats?.denied || 0,
        maxRadius: this.lightStats?.maxRadius || 0,
        inWindow: this.lightLimiter?.count(this.lightClock) || 0,
      },
      shellFx: {
        sceneId: this.shellSceneId || 0,
        live: liveCount(this.shells || []),
        peak: this.shellPeak || 0,
        ejected: this.shellSerial || 0,
        depth: CFG.shell.depth,
        items: (this.shells || [])
          .filter((r) => r.active)
          .map((r) => ({
            weapon: r.weaponId,
            x: Math.round(r.st.x),
            y: Math.round(r.st.y),
            z: Math.round(r.st.z * 10) / 10,
            alpha: Math.round(r.alpha * 1000) / 1000,
            age: Math.round(r.st.age),
            bounces: r.st.bounces,
            rest: r.st.rest,
            color: r.plan.color,
            scale: r.scaleX,
            drawnW: r.width,
            w: r.plan.w,
            h: r.plan.h,
          })),
      },
      splatFx: {
        live: liveCount(this.splats || []),
        peak: this.splatPeak || 0,
        made: this.splatSerial || 0,
        depth: CFG.splat.depth,
        items: (this.splats || [])
          .filter((g) => g.active)
          .map((g) => ({
            type: g.splatType,
            color: g.splatColor,
            alpha: Math.round(g.alpha * 1000) / 1000,
            age: Math.round(g.age),
            x: g.plan.rects[0].x,
            y: g.plan.rects[0].y,
          })),
      },
      powerFx: this.superPowerSnapshot(),
      explosionFx: {
        particles: liveCount(this.explosionParts || []),
        rings: liveCount(this.explosionRings || []),
        peak: this.explosionPeak || 0,
        blasts: this.explosionSerial || 0,
        extent: Math.round((this.explosionExtent || 0) * 100) / 100,
      },
      bossFx: {
        pain: this.bossPain?.active ? 1 : 0,
        rings: liveCount(this.bossWeakRings || []),
        markers: liveCount(this.bossMarkers || []),
        markerText: (this.bossMarkers || []).filter((t) => t.active).map((t) => t.text),
        started: { ...(this.bossHitFxStats || {}) },
        lastSpark: this.lastBossSpark ? { ...this.lastBossSpark } : null,
      },
      playerHitFx: {
        tick: this.hitTick?.life > 0 ? 1 : 0,
        tickAlpha: this.hitTick?.[0]?.alpha ?? 0,
        tickRects: (this.hitTick || []).map((r) => ({
          x: r.x,
          y: r.y,
          w: r.displayWidth,
          h: r.displayHeight,
        })),
        fatal: this.fatalBeat ? 1 : 0,
        started: { ...(this.playerHitFxStats || {}) },
      },
      hitStop: {
        active: this.hitStop?.active ?? false,
        clock: this.time.timeScale,
        world: this.physics.world.timeScale,
        started: this.hitStop?.stats.started ?? 0,
        frozenFrames: this.hitStop?.stats.frozenFrames ?? 0,
        crowdSkips: this.hitStop?.stats.crowdSkips ?? 0,
        configFrames: CFG.hitStop.frames,
        reduced: reducedEffects(),
      },
      killMessage: (() => {
        const t = this.killMsgText;
        const on = !!this.killMsg && !!t?.visible;
        const b = on ? t.getBounds() : null;
        return {
          visible: on,
          text: on ? t.text : '',
          color: on ? t.style.color : null,
          alpha: on ? t.alpha : 0,
          scale: t?.scaleX ?? 1,
          shadow: on ? !!t.style.shadowFill : false,
          slot: this.killMsgSlot?.name ?? null,
          shown: this.killMsgShown || 0,
          // Kills in the live streak (0 once the window has run out).
          streak:
            this.killStreak && this.killStreak.sinceMs <= CFG.killMessage.windowMs
              ? this.killStreak.count
              : 0,
          bounds: b ? { x: b.x, y: b.y, w: b.width, h: b.height } : null,
          // Live bounds of what it must not cover (only the ones showing now).
          avoid: this.killMessageAvoidBounds(),
        };
      })(),
      comboFx: {
        scale: this.hudCombo?.scaleX ?? 1,
        alpha: this.hudCombo?.alpha ?? 1,
        color: this.hudCombo?.style?.color ?? null,
        pops: this.comboPops || 0,
        breaks: this.comboBreaks || 0,
        glints: liveCount(this.coinGlints || []),
        sfx: { ...(this.comboSfxCount || { steps: 0, played: 0 }) },
      },
    };
  }

  buildStarPoints(outerR, innerR, spikes) {
    const pts = [];
    const step = Math.PI / spikes;
    let angle = -Math.PI / 2;
    for (let i = 0; i < spikes * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      pts.push(Math.cos(angle) * r, Math.sin(angle) * r);
      angle += step;
    }
    return pts;
  }

  // Draws the top-left HP indicator as discrete pips: one per runtime.maxHp,
  // filled for remaining HP and dim for lost HP. The row is rebuilt only when the
  // pip count changes (mods like Steel Plate / Glass Cannon change maxHp mid-run),
  // and the loop only runs when HP actually changes to avoid per-frame churn. A
  // pip emptied by damage gets a brief scale-and-brighten flash before going dim.
  renderHpPips() {
    const cfg = CFG.hud.hpPips;
    const s = this.hudScale ?? 1;
    const size = cfg.size * s;
    const gap = cfg.gap * s;
    const total = this.runtime.maxHp;
    const current = Math.max(0, this.player.hp);
    const rebuilt = this.hpPips.length !== total || this._pipScale !== s;
    this._pipScale = s;
    if (!rebuilt && current === this._lastShownHp) return;

    if (rebuilt) {
      for (const pip of this.hpPips) {
        // A pending loss-flash tween would call setTexture on the destroyed pip.
        this.tweens.killTweensOf(pip);
        pip.destroy();
      }
      this.hpPips = [];
      for (let i = 0; i < total; i++) {
        const px = this.hpPipsX + size / 2 + i * gap;
        const heart = this.add
          .image(px, cfg.y, ...heartTexture(this, true))
          .setDisplaySize(size, size)
          .setDepth(20);
        this.hpPips.push(heart);
      }
      // A rebuild (run start or maxHp change) must not flash existing pips.
      this._lastShownHp = current;
    }

    const prev = this._lastShownHp ?? current;
    for (let i = 0; i < this.hpPips.length; i++) {
      const pip = this.hpPips[i];
      if (!rebuilt && i >= current && i < prev) {
        this.flashLostPip(pip); // this heart was just emptied by damage
      } else if (i < current) {
        this.tweens.killTweensOf(pip);
        pip
          .setTexture(...heartTexture(this, true))
          .setTint(cfg.fillColor)
          .setAlpha(1)
          .setDisplaySize(size, size);
      } else {
        this.tweens.killTweensOf(pip);
        pip
          .setTexture(...heartTexture(this, false))
          .setTint(cfg.fillColor)
          .setAlpha(1)
          .setDisplaySize(size, size);
      }
    }
    this._lastShownHp = current;
  }

  // Quick "you lost a heart" cue: brighten + scale-punch the filled heart, then
  // settle it into the empty (outline) state.
  flashLostPip(pip) {
    const cfg = CFG.hud.hpPips;
    const size = cfg.size * (this.hudScale ?? 1);
    this.tweens.killTweensOf(pip);
    pip
      .setTexture(...heartTexture(this, true))
      .setTint(cfg.flashColor)
      .setAlpha(1)
      .setDisplaySize(size * 1.5, size * 1.5);
    this.tweens.add({
      targets: pip,
      displayWidth: size,
      displayHeight: size,
      duration: cfg.flashMs,
      ease: 'Quad.out',
      onComplete: () =>
        pip
          .setTexture(...heartTexture(this, false))
          .setTint(cfg.fillColor)
          .setDisplaySize(size, size),
    });
  }

  // Centres the coin icon plus number as one group at the top (icon only with art).
  layoutCoinHud() {
    if (!this.hudCoins) return;
    const cx = this.arenaW;
    const y = CFG.hud.coins.y;
    if (!this.hudCoinIcon) {
      this.hudCoins.setPosition(cx / 2, y);
      return;
    }
    const { iconX, textX } = coinGroupLayout(cx / 2, this.hudCoins.width);
    this.hudCoinIcon.setPosition(iconX, y + this.hudCoins.height / 2);
    this.hudCoins.setPosition(textX, y);
  }

  updateHUD(time = 0) {
    this.renderHpPips();
    this.hudScore.setText(`Score: ${this.score}`);
    this.hudWave.setText(`Wave: ${this.wave}`);
    this.hudCombo.setText(`Combo: x${this.comboMultiplier}`);
    // Fade (AF-0271). Only alpha: the milestone pop tween drives scale and the break
    // flash drives colour, so the three never touch the same property.
    this.hudCombo.setAlpha(comboHudAlpha(this.comboMsLeft(), this.comboMultiplier, CFG.combo));
    this.hudCoins.setText(this.hudCoinIcon ? `${this.coinsThisRun}` : `¢ ${this.coinsThisRun}`);
    this.layoutCoinHud();
    this.updateWaveProgress();

    const remaining = Math.max(0, this.player.dashReadyAt - time);
    if (remaining > 0) {
      this.dashReadyAnnounced = false;
      this.dashCdText.setText(`dash cooldown: ${(remaining / 1000).toFixed(1)}s`);
    } else {
      // Edge-trigger a "recharged" chime once, but only after an actual dash.
      if (!this.dashReadyAnnounced) {
        this.dashReadyAnnounced = true;
        if (this.player.dashReadyAt > 0) playSfx(this, 'dashReady');
      }
      this.dashCdText.setText(this.touchMode ? 'dash ready' : 'dash ready  [space]');
    }

    if (this.hudWeapon) {
      const name = this.weaponDef?.name || '';
      this.hudWeapon.setText(this.weapons[1] && !this.touchMode ? `${name}  [C swap]` : name);
    }

    if (this.shieldActive) {
      const secs = Math.max(0, (this.shieldEndsAt - time) / 1000).toFixed(1);
      this.shieldHud.setText(
        `SHIELD  hits: ${this.shieldHitsRemaining}/${CFG.shieldBonus.maxHits}  ${secs}s`,
      );
    }

    if (this.tempMod) {
      const secs = Math.max(0, (this.tempModEndsAt - time) / 1000).toFixed(1);
      this.giftHud.setText(
        `${this.giftIcon.visible ? '' : '\u{1F381} '}${this.tempMod.name}  ${secs}s`,
      );
    }
  }

  // Top-right "N left" counter + thin bar showing how much of the current normal
  // wave remains. Hidden during boss waves (the boss HP bar covers progress) and
  // in the demo/tutorial sandbox, where there is no wave progression to track.
  updateWaveProgress() {
    if (!this.waveBarFill) return;
    const show =
      !this.demo &&
      !this.tutorial &&
      !this.bossActive &&
      !this.bossSpawning &&
      this.wave > 0 &&
      !this.isBossWave(this.wave) &&
      this.waveTotalEnemies > 0;
    this.hudWaveLeft.setVisible(show);
    this.waveBarBg.setVisible(show);
    this.waveBarFill.setVisible(show);
    if (!show) return;

    const wp = CFG.hud.waveProgress;
    const remaining = Math.max(0, this.pendingSpawns + this.enemies.countActive(true));
    const frac = Phaser.Math.Clamp(remaining / this.waveTotalEnemies, 0, 1);
    this.waveBarFill.scaleX = frac;
    this.waveBarFill.setFillStyle(frac <= wp.lowFraction ? wp.lowColor : wp.fillColor);
    this.hudWaveLeft.setText(`${remaining} left`);
  }
}
