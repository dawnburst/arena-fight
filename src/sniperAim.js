import { CFG } from './config.js';

// Sniper aim telegraph. Drawn into the enemy's own Graphics each frame.
export function drawSniperAimLine(g, x, y, dir) {
  const a = CFG.sniper.aimLine;
  const x2 = x + dir.x * a.length;
  const y2 = y + dir.y * a.length;
  g.clear();
  // Dark under-stroke first: the red alone has no luminance contrast on the
  // grass floors for colour-blind players (AF-0336).
  g.lineStyle(a.underWidth, a.underColor, a.underAlpha);
  g.lineBetween(x, y, x2, y2);
  g.lineStyle(a.width, a.color, a.alpha);
  g.lineBetween(x, y, x2, y2);
}
