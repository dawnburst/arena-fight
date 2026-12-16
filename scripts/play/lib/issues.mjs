// Pure crawl-issue helpers (no Playwright), shared by the crawler, the sprite
// sheet and the report, and unit-tested directly.

const OVERLAP_MIN_FRACTION = 0.3; // of the smaller box
// Of the text box covered by a touch button. Lower than text-vs-text because a
// button only needs to clip the text's lower rows to be visibly wrong (C1 was ~18%).
const BUTTON_OVERLAP_MIN_FRACTION = 0.1;
const OFF_CANVAS_TOLERANCE = 2; // px

function intersectArea(a, b) {
  const w = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
  const h = Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y);
  return w > 0 && h > 0 ? w * h : 0;
}

// Pure layout check, exported for unit tests.
export function findLayoutIssues(layout, state) {
  const issues = [];
  const { width, height, texts, buttons = [] } = layout;
  for (const t of texts) {
    const tol = OFF_CANVAS_TOLERANCE;
    if (t.x < -tol || t.y < -tol || t.x + t.w > width + tol || t.y + t.h > height + tol) {
      issues.push({ state, kind: 'offCanvas', scene: t.scene, a: t.text, box: t });
    }
  }
  for (let i = 0; i < texts.length; i++) {
    for (let j = i + 1; j < texts.length; j++) {
      const a = texts[i];
      const b = texts[j];
      if (a.scene !== b.scene) continue;
      if (a.text === b.text) continue; // drop shadows / outlines duplicate the label
      const area = intersectArea(a, b);
      const smaller = Math.min(a.w * a.h, b.w * b.h) || 1;
      if (area / smaller >= OVERLAP_MIN_FRACTION) {
        issues.push({ state, kind: 'overlap', scene: a.scene, a: a.text, b: b.text });
      }
    }
  }
  // Text under a touch button (addTouchButton zone), other than its own label.
  for (const btn of buttons) {
    const label = texts.find((t) => t.scene === btn.scene && t.labelOf === btn.id);
    for (const t of texts) {
      if (t.scene !== btn.scene || t.labelOf === btn.id) continue;
      if (t.labelOf) continue; // another button's label: button-vs-button, out of scope
      const area = intersectArea(t, btn);
      if (area / (t.w * t.h || 1) >= BUTTON_OVERLAP_MIN_FRACTION) {
        issues.push({
          state,
          kind: 'underButton',
          scene: t.scene,
          a: t.text,
          b: label ? label.text : btn.id,
        });
      }
    }
  }
  return issues;
}

// Objects drawing Phaser's missing-texture placeholder, as crawl issues.
export function missingTextureIssues(missing, state) {
  const seen = new Set();
  const issues = [];
  for (const m of missing) {
    const key = `${m.scene}|${m.type}|${m.name}`;
    if (seen.has(key)) continue;
    seen.add(key);
    issues.push({ state, kind: 'missingTexture', scene: m.scene, a: m.type, b: m.name });
  }
  return issues;
}

// Stable identity for an issue, used to diff against the baseline.
export function issueKey(i) {
  return [i.state, i.kind, i.scene, i.a, i.b || ''].join(' | ');
}

// Player frames the equipped skin can't show (from the hook's
// missingPlayerFrames), as crawl issues: `missingFrame` draws the placeholder
// box, `fallbackFrame` silently draws the default body instead of the skin.
export function playerFrameIssues({ missing = [], fallback = [] }, state) {
  return [
    ...missing.map((key) => ({ state, kind: 'missingFrame', scene: 'GameScene', a: key })),
    ...fallback.map((key) => ({ state, kind: 'fallbackFrame', scene: 'GameScene', a: key })),
  ];
}
