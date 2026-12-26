// Reduce effects (AF-0237). Every camera shake, camera flash and the boss slow-mo goes
// through here, so one setting (Save.settings.reduceEffects) covers them all. When
// reduced: shake amplitude is CFG.fx.reduced.shakeScale (0), flashes are dimmed and
// shorter, the boss slow-mo is skipped and hit-stop (src/hitStop.js) is off.
// Decorations that are small and local (hit sparks, rings, the combo pop, edge tick)
// are not touched: they do not move the picture. Nothing here calls a random function.
import { CFG } from './config.js';
import { Save } from './save.js';

// `?reduceEffects=1|0` wins over the setting for one page and is never stored (the
// play harness uses it to run the smoke suite with the setting on).
export function reduceOverride(search) {
  const value = new URLSearchParams(search).get('reduceEffects');
  if (value === '1') return true;
  if (value === '0') return false;
  return null;
}

export function reducedEffects(search = globalThis.location?.search ?? '') {
  return reduceOverride(search) ?? Save.get().settings?.reduceEffects === true;
}

export function shakeIntensity(intensity, reduced) {
  return reduced ? intensity * CFG.fx.reduced.shakeScale : intensity;
}

export function cameraShake(camera, ms, intensity, reduced) {
  const scaled = shakeIntensity(intensity, reduced);
  if (scaled > 0) camera.shake(ms, scaled);
}

// `rgb` is [r, g, b]. Phaser's Flash.start copies `alpha` into `_alpha`, update() fades
// `alpha = _alpha * (1 - progress)` and rendering reads `alpha`, so the reduced strength
// is set on both right after start (correct from the first rendered frame). The effect
// is put back to 1 when this flash completes, so no dim state is left behind.
const FLASH_COMPLETE = 'cameraflashcomplete'; // Phaser.Cameras.Scene2D.Events.FLASH_COMPLETE

export function cameraFlash(camera, ms, rgb, force, reduced) {
  const [r, g, b] = rgb;
  const effect = camera.flashEffect;
  if (!reduced || !effect) {
    camera.flash(ms, r, g, b, force);
    return;
  }
  const before = effect.isRunning;
  camera.flash(Math.round(ms * CFG.fx.reduced.flashDurationScale), r, g, b, force);
  // A running flash that was not replaced (force false) is left as it is.
  if (before && !force) return;
  effect.alpha = CFG.fx.reduced.flashAlpha;
  effect._alpha = CFG.fx.reduced.flashAlpha;
  camera.once?.(FLASH_COMPLETE, () => {
    effect.alpha = 1;
    effect._alpha = 1;
  });
}

export function slowMoAllowed(reduced) {
  return !reduced || CFG.fx.reduced.slowMo;
}
