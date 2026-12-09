import Phaser from 'phaser';
import { assetPath } from '../assetPath.js';
import { preloadMusic, syncMusic } from '../audio.js';
import { touchActive } from '../input/touchMode.js';
import { requestFullscreenIfEnabled } from '../viewport.js';
import { coverBackground } from './sceneUtils.js';

const LOADING_DELAY_MS = 150;
const LOADING_BAR_W = 320;
const LOADING_BAR_H = 14;

// Retro "LOADING..." label + progress bar for the cold-cache preload (intro art
// plus both music tracks are ~10 MB). Nothing is drawn when the loader has no
// queued files (warm game cache / scene.restart()), and it only appears after a
// short delay so a fast load never flashes it. Uses rectangles/text only, so it
// also works under the headless Phaser boot. Returns a `destroy()` for tests.
export function attachLoadingIndicator(scene) {
  const loader = scene.load;
  if (!loader.list || loader.list.size === 0) return () => {};
  const w = scene.scale.width;
  const h = scene.scale.height;
  const cx = w / 2;
  const cy = h / 2;
  let objects = [];
  let timer = null;
  let done = false;

  const destroy = () => {
    done = true;
    if (timer !== null) clearTimeout(timer);
    timer = null;
    loader.off('progress', onProgress);
    loader.off('fileprogress', onFileProgress);
    loader.off('load', onFileDone);
    loader.off('loaderror', onFileDone);
    scene.events.off(Phaser.Scenes.Events.SHUTDOWN, destroy);
    for (const o of objects) o.destroy();
    objects = [];
  };

  let label;
  let fill;
  // Phaser's `progress` only moves when a whole file finishes, and these files
  // are several MB each, so fold in per-file download fractions as well.
  const partial = new Map();
  const total = loader.totalToLoad || loader.list.size;
  let high = 0;
  const render = (value) => {
    // Monotonic: the bar never moves backwards.
    high = Math.max(high, Math.min(1, value));
    const v = high;
    if (!fill) return;
    fill.setScale(v, 1);
    label.setText(`LOADING... ${Math.round(v * 100)}%`);
  };
  const current = () => {
    // Only files still downloading contribute a fraction: Phaser emits
    // `progress` (finished file already counted) before the per-file `load`.
    let sum = 0;
    for (const f of loader.inflight?.entries || []) sum += partial.get(f.key) || 0;
    return loader.progress + sum / Math.max(1, total);
  };
  const onProgress = () => render(current());
  const onFileProgress = (file, fraction) => {
    partial.set(file.key, fraction);
    render(current());
  };
  const onFileDone = (file) => {
    partial.delete(file.key);
  };

  const show = () => {
    timer = null;
    if (done) return;
    const bg = scene.add.rectangle(0, 0, w, h, 0x000000, 1).setOrigin(0).setDepth(1000);
    label = scene.add
      .text(cx, cy - 26, 'LOADING... 0%', {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: '18px',
        color: '#ffd54f',
      })
      .setOrigin(0.5)
      .setDepth(1001);
    const frame = scene.add
      .rectangle(cx, cy + 6, LOADING_BAR_W + 6, LOADING_BAR_H + 6, 0x000000, 1)
      .setStrokeStyle(2, 0xd8d8d8)
      .setDepth(1001);
    fill = scene.add
      .rectangle(cx - LOADING_BAR_W / 2, cy + 6, LOADING_BAR_W, LOADING_BAR_H, 0xffd54f, 1)
      .setOrigin(0, 0.5)
      .setDepth(1002);
    objects = [bg, label, frame, fill];
    render(current());
  };

  loader.on('progress', onProgress);
  loader.on('fileprogress', onFileProgress);
  loader.on('load', onFileDone);
  loader.on('loaderror', onFileDone);
  loader.once('complete', destroy);
  scene.events.once(Phaser.Scenes.Events.SHUTDOWN, destroy);
  timer = setTimeout(show, LOADING_DELAY_MS);
  return destroy;
}

export default class IntroScene extends Phaser.Scene {
  constructor() {
    super('IntroScene');
  }

  preload() {
    if (!this.textures.exists('intro-art')) {
      this.load.image('intro-art', assetPath('assets/intro/intro.png'));
    }
    preloadMusic(this);
    attachLoadingIndicator(this);
  }

  create() {
    this.started = false;
    syncMusic(this);
    const style = {
      fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
      color: '#ffffff',
    };

    coverBackground(this, 'intro-art');
    this.add.rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.22).setOrigin(0);
    const vignette = this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.34)
      .setOrigin(0);
    // Blend modes need a renderer; the e2e play harness can boot Phaser
    // HEADLESS (no renderer), where setBlendMode would throw.
    if (this.game.renderer) vignette.setBlendMode(Phaser.BlendModes.MULTIPLY);

    const titleShadow = this.add
      .text(this.scale.width / 2 + 5, 94 + 5, 'ARENA FIGHT', {
        ...style,
        fontSize: '66px',
        color: '#000000',
      })
      .setOrigin(0.5)
      .setAlpha(0);

    const title = this.add
      .text(this.scale.width / 2, 94, 'ARENA FIGHT', {
        ...style,
        fontSize: '66px',
        color: '#ffd54f',
      })
      .setOrigin(0.5)
      .setAlpha(0);

    const prompt = this.add
      .text(
        this.scale.width / 2,
        this.scale.height - 44,
        touchActive() ? 'tap to start' : 'click or press enter',
        {
          ...style,
          fontSize: '13px',
          color: '#d8d8d8',
        },
      )
      .setOrigin(0.5)
      .setAlpha(0);

    this.tweens.add({
      targets: [titleShadow, title],
      alpha: 1,
      y: '-=16',
      scaleX: 1.04,
      scaleY: 1.04,
      duration: 850,
      ease: 'Back.out',
      delay: 250,
    });
    this.tweens.add({
      targets: title,
      y: '+=8',
      duration: 1700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    this.tweens.add({
      targets: titleShadow,
      y: '+=8',
      duration: 1700,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.inOut',
    });
    this.tweens.add({
      targets: prompt,
      alpha: { from: 0.18, to: 1 },
      duration: 850,
      yoyo: true,
      repeat: -1,
      delay: 1400,
    });

    this.input.once('pointerdown', () => this.startMenu());
    this.input.keyboard.once('keydown-ENTER', () => this.startMenu());
    this.input.keyboard.once('keydown-SPACE', () => this.startMenu());
    this.input.keyboard.once('keydown-ESC', () => this.startMenu());
    this.time.delayedCall(9200, () => this.startMenu());

    // Mobile rotate / fullscreen toggle: rebuild the (stateless) intro to relayout.
    this.onResize = () => this.scene.restart();
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
    });
  }

  startMenu() {
    if (this.started) return;
    this.started = true;
    // First user gesture: enter fullscreen if the preference is on. No-op when
    // reached via the idle auto-advance timer (no gesture) or already fullscreen.
    requestFullscreenIfEnabled(this);
    this.cameras.main.fadeOut(260, 0, 0, 0);
    this.time.delayedCall(260, () => this.scene.start('MainMenuScene'));
  }
}
