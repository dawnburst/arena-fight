// On-screen floating twin-stick controls for touch devices (AF-0194). The left
// half of the screen moves, the right half aims and auto-fires while the thumb
// is down. A stick's base is placed where the thumb lands, vectors are measured
// from it, and the base follows the thumb when dragged past the radius. Faint
// rest hints show where the thumbs naturally rest. DASH / SW / pause are
// buttons: a button tap never starts a stick and a stick drag over a button
// presses nothing (buttons act on pointer-down only). Sizes come from CFG.touch
// in CSS px, converted to logical px by the displayed canvas height so they stay
// thumb-sized on any phone. GameScene reads intents through getMove()/getAim()/
// isFiring()/consumeX() and stays input-agnostic. Touch-mode only: never built
// on desktop, so the mouse/keyboard path is untouched.

import { CFG } from '../config.js';

const BASE_HEIGHT = 600;
// While a thumb is dragged past the radius with drag-follow on, the base trails
// so the thumb sits this fraction of the radius from it: direction is kept and
// reversing needs only a short move back.
const FOLLOW_KEEP = 0.6;

const DEPTH = 1000;

// Top-left MENU button rect (matches GameScene's addTouchButton call) and the
// reroll cap used to keep pickups out from under the thumbs.
const MENU_RECT = { x: 8, y: 6, w: 80, h: 38 };
const MAX_CLEAR_REROLLS = 8;
const PICKUP_CLEARANCE = 6;
// Logical y below which the top-left HP / score / status column never reaches (touch HUD
// scale included); ZAP stays under it.
const HUD_BOTTOM = 110;

export { PICKUP_CLEARANCE };

// CSS px -> logical px: 600 / displayed canvas height, clamped to [1, scaleMax].
// Phaser-free on purpose so unit tests can import this file.
export function touchScaleFor(displayHeight) {
  if (!Number.isFinite(displayHeight) || displayHeight <= 0) return 1;
  return Math.min(CFG.touch.scaleMax, Math.max(1, BASE_HEIGHT / displayHeight));
}

// Face style of a DASH / SW / pause button (AF-0219), from CFG.touch.button.
// Pure so a unit test can check the idle, held and cooling looks. Cooling
// (AF-0272, DASH only) is the idle face dimmed; it wins over held.
export function buttonStyle(held, cooling = false) {
  const B = CFG.touch.button;
  if (cooling) {
    return {
      discColor: B.discColor,
      discAlpha: B.coolingDiscAlpha,
      rimColor: B.rimColor,
      rimAlpha: B.coolingRimAlpha,
      rimWidth: B.rimWidth,
      labelColor: B.labelColor,
      labelAlpha: B.coolingLabelAlpha,
    };
  }
  return held
    ? {
        discColor: B.heldDiscColor,
        discAlpha: B.heldDiscAlpha,
        rimColor: B.heldRimColor,
        rimAlpha: B.rimAlpha,
        rimWidth: B.rimWidth,
        labelColor: B.heldLabelColor,
        labelAlpha: B.labelAlpha,
      }
    : {
        discColor: B.discColor,
        discAlpha: B.discAlpha,
        rimColor: B.rimColor,
        rimAlpha: B.rimAlpha,
        rimWidth: B.rimWidth,
        labelColor: B.labelColor,
        labelAlpha: B.labelAlpha,
      };
}

// True when the SW button is part of this run's buttons.
function hasSwitchBtn(tc) {
  return tc.buttons.includes(tc.switchBtn);
}

export default class TouchControls {
  constructor(scene, { hasSwitch = true, hasPower = false } = {}) {
    this.scene = scene;

    // Ensure enough pointers for left stick + right stick + a button at once.
    scene.input.addPointer(2);

    this.leftId = null;
    this.rightId = null;
    this.leftVec = { x: 0, y: 0 }; // offset from base, clamped to the stick radius
    this.rightVec = { x: 0, y: 0 };
    this.leftBase = { x: 0, y: 0 }; // floating: set on touch-down
    this.rightBase = { x: 0, y: 0 };
    this.leftHint = { x: 0, y: 0 }; // idle rest rings (also the occluded zones)
    this.rightHint = { x: 0, y: 0 };
    this.stickRadius = CFG.touch.stickRadiusCss;
    this.touchScale = 1;

    this.dashLatched = false;
    this.dashCooling = false; // AF-0272: set by GameScene each update
    this.pauseLatched = false;
    this.switchLatched = false;
    this.powerLatched = false;
    this.powerReady = false; // AF-0370: set by GameScene each update; display only
    this.pressed = new Map(); // pointerId -> button (for press highlight)
    this.paused = false;

    this.gfx = scene.add.graphics().setDepth(DEPTH).setScrollFactor(0).setAlpha(1);
    const labelStyle = {
      fontFamily: 'ui-monospace, Menlo, Consolas, monospace',
      fontSize: '14px',
      color: CFG.touch.button.labelColor,
    };
    this.dashBtn = { x: 0, y: 0, r: 36, label: 'DASH', key: 'dash' };
    this.switchBtn = { x: 0, y: 0, r: 32, label: 'SW', key: 'switch' };
    this.pauseBtn = { x: 0, y: 0, r: 26, label: '||', key: 'pause' };
    // AF-0370: the super power button. Only in a run that has the power (not the demo,
    // tutorial or practice), so it is not drawn or hit-tested elsewhere.
    this.powerBtn = { x: 0, y: 0, r: 32, label: 'ZAP', key: 'power' };
    // SW only exists when the run has a second weapon (fixed for the run); with
    // one weapon it is left out so it is not drawn, labelled or hit-tested.
    this.buttons = hasSwitch
      ? [this.dashBtn, this.switchBtn, this.pauseBtn]
      : [this.dashBtn, this.pauseBtn];
    if (hasPower) this.buttons.push(this.powerBtn);
    this.labels = this.buttons.map((btn) =>
      scene.add
        .text(btn.x, btn.y, btn.label, labelStyle)
        .setOrigin(0.5)
        .setDepth(DEPTH + 1)
        .setScrollFactor(0)
        .setAlpha(CFG.touch.button.labelAlpha),
    );

    this.layout();

    this.onDown = this.handleDown.bind(this);
    this.onMove = this.handleMove.bind(this);
    this.onUp = this.handleUp.bind(this);
    scene.input.on('pointerdown', this.onDown);
    scene.input.on('pointermove', this.onMove);
    scene.input.on('pointerup', this.onUp);
    scene.input.on('pointerupoutside', this.onUp);

    this.draw();
  }

  // Anchors derived from the live logical canvas size and displayed height, so
  // the controls stay thumb-sized and inside the screen edges on any phone.
  // Called from the constructor and from GameScene.handleResize.
  layout() {
    const T = CFG.touch;
    const w = this.scene.scale.width;
    const h = this.scene.scale.height;
    const k = touchScaleFor(this.scene.scale.displaySize?.height);
    this.touchScale = k;
    const R = T.stickRadiusCss * k;
    this.stickRadius = R;
    const inset = T.hintInsetCss * k;
    this.leftHint = { x: inset + R, y: h - inset - R };
    this.rightHint = { x: w - inset - R, y: h - inset - R };
    const margin = T.buttonMarginCss * k;
    const gap = 10 * k;
    this.dashBtn.r = T.dashRadiusCss * k;
    this.switchBtn.r = T.switchRadiusCss * k;
    this.pauseBtn.r = T.pauseRadiusCss * k;
    // DASH sits just above the right rest hint, inside the right thumb's reach.
    this.dashBtn.x = w - margin - this.dashBtn.r;
    this.dashBtn.y = this.rightHint.y - R - this.dashBtn.r - gap;
    this.switchBtn.x = margin + this.switchBtn.r;
    this.switchBtn.y = this.leftHint.y - R - this.switchBtn.r - gap;
    // ZAP (AF-0370) stacks above SW in the left column, in SW's place when the run has
    // one weapon. On a short phone the stack would run into the HP / score column
    // (HUD_BOTTOM), so it goes beside SW instead, clear of the left stick.
    this.powerBtn.r = T.powerRadiusCss * k;
    this.powerBtn.x = margin + this.powerBtn.r;
    const below = hasSwitchBtn(this) ? this.switchBtn : null;
    const slotY = below ? below.y - below.r - this.powerBtn.r - gap : this.switchBtn.y;
    if (below && slotY - this.powerBtn.r < HUD_BOTTOM) {
      this.powerBtn.x = below.x + below.r + gap + this.powerBtn.r;
      this.powerBtn.y = below.y;
    } else {
      this.powerBtn.y = Math.max(this.powerBtn.r + margin, slotY);
    }
    // Pause stacks above DASH toward the top edge, clear of the HUD text.
    this.pauseBtn.x = this.dashBtn.x;
    // Clamped so a very short canvas (scale at its cap) keeps it on screen.
    this.pauseBtn.y = Math.max(
      this.pauseBtn.r + margin,
      this.dashBtn.y - this.dashBtn.r - this.pauseBtn.r - gap,
    );
    this.split = w / 2;
    if (this.labels) {
      this.labels.forEach((label, i) => {
        label.setPosition(this.buttons[i].x, this.buttons[i].y);
        label.setFontSize?.(`${Math.round(14 * k)}px`);
      });
    }
    this.draw();
  }

  // True when (x, y) lies within (radius + margin) of either rest-hint zone or
  // any button, or inside the top-left MENU rect grown by margin. Reads the live
  // anchors, so it stays correct after layout().
  isOccluded(x, y, margin = 0) {
    for (const hint of [this.leftHint, this.rightHint]) {
      if (Math.hypot(x - hint.x, y - hint.y) <= this.stickRadius + margin) return true;
    }
    for (const btn of this.buttons) {
      if (Math.hypot(x - btn.x, y - btn.y) <= btn.r + margin) return true;
    }
    return (
      x >= MENU_RECT.x - margin &&
      x <= MENU_RECT.x + MENU_RECT.w + margin &&
      y >= MENU_RECT.y - margin &&
      y <= MENU_RECT.y + MENU_RECT.h + margin
    );
  }

  // Returns `first` if clear, else rerolls via roll() (-> {x, y}) up to
  // MAX_CLEAR_REROLLS times; if every reroll is occluded the last point is kept.
  clearSpot(first, roll, margin) {
    let p = first;
    for (let i = 0; i < MAX_CLEAR_REROLLS && this.isOccluded(p.x, p.y, margin); i++) {
      p = roll();
    }
    return p;
  }

  hitButton(x, y) {
    for (const btn of this.buttons) {
      if (Math.hypot(x - btn.x, y - btn.y) <= btn.r) return btn;
    }
    return null;
  }

  // Touch-down on a half: the base lands where the thumb is, vector starts at 0.
  startStick(side, x, y) {
    if (side === 'left') {
      this.leftBase = { x, y };
      this.leftVec = { x: 0, y: 0 };
    } else {
      this.rightBase = { x, y };
      this.rightVec = { x: 0, y: 0 };
    }
  }

  // Measure the pointer from the stick's base. Past the radius the vector is
  // clamped and, with drag-follow, the base trails the thumb.
  setStickFromPointer(side, px, py) {
    const R = this.stickRadius;
    const base = side === 'left' ? this.leftBase : this.rightBase;
    let dx = px - base.x;
    let dy = py - base.y;
    const len = Math.hypot(dx, dy);
    if (len > R) {
      const ux = dx / len;
      const uy = dy / len;
      const follow = CFG.touch.dragFollow;
      const keep = follow ? R * FOLLOW_KEEP : R;
      if (follow) {
        base.x = px - ux * keep;
        base.y = py - uy * keep;
      }
      dx = ux * keep;
      dy = uy * keep;
    }
    if (side === 'left') this.leftVec = { x: dx, y: dy };
    else this.rightVec = { x: dx, y: dy };
  }

  handleDown(pointer) {
    // Ignore taps that land on an on-screen UI button (the MENU/RESUME/EXIT
    // overlay buttons, depth >= 1500 — see sceneUtils.addTouchButton) so they
    // don't also start the movement/aim stick underneath.
    if (pointer.currentlyOver?.some((o) => o?.input && o.depth >= 1500)) {
      return;
    }
    const { x, y } = pointer;
    const btn = this.hitButton(x, y);
    // While paused only the pause button acts (it resumes); stick, DASH and SW
    // touches are dropped so nothing latches and fires after resume.
    if (this.paused && btn !== this.pauseBtn) return;
    if (btn) {
      this.pressed.set(pointer.id, btn);
      if (btn === this.dashBtn) this.dashLatched = true;
      else if (btn === this.pauseBtn) this.pauseLatched = true;
      else if (btn === this.switchBtn) this.switchLatched = true;
      else if (btn === this.powerBtn) this.powerLatched = true;
      return;
    }
    if (x < this.split) {
      if (this.leftId === null) {
        this.leftId = pointer.id;
        this.startStick('left', x, y);
      }
    } else if (this.rightId === null) {
      this.rightId = pointer.id;
      this.startStick('right', x, y);
    }
  }

  handleMove(pointer) {
    if (pointer.id === this.leftId) this.setStickFromPointer('left', pointer.x, pointer.y);
    else if (pointer.id === this.rightId) this.setStickFromPointer('right', pointer.x, pointer.y);
  }

  handleUp(pointer) {
    if (pointer.id === this.leftId) {
      this.leftId = null;
      this.leftVec = { x: 0, y: 0 };
    } else if (pointer.id === this.rightId) {
      this.rightId = null;
      this.rightVec = { x: 0, y: 0 };
    }
    this.pressed.delete(pointer.id);
  }

  // Called by GameScene on pause/resume. Drops held sticks and stale latches so
  // pause-time (or held-through-pause) touches never steer, dash or swap after
  // resume. The pause latch is kept: || / MENU must still resume.
  setPaused(paused) {
    this.paused = paused;
    this.leftId = null;
    this.rightId = null;
    this.leftVec = { x: 0, y: 0 };
    this.rightVec = { x: 0, y: 0 };
    this.dashLatched = false;
    this.switchLatched = false;
    this.powerLatched = false;
    this.pressed.clear();
  }

  // --- Intent API consumed by GameScene -------------------------------------

  deadzonePx() {
    return CFG.touch.deadzone * this.stickRadius;
  }

  getMove() {
    if (this.leftId === null) return { x: 0, y: 0 };
    const { x, y } = this.leftVec;
    const len = Math.hypot(x, y);
    if (len < this.deadzonePx()) return { x: 0, y: 0 };
    return { x: x / len, y: y / len };
  }

  getAim() {
    if (this.rightId === null) return null;
    const { x, y } = this.rightVec;
    if (Math.hypot(x, y) < this.deadzonePx()) return null;
    return Math.atan2(y, x);
  }

  isFiring() {
    return this.rightId !== null;
  }

  consumeDash() {
    const v = this.dashLatched;
    this.dashLatched = false;
    return v;
  }

  consumePause() {
    const v = this.pauseLatched;
    this.pauseLatched = false;
    return v;
  }

  consumeSwitch() {
    const v = this.switchLatched;
    this.switchLatched = false;
    return v;
  }

  consumePower() {
    const v = this.powerLatched;
    this.powerLatched = false;
    return v;
  }

  // --- Rendering ------------------------------------------------------------

  // Display only: dims the DASH disc while the dash cools down.
  setDashCooling(cooling) {
    this.dashCooling = !!cooling;
  }

  // Display only: the ZAP disc is dimmed (like DASH cooling) until the bar is full.
  setPowerReady(ready) {
    this.powerReady = !!ready;
  }

  update() {
    this.draw();
  }

  draw() {
    const g = this.gfx;
    if (!g || !this.leftHint) return;
    g.clear();

    // An active stick is drawn at its floating base; an idle one as a faint
    // rest hint at the natural thumb spot.
    const l = this.leftId !== null;
    const r = this.rightId !== null;
    this.drawStick(g, l ? this.leftBase : this.leftHint, l ? this.leftVec : null);
    this.drawStick(g, r ? this.rightBase : this.rightHint, r ? this.rightVec : null);

    this.buttons.forEach((btn, i) => {
      const held = [...this.pressed.values()].includes(btn);
      const st = buttonStyle(
        held,
        (btn === this.dashBtn && this.dashCooling) || (btn === this.powerBtn && !this.powerReady),
      );
      g.fillStyle(st.discColor, st.discAlpha);
      g.fillCircle(btn.x, btn.y, btn.r);
      g.lineStyle(st.rimWidth, st.rimColor, st.rimAlpha);
      g.strokeCircle(btn.x, btn.y, btn.r);
      const label = this.labels?.[i];
      label?.setColor?.(st.labelColor);
      label?.setAlpha(st.labelAlpha);
    });
  }

  drawStick(g, base, vec) {
    const T = CFG.touch;
    const alpha = vec ? T.activeAlpha : T.restHintAlpha;
    g.lineStyle(3, 0xb9d7b3, Math.min(1, alpha + T.ringAlphaBoost));
    g.strokeCircle(base.x, base.y, this.stickRadius);
    g.fillStyle(0x69f0ae, alpha);
    g.fillCircle(
      base.x + (vec ? vec.x : 0),
      base.y + (vec ? vec.y : 0),
      this.stickRadius * T.knobRatio,
    );
  }

  destroy() {
    const input = this.scene.input;
    input.off('pointerdown', this.onDown);
    input.off('pointermove', this.onMove);
    input.off('pointerup', this.onUp);
    input.off('pointerupoutside', this.onUp);
    this.gfx.destroy();
    for (const label of this.labels) label.destroy();
  }
}
