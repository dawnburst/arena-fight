// Boss plate and emblems (AF-0252): public/assets/ui/boss-plate.png (480x80, an
// iron plate with an emblem socket on the left) and boss-emblems.png (480x48, ten
// 48x48 emblems). The plate sits behind the boss intro banner, the emblem inside
// its socket, and a 24 px emblem stands left of the boss-bar name. Plain images,
// no tint, alpha tween only, so WebGL and Canvas draw the same pixels and Low
// quality changes nothing. Missing art returns null and the caller keeps today's
// text-only banner and plain bar name.

import { assetPath } from './assetPath.js';

export const BOSS_PLATE_KEY = 'boss-plate';
export const BOSS_PLATE_PATH = 'assets/ui/boss-plate.png';
export const BOSS_EMBLEMS_KEY = 'boss-emblems';
export const BOSS_EMBLEMS_PATH = 'assets/ui/boss-emblems.png';
export const BOSS_EMBLEM_FRAME = 48;
// Frame order of the sheet (same as CFG.boss.variants today). Frames are looked up
// by variant id, never by position in the variants list.
export const BOSS_EMBLEM_IDS = [
  'warden',
  'juggernaut',
  'hexweaver',
  'bombardier',
  'phantom',
  'overlord',
  'tempest',
  'colossus',
  'voidcaller',
  'annihilator',
];

// Plate art 480x80, drawn at 0.75 (360x60 minimum). Source columns of the left cap
// (with the socket), the stretchable middle and the right cap.
export const PLATE_SRC_W = 480;
export const PLATE_SRC_H = 80;
export const PLATE_DISPLAY_W = 360;
export const PLATE_DISPLAY_H = 60;
const PLATE_SCALE = PLATE_DISPLAY_H / PLATE_SRC_H;
const CAP_LEFT_SRC = 100; // the socket ends near x 78
const CAP_RIGHT_SRC = 24;
export const BANNER_EMBLEM_SIZE = 48;
export const BAR_EMBLEM_SIZE = 24;
const TEXT_PAD = 4; // display px between the text and the plate's inner edges

const NEAREST = 1; // Phaser.Textures.FilterMode.NEAREST

export function preloadBossPlate(scene) {
  if (!scene.textures.exists(BOSS_PLATE_KEY)) {
    scene.load.image(BOSS_PLATE_KEY, assetPath(BOSS_PLATE_PATH));
  }
  if (!scene.textures.exists(BOSS_EMBLEMS_KEY)) {
    scene.load.spritesheet(BOSS_EMBLEMS_KEY, assetPath(BOSS_EMBLEMS_PATH), {
      frameWidth: BOSS_EMBLEM_FRAME,
      frameHeight: BOSS_EMBLEM_FRAME,
    });
  }
}

export function hasBossPlate(scene) {
  return Boolean(scene?.textures?.exists(BOSS_PLATE_KEY));
}

export function hasBossEmblems(scene) {
  return Boolean(scene?.textures?.exists(BOSS_EMBLEMS_KEY));
}

// Frame index of a boss variant id on the emblem sheet, or -1 when unknown.
export function bossEmblemFrame(id) {
  return BOSS_EMBLEM_IDS.indexOf(id);
}

// Left edge, width and text centre of the banner plate for a text `textW` px wide
// centred on `cx`. The text field starts right of the socket, so the plate is
// widened (never below 360) until the text fits in the field, but it is kept inside
// [minLeft, maxRight] (clear of the Score and Combo lines on a narrow canvas) by
// capping its width and then sliding it into the span.
export function plateLayout(cx, textW, minLeft = -Infinity, maxRight = Infinity) {
  const socket = CAP_LEFT_SRC * PLATE_SCALE;
  const need = Math.ceil(textW + socket + TEXT_PAD * 2);
  const room = Math.max(PLATE_DISPLAY_W, maxRight - minLeft);
  const width = Math.min(Math.max(PLATE_DISPLAY_W, need), room);
  const left = Math.min(Math.max(cx - width / 2, minLeft), Math.max(minLeft, maxRight - width));
  const fieldLeft = left + socket;
  const fieldRight = left + width - CAP_RIGHT_SRC * PLATE_SCALE;
  return { left, width, textX: (fieldLeft + fieldRight) / 2 };
}

// Adds the three plate slices (left cap, stretched middle, right cap) as images
// with their top-left at (left, top); returns them, or [] without the plate. The
// slices are frames of the plate texture, so no cropping or tint is involved.
export function addPlate(scene, left, top, width, depth) {
  if (!hasBossPlate(scene)) return [];
  const tex = scene.textures.get(BOSS_PLATE_KEY);
  tex.setFilter?.(NEAREST);
  if (!tex.has?.('cap-l')) {
    tex.add?.('cap-l', 0, 0, 0, CAP_LEFT_SRC, PLATE_SRC_H);
    tex.add?.('mid', 0, CAP_LEFT_SRC, 0, PLATE_SRC_W - CAP_LEFT_SRC - CAP_RIGHT_SRC, PLATE_SRC_H);
    tex.add?.('cap-r', 0, PLATE_SRC_W - CAP_RIGHT_SRC, 0, CAP_RIGHT_SRC, PLATE_SRC_H);
  }
  const capL = CAP_LEFT_SRC * PLATE_SCALE;
  const capR = CAP_RIGHT_SRC * PLATE_SCALE;
  const parts = [
    ['cap-l', left, capL],
    ['mid', left + capL, width - capL - capR],
    ['cap-r', left + width - capR, capR],
  ];
  return parts.map(([frame, x, w]) =>
    scene.add
      .image(x, top, BOSS_PLATE_KEY, frame)
      .setOrigin(0)
      .setDisplaySize(w, PLATE_DISPLAY_H)
      .setDepth(depth),
  );
}

// An emblem image for a boss variant id centred on (x, y) at `size` px, or null
// when the sheet is missing or the id has no frame.
export function addEmblem(scene, id, x, y, size, depth) {
  const frame = bossEmblemFrame(id);
  if (frame < 0 || !hasBossEmblems(scene)) return null;
  scene.textures.get(BOSS_EMBLEMS_KEY).setFilter?.(NEAREST);
  return scene.add.image(x, y, BOSS_EMBLEMS_KEY, frame).setDisplaySize(size, size).setDepth(depth);
}
