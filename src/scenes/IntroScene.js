import Phaser from 'phaser';
import { assetPath } from '../assetPath.js';
import { preloadMusic, syncMusic } from '../audio.js';
import { touchActive } from '../input/touchMode.js';
import { addLogo, LOGO_HEIGHT, LOGO_WIDTH, preloadLogo } from '../logo.js';
import { requestFullscreenIfEnabled } from '../viewport.js';
import { attachLoadingIndicator, coverBackground } from './sceneUtils.js';

export default class IntroScene extends Phaser.Scene {
  constructor() {
    super('IntroScene');
  }

  preload() {
    if (!this.textures.exists('intro-art')) {
      this.load.image('intro-art', assetPath('assets/intro/intro.png'));
    }
    preloadLogo(this);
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

    // Pixel logo at the title's spot; the text title (with shadow) if the art is missing.
    const logo = addLogo(this, this.scale.width / 2 - LOGO_WIDTH / 2, 94 - LOGO_HEIGHT / 2);
    let titleShadow = null;
    let title = logo;
    if (logo) {
      logo
        .setOrigin(0.5)
        .setPosition(this.scale.width / 2, 94)
        .setAlpha(0);
    } else {
      titleShadow = this.add
        .text(this.scale.width / 2 + 5, 94 + 5, 'ARENA FIGHT', {
          ...style,
          fontSize: '66px',
          color: '#000000',
        })
        .setOrigin(0.5)
        .setAlpha(0);

      title = this.add
        .text(this.scale.width / 2, 94, 'ARENA FIGHT', {
          ...style,
          fontSize: '66px',
          color: '#ffd54f',
        })
        .setOrigin(0.5)
        .setAlpha(0);
    }
    const titleParts = [titleShadow, title].filter(Boolean);
    const restScale = title.scaleX;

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
      targets: titleParts,
      alpha: 1,
      y: '-=16',
      scaleX: restScale * 1.04,
      scaleY: restScale * 1.04,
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
    if (titleShadow) {
      this.tweens.add({
        targets: titleShadow,
        y: '+=8',
        duration: 1700,
        yoyo: true,
        repeat: -1,
        ease: 'Sine.inOut',
      });
    }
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
    // Not once starting: entering fullscreen resizes during the fade, and a
    // restart would cancel the pending switch to the menu.
    this.onResize = () => {
      if (!this.started) this.scene.restart();
    };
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
