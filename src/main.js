import Phaser from 'phaser';
import { installCanvasTint } from './canvasTint.js';
import { installOrientationLock } from './input/orientationLock.js';
import { lockTouchModeAtBoot } from './input/touchMode.js';
import { installQuality } from './quality.js';
import { chooseRendererType } from './rendererChoice.js';
import AchievementsScene from './scenes/AchievementsScene.js';
import GameScene from './scenes/GameScene.js';
import IntroScene from './scenes/IntroScene.js';
import LoadoutScene from './scenes/LoadoutScene.js';
import MainMenuScene from './scenes/MainMenuScene.js';
import MonstersScene from './scenes/MonstersScene.js';
import SettingsScene from './scenes/SettingsScene.js';
import StoreScene from './scenes/StoreScene.js';
import {
  getE2EFpsConfig,
  getE2ERendererType,
  installE2ERandom,
  installTestHooks,
} from './testHooks.js';
import { installViewport, resolveInitialScaleConfig } from './viewport.js';

// Resolved once at boot. When false (desktop/web), the scale stays NONE 800x600
// and no orientation lock is installed, so the existing experience is unchanged.
const touch = lockTouchModeAtBoot();

// Gate the fill CSS (index.html) to mobile so the desktop windowed canvas keeps
// its flex-centered 800x600 box.
if (touch && typeof document !== 'undefined') {
  document.body.classList.add('touch');
}

// E2E / play-harness only (`?e2e=1&seed=N`): seed Math.random before anything
// rolls a random number, so seeded runs are reproducible. No-op for players.
installE2ERandom();

const config = {
  // Canvas without a real GPU (src/rendererChoice.js).
  type: chooseRendererType(getE2ERendererType(Phaser), Phaser),
  parent: 'game',
  backgroundColor: '#1a1a1a',
  // fullscreenTarget: make the #game element itself the fullscreen element.
  // Otherwise Phaser generates its own wrapper div, reparents the canvas into
  // it, and keeps measuring the now-collapsed #game div for scale bounds — on
  // desktop (boot scaleMode NONE, so Phaser never sized #game) that yields a
  // 0-height parent and FIT scales the canvas to nothing (black screen).
  scale: { parent: 'game', fullscreenTarget: 'game', ...resolveInitialScaleConfig(touch) },
  physics: {
    default: 'arcade',
    arcade: {
      debug: false,
    },
  },
  // Canvas draws no tints by itself; a no-op on WebGL (src/canvasTint.js).
  callbacks: { postBoot: installCanvasTint },
  scene: [
    IntroScene,
    MainMenuScene,
    GameScene,
    StoreScene,
    LoadoutScene,
    SettingsScene,
    MonstersScene,
    AchievementsScene,
  ],
};

// E2E only (`?e2e=1&fps=30`): a capped loop for lighter browser tests.
const e2eFps = getE2EFpsConfig();
if (e2eFps) config.fps = e2eFps;

const game = new Phaser.Game(config);

installViewport(game, { touch });

// Low-quality mode. The capped test mode never measures frame times (AF-0226).
installQuality(game, { monitor: !e2eFps });

if (touch) {
  installOrientationLock(game);
}

// Read-only introspection hook for the E2E suite; no-op unless `?e2e=1` is set.
installTestHooks(game);
