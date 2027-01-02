import Phaser from 'phaser';
import { assetPath } from '../assetPath.js';
import { playSfx, preloadSfx } from '../audio.js';
import { MODS, MODS_BY_ID, TIER_COLORS, WEAPONS, WEAPONS_BY_ID } from '../catalog.js';
import { CFG } from '../config.js';
import { Save } from '../save.js';
import { getSkin, skinsByPrice, skinThumb } from '../skins.js';
import { arrowHitZones, TOUCH_VALUE_X } from './loadoutTouchZones.js';
import { loadoutHint, loadoutKeyAction, loadoutNoSecondaryText } from './menuHints.js';
import { takeLoadoutResume } from './resizeState.js';
import {
  addArenaBackdrop,
  addPlate,
  addTouchButton,
  hasCommandModifier,
  isTouchMode,
  preloadArenaBackdrop,
} from './sceneUtils.js';

const SLOT_LABELS = ['WEAPON 1', 'WEAPON 2', 'EQUIPMENT 1', 'EQUIPMENT 2', 'SKIN'];
const SKIN_SLOT = 4;
// Slot vertical layout. Tightened from the original 84px pitch so the fifth
// (SKIN) slot still clears the touch START button at the bottom of the canvas.
const SLOT_TOP = 108;
const SLOT_PITCH = 78;
const slotY = (i) => SLOT_TOP + i * SLOT_PITCH;
const tierColorNumber = (tier) =>
  Phaser.Display.Color.HexStringToColor(TIER_COLORS[tier] || TIER_COLORS.common).color;
// Desktop draws the value at x=255; touch shifts it right (TOUCH_VALUE_X, 296) to make
// room for the ◀.
const DESKTOP_VALUE_X = 255;
// On touch the description drops below the value so the tall ◀/▶ tap targets
// (aligned to the value line) never cover it (desktop keeps the default +32).
const TOUCH_DESC_DY = 46;
const DESC_WRAP = 510;
// Touch arrow hit zones (AF-0306) sit just under the drawn boxes' own zones
// (addTouchButton uses depth 1500 + 2) and above the row zones (depth 0).
const ARROW_ZONE_DEPTH = 1501;
// Desktop `<` / `>` click targets (AF-0304), px square, centred on the glyph.
const GLYPH_HIT = 32;
// Shares the StoreScene icon key scheme so textures are reused once loaded.
const itemIconKey = (id) => `store-item-${id}`;

export default class LoadoutScene extends Phaser.Scene {
  constructor() {
    super('LoadoutScene');
  }

  preload() {
    for (const item of [...WEAPONS, ...MODS]) {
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
    // 0 = weapon1, 1 = weapon2, 2 = mod1, 3 = mod2, 4 = skin. Carried only by
    // onResize's restart (consumed here); a fresh entry starts at WEAPON 1.
    this.slotIndex = takeLoadoutResume(this.scene.settings.data, SLOT_LABELS.length).slotIndex;

    const save = Save.get();
    this.weaponIds = [
      save.loadout.weapons?.[0] || save.loadout.weapon || 'pistol',
      save.loadout.weapons?.[1] ?? null,
    ];
    this.modIds = [save.loadout.mods?.[0] ?? null, save.loadout.mods?.[1] ?? null];
    this.skinId = save.loadout.skin || 'default';
    const hasArena = addArenaBackdrop(this, save.settings?.backgroundId);

    const style = {
      fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
      color: '#ffffff',
    };

    this.add.text(20, 16, 'LOADOUT', { ...style, fontSize: '28px' });
    const subtitle = this.add.text(
      20,
      56,
      'pick up to 2 weapons and up to 2 equipment for your next run',
      {
        ...style,
        fontSize: '14px',
        color: '#aaaaaa',
      },
    );

    this.slotTexts = [];
    this.slotIcons = [];
    this.slotValues = [];
    this.slotDescs = [];

    for (let i = 0; i < SLOT_LABELS.length; i++) {
      const y = slotY(i);
      const label = this.add.text(40, y, SLOT_LABELS[i], {
        ...style,
        fontSize: '16px',
        color: '#888',
      });
      const frame = this.add
        .rectangle(200, y + 14, 50, 50, 0x101010, 1)
        .setStrokeStyle(2, 0x444444, 1);
      const icon = this.add
        .image(200, y + 14, '__DEFAULT')
        .setDisplaySize(44, 44)
        .setVisible(false);
      const value = this.add.text(DESKTOP_VALUE_X, y, '', { ...style, fontSize: '24px' });
      const desc = this.add.text(DESKTOP_VALUE_X, y + 32, '', {
        ...style,
        fontSize: '13px',
        color: '#bbb',
        wordWrap: { width: this.descWrap() },
      });
      this.slotTexts.push(label);
      this.slotIcons.push({ frame, icon });
      this.slotValues.push(value);
      this.slotDescs.push(desc);
    }

    this.hintText = this.add.text(20, this.scale.height - 36, loadoutHint(isTouchMode()), {
      ...style,
      fontSize: '12px',
      color: '#666',
    });

    if (hasArena) this.addPlates(subtitle);

    this.input.keyboard.on('keydown', this.onKey, this);
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, this.shutdown, this);

    // Stateless layout: rebuild on a mobile rotate / fullscreen toggle.
    this.onResize = () =>
      this.scene.restart({
        ...this.scene.settings.data,
        resumeUi: { slotIndex: this.slotIndex },
      });
    this.scale.on(Phaser.Scale.Events.RESIZE, this.onResize, this);

    this.createTouchControls();
    this.refresh();
  }

  // Narrower than DESC_WRAP only on an 800-wide touch canvas, where the shifted
  // description would otherwise reach past the right edge.
  descWrap() {
    const x = isTouchMode() ? TOUCH_VALUE_X : DESKTOP_VALUE_X;
    return Math.min(DESC_WRAP, this.scale.width - x - 12);
  }

  // Plates behind the header, the five slots and the footer hint. The slot plate
  // has room for the longest choice and a two-line description, so cycling never
  // needs a redraw.
  addPlates(subtitle) {
    const touch = isTouchMode();
    const alpha = CFG.menu.arenaPlateAlpha;
    const right = (touch ? TOUCH_VALUE_X : DESKTOP_VALUE_X) + this.descWrap() + 8;
    const bottom = slotY(SKIN_SLOT) + (touch ? TOUCH_DESC_DY : 32) + 40;
    const hint = this.hintText;
    addPlate(this, { x: 10, y: 8, w: subtitle.width + 20, h: 74 }, alpha);
    addPlate(this, { x: 10, y: 92, w: right - 10, h: bottom - 92 }, alpha);
    addPlate(this, { x: 10, y: hint.y - 7, w: hint.width + 20, h: hint.height + 14 }, alpha);
  }

  // Touch: each slot is directly tappable to select it, with inline ◀/▶ arrows to
  // cycle its weapon/equipment choice both ways. Only BACK and START need stacked
  // buttons. Desktop keeps the keyboard flow untouched.
  createTouchControls() {
    if (!isTouchMode()) {
      this.createDesktopMouseZones();
      return;
    }
    const bw = 124;
    const bh = 46;
    const x = this.scale.width - bw - 14;
    addTouchButton(this, {
      x,
      y: 18,
      width: bw,
      height: bh,
      label: '‹ BACK',
      onClick: () => this.back(),
    });
    addTouchButton(this, {
      x,
      y: this.scale.height - bh - 18,
      width: bw,
      height: bh,
      label: 'START',
      color: 0xffd54f,
      onClick: () => this.startRun(),
    });

    // Shift the value right to make room for the ◀ arrow and flank the value with
    // arrows ("◀ Name ▶"). The arrows align to the value line; the description is
    // pushed down so the tall tap targets never cover it. ▶ is repositioned in
    // refresh() to sit right after the (variable-width) value.
    this.slotArrows = [];
    for (let i = 0; i < SLOT_LABELS.length; i++) {
      const y = slotY(i);
      this.slotValues[i].setX(TOUCH_VALUE_X);
      this.slotDescs[i].setX(TOUCH_VALUE_X).setY(y + TOUCH_DESC_DY);
      // Tap the left part of the row (label/icon/value) to select it.
      this.add
        .zone(36, y - 6, 680, 74)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.selectSlot(i));
      const left = addTouchButton(this, {
        x: TOUCH_VALUE_X - 48,
        y: y - 4,
        width: 38,
        height: 38,
        label: '◀',
        fontSize: '16px',
        onClick: () => this.cycleSlot(i, -1),
      });
      const right = addTouchButton(this, {
        x: TOUCH_VALUE_X,
        y: y - 4,
        width: 38,
        height: 38,
        label: '▶',
        fontSize: '16px',
        onClick: () => this.cycleSlot(i, 1),
      });
      const reach = (dir) =>
        this.add
          .zone(0, 0, 1, 1)
          .setOrigin(0)
          .setDepth(ARROW_ZONE_DEPTH)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => this.cycleSlot(i, dir));
      this.slotArrows.push({ left, right, leftReach: reach(-1), rightReach: reach(1) });
    }
  }

  // Desktop mouse (AF-0304): invisible zones only, nothing is drawn. A click on a
  // row selects it (like ↑/↓); a click on the `<` / `>` of the value text cycles it
  // (like ←/→). The glyph zones are created after the row zones so they win the
  // hit test, and each is GLYPH_HIT px square at least. `>` follows the value text
  // in layoutGlyphZones() (called from refresh()).
  createDesktopMouseZones() {
    this.glyphZones = [];
    for (let i = 0; i < SLOT_LABELS.length; i++) {
      this.add
        .zone(36, slotY(i) - 6, 680, 74)
        .setOrigin(0)
        .setInteractive({ useHandCursor: true })
        .on('pointerdown', () => this.selectSlot(i));
    }
    for (let i = 0; i < SLOT_LABELS.length; i++) {
      const zone = (dir) =>
        this.add
          .zone(0, 0, GLYPH_HIT, GLYPH_HIT)
          .setInteractive({ useHandCursor: true })
          .on('pointerdown', () => this.cycleSlot(i, dir));
      this.glyphZones.push({ left: zone(-1), right: zone(1) });
    }
  }

  // Centres each desktop glyph zone on its `<` / `>` character (called from refresh()).
  layoutGlyphZones() {
    if (!this.glyphZones) return;
    for (let i = 0; i < this.glyphZones.length; i++) {
      const value = this.slotValues[i];
      const cy = value.y + value.height / 2;
      const charW = value.width / Math.max(1, value.text.length);
      this.glyphZones[i].left.setPosition(value.x + charW / 2, cy);
      this.glyphZones[i].right.setPosition(value.x + value.width - charW / 2, cy);
    }
  }

  // Keeps each ▶ arrow tucked right after its value text (called from refresh()),
  // and sizes the larger invisible ◀/▶ hit zones behind them (AF-0306). The drawn
  // boxes are unchanged. The zones never cover the row above's description: its
  // wrapped lines are passed in as blockers (a monospace last line is as wide as
  // the widest line scaled by its character count).
  layoutSlotArrows() {
    if (!this.slotArrows) return;
    for (let i = 0; i < this.slotArrows.length; i++) {
      const y = slotY(i);
      const value = this.slotValues[i];
      const arrows = this.slotArrows[i];
      arrows.right.setPosition(value.x + value.width + 12, y - 4);
      const zones = arrowHitZones(y, value.x + value.width, this.descLineRects(i - 1));
      for (const [zone, r] of [
        [arrows.leftReach, zones.left],
        [arrows.rightReach, zones.right],
      ]) {
        zone.setPosition(r.x, r.y).setSize(r.w, r.h);
      }
    }
  }

  // One rect per wrapped line of slot `i`'s description (none for i < 0).
  descLineRects(i) {
    const desc = this.slotDescs[i];
    if (!desc) return [];
    const lines = desc.getWrappedText();
    const widest = Math.max(1, ...lines.map((l) => l.length));
    const lineH = desc.height / lines.length;
    return lines.map((line, n) => ({
      x: desc.x,
      y: desc.y + n * lineH,
      w: (desc.width * line.length) / widest,
      h: lineH,
    }));
  }

  selectSlot(i) {
    if (i !== this.slotIndex) playSfx(this, 'uiMove');
    this.slotIndex = i;
    this.refresh();
  }

  // Select the tapped slot, then cycle its choice (the inline ◀/▶ arrows).
  cycleSlot(i, dir) {
    this.slotIndex = i;
    this.cycle(dir);
  }

  back() {
    playSfx(this, 'uiCancel');
    const data = this.scene.settings.data || {};
    this.scene.start(data.returnScene || 'MainMenuScene', data);
  }

  moveSlot(dir) {
    playSfx(this, 'uiMove');
    this.slotIndex = (this.slotIndex + dir + SLOT_LABELS.length) % SLOT_LABELS.length;
    this.refresh();
  }

  startRun() {
    playSfx(this, 'uiConfirm');
    Save.setLoadout(this.weaponIds, this.modIds, this.skinId);
    // Honor the start wave the menu handed us (checkpoint continue vs new game).
    const startWave = this.scene.settings.data?.startWave || 1;
    this.scene.start('GameScene', { tutorial: false, startWave });
  }

  shutdown() {
    this.input.keyboard.off('keydown', this.onKey, this);
    this.scale.off(Phaser.Scale.Events.RESIZE, this.onResize, this);
  }

  onKey(event) {
    if (hasCommandModifier(event)) return;
    const action = loadoutKeyAction(event.key);
    if (!action) return;
    // Held back/start must not re-fire on auto-repeat, e.g. an Enter carried over from the menu
    // (AF-0154); slot and cycle keys repeat.
    if (event.repeat && (action.type === 'back' || action.type === 'start')) return;
    if (action.type === 'back') this.back();
    else if (action.type === 'slot') this.moveSlot(action.dir);
    else if (action.type === 'cycle') this.cycle(action.dir);
    else if (action.type === 'start') this.startRun();
  }

  cycle(dir) {
    playSfx(this, 'uiMove');
    const save = Save.get();
    if (this.slotIndex === 0 || this.slotIndex === 1) {
      const isPrimary = this.slotIndex === 0;
      const other = this.weaponIds[isPrimary ? 1 : 0];
      const avail = (save.ownedWeapons.length ? save.ownedWeapons : ['pistol']).filter(
        (w) => w !== other,
      );
      // The primary weapon is required; the secondary slot may be empty.
      const choices = isPrimary ? avail : [null, ...avail];
      if (!choices.length) return;
      const cur = this.weaponIds[this.slotIndex];
      const idx = Math.max(0, choices.indexOf(cur));
      this.weaponIds[this.slotIndex] = choices[(idx + dir + choices.length) % choices.length];
    } else if (this.slotIndex === SKIN_SLOT) {
      // Cycle through owned skins (price order); buy more in the store.
      const owned = new Set(save.ownedSkins || ['default']);
      const ids = skinsByPrice()
        .filter((s) => owned.has(s.id))
        .map((s) => s.id);
      if (!ids.length) return;
      const idx = Math.max(0, ids.indexOf(this.skinId));
      this.skinId = ids[(idx + dir + ids.length) % ids.length];
    } else {
      const slot = this.slotIndex - 2;
      const taken = this.modIds[1 - slot];
      const avail = save.ownedMods.filter((m) => m !== taken);
      const choices = [null, ...avail];
      const cur = this.modIds[slot];
      const idx = Math.max(0, choices.indexOf(cur));
      this.modIds[slot] = choices[(idx + dir + choices.length) % choices.length];
    }
    // Save on every change so BACK and a resize restart (which reloads from the
    // save) keep the picks. setLoadout still refuses an unowned skin.
    Save.setLoadout(this.weaponIds, this.modIds, this.skinId);
    this.refresh();
  }

  setSlotIcon(i, id, tier) {
    const { frame, icon } = this.slotIcons[i];
    const key = id ? itemIconKey(id) : null;
    if (key && this.textures.exists(key)) {
      icon.setTexture(key).setDisplaySize(44, 44).setVisible(true);
      icon.clearTint();
      frame.setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(TIER_COLORS[tier]).color, 1);
    } else {
      icon.setVisible(false);
      frame.setStrokeStyle(2, 0x444444, 1);
    }
  }

  // The skin slot shows the skin's own thumbnail (its south-idle frame); skins
  // without shipped art fall back to the tinted base body frame.
  setSkinSlotIcon(i, skin) {
    const { frame, icon } = this.slotIcons[i];
    const thumb = skinThumb(skin);
    icon.setTexture(thumb.key).setDisplaySize(44, 44).setVisible(true);
    if (thumb.tint != null) icon.setTint(thumb.tint);
    else icon.clearTint();
    frame.setStrokeStyle(2, tierColorNumber(skin.tier), 1);
  }

  refresh() {
    for (let i = 0; i < SLOT_LABELS.length; i++) {
      const selected = i === this.slotIndex;
      this.slotTexts[i].setText(`${selected ? '▶ ' : '  '}${SLOT_LABELS[i]}`);
      this.slotTexts[i].setColor(selected ? '#ffd54f' : '#888');
    }

    for (let i = 0; i < 2; i++) {
      const id = this.weaponIds[i];
      const weapon = id ? WEAPONS_BY_ID[id] : null;
      if (weapon) {
        this.slotValues[i].setText(this.valueText(weapon.name));
        this.slotValues[i].setColor(TIER_COLORS[weapon.tier]);
        this.slotDescs[i].setText(weapon.description);
      } else {
        this.slotValues[i].setText(this.valueText('(empty)'));
        this.slotValues[i].setColor('#666');
        this.slotDescs[i].setText(loadoutNoSecondaryText(isTouchMode()));
      }
      this.setSlotIcon(i, id, weapon?.tier);
    }

    for (let i = 0; i < 2; i++) {
      const id = this.modIds[i];
      const mod = id ? MODS_BY_ID[id] : null;
      if (mod) {
        this.slotValues[i + 2].setText(this.valueText(mod.name));
        this.slotValues[i + 2].setColor(TIER_COLORS[mod.tier]);
        this.slotDescs[i + 2].setText(mod.description);
      } else {
        this.slotValues[i + 2].setText(this.valueText('(empty)'));
        this.slotValues[i + 2].setColor('#666');
        this.slotDescs[i + 2].setText('no equipment in this slot');
      }
      this.setSlotIcon(i + 2, id, mod?.tier);
    }

    const skin = getSkin(this.skinId);
    this.slotValues[SKIN_SLOT].setText(this.valueText(skin.name));
    this.slotValues[SKIN_SLOT].setColor(TIER_COLORS[skin.tier] || TIER_COLORS.common);
    this.slotDescs[SKIN_SLOT].setText(skin.description);
    this.setSkinSlotIcon(SKIN_SLOT, skin);

    this.layoutSlotArrows();
    this.layoutGlyphZones();
  }

  // On desktop the < > brackets hint that ←/→ cycle the value; on touch the inline
  // ◀/▶ arrows do that, so the brackets are dropped to keep the row clean.
  valueText(name) {
    return isTouchMode() ? name : `< ${name} >`;
  }
}
