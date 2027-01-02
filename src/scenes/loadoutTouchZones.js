// AF-0306: touch hit zones of the Loadout ◀/▶ cyclers. The drawn boxes stay 38x38
// (they come from addTouchButton); these invisible zones sit under them and only
// add reach, in logical px. Pure geometry so a unit test can check it against
// the catalogue names and descriptions.

// Where the touch value text starts and the drawn arrow box size/offsets.
export const TOUCH_VALUE_X = 296;
export const ARROW_BOX = 38;
const ARROW_BOX_DY = -4; // box top relative to the slot row top
// Right edge of the slot icon frame (centred at 200, 50 wide) and the value text
// start bound the ◀ zone.
const ICON_RIGHT = 225;
const LEFT_ZONE_GAP = 2;
// ▶ sits this far right of the value text (drawn box left edge).
export const RIGHT_ARROW_GAP = 12;
export const ARROW_HIT = 60;

// Drawn box of the ◀ / ▶ arrow for a row at `rowY` whose value text ends at `valueRight`.
export function drawnArrowBoxes(rowY, valueRight) {
  const y = rowY + ARROW_BOX_DY;
  return {
    left: { x: TOUCH_VALUE_X - 48, y, w: ARROW_BOX, h: ARROW_BOX },
    right: { x: valueRight + RIGHT_ARROW_GAP, y, w: ARROW_BOX, h: ARROW_BOX },
  };
}

const overlapsX = (z, r) => z.x < r.x + r.w && r.x < z.x + z.w;

// Hit zones: ▶ is ARROW_HIT square, centred on the drawn box (so it starts at the
// value text's right edge and reaches past the box); ◀ fills the gap between the
// icon frame and the value text, as tall as ▶. `blockers` are text line rects
// (the row above's description lines) above the value line; a zone never covers
// one: where a wrapped last line runs under the zone, the zone's top is trimmed
// to that line's bottom (the only case where it is shorter than ARROW_HIT).
export function arrowHitZones(rowY, valueRight, blockers = []) {
  const box = drawnArrowBoxes(rowY, valueRight);
  const cy = box.right.y + ARROW_BOX / 2;
  const rightCx = box.right.x + ARROW_BOX / 2;
  const leftX = ICON_RIGHT + LEFT_ZONE_GAP;
  const make = (x, w) => {
    const z = { x, y: cy - ARROW_HIT / 2, w, h: ARROW_HIT };
    for (const r of blockers) {
      const bottom = r.y + r.h;
      if (overlapsX(z, r) && r.y < cy && bottom > z.y) {
        z.h -= bottom - z.y;
        z.y = bottom;
      }
    }
    return z;
  };
  return {
    left: make(leftX, TOUCH_VALUE_X - 1 - leftX),
    right: make(rightCx - ARROW_HIT / 2, ARROW_HIT),
  };
}
