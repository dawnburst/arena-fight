// Player sprite sheet for visual review: every skin, rendered in-game, composed
// into one image the ideator can look at. Columns: the 8 walking directions,
// "north idle" (standing still after walking north) and "dash north (end)"
// (taken 400 ms after the dash input, when the 150 ms dash and its fade tween
// are over, so the player is opaque again; it shows the post-dash frame, not
// mid-dash). Before every cell the harness waits until no floating text (coin
// popups, combo or damage numbers) overlaps the cell. Each frame is also
// checked for Phaser's missing-texture placeholder.

import { join } from 'node:path';
import { SKINS } from '../../../src/skins.js';
import { missingTextureIssues, playerFrameIssues } from './issues.mjs';

const CELL = 72; // px clipped around the player
const STEP_MS = 260; // game time per move
const DIRECTIONS = [
  ['east', 1, 0],
  ['southeast', 1, 1],
  ['south', 0, 1],
  ['southwest', -1, 1],
  ['west', -1, 0],
  ['northwest', -1, -1],
  ['north', 0, -1],
  ['northeast', 1, -1],
];

const NORTH = -Math.PI / 2; // aim kept north while standing still
const LOADOUT = { weapons: ['pistol', null], mods: [null, null] };

// Runs on a booted harness page (fake clock installed). Returns
// { file, issues } where issues use the crawler's issue shape.
export async function captureSpriteSheet(page, shotsDir, { skins = SKINS.map((s) => s.id) } = {}) {
  const settle = (ms) => page.clock.runFor(ms);
  const input = (x, y, extra = {}) =>
    page.evaluate(
      ([x, y, e]) =>
        window.__arena.control.input({
          moveX: x,
          moveY: y,
          aim: Math.atan2(y, x),
          fire: false,
          ...e,
        }),
      [x, y, extra],
    );
  // Waits (game time) until no visible Text object overlaps the cell, so a
  // coin popup never lands in it. HUD text is far from the player's cell.
  const clearPopups = async () => {
    for (let i = 0; i < 30; i++) {
      const busy = await page.evaluate((cell) => {
        const p = window.__arena.state.player;
        const { texts } = window.__arena.textLayout();
        const half = cell / 2;
        return texts.some(
          (t) =>
            t.scene === 'GameScene' &&
            t.x < p.x + half &&
            t.x + t.w > p.x - half &&
            t.y < p.y + half &&
            t.y + t.h > p.y - half,
        );
      }, CELL);
      if (!busy) return;
      await settle(100);
    }
  };
  const grab = async () => {
    await clearPopups();
    const p = await page.evaluate(() => window.__arena.state.player);
    const box = await page.locator('canvas').boundingBox();
    const scale = box.width / (await page.evaluate(() => window.__arena.textLayout().width));
    const buf = await page.screenshot({
      clip: {
        x: box.x + p.x * scale - CELL / 2,
        y: box.y + p.y * scale - CELL / 2,
        width: CELL,
        height: CELL,
      },
    });
    return buf.toString('base64');
  };
  const missingAt = async (state) =>
    missingTextureIssues(await page.evaluate(() => window.__arena.missingTextures()), state);

  const rows = [];
  const issues = [];
  for (const skin of skins) {
    await page.evaluate(
      ([loadout, skin]) => window.__arena.control.startRun({ loadout: { ...loadout, skin } }),
      [LOADOUT, skin],
    );
    await settle(600);
    issues.push(
      ...playerFrameIssues(
        await page.evaluate(() => window.__arena.missingPlayerFrames()),
        `sprites-${skin}`,
      ),
    );
    const cells = [];
    for (const [dir, x, y] of DIRECTIONS) {
      await input(x, y);
      await settle(STEP_MS);
      cells.push({ label: dir, img: await grab() });
      issues.push(...(await missingAt(`sprites-${skin}-${dir}`)));
      await input(-x, -y); // walk back so the player stays mid-arena
      await settle(STEP_MS);
    }
    // North idle: walk north, then stand still.
    await input(0, -1);
    await settle(STEP_MS);
    await input(0, 0, { aim: NORTH });
    await settle(200);
    cells.push({ label: 'north idle', img: await grab() });
    issues.push(...(await missingAt(`sprites-${skin}-north-idle`)));
    await input(0, 1); // back to mid-arena before the dash
    await settle(STEP_MS);
    // Dash north, then capture after it has ended (dash 150 ms plus its fade).
    await input(0, -1, { dash: true });
    await settle(60);
    await input(0, 0, { aim: NORTH });
    await settle(340);
    cells.push({ label: 'dash north (end)', img: await grab() });
    issues.push(...(await missingAt(`sprites-${skin}-dash`)));
    rows.push({ skin, cells });
  }
  await page.evaluate(() => window.__arena.control.input(null));

  const file = join(shotsDir, 'sprites.png');
  const sheet = await page.context().newPage();
  try {
    await sheet.setContent(sheetHtml(rows));
    await sheet.screenshot({ path: file, fullPage: true });
  } finally {
    await sheet.close();
  }
  return { file, issues };
}

function sheetHtml(rows) {
  const head = rows[0]?.cells.map((c) => `<th>${c.label}</th>`).join('') ?? '';
  const body = rows
    .map(
      (r) =>
        `<tr><th>${r.skin}</th>${r.cells
          .map((c) => `<td><img src="data:image/png;base64,${c.img}"></td>`)
          .join('')}</tr>`,
    )
    .join('');
  return `<!doctype html><html><body style="margin:0;background:#1d1d1d;color:#eee;font:11px sans-serif">
<table style="border-spacing:2px"><tr><th></th>${head}</tr>${body}</table></body></html>`;
}
