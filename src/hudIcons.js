// HUD icon sheet (AF-0251): four 28x28 frames in public/assets/ui/hud-icons.png.
// Hearts and the shield are drawn white/grey so the existing setTint calls give
// them their colour (WebGL and Canvas, see canvasTint.js); the coin is final gold
// and never tinted. Missing art makes the caller keep its generated textures and
// the "¢" glyph. Low quality changes nothing here.

import { assetPath } from './assetPath.js';

export const HUD_ICONS_KEY = 'hud-icons';
export const HUD_ICONS_PATH = 'assets/ui/hud-icons.png';
export const HUD_ICON_FRAME_SIZE = 28;
export const HUD_ICON_FRAMES = { heartFull: 0, heartEmpty: 1, shield: 2, coin: 3 };

const NEAREST = 1; // Phaser.Textures.FilterMode.NEAREST

export function preloadHudIcons(scene) {
  if (!scene.textures.exists(HUD_ICONS_KEY)) {
    scene.load.spritesheet(HUD_ICONS_KEY, assetPath(HUD_ICONS_PATH), {
      frameWidth: HUD_ICON_FRAME_SIZE,
      frameHeight: HUD_ICON_FRAME_SIZE,
    });
  }
}

export function hasHudIcons(scene) {
  return Boolean(scene?.textures?.exists(HUD_ICONS_KEY));
}

// Pixel art stays crisp when scaled.
export function sharpenHudIcons(scene) {
  if (hasHudIcons(scene)) scene.textures.get?.(HUD_ICONS_KEY)?.setFilter?.(NEAREST);
}

// [texture key, frame] for a heart pip: the sheet when present, else the
// generated 'hp-heart' / 'hp-heart-empty' textures (frame undefined).
export function heartTexture(scene, full) {
  if (hasHudIcons(scene)) {
    return [HUD_ICONS_KEY, full ? HUD_ICON_FRAMES.heartFull : HUD_ICON_FRAMES.heartEmpty];
  }
  return [full ? 'hp-heart' : 'hp-heart-empty'];
}

// [texture key, frame] for the shield timer icon.
export function shieldTexture(scene) {
  return hasHudIcons(scene) ? [HUD_ICONS_KEY, HUD_ICON_FRAMES.shield] : ['shield-icon'];
}

// [texture key, frame] for the coin icon, or null without the sheet.
export function coinTexture(scene) {
  return hasHudIcons(scene) ? [HUD_ICONS_KEY, HUD_ICON_FRAMES.coin] : null;
}

// Display size [w, h] of the shield timer icon at HUD scale `s`: the generated
// heater shield is 14x16 (24x28 texture); the square art frame is drawn 16x16.
export function shieldIconSize(scene, s = 1) {
  return hasHudIcons(scene) ? [16 * s, 16 * s] : [14 * s, 16 * s];
}

// Coin HUD (top centre): icon plus live number, centred as one group.
export const COIN_ICON_SIZE = 22;
export const COIN_ICON_GAP = 4;

// Left edge of the icon and centre x of the number for a group of the given text
// width centred on `cx`.
export function coinGroupLayout(cx, textWidth, iconSize = COIN_ICON_SIZE, gap = COIN_ICON_GAP) {
  const total = iconSize + gap + textWidth;
  const left = cx - total / 2;
  return { iconX: left, textX: left + iconSize + gap + textWidth / 2 };
}
