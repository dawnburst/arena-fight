// Pure layout for the game-over "newly unlocked" badge block. Up to 7 badges keep
// the original single row (size 48, gap 16); beyond that, shrink and wrap so every
// badge stays inside the available box. A box too short for that shrinks them
// further, under the usual minimum, instead of overflowing. Positions are badge centres relative to
// the box's top-left corner.
const FULL_SIZE = 48;
const FULL_GAP = 16;
const TIGHT_GAP = 8;
// Smallest badge: below 28 px only when a box is too short (narrow touch canvases).
const FLOOR_SIZE = 16;

function grid(count, size, gap, perRow) {
  const positions = [];
  for (let i = 0; i < count; i++) {
    positions.push({
      x: size / 2 + (i % perRow) * (size + gap),
      y: size / 2 + Math.floor(i / perRow) * (size + gap),
    });
  }
  return { size, gap, perRow, positions };
}

export function layoutBadges(count, width, height) {
  const fullPerRow = Math.floor((width + FULL_GAP) / (FULL_SIZE + FULL_GAP));
  if (count <= fullPerRow) {
    const size = Math.max(FLOOR_SIZE, Math.min(FULL_SIZE, Math.floor(height)));
    return grid(count, size, FULL_GAP, Math.max(1, count));
  }
  for (let size = FULL_SIZE; size >= FLOOR_SIZE; size -= 2) {
    const perRow = Math.floor((width + TIGHT_GAP) / (size + TIGHT_GAP));
    const rows = Math.ceil(count / perRow);
    if (rows * size + (rows - 1) * TIGHT_GAP <= height) {
      return grid(count, size, TIGHT_GAP, perRow);
    }
  }
  const perRow = Math.max(1, Math.floor((width + TIGHT_GAP) / (FLOOR_SIZE + TIGHT_GAP)));
  return grid(count, FLOOR_SIZE, TIGHT_GAP, perRow);
}

// Right edge (x) of the Achievements header stat texts ("Lv N · P pts" and
// "N / 24 (pct%)"). Desktop keeps the 20 px margin. On touch the BACK button
// (124 px wide, left edge at width - 138) sits under those rows, so the texts
// right-align 14 px left of it instead.
export function achievementStatRight(width, touch) {
  return touch ? width - 138 - 14 : width - 20;
}
