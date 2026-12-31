import Phaser from 'phaser';
import {
  ACHIEVEMENT_TIER_COUNT,
  ACHIEVEMENT_TIERS,
  achievementBadgeKey,
  achievementBadgePath,
  bestUnlock,
  playerLevel,
  TIER_BY_ID,
  unlockedPoints,
} from '../achievements.js';
import { playSfx, preloadMusic, preloadSfx, syncMusic } from '../audio.js';
import {
  ARENA_BACKGROUNDS,
  backgroundKey,
  backgroundPath,
  resolveBackground,
} from '../backgrounds.js';
import { layoutBadges } from '../badgeLayout.js';
import {
  addButtonFrame,
  preloadButtonFrames,
  prepareButtonFrames,
  showButtonFrame,
} from '../buttonFrames.js';
import { CFG } from '../config.js';
import { deathCauseLabel } from '../deathCause.js';
import { ENEMY_BESTIARY } from '../enemies.js';
import { touchActive } from '../input/touchMode.js';
import { addLogo, preloadLogo } from '../logo.js';
import { addPanelFrame, preloadPanelFrame } from '../panelFrames.js';
import { Save } from '../save.js';
import {
  addBadge,
  addPlate,
  applyBadgeState,
  attachLoadingIndicator,
  coverBackground,
  hasCommandModifier,
  menuFont,
  sceneMenuScale,
} from './sceneUtils.js';

const MENU_FONT = 'ui-monospace, Menlo, Consolas, monospace';

// The summary column (game-over details or BEST) and the dark plates behind it.
const COLUMN = {
  x: 62, // left edge of the game-over text
  maxWidth: 640, // wrap width cap on wide touch canvases
  // The wrap edge never goes left of this (its value at 720 wide): narrower
  // columns grow too tall, so below that the text runs under the buttons.
  minRight: 414,
  plateX: 48,
  padRight: 6,
  // Plate right edge stays this far left of the buttons, clear of the caret.
  buttonGap: 20,
  color: 0x101710,
  alpha: 0.85,
  // Touch canvases narrower than this (logical px) keep the desktop layout and
  // font sizes: the larger text wraps onto extra lines that do not fit 600 high.
  // Measured; 480x320, the smallest phone, is 900 wide.
  largeTextMinWidth: 880,
};

// enemy `type` string → display name for the run-summary kills breakdown.
const ENEMY_LABELS = {
  ...Object.fromEntries(ENEMY_BESTIARY.map((e) => [e.id, e.name])),
  'splitter-child': 'Splitling',
};

function enemyLabel(type) {
  return ENEMY_LABELS[type] || type.charAt(0).toUpperCase() + type.slice(1);
}

function formatDuration(ms) {
  const total = Math.floor((ms || 0) / 1000);
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

export default class MainMenuScene extends Phaser.Scene {
  constructor() {
    super('MainMenuScene');
  }

  init(data) {
    this.gameOverData = data?.gameOver ? data : null;
  }

  preload() {
    for (const background of ARENA_BACKGROUNDS) {
      const key = backgroundKey(background.id);
      if (!this.textures.exists(key)) {
        this.load.image(key, backgroundPath(background));
      }
    }
    // Achievement badges: needed for the Best showcase and the end-of-run reveal.
    for (const tier of ACHIEVEMENT_TIERS) {
      const key = achievementBadgeKey(tier.tierId);
      if (!this.textures.exists(key)) {
        this.load.image(key, achievementBadgePath(tier.tierId));
      }
    }
    preloadButtonFrames(this);
    preloadPanelFrame(this);
    preloadLogo(this);
    preloadMusic(this);
    preloadSfx(this);
    attachLoadingIndicator(this);
  }

  create() {
    syncMusic(this);
    const style = {
      fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
      color: '#ffffff',
    };
    const selectedBackground = resolveBackground(Save.get().settings?.backgroundId);

    coverBackground(this, backgroundKey(selectedBackground.id)).setDepth(-20);
    // The dim sits under the summary plates (depth -10), which sit under the text.
    this.add
      .rectangle(0, 0, this.scale.width, this.scale.height, 0x000000, 0.34)
      .setOrigin(0)
      .setDepth(-15);

    // Pixel logo, 6 px above the game-over plate (top 128); text title if the art is missing.
    if (!addLogo(this, 58, 62)) {
      this.add.text(58, 72, 'ARENA FIGHT', {
        ...style,
        fontSize: '54px',
        color: '#ffd54f',
      });
    }
    // A save from a newer build is left untouched; progress is session-only.
    if (Save.isReadOnly()) {
      this.add.text(
        62,
        30,
        'Save from a newer version - progress this session will not be saved. Reload to update.',
        {
          ...style,
          fontSize: '12px',
          color: '#ffab40',
          wordWrap: { width: Math.min(676, this.scale.width - 124) },
        },
      );
    }
    this.actionIndex = 0;
    // Boss checkpoint: the highest cleared boss wave. When > 0, a CONTINUE entry
    // resumes the climb at checkpoint + 1; NEW GAME still starts fresh at wave 1
    // (it does NOT erase the checkpoint). LOADOUT/STORE inherit the dominant
    // play intent via startWave so a loadout chosen before continuing is honored.
    const checkpointWave = Save.getCheckpointWave();
    const continueWave = checkpointWave + 1;
    const playStartWave = checkpointWave > 0 ? continueWave : 1;
    // Stashed for onKey's direct STORE/LOADOUT shortcuts so they inherit the
    // same play intent as the menu buttons.
    this.playStartWave = playStartWave;
    const submenuData = () => ({
      returnScene: 'MainMenuScene',
      startWave: playStartWave,
      ...(this.gameOverData || {}),
    });

    const arena = `Arena: ${selectedBackground.name}`;
    if (this.gameOverData) {
      this.createGameOverDetails(style, arena);
    } else {
      this.createBestShowcase(style, arena);
    }

    let playActions;
    if (checkpointWave > 0) {
      playActions = [
        {
          label: 'CONTINUE',
          shortcut: 'enter',
          color: 0x69f0ae,
          action: () => this.scene.start('GameScene', { tutorial: false, startWave: continueWave }),
        },
        {
          label: 'NEW GAME',
          shortcut: 'n',
          color: 0xffab40,
          action: () => this.scene.start('GameScene', { tutorial: false, startWave: 1 }),
        },
      ];
    } else {
      playActions = [
        {
          label: this.gameOverData ? 'RETRY' : 'START',
          shortcut: 'enter',
          color: 0x69f0ae,
          action: () => this.scene.start('GameScene', { tutorial: false, startWave: 1 }),
        },
      ];
    }
    this.actions = [
      ...playActions,
      {
        label: 'TUTORIAL',
        shortcut: 't',
        color: 0x80d8ff,
        action: () => this.scene.start('GameScene', { tutorial: true }),
      },
      {
        label: 'STORE',
        shortcut: 's',
        color: 0xffd54f,
        action: () => this.scene.start('StoreScene', submenuData()),
      },
      {
        label: 'LOADOUT',
        shortcut: 'l',
        color: 0x4fc3f7,
        action: () => this.scene.start('LoadoutScene', submenuData()),
      },
      {
        label: 'MONSTERS',
        shortcut: 'm',
        color: 0xff7043,
        action: () => this.scene.start('MonstersScene'),
      },
      {
        label: 'ACHIEVEMENTS',
        shortcut: 'a',
        color: 0xffab40,
        action: () => this.scene.start('AchievementsScene', submenuData()),
      },
      {
        label: 'SETTINGS',
        shortcut: 'o',
        color: 0xce93d8,
        action: () => this.scene.start('SettingsScene'),
      },
    ];

    this.createMenu(style);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    this.input.keyboard.on('keydown', this.onKey, this);

    // Stateless menu: rebuild on a mobile rotate / fullscreen toggle to relayout.
    this.onResize = () => this.scene.restart(this.gameOverData || undefined);
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);
  }

  shutdown() {
    this.input.setDefaultCursor('default');
    this.input.keyboard.off('keydown', this.onKey, this);
    this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
  }

  // Wrap edge of the summary column: left of the menu buttons at any width.
  columnRight() {
    const beforeButtons = this.scale.width - 280 - COLUMN.buttonGap - COLUMN.padRight;
    return Math.max(COLUMN.minRight, Math.min(beforeButtons, COLUMN.x + COLUMN.maxWidth));
  }

  // Touch text scale for the summary column, 1 where the canvas is too narrow.
  summaryScale() {
    return this.scale.width < COLUMN.largeTextMinWidth ? 1 : sceneMenuScale(this);
  }

  // One dark plate per `{ top, bottom }` span, all as wide as the widest content.
  addPlates(contentRight, spans) {
    const x = COLUMN.plateX;
    const w = Math.ceil(contentRight) + COLUMN.padRight - x;
    for (const { top, bottom } of spans) {
      const y = Math.floor(top);
      const h = Math.ceil(bottom) - y;
      addPlate(this, { x, y, w, h }, COLUMN.alpha, COLUMN.color);
      // Pixel border on the same rectangle; nothing when the art is missing.
      addPanelFrame(this, { x, y, w, h });
    }
  }

  createGameOverDetails(style, arena) {
    const data = this.gameOverData;
    const summary = data.summary || {};
    // Live balance, not the death-time snapshot: Store/Loadout hand the game-over
    // data back, so a snapshot would go stale after a purchase or reset.
    const wallet = Save.get().wallet;
    // Touch phones get larger small text; rows then flow from real text heights.
    // Desktop (scale 1) keeps its fixed positions.
    const scale = this.summaryScale();
    const desktop = scale === 1;
    const x = COLUMN.x;
    const right = this.columnRight();
    let contentRight = x;
    const add = (tx, ty, text, size, color, extra) => {
      const t = this.add.text(tx, ty, text, {
        ...style,
        fontSize: menuFont(size, scale),
        color,
        ...extra,
      });
      contentRight = Math.max(contentRight, tx + t.width);
      return t;
    };
    const bottomOf = (t) => t.y + t.height;

    // Footer first: it is anchored to the bottom and bounds the badge box.
    const totalUnlocked = (Save.get().achievements || []).length;
    const achievements = `Achievements: ${totalUnlocked} / ${ACHIEVEMENT_TIER_COUNT}`;
    const h = this.scale.height;
    let footerTop;
    let footerBottom;
    if (desktop) {
      add(x, h - 84, achievements, 14, '#d7c4f5');
      add(x, h - 66, `Wallet: ${wallet}`, 14, '#d0d0d0');
      footerBottom = bottomOf(add(x, h - 46, arena, 14, '#d7f5c3')) + 4;
      footerTop = h - 88;
    } else {
      // Two rows instead of three, so the larger text above has room.
      const last = add(x, 0, arena, 14, '#d7f5c3');
      last.setY(h - 8 - last.height);
      const left = add(x, last.y - last.height, achievements, 14, '#d7c4f5');
      add(x + left.width + 24, left.y, `Wallet: ${wallet}`, 14, '#d0d0d0');
      footerTop = left.y - 4;
      footerBottom = h - 4;
    }

    const cause = deathCauseLabel(data.cause);
    add(x, 132, cause ? `Killed by: ${cause}` : 'run ended', 16, '#ff8a80');
    // The headline is already large, so it is not scaled.
    contentRight = Math.max(
      contentRight,
      x +
        this.add.text(x, 158, 'GAME OVER', { ...style, fontSize: '30px', color: '#ff4242' }).width,
    );

    // Reward the death with the checkpoint: CONTINUE (the primary action on the
    // right) resumes from here instead of wave 1.
    let statsTop = desktop ? 204 : 195;
    const checkpointWave = Save.getCheckpointWave();
    if (checkpointWave > 0) {
      const line = add(
        x,
        desktop ? 190 : 193,
        `You'll continue from Wave ${checkpointWave + 1}`,
        13,
        '#69f0ae',
      );
      if (!desktop) statsTop = bottomOf(line) + 1;
    }

    // Two-column stat grid.
    const fired = summary.shotsFired ?? 0;
    const accuracy = fired > 0 ? `${Math.round(((summary.shotsHit ?? 0) / fired) * 100)}%` : '—';
    const rows = [
      [`Wave reached: ${data.wave ?? 0}`, `Score: ${data.score ?? 0}`],
      [`Time: ${formatDuration(summary.durationMs)}`, `Coins: +${data.coinsEarned ?? 0}`],
      [`Longest combo: x${summary.longestCombo ?? 1}`, `Accuracy: ${accuracy}`],
      [`Enemies slain: ${summary.kills ?? 0}`, `Bosses: ${summary.bosses ?? 0}`],
    ];
    const pitch = Math.max(24, Math.round(19 * scale));
    const leftStats = rows.map(([left], i) => add(x, statsTop + i * pitch, left, 15, '#eeeeee'));
    // The right column starts at 290, or past the longest left entry.
    const rightX = Math.max(290, x + Math.max(...leftStats.map((t) => t.width)) + 18);
    rows.forEach(([, value], i) => {
      add(rightX, statsTop + i * pitch, value, 15, '#eeeeee');
    });
    let nextY = bottomOf(leftStats[leftStats.length - 1]) + 4;

    // Kills-by-type breakdown (only types actually killed), word-wrapped.
    const byType = summary.killsByType || {};
    const parts = Object.entries(byType)
      .filter(([, n]) => n > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([type, n]) => `${enemyLabel(type)} ${n}`);
    if (parts.length) {
      const head = add(x, desktop ? 304 : nextY, 'Kills by type', 13, '#ffd54f');
      const list = add(x, desktop ? 322 : bottomOf(head), parts.join('   '), 12, '#e0e0e0', {
        wordWrap: { width: right - x },
      });
      nextY = bottomOf(list) + (desktop ? 8 : 3);
    }
    let detailsBottom = nextY;

    // Newly unlocked achievements: animate each badge popping grey → colour.
    // AF-0275: the pop-in plays on the first render of this game-over screen
    // only; every later render (submenu return, resize restart) draws them settled.
    const animate = !data.revealShown;
    data.revealShown = true;
    const unlocked = (data.newAchievements || []).filter((id) => TIER_BY_ID[id]);
    if (unlocked.length) {
      const block = this.revealUnlocks(unlocked, x, desktop ? Math.max(nextY, 356) : nextY, {
        scale,
        right,
        bottom: footerTop - 8,
        animate,
      });
      contentRight = Math.max(contentRight, block.right);
      detailsBottom = block.bottom + 4;
    }

    this.addPlates(contentRight, [
      { top: 128, bottom: detailsBottom },
      { top: footerTop, bottom: footerBottom },
    ]);
  }

  // End-of-run announcement: a celebratory headline + each newly earned badge
  // popping in and turning from grey to full colour (gray→color "earned" feel).
  // Returns the block's right and bottom edges.
  revealUnlocks(ids, x, y, { scale, right, bottom, animate = true }) {
    const desktop = scale === 1;
    const points = ids.reduce((sum, id) => sum + (TIER_BY_ID[id]?.points || 0), 0);
    const first = TIER_BY_ID[ids[0]];
    const headline =
      ids.length === 1
        ? `Achievement Unlocked — ${first.name}${first.label ? ` (${first.label})` : ''}`
        : `${ids.length} Achievements Unlocked!`;
    const title = this.add.text(x, y, `🏆 ${headline}`, {
      fontFamily: MENU_FONT,
      fontSize: menuFont(15, scale),
      color: '#ffd54f',
      wordWrap: { width: right - x },
    });
    const ptsY = y + (desktop ? Math.max(20, title.height + 2) : title.height);
    const pts = this.add.text(x, ptsY, `+${points} pts`, {
      fontFamily: MENU_FONT,
      fontSize: menuFont(12, scale),
      color: '#ffe082',
    });

    // Keep the badges inside the column (clear of the menu buttons) and above
    // the footer lines: shrink/wrap when they don't fit one full-size row.
    const boxTop = ptsY + (desktop ? 20 : pts.height + 2);
    const layout = layoutBadges(ids.length, right - x, bottom - boxTop);
    const size = layout.size;
    ids.forEach((id, i) => {
      const tier = TIER_BY_ID[id];
      const bx = x + layout.positions[i].x;
      const by = boxTop + layout.positions[i].y;
      const badge = addBadge(this, bx, by, tier, { size, unlocked: !animate });
      if (!animate) return;
      const tsx = badge.scaleX;
      const tsy = badge.scaleY;
      badge.setScale(0);
      this.tweens.add({
        targets: badge,
        scaleX: tsx,
        scaleY: tsy,
        duration: 320,
        delay: i * 200,
        ease: 'Back.out',
        onComplete: () => {
          applyBadgeState(badge, true);
          if (i === 0) playSfx(this, 'modGrant');
        },
      });
    });

    const edge = (axis) => Math.max(...layout.positions.map((p) => p[axis])) + size / 2;
    return {
      right: Math.max(x + title.width, x + pts.width, x + edge('x')),
      bottom: boxTop + edge('y'),
    };
  }

  // Main-menu "Best" showcase: the player's proudest stats, rarest badge, and
  // achievement level. Shown only on the idle menu (the game-over screen uses the
  // left column for the run summary).
  createBestShowcase(style, arena) {
    const save = Save.get();
    const stats = save.stats || {};
    const scale = this.summaryScale();
    const desktop = scale === 1;
    const x = 58;
    const right = this.columnRight();
    let contentRight = x;
    let contentBottom = 0;
    const add = (tx, ty, text, size, color, extra) => {
      const t = this.add.text(tx, ty, text, {
        ...style,
        fontSize: menuFont(size, scale),
        color,
        ...extra,
      });
      contentRight = Math.max(contentRight, tx + t.width);
      contentBottom = Math.max(contentBottom, ty + t.height);
      return t;
    };

    // Surface the checkpoint just under the title. (On the death screen the same
    // info is part of createGameOverDetails.)
    let top = 144;
    // BEST starts lower when the checkpoint line wraps.
    let y = desktop ? 150 : 156;
    const checkpointWave = Save.getCheckpointWave();
    if (checkpointWave > 0) {
      const cleared = Math.floor(checkpointWave / CFG.boss.everyNWaves);
      const line = add(
        x,
        130,
        `Checkpoint · Boss ${cleared} cleared · Continue at Wave ${checkpointWave + 1}`,
        14,
        '#69f0ae',
        { wordWrap: { width: right - x } },
      );
      top = 126;
      y = Math.max(y, line.y + line.height + 4);
    }

    contentRight = Math.max(
      contentRight,
      x + this.add.text(x, y, 'BEST', { ...style, fontSize: '20px', color: '#ffd54f' }).width,
    );
    y += 30;

    const rows = [
      `Best Wave: ${stats.bestWave || 0}`,
      `Best Score: ${stats.bestScore || 0}`,
      `Bosses Defeated: ${stats.bossesDefeated || 0}`,
    ];
    const pitch = Math.max(24, Math.round(21 * scale));
    rows.forEach((row, i) => {
      add(x, y + i * pitch, row, 16, '#eeeeee');
    });
    y += rows.length * pitch + 14;

    const points = unlockedPoints(save.achievements);
    const level = playerLevel(points, CFG.achievements?.pointsPerLevel ?? 100);
    add(x, y, `Level ${level}  ·  ${points} pts`, 14, '#d7c4f5');
    y += Math.max(30, Math.round(26 * scale));

    const best = bestUnlock(save.achievements);
    const label = add(x, y, 'Rarest unlock', 13, '#ffd54f');
    const header = desktop ? 18 : label.height + 2;
    if (best) {
      const size = 52;
      const badgeY = y + header + 32;
      addBadge(this, x + size / 2, badgeY, best, { size, unlocked: true });
      const name = best.label ? `${best.name} — ${best.label}` : best.name;
      const title = add(x + 60, y + header + 18, name, 14, '#ffffff', {
        wordWrap: { width: right - x - 60 },
      });
      const ptsY = title.y + (desktop ? Math.max(20, title.height + 2) : title.height);
      add(x + 60, ptsY, `+${best.points} pts`, 12, '#ffe082');
      contentBottom = Math.max(contentBottom, badgeY + size / 2);
    } else {
      add(x, y + header + 6, 'None yet — go earn one!', 13, '#bbbbbb');
    }
    const blockBottom = contentBottom + 8;

    const footer = add(x, this.scale.height - 46, arena, 14, '#d7f5c3');
    this.addPlates(contentRight, [
      { top, bottom: blockBottom },
      { top: footer.y - 6, bottom: footer.y + footer.height + 6 },
    ]);
  }

  createMenu(style) {
    // Right-anchored so the column keeps its ~60px right margin on a wider mobile
    // canvas (x = 520 on the desktop 800-wide canvas — identical there).
    const x = this.scale.width - 280;
    const width = 220;
    // Fit the column on the fixed 600px-tall canvas: as the action count grows,
    // tighten the row height/gap and raise the top so the bottom row and the
    // help line below it never clip off-screen. With 8 actions (CONTINUE shown)
    // the previous compact tier ran the SETTINGS row off the bottom edge.
    const count = this.actions.length;
    let y;
    let height;
    let gap;
    if (count > 7) {
      y = 80;
      height = 44;
      gap = 10;
    } else if (count > 5) {
      y = 150;
      height = 46;
      gap = 12;
    } else {
      y = 170;
      height = 54;
      gap = 16;
    }
    this.menuRow = { width, height };

    this.actionViews = this.actions.map((action, index) => {
      const top = y + index * (height + gap);
      const container = this.add.container(x, top);
      const bg = this.add.graphics();
      const frame = addButtonFrame(this);
      prepareButtonFrames(this, width, height, action.color);
      const label = this.add
        .text(28, height / 2, action.label, {
          ...style,
          fontSize: '22px',
        })
        .setOrigin(0, 0.5);
      const shortcut = this.add
        .text(width - 24, height / 2, action.shortcut.toUpperCase(), {
          ...style,
          fontSize: '10px',
          color: '#999999',
        })
        .setOrigin(0.5)
        .setVisible(!touchActive());

      container.add([bg, frame, label, shortcut].filter(Boolean));
      // Use a dedicated Zone matching the button's exact on-screen rectangle so
      // hover/click hit-testing is accurate (independent of container scaling).
      this.add
        .zone(x, top, width, height)
        .setOrigin(0, 0)
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => {
          this.input.setDefaultCursor('pointer');
          this.selectAction(index);
        })
        .on('pointerout', () => this.input.setDefaultCursor('default'))
        .on('pointerdown', () => this.activateAction(index));

      return { container, bg, frame, label, shortcut };
    });

    this.add
      .text(
        x + width / 2,
        y + this.actions.length * (height + gap) + 10,
        touchActive() ? 'tap to select' : 'click or use arrows + enter',
        {
          ...style,
          fontSize: '12px',
          color: '#cccccc',
        },
      )
      .setOrigin(0.5);

    this.selectAction(0);
  }

  onKey(event) {
    if (hasCommandModifier(event)) return;
    const k = event.key?.toLowerCase();
    if (
      [
        'arrowup',
        'arrowleft',
        'arrowdown',
        'arrowright',
        'enter',
        ' ',
        'n',
        't',
        's',
        'l',
        'm',
        'a',
        'o',
      ].includes(k) ||
      event.code === 'Space'
    ) {
      event.preventDefault?.();
    }
    if (event.key === 'ArrowUp' || event.key === 'ArrowLeft')
      this.selectAction(this.actionIndex - 1);
    else if (event.key === 'ArrowDown' || event.key === 'ArrowRight')
      this.selectAction(this.actionIndex + 1);
    // Auto-repeat from a key held at death must not trigger shortcuts (AF-0151).
    else if (event.repeat) return;
    else if (event.key === 'Enter' || event.key === ' ' || event.code === 'Space')
      this.activateAction(this.actionIndex);
    else if (k === 'n') this.scene.start('GameScene', { tutorial: false, startWave: 1 });
    else if (k === 't') this.scene.start('GameScene', { tutorial: true });
    else if (k === 's')
      this.scene.start('StoreScene', {
        returnScene: 'MainMenuScene',
        startWave: this.playStartWave,
        ...(this.gameOverData || {}),
      });
    else if (k === 'l')
      this.scene.start('LoadoutScene', {
        returnScene: 'MainMenuScene',
        startWave: this.playStartWave,
        ...(this.gameOverData || {}),
      });
    else if (k === 'm') this.scene.start('MonstersScene');
    else if (k === 'a')
      this.scene.start('AchievementsScene', {
        returnScene: 'MainMenuScene',
        ...(this.gameOverData || {}),
      });
    else if (k === 'o') this.scene.start('SettingsScene');
  }

  selectAction(index) {
    const next = Phaser.Math.Wrap(index, 0, this.actions.length);
    if (next !== this.actionIndex) playSfx(this, 'uiMove');
    this.actionIndex = next;
    this.actionViews.forEach((view, i) => {
      const selected = i === this.actionIndex;
      const action = this.actions[i];
      const rw = this.menuRow?.width ?? 220;
      const rh = this.menuRow?.height ?? 54;
      view.bg.clear();
      const spec = { width: rw, height: rh, color: action.color, selected };
      // Graphics button only when the frame art is missing.
      if (!showButtonFrame(this, view.frame, spec)) {
        view.bg.fillStyle(0x101710, selected ? 0.96 : 0.78);
        view.bg.fillRoundedRect(0, 0, rw, rh, 8);
        view.bg.lineStyle(selected ? 4 : 2, action.color, 1);
        view.bg.strokeRoundedRect(0, 0, rw, rh, 8);
      }
      if (selected) {
        view.bg.fillStyle(action.color, 1);
        view.bg.fillTriangle(-16, rh / 2, -5, rh / 2 - 7, -5, rh / 2 + 7);
      }
      view.label.setColor(selected ? '#ffffff' : '#dddddd');
      view.shortcut.setColor(selected ? '#ffffff' : '#aaaaaa');
      view.container.setScale(selected ? 1.03 : 1);
    });
  }

  activateAction(index) {
    this.input.setDefaultCursor('default');
    playSfx(this, 'uiConfirm');
    this.actions[index]?.action();
  }
}
