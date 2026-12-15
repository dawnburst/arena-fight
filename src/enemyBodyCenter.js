// Where the physics body of each enemy sprite sits on its 64x64 walk frame
// (frame px, origin top-left). Each point is the centroid of the opaque pixels
// (alpha > 32) averaged over the 4 walk frames, so the hitbox is centred on the
// drawn monster rather than on the frame. Regenerate with
// `node scripts/probe/enemy-hitbox.mjs --centres` if the art changes (AF-0102).
export const ENEMY_BODY_CENTER = {
  monster: { x: 39.88, y: 30.5 },
  firecaster: { x: 38.8, y: 31.38 },
  tank: { x: 39.88, y: 30.5 },
  splitter: { x: 39.88, y: 30.5 },
  bomber: { x: 39.88, y: 30.5 },
  healer: { x: 38.8, y: 31.38 },
  summoner: { x: 38.8, y: 31.38 },
  shielded: { x: 39.88, y: 30.5 },
  teleporter: { x: 38.8, y: 31.38 },
  sniper: { x: 38.8, y: 31.38 },
  egg: { x: 39.88, y: 30.5 },
  slime: { x: 39.88, y: 30.5 },
};
