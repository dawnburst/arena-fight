import { CFG } from '../config.js';
import { touchScaleFor } from './touchControls.js';

// AF-0195: touch-only aim crosshair. The placement helper is Phaser-free so
// unit tests can import it; AimReticle draws it with two Graphics objects.

// Point `distance` px from (px, py) along `angle`, clamped inside the arena.
export function reticlePosition(px, py, angle, distance, width, height, margin = 0) {
  const x = px + Math.cos(angle) * distance;
  const y = py + Math.sin(angle) * distance;
  return {
    x: Math.min(width - margin, Math.max(margin, x)),
    y: Math.min(height - margin, Math.max(margin, y)),
  };
}

export default class AimReticle {
  constructor(scene) {
    this.scene = scene;
    this.alpha = 0;
    this.pos = { x: 0, y: 0 };
    this.size = 0;
    this.shown = false;
    const T = CFG.touch.crosshair;
    this.reticle = scene.add.graphics().setDepth(T.depth).setVisible(false);
    this.line = scene.add
      .graphics()
      .setDepth(T.depth - 0.01)
      .setVisible(false);
    this.layout();
  }

  // Redraws the reticle at the current CSS->logical scale (also on resize).
  layout() {
    const T = CFG.touch.crosshair;
    const k = touchScaleFor(this.scene.scale.displaySize?.height);
    this.k = k;
    this.size = Math.round(T.sizeCss * k);
    const half = this.size / 2;
    const gap = Math.round(this.size * 0.2);
    const t = Math.max(2, Math.round(this.size * 0.14));
    const o = Math.max(2, Math.round(T.outlineCss * k));
    const g = this.reticle;
    g.clear();
    // Each arm: dark outline rect first, then the bright core on top (hard edges).
    const arms = [
      [-half, -t / 2, half - gap, t], // left
      [gap, -t / 2, half - gap, t], // right
      [-t / 2, -half, t, half - gap], // top
      [-t / 2, gap, t, half - gap], // bottom
    ];
    g.fillStyle(T.outlineColor, T.outlineAlpha);
    for (const [x, y, w, h] of arms) g.fillRect(x - o, y - o, w + 2 * o, h + 2 * o);
    const dot = t + 2;
    g.fillRect(-dot / 2 - o, -dot / 2 - o, dot + 2 * o, dot + 2 * o);
    g.fillStyle(T.color, T.coreAlpha);
    for (const [x, y, w, h] of arms) g.fillRect(x, y, w, h);
    g.fillRect(-dot / 2, -dot / 2, dot, dot);
  }

  // Called every frame while the run is live. `held` = aim thumb down.
  update(delta, player, angle, held, w, h, barrelOffset) {
    const T = CFG.touch.crosshair;
    const margin = this.size / 2 + 2;
    this.pos = reticlePosition(player.x, player.y, angle, T.distance, w, h, margin);
    if (held) {
      this.alpha = T.activeAlpha;
      this.shown = true;
    } else if (this.shown) {
      // Released: fade out over fadeOutMs, then hide (no idle crosshair).
      this.alpha = Math.max(0, this.alpha - (T.activeAlpha * delta) / T.fadeOutMs);
      if (this.alpha <= 0.01) {
        this.hide();
        return;
      }
    } else {
      return;
    }
    this.reticle.setPosition(this.pos.x, this.pos.y).setAlpha(this.alpha).setVisible(true);
    this.drawLine(player, angle, barrelOffset);
  }

  drawLine(player, angle, barrelOffset) {
    const T = CFG.touch.crosshair;
    const g = this.line;
    g.clear();
    if (!T.aimLine) {
      g.setVisible(false);
      return;
    }
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);
    const startD = barrelOffset + 14;
    const sx = player.x + cos * startD;
    const sy = player.y + sin * startD;
    const len = Math.hypot(this.pos.x - sx, this.pos.y - sy) - this.size / 2 - 3;
    const dir = Math.atan2(this.pos.y - sy, this.pos.x - sx);
    const dx = Math.cos(dir);
    const dy = Math.sin(dir);
    const d = Math.max(2, Math.round(T.lineDotCss * this.k));
    const step = d * 3;
    for (let s = 0; s < len; s += step) {
      const x = Math.round(sx + dx * s - d / 2);
      const y = Math.round(sy + dy * s - d / 2);
      g.fillStyle(T.outlineColor, T.outlineAlpha);
      g.fillRect(x - 1, y - 1, d + 2, d + 2);
      g.fillStyle(T.color, T.coreAlpha);
      g.fillRect(x, y, d, d);
    }
    g.setAlpha(Math.min(1, this.alpha * T.lineAlphaScale)).setVisible(true);
  }

  hide() {
    this.shown = false;
    this.alpha = 0;
    this.reticle.setVisible(false);
    this.line.setVisible(false);
  }

  get visible() {
    return this.reticle.visible;
  }

  destroy() {
    this.reticle.destroy();
    this.line.destroy();
  }
}
