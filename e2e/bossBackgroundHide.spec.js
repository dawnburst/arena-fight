import { E2E_QUERY, expect, test } from './fixtures.js';

// AF-0291: the base arena background is hidden only while the boss overlay is fully
// opaque, in the real GameScene, and shown again after the boss.

const bg = (page) => page.evaluate(() => window.__arena.state.background);

for (const level of ['low', 'high']) {
  test(`base background hides under the opaque boss overlay (${level})`, async ({ page }) => {
    await page.goto(`${E2E_QUERY}&seed=7&quality=${level}`);
    await page.waitForFunction(() => window.__arena?.ready === true);
    await page.evaluate(() => window.__arena.control.startRun({}));
    await page.waitForFunction(() => window.__arena.state?.player);
    expect(await bg(page)).toEqual({ baseVisible: true, overlayAlpha: null });

    // Sample every frame from the boss-wave start: whenever the overlay is below
    // alpha 1 the base must be drawn, so no frame shows neither image.
    await page.evaluate(() => {
      window.__bgSamples = [];
      const tick = () => {
        const b = window.__arena.state?.background;
        if (b) window.__bgSamples.push(b);
        window.__bgRaf = requestAnimationFrame(tick);
      };
      tick();
      window.__arena.control.jumpToWave(10);
    });
    await page.waitForFunction(() => window.__arena.state?.background?.overlayAlpha === 1, null, {
      timeout: 15_000,
    });
    await expect.poll(async () => (await bg(page)).baseVisible).toBe(false);
    const samples = await page.evaluate(() => window.__bgSamples);
    for (const s of samples) {
      if (s.overlayAlpha !== null && s.overlayAlpha < 1) expect(s.baseVisible).toBe(true);
    }
    if (level === 'high') {
      expect(samples.some((s) => s.overlayAlpha > 0 && s.overlayAlpha < 1)).toBe(true);
    }

    // Leaving the boss wave restores the base straight away.
    await page.evaluate(() => {
      window.__bgSamples = [];
      window.__arena.control.jumpToWave(3);
    });
    await expect.poll(async () => (await bg(page)).baseVisible).toBe(true);
    await page.waitForFunction(
      () => window.__arena.state?.background?.overlayAlpha === null,
      null,
      {
        timeout: 15_000,
      },
    );
    const after = await page.evaluate(() => window.__bgSamples);
    for (const s of after) expect(s.baseVisible).toBe(true);
    await page.evaluate(() => cancelAnimationFrame(window.__bgRaf));
  });
}
