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
const TEXT_PAD = 10; // display px between the text and the socket / right rim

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

// Banner text: 30 px by default, shrunk (never below this share) to fit.
export const BANNER_FONT_PX = 30;
export const BANNER_MIN_FONT_SCALE = 0.5;

// Left edge, width, text centre and font scale of the banner plate for a text
// `textW` px wide (at its full size) centred on `cx`. The text field starts right
// of the socket and ends before the right cap, with TEXT_PAD clear of both. The
// plate is widened (never below 360) until the text fits; it is never wider than
// [minLeft, maxRight] (clear of Score and Wave/Combo), and a longer text is shrunk
// (`scale` < 1, floor BANNER_MIN_FONT_SCALE) to fit that span instead. The plate is
// then slid into the span. `scale` multiplies the font size.
export function plateLayout(cx, textW, minLeft = -Infinity, maxRight = Infinity) {
  const socket = CAP_LEFT_SRC * PLATE_SCALE;
  const capR = CAP_RIGHT_SRC * PLATE_SCALE;
  const chrome = socket + capR + TEXT_PAD * 2;
  const room = Math.max(PLATE_DISPLAY_W, maxRight - minLeft);
  let scale = 1;
  if (textW + chrome > room) {
    scale = Math.max(BANNER_MIN_FONT_SCALE, Math.floor(((room - chrome) / textW) * 100) / 100);
  }
  const need = Math.ceil(textW * scale + chrome);
  const width = Math.min(Math.max(PLATE_DISPLAY_W, need), room);
  const left = Math.min(Math.max(cx - width / 2, minLeft), Math.max(minLeft, maxRight - width));
  const fieldLeft = left + socket + TEXT_PAD;
  const fieldRight = left + width - capR - TEXT_PAD;
  return { left, width, textX: (fieldLeft + fieldRight) / 2, scale };
}

// x and width of the three plate slices (left cap, stretched middle, right cap).
export function plateSlices(left, width) {
  const capL = CAP_LEFT_SRC * PLATE_SCALE;
  const capR = CAP_RIGHT_SRC * PLATE_SCALE;
  return [
    { frame: 'cap-l', x: left, w: capL },
    { frame: 'mid', x: left + capL, w: width - capL - capR },
    { frame: 'cap-r', x: left + width - capR, w: capR },
  ];
}

// Moves and resizes plate slices made by addPlate (resize path).
export function layoutPlate(images, left, top, width) {
  const slices = plateSlices(left, width);
  images.forEach((img, i) => {
    img.setPosition(slices[i].x, top).setDisplaySize(slices[i].w, PLATE_DISPLAY_H);
  });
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
  return plateSlices(left, width).map(({ frame, x, w }) =>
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
