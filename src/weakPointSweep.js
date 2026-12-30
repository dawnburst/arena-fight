// Pure geometry for boss weak-point hits (AF-0016 / AF-0162; no Phaser, no random).
//
// The boss body (hitRadius 66) is the physics target, and it fires its overlap as
// soon as a bullet touches it. The weak-point nodes orbit at 58 with a hit radius
// of 8, so a bullet is already inside the body before a single point test can be
// within 8 px of a node. Hits are therefore found by testing the path the shot
// travels (a segment) against each node's circle instead of a point.

// Smallest t in [0, 1] at which the segment A + t(B - A) is within r of C, or null.
// t = 0 when A is already inside the circle. A zero-length segment is a point test.
export function segmentCircleT(ax, ay, bx, by, cx, cy, r) {
  const dx = bx - ax;
  const dy = by - ay;
  const fx = ax - cx;
  const fy = ay - cy;
  const c = fx * fx + fy * fy - r * r;
  if (c <= 0) return 0;
  const a = dx * dx + dy * dy;
  if (a === 0) return null;
  const b = fx * dx + fy * dy;
  const disc = b * b - a * c;
  if (disc < 0) return null;
  const t = (-b - Math.sqrt(disc)) / a;
  return t >= 0 && t <= 1 ? t : null;
}

// The point of the segment A -> B closest to P.
export function nearestOnSegment(px, py, ax, ay, bx, by) {
  const abx = bx - ax;
  const aby = by - ay;
  const lenSq = abx * abx + aby * aby || 1;
  const t = Math.min(1, Math.max(0, ((px - ax) * abx + (py - ay) * aby) / lenSq));
  return { x: ax + abx * t, y: ay + aby * t };
}

// Moves the end of a segment `ahead` px further along its direction.
export function extendSegment(ax, ay, bx, by, ahead) {
  const len = Math.hypot(bx - ax, by - ay);
  if (len === 0 || !ahead) return { x: bx, y: by };
  return { x: bx + ((bx - ax) / len) * ahead, y: by + ((by - ay) / len) * ahead };
}

// Near-side rule for the hitscan beam: a node can be hit only if it lies on the
// shooter's side of the line through the boss centre that is perpendicular to the
// beam, i.e. (node - centre) . (B - A) <= 0. A bullet stops at the body, so it can
// never reach a node behind the centre; the beam, which passes through the whole
// body, gets the same limit. A node exactly on that line counts as near.
export function nearSideNodes(nodes, cx, cy, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return nodes.filter((n) => (n.x - cx) * dx + (n.y - cy) * dy <= 0);
}

// The first node (smallest t) whose circle the segment A -> B touches, or null.
// Returns { node, index, t, x, y } with (x, y) the point where the path enters it.
export function beamFirstNode({ ax, ay, bx, by, nodes, radius }) {
  let best = null;
  nodes.forEach((node, index) => {
    const t = segmentCircleT(ax, ay, bx, by, node.x, node.y, radius);
    if (t !== null && (best === null || t < best.t)) {
      best = { node, index, t, x: ax + (bx - ax) * t, y: ay + (by - ay) * t };
    }
  });
  return best;
}

// A bullet that overlapped the boss this step: its path from the previous centre
// (px, py) to the current one (x, y), carried `ahead` px further because the
// overlap fires up to a bullet radius plus a step before the bullet reaches a node.
export function sweptNodeHit({ px, py, x, y, nodes, radius, ahead = 0 }) {
  const end = extendSegment(px, py, x, y, ahead);
  return beamFirstNode({ ax: px, ay: py, bx: end.x, by: end.y, nodes, radius });
}
