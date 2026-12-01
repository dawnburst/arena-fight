// Pure, Playwright-free wait helpers for the crawler (AF-0005). Dependencies
// (settle, keyboard) are injected so they can be unit tested.

// Poll `check()` until it returns `want`, advancing time with `settle(stepMs)`
// between tries. Resolves true on a match, false after `tries` attempts.
export async function pollUntil(check, settle, { tries = 10, stepMs = 100, want = true } = {}) {
  for (let i = 0; i < tries; i++) {
    if ((await check()) === want) return true;
    await settle(stepMs);
  }
  return false;
}

// Hold a key across at least one frame: keydown and keyup in one input flush
// clear Phaser's JustDown state before the scene polls it.
export async function holdKey(keyboard, key, settle, ms = 100, afterMs = 400) {
  await keyboard.down(key);
  await settle(ms);
  await keyboard.up(key);
  await settle(afterMs);
}

// Pause, wait for the overlay, capture, unpause, confirm it is gone. Records an
// anomaly issue (instead of silently saving a HUD shot) when the overlay state
// is wrong. All collaborators are injected.
export async function pauseCycle({ hold, waitOverlay, capture, issues, state = 'game-paused' }) {
  const anomaly = (a) => issues.push({ state, kind: 'anomaly', scene: 'GameScene', a });
  await hold('Escape');
  if (!(await waitOverlay(true))) anomaly('pause overlay not shown');
  await capture(state);
  await hold('Escape');
  if (!(await waitOverlay(false))) anomaly('pause overlay not dismissed');
}
