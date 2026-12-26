// Touch aim assist (AF-0196). Pure and allocation-free: one pass over the
// targets, no arrays or objects created. Every live target within `range`
// whose bearing is within `coneDeg` of the raw aim pulls the aim toward itself
// by `strength` (0..1), full in the inner half of the cone and fading linearly
// to zero at its edge (weight f). Pulls are summed and divided by max(1, sum f):
// one enemy pulls exactly as above, two enemies on opposite sides cancel (the
// player can still aim between them, no flick), a crowd on one side averages.
// Decoys are ignored. With no target (or `enabled: false`) the raw angle is
// returned unchanged. Optional cfg.arenaW/arenaH skip targets off the arena.

const TWO_PI = Math.PI * 2;

function wrap(a) {
  let d = a % TWO_PI;
  if (d > Math.PI) d -= TWO_PI;
  else if (d < -Math.PI) d += TWO_PI;
  return d;
}

export function assistAngle(rawAngle, player, targets, cfg) {
  if (!cfg?.enabled || !targets) return rawAngle;
  const cone = (cfg.coneDeg * Math.PI) / 180;
  const rangeSq = cfg.range * cfg.range;
  const w = cfg.arenaW;
  const h = cfg.arenaH;
  let pull = 0;
  let weight = 0;
  for (let i = 0; i < targets.length; i++) {
    const t = targets[i];
    if (!t.active || t.visible === false || t.dying || (t.hp !== undefined && t.hp <= 0)) continue;
    // Mirror-clone decoys take no damage, so they must not pull aim off the boss.
    if (t.type === 'decoy') continue;
    if (w !== undefined && (t.x < 0 || t.x > w || t.y < 0 || t.y > h)) continue;
    const dx = t.x - player.x;
    const dy = t.y - player.y;
    const distSq = dx * dx + dy * dy;
    if (distSq < 1 || distSq > rangeSq) continue;
    const delta = wrap(Math.atan2(dy, dx) - rawAngle);
    const gap = delta < 0 ? -delta : delta;
    if (gap > cone) continue;
    // Full pull in the inner half of the cone, fading linearly to zero at the
    // edge, so a target crossing the edge does not make the aim jump.
    const f = Math.min(1, 2 * (1 - gap / cone));
    pull += delta * f;
    weight += f;
  }
  if (weight === 0) return rawAngle;
  return rawAngle + (pull * cfg.strength) / (weight > 1 ? weight : 1);
}
