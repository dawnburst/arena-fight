import { CFG } from './config.js';

// Sniper aim telegraph. Drawn into the enemy's own Graphics each frame.
export function drawSniperAimLine(g, x, y, dir) {
  const a = CFG.sniper.aimLine;
  g.clear();
  g.lineStyle(a.width, a.color, a.alpha);
  g.lineBetween(x, y, x + dir.x * a.length, y + dir.y * a.length);
}
