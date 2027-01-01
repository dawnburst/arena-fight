// AF-0238: arrow-key aim for the optional "Keys" control mode.
//
// Pure mapping from the four arrow keys to a firing angle (radians, y down, as
// `Math.atan2(dy, dx)` in GameScene). One arrow is a cardinal direction, two at
// once a diagonal, opposite arrows cancel. Returns null when no direction is
// left, so the caller falls back to the mouse.
export function arrowAimAngle(left, right, up, down) {
  const dx = (right ? 1 : 0) - (left ? 1 : 0);
  const dy = (down ? 1 : 0) - (up ? 1 : 0);
  if (dx === 0 && dy === 0) return null;
  return Math.atan2(dy, dx);
}
