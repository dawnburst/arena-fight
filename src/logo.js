// Pixel "ARENA FIGHT" logo (AF-0250), shared by the intro and the main menu.
// A plain image, no tint: WebGL and Canvas draw the same pixels, and Low quality
// changes nothing. Missing art returns null and the caller draws its text title.

import { assetPath } from './assetPath.js';

export const LOGO_KEY = 'logo';
export const LOGO_PATH = 'assets/ui/logo.png';
// Display size in logical px (the PNG is 720x120, drawn at half size).
export const LOGO_WIDTH = 360;
export const LOGO_HEIGHT = 60;

const NEAREST = 1; // Phaser.Textures.FilterMode.NEAREST

export function preloadLogo(scene) {
  if (!scene.textures.exists(LOGO_KEY)) scene.load.image(LOGO_KEY, assetPath(LOGO_PATH));
}

export function hasLogo(scene) {
  return Boolean(scene.textures?.exists(LOGO_KEY));
}

// The logo image with its top-left at (x, y), or null when the texture is missing.
export function addLogo(scene, x, y) {
  if (!hasLogo(scene)) return null;
  scene.textures.get(LOGO_KEY).setFilter?.(NEAREST);
  return scene.add.image(x, y, LOGO_KEY).setOrigin(0).setDisplaySize(LOGO_WIDTH, LOGO_HEIGHT);
}
