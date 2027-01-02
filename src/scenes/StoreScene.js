import Phaser from 'phaser';
import { evaluateStoreUnlocks, storeUnlockMessage } from '../achievements.js';
import { assetPath } from '../assetPath.js';
import { playSfx, preloadSfx } from '../audio.js';
import { MODS, TIER_COLORS, TIERS, WEAPONS } from '../catalog.js';
import { CFG } from '../config.js';
import { Save } from '../save.js';
import { skinsByPrice, skinThumb } from '../skins.js';
import { storeHint } from './menuHints.js';
import { takeStoreResume } from './resizeState.js';
import {
  addArenaBackdrop,
  addPlate,
  addTab,
  addTouchButton,
  hasCommandModifier,
  isTouchMode,
  menuFont,
  preloadArenaBackdrop,
  sceneMenuScale,
} from './sceneUtils.js';

const ROW_HEIGHT = 30;
const HEADER_HEIGHT = 16;
const ICON_SIZE = 28;
const LIST_TOP = 92;
const STORE_ITEMS = [...WEAPONS, ...MODS];
// Widest the description wraps, so that it stays on the panel of a wide touch
// canvas while the longest one still takes two lines at the 1.3 text scale.
const DESC_WRAP = 820;
const TRY_X = 650; // the weapon rows' [TRY] button, left of the row's right edge (750)
const TRY_GAP = 10; // least gap between a row's badge and its [TRY]
const BACK_INSET = 138; // touch BACK button's left edge, from the right of the canvas
const itemIconKey = (id) => `store-item-${id}`;
const tierColorNumber = (tier) => Phaser.Display.Color.HexStringToColor(TIER_COLORS[tier]).color;

export default class StoreScene extends Phaser.Scene {
  constructor() {
    super('StoreScene');
  }

  preload() {
    for (const item of STORE_ITEMS) {
      const key = itemIconKey(item.id);
      if (!this.textures.exists(key)) {
        this.load.image(key, assetPath(`assets/items/${item.id}.png`));
      }
    }
    // Skin thumbnails: the shared base frame plus each shipped skin's own
    // south-idle frame (skinThumb resolves which applies per skin).
    for (const skin of [{ id: 'default', assetsReady: true }, ...skinsByPrice()]) {
      const { key, path } = skinThumb(skin);
      if (!this.textures.exists(key)) {
        this.load.image(key, assetPath(path));
      }
    }
    preloadArenaBackdrop(this, Save.get().settings?.backgroundId);
    preloadSfx(this);
  }

  create() {
    // Carried only by onResize's restart (consumed here); a fresh entry gets defaults.
    const resume = takeStoreResume(this.scene.settings.data);
    this.tab = resume.tab;
    this.selectedIndex = resume.selectedIndex;
    this.confirmReset = false;
    this.menuScale = sceneMenuScale(this);
    if (addArenaBackdrop(this, Save.get().settings?.backgroundId)) this.addPlates();

    const style = {
      fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
      color: '#ffffff',
    };

    this.add.text(20, 16, 'STORE', { ...style, fontSize: '28px' });
    this.walletText = this.add
      .text(this.scale.width - 20, 22, '', { ...style, fontSize: '18px', color: '#ffd54f' })
      .setOrigin(1, 0);

    this.tabWeapons = this.add.text(20, 60, '[ WEAPONS ]', { ...style, fontSize: '16px' });
    this.tabMods = this.add.text(180, 60, 'EQUIPMENT', { ...style, fontSize: '16px' });
    this.tabSkins = this.add.text(360, 60, 'SKINS', { ...style, fontSize: '16px' });
    this.tabs = {
      weapons: addTab(this, this.tabWeapons, () => this.setTab('weapons')),
      mods: addTab(this, this.tabMods, () => this.setTab('mods')),
      skins: addTab(this, this.tabSkins, () => this.setTab('skins')),
    };

    this.listGroup = this.add.container(0, 0);

    // Large character preview shown only in the Skins tab (centered below the
    // 8-row list, which ends ~y=332; clears the bottom panel at y=522).
    const previewCx = Math.round(this.scale.width / 2);
    const previewCy = 400;
    this.skinPreviewBg = this.add
      .rectangle(previewCx, previewCy, 130, 130, 0x0a0a14, 1)
      .setStrokeStyle(2, 0x444444, 1)
      .setVisible(false);
    this.skinPreviewImg = this.add
      .image(previewCx, previewCy, itemIconKey(STORE_ITEMS[0].id))
      .setDisplaySize(120, 120)
      .setVisible(false);
    this.skinPreviewLabel = this.add
      .text(previewCx, previewCy + 68, '', {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: menuFont(13, this.menuScale),
        color: '#aaaaaa',
      })
      .setOrigin(0.5, 0)
      .setVisible(false);

    this.previewFrame = this.add
      .rectangle(50, this.scale.height - 54, 54, 54, 0x101010, 1)
      .setStrokeStyle(2, 0x666666, 1);
    this.previewIcon = this.add
      .image(50, this.scale.height - 54, itemIconKey(STORE_ITEMS[0].id))
      .setDisplaySize(48, 48)
      .setVisible(false);
    this.descText = this.add.text(90, this.scale.height - 78, '', {
      ...style,
      fontSize: menuFont(14, this.menuScale),
      color: '#bbbbbb',
      wordWrap: { width: Math.min(this.scale.width - 110, DESC_WRAP) },
    });

    this.hintText = this.add.text(20, this.scale.height - 24, storeHint(isTouchMode()), {
      ...style,
      fontSize: menuFont(12, this.menuScale),
      color: '#666',
    });

    // Full-canvas dark backdrop so no row/price text shows through or beside the
    // prompt on any tab.
    this.confirmBackdrop = this.add
      .rectangle(
        this.scale.width / 2,
        this.scale.height / 2,
        this.scale.width,
        this.scale.height,
        0x000000,
        1,
      )
      .setDepth(1300)
      .setVisible(false);
    this.confirmText = this.add
      .text(
        this.scale.width / 2,
        this.scale.height / 2,
        'RESET ALL PROGRESS?\nErases everything, including settings.\nCannot be undone.\nY confirm  ·  N cancel',
        { ...style, fontSize: '18px', color: '#ff5252', align: 'center', lineSpacing: 4 },
      )
      .setOrigin(0.5)
      .setDepth(1310)
      .setVisible(false);

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);
    this.input.keyboard.on('keydown', this.onKey, this);

    // Stateless layout: rebuild on a mobile rotate / fullscreen toggle.
    this.onResize = () =>
      this.scene.restart({
        ...this.scene.settings.data,
        resumeUi: { tab: this.tab, selectedIndex: this.selectedIndex },
      });
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);

    this.createTouchControls();
    this.refresh();
  }

  // One plate behind the title and wallet, across the canvas and above the touch
  // BACK button; one behind the tabs, list, detail and footer of every tab.
  addPlates() {
    const { width, height } = this.scale;
    const alpha = CFG.menu.arenaPlateAlpha;
    addPlate(this, { x: 10, y: 8, w: width - 20, h: 42 }, alpha);
    // Ends left of BACK, or passes behind all of it where the canvas is too narrow.
    const narrow = DESC_WRAP + 90;
    const panelWidth = 10 + narrow < width - BACK_INSET ? narrow : width - 20;
    addPlate(this, { x: 10, y: 53, w: panelWidth, h: height - 57 }, alpha);
  }

  // The list rows and the tab zones are directly tappable (see refresh() and
  // create()), so touch only needs an on-screen BACK button. Touch buys are
  // routed through a confirmation dialog (createBuyConfirm) so a stray tap can't
  // spend coins.
  createTouchControls() {
    if (!isTouchMode()) return;
    addTouchButton(this, {
      x: this.scale.width - BACK_INSET,
      y: 56,
      width: 124,
      height: 46,
      label: '‹ BACK',
      onClick: () => this.back(),
    });
    this.createBuyConfirm();
  }

  createBuyConfirm() {
    const w = this.scale.width;
    const h = this.scale.height;
    const style = { fontFamily: 'ui-monospace, Menlo, Consolas, monospace', color: '#ffffff' };

    // Full-canvas blocker dims the screen and swallows taps on the list behind
    // the dialog (Phaser input is top-only, so the dialog buttons still win).
    const blocker = this.add
      .rectangle(0, 0, w, h, 0x000000, 0.6)
      .setOrigin(0)
      .setDepth(1390)
      .setInteractive()
      .on('pointerdown', () => this.hideBuyConfirm());
    const panel = this.add
      .rectangle(w / 2, h / 2, 460, 180, 0x101710, 0.98)
      .setStrokeStyle(2, 0x69f0ae)
      .setDepth(1400);
    const text = this.add
      .text(w / 2, h / 2 - 40, '', { ...style, fontSize: '18px', align: 'center' })
      .setOrigin(0.5)
      .setDepth(1450);
    const yes = addTouchButton(this, {
      x: w / 2 - 150,
      y: h / 2 + 12,
      width: 134,
      height: 48,
      label: 'BUY',
      color: 0xffd54f,
      onClick: () => this.confirmBuy(),
    });
    const no = addTouchButton(this, {
      x: w / 2 + 16,
      y: h / 2 + 12,
      width: 134,
      height: 48,
      label: 'CANCEL',
      onClick: () => this.hideBuyConfirm(),
    });

    this.buyConfirm = { blocker, panel, text, yes, no };
    this.pendingBuy = null;
    this.setBuyConfirmVisible(false);
  }

  setBuyConfirmVisible(visible) {
    if (!this.buyConfirm) return;
    const { blocker, panel, text, yes, no } = this.buyConfirm;
    blocker.setVisible(visible);
    if (visible) blocker.setInteractive();
    else blocker.disableInteractive();
    panel.setVisible(visible);
    text.setVisible(visible);
    yes.setVisible(visible);
    no.setVisible(visible);
  }

  showBuyConfirm(entry) {
    if (!this.buyConfirm) return;
    this.pendingBuy = entry;
    this.buyConfirm.text.setText(`Buy ${entry.name}\nfor ¢${entry.price}?`);
    this.setBuyConfirmVisible(true);
  }

  hideBuyConfirm() {
    this.pendingBuy = null;
    this.setBuyConfirmVisible(false);
  }

  confirmBuy() {
    if (!this.pendingBuy) return;
    this.tryBuy();
    this.hideBuyConfirm();
  }

  back() {
    playSfx(this, 'uiCancel');
    const data = this.scene.settings.data || {};
    this.scene.start(data.returnScene || 'MainMenuScene', data);
  }

  // AF-0371: the practice room is a GameScene sandbox (nothing is saved or
  // counted). BACK / Esc there returns here on the same tab and row, through the
  // same resumeUi state a resize restart carries.
  startPractice(index) {
    if (this.tab !== 'weapons' || this.confirmReset || this.pendingBuy) return;
    const entry = this.entries[index];
    if (!entry) return;
    playSfx(this, 'uiConfirm');
    const { resumeUi: _drop, ...data } = this.scene.settings.data || {};
    this.scene.start('GameScene', {
      practice: true,
      practiceWeapon: entry.id,
      returnScene: 'StoreScene',
      returnData: { ...data, resumeUi: { tab: this.tab, selectedIndex: index } },
    });
  }

  setTab(tab) {
    if (this.confirmReset) return; // reset prompt swallows input
    if (this.tab === tab) return;
    playSfx(this, 'uiMove');
    this.tab = tab;
    this.selectedIndex = 0;
    this.refresh();
  }

  switchTab(dir = 1) {
    const tabs = ['weapons', 'mods', 'skins'];
    const i = tabs.indexOf(this.tab);
    this.setTab(tabs[(i + dir + tabs.length) % tabs.length]);
  }

  moveSelection(dir) {
    const next = Phaser.Math.Clamp(this.selectedIndex + dir, 0, this.entries.length - 1);
    if (next !== this.selectedIndex) playSfx(this, 'uiMove');
    this.selectedIndex = next;
    this.refresh();
  }

  // Click/tap a row: select it (preview) and, when buy is true, attempt the
  // purchase. Deferred a tick because refresh() destroys and rebuilds the row
  // objects, including the one whose pointer event is firing.
  selectRow(index, buy) {
    if (this.confirmReset) return; // reset prompt swallows input
    if (this.pendingBuy) return; // a confirm dialog is open
    this.time.delayedCall(0, () => {
      const idx = Phaser.Math.Clamp(index, 0, this.entries.length - 1);
      const changed = idx !== this.selectedIndex;
      this.selectedIndex = idx;
      if (buy) {
        // On touch, confirm before spending coins; desktop clicks buy directly.
        const entry = this.entries[idx];
        const buyable = entry && !entry.owned && !entry.locked && Save.get().wallet >= entry.price;
        if (isTouchMode() && buyable) {
          this.refresh();
          this.showBuyConfirm(entry);
          return;
        }
        this.tryBuy();
        this.refresh();
      } else if (changed) {
        this.refresh();
      }
    });
  }

  shutdown() {
    this.hintTimer = null;
    this.input.keyboard.off('keydown', this.onKey, this);
    this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
  }

  setResetPrompt(visible) {
    this.confirmReset = visible;
    this.confirmBackdrop.setVisible(visible);
    // Swallow pointer input over the list while shown (no click-to-cancel).
    if (visible) this.confirmBackdrop.setInteractive();
    else this.confirmBackdrop.disableInteractive();
    this.confirmText.setVisible(visible);
  }

  onKey(event) {
    if (hasCommandModifier(event)) return;
    // Held action keys must not re-fire on auto-repeat (AF-0154); arrows and Tab repeat.
    const repeat = event.repeat === true;
    if (this.pendingBuy) {
      if (repeat) return;
      if (event.key === 'y' || event.key === 'Y' || event.key === 'Enter') this.confirmBuy();
      else if (event.key === 'n' || event.key === 'N' || event.key === 'Escape')
        this.hideBuyConfirm();
      return;
    }
    if (this.confirmReset) {
      if (repeat) return;
      if (event.key === 'y' || event.key === 'Y') {
        Save.reset();
        this.setResetPrompt(false);
        this.refresh();
      } else if (event.key === 'n' || event.key === 'N' || event.key === 'Escape') {
        this.setResetPrompt(false);
      }
      return;
    }
    if (event.key === 'b' || event.key === 'B' || event.key === 'Escape') {
      if (repeat) return;
      this.back();
      return;
    }
    if (event.key === 'r' || event.key === 'R') {
      if (repeat) return;
      this.setResetPrompt(true);
      return;
    }
    if (event.key === 't' || event.key === 'T') {
      if (repeat) return;
      this.startPractice(this.selectedIndex);
      return;
    }
    if (event.key === 'Tab' || event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault?.();
      this.switchTab(event.key === 'ArrowLeft' ? -1 : 1);
      return;
    }
    if (event.key === 'ArrowUp') {
      this.moveSelection(-1);
      return;
    }
    if (event.key === 'ArrowDown') {
      this.moveSelection(1);
      return;
    }
    if (event.key === 'Enter') {
      if (repeat) return;
      this.tryBuy();
      return;
    }
  }

  tryBuy() {
    const entry = this.entries[this.selectedIndex];
    if (!entry) {
      playSfx(this, 'purchaseFail');
      return;
    }
    if (this.tab === 'skins') {
      this.trySkinAction(entry);
      return;
    }
    if (entry.owned || entry.locked) {
      playSfx(this, 'purchaseFail');
      return;
    }
    const save = Save.get();
    if (save.wallet < entry.price) {
      playSfx(this, 'purchaseFail');
      return;
    }
    if (this.tab === 'weapons') Save.buyWeapon(entry.id, entry.price);
    else Save.buyMod(entry.id, entry.price);
    playSfx(this, 'purchase');
    if (this.tab === 'weapons') this.unlockAfterWeaponBuy();
    this.refresh();
  }

  // Collection achievements (Arsenal) read persisted save state, so evaluate
  // right after a weapon buy instead of waiting for a later run to end.
  unlockAfterWeaponBuy() {
    const fresh = evaluateStoreUnlocks(Save.get());
    if (!fresh.length) return;
    Save.unlockAchievements(fresh);
    this.hintText.setText(storeUnlockMessage(fresh));
    this.hintTimer?.remove(false);
    // Scene clock: dies with the scene, so nothing fires after shutdown.
    this.hintTimer = this.time.delayedCall(2500, () => {
      this.hintTimer = null;
      this.hintText?.setText(storeHint(isTouchMode()));
    });
  }

  // Skins: an owned-but-unequipped skin equips on click/tap; an unowned skin is
  // bought (and auto-equipped); the equipped skin does nothing.
  trySkinAction(entry) {
    if (entry.equipped) {
      playSfx(this, 'uiMove');
      return;
    }
    if (entry.owned) {
      Save.equipSkin(entry.id);
      playSfx(this, 'uiConfirm');
      this.refresh();
      return;
    }
    const save = Save.get();
    if (save.wallet < entry.price) {
      playSfx(this, 'purchaseFail');
      return;
    }
    Save.buySkin(entry.id, entry.price);
    Save.equipSkin(entry.id);
    playSfx(this, 'purchase');
    this.refresh();
  }

  refresh() {
    const save = Save.get();
    this.walletText.setText(`¢ ${save.wallet}`);
    this.tabWeapons.setText(this.tab === 'weapons' ? '[ WEAPONS ]' : '  WEAPONS  ');
    this.tabMods.setText(this.tab === 'mods' ? '[ EQUIPMENT ]' : '  EQUIPMENT  ');
    this.tabSkins.setText(this.tab === 'skins' ? '[ SKINS ]' : '  SKINS  ');
    for (const [id, tab] of Object.entries(this.tabs)) tab.setActive(id === this.tab);

    this.entries = [];
    if (this.tab === 'skins') {
      // Skins are a flat list sorted cheapest → most expensive (no tier groups).
      const ownedSkins = new Set(save.ownedSkins || ['default']);
      const equippedId = save.loadout?.skin || 'default';
      for (const skin of skinsByPrice()) {
        const thumb = skinThumb(skin);
        this.entries.push({
          id: skin.id,
          name: skin.name,
          tier: skin.tier,
          price: skin.price,
          description: skin.description,
          owned: ownedSkins.has(skin.id),
          equipped: skin.id === equippedId,
          locked: false,
          tint: thumb.tint,
          iconKey: thumb.key,
        });
      }
    } else {
      const source = this.tab === 'weapons' ? WEAPONS : MODS;
      const ownedSet = new Set(this.tab === 'weapons' ? save.ownedWeapons : save.ownedMods);
      const legendaryUnlocked = (save.stats?.bestWave ?? 0) >= 25;
      for (const tier of TIERS) {
        const items = source.filter(
          (it) => it.tier === tier && (this.tab === 'weapons' || it.price > 0),
        );
        for (const it of items) {
          this.entries.push({
            id: it.id,
            name: it.name,
            tier: it.tier,
            price: it.price,
            description: it.description,
            owned: ownedSet.has(it.id),
            locked: it.tier === 'legendary' && !legendaryUnlocked,
            iconKey: itemIconKey(it.id),
          });
        }
      }
    }
    if (this.selectedIndex >= this.entries.length)
      this.selectedIndex = Math.max(0, this.entries.length - 1);

    this.listGroup.removeAll(true);

    // Touch: the scaled tier header is taller than HEADER_HEIGHT, so lift it a few
    // px and add 1 px of gap (0 / 0 on desktop). Bounded so the Equipment tab
    // still clears the description line.
    const headerLift = Math.round(10 * (this.menuScale - 1));
    const headerGap = this.menuScale > 1 ? 1 : 0;
    let y = LIST_TOP;
    let lastTier = null;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i];
      // Skins render as a flat price-sorted list — no tier-group headers.
      if (this.tab !== 'skins' && e.tier !== lastTier) {
        const header = this.add.text(20, y - headerLift, e.tier.toUpperCase(), {
          fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
          fontSize: menuFont(14, this.menuScale),
          color: TIER_COLORS[e.tier],
        });
        this.listGroup.add(header);
        y += HEADER_HEIGHT + headerGap;
        lastTier = e.tier;
      }

      const isSelected = i === this.selectedIndex;
      const rowBg = this.add
        .rectangle(30, y - 1, 720, ROW_HEIGHT, 0xffffff, isSelected ? 0.07 : 0)
        .setOrigin(0, 0);
      if (isSelected) rowBg.setStrokeStyle(1, 0xffffff, 0.16);
      // Tap/click the row to select it; clicking buys it (hover previews on
      // desktop). Index is captured per row.
      rowBg
        .setInteractive({ useHandCursor: true })
        .on('pointerover', () => this.selectRow(i, false))
        .on('pointerdown', () => this.selectRow(i, true));
      this.listGroup.add(rowBg);

      const marker = this.add.text(38, y + 7, isSelected ? '▶' : '', {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: menuFont(14, this.menuScale),
        color: '#ffd54f',
      });
      this.listGroup.add(marker);

      const icon = this.add
        .image(64, y + ROW_HEIGHT / 2, e.iconKey)
        .setDisplaySize(ICON_SIZE, ICON_SIZE);
      // Placeholder skins recolour the shared thumbnail with the skin's tint.
      if (e.tint != null) icon.setTint(e.tint);
      this.listGroup.add(icon);

      const nameLine = this.add.text(92, y + 7, e.name, {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: menuFont(14, this.menuScale),
        color: isSelected ? '#ffffff' : '#dddddd',
      });
      this.listGroup.add(nameLine);

      const priceText = this.add.text(410, y + 7, `¢ ${e.price}`, {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: menuFont(14, this.menuScale),
        color: '#ffd54f',
      });
      this.listGroup.add(priceText);

      let badge;
      let badgeColor = '#888';
      if (this.tab === 'skins' && e.equipped) {
        badge = '[EQUIPPED]';
        badgeColor = '#4caf50';
      } else if (this.tab === 'skins' && e.owned) {
        badge = '[EQUIP]';
        badgeColor = '#29b6f6';
      } else if (e.owned) {
        badge = '[OWNED]';
        badgeColor = '#4caf50';
      } else if (e.locked) {
        badge = '[WAVE 25]';
        badgeColor = '#ab47bc';
      } else if (save.wallet < e.price) {
        badge = `[NEED ¢${e.price - save.wallet}]`;
        badgeColor = '#ef5350';
      } else {
        badge = '[BUY]';
        badgeColor = '#ffd54f';
      }
      const badgeText = this.add.text(520, y + 7, badge, {
        fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
        fontSize: menuFont(14, this.menuScale),
        color: badgeColor,
      });
      this.listGroup.add(badgeText);

      // AF-0371: TRY opens the practice room with this weapon (any weapon, owned
      // or not). Its own hit zone, so tapping it never also buys the row.
      if (this.tab === 'weapons') {
        const tryPad = this.menuScale > 1 ? 3 : 5;
        const tryBtn = this.add
          .text(Math.max(TRY_X, badgeText.x + badgeText.width + TRY_GAP), y + 7 - tryPad, '[TRY]', {
            fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
            fontSize: menuFont(14, this.menuScale),
            color: '#4fc3f7',
          })
          .setPadding(8, tryPad, 8, tryPad)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => this.startPractice(i));
        this.listGroup.add(tryBtn);
      }

      y += ROW_HEIGHT;
    }

    const cur = this.entries[this.selectedIndex];
    let desc = cur ? cur.description : '';
    if (cur?.locked) desc += '  — Locked: reach wave 25 to unlock legendary items.';
    this.descText.setText(desc);

    const isSkins = this.tab === 'skins';
    if (cur) {
      this.previewFrame.setVisible(!isSkins).setStrokeStyle(2, tierColorNumber(cur.tier), 1);
      this.previewIcon.setTexture(cur.iconKey).setVisible(!isSkins);
      if (cur.tint != null) this.previewIcon.setTint(cur.tint);
      else this.previewIcon.clearTint();
    } else {
      this.previewFrame.setVisible(false);
      this.previewIcon.setVisible(false);
    }

    // Large skin character preview — shows the selected skin's neutral south-idle
    // pose prominently below the list when the Skins tab is active.
    if (isSkins && cur) {
      this.skinPreviewBg.setVisible(true).setStrokeStyle(2, tierColorNumber(cur.tier), 1);
      this.skinPreviewImg.setTexture(cur.iconKey).setDisplaySize(120, 120).setVisible(true);
      if (cur.tint != null) this.skinPreviewImg.setTint(cur.tint);
      else this.skinPreviewImg.clearTint();
      this.skinPreviewLabel
        .setText(cur.name)
        .setStyle({ color: TIER_COLORS[cur.tier] || '#ffffff' })
        .setVisible(true);
    } else {
      this.skinPreviewBg.setVisible(false);
      this.skinPreviewImg.setVisible(false);
      this.skinPreviewLabel.setVisible(false);
    }
  }
}
