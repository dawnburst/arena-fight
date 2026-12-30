import { expect, test, waitSteps } from './fixtures.js';

// AF-0103: Arcade bodies of circle Shapes (player bullets, enemy shots, coins)
// are already centred; a stray setOffset(-r, -r) moved them up-left by r. A
// mocked body cannot show this, so this runs real physics in the browser and
// reads the body centre after physics steps (at creation it reads 0,0).
async function startRun(game) {
  await game.page.evaluate(() => window.__arena.control.startRun({ startWave: 1 }));
  await game.waitForScene('GameScene');
  await game.waitForState(() => window.__arena.state?.player);
}

const sleep = (game, ms) => game.page.waitForTimeout(ms);
const control = (game, fn, ...arg) =>
  game.page.evaluate(([f, a]) => window.__arena.control[f](...a), [fn, arg]);
const bodies = (game) => control(game, 'probeBodies');

test.describe('projectile and coin hitboxes', () => {
  test('player bullet body is centred on the drawn bullet', async ({ game }) => {
    await startRun(game);
    await control(game, 'fireProbeBullet');
    await sleep(game, 100);
    const list = (await bodies(game)).filter((b) => b.kind === 'bullet');
    expect(list.length).toBeGreaterThan(0);
    for (const b of list) {
      expect(Math.abs(b.cx - b.drawnX)).toBeLessThanOrEqual(1);
      expect(Math.abs(b.cy - b.drawnY)).toBeLessThanOrEqual(1);
    }
  });

  for (const [kind, x, y] of [
    ['small', 120, 120],
    ['big', 680, 120],
  ]) {
    test(`${kind} coin body is centred on the drawn coin`, async ({ game }) => {
      await startRun(game);
      await control(game, 'spawnProbeCoin', kind, x, y);
      await sleep(game, 100);
      const list = (await bodies(game)).filter((b) => b.kind === 'coin');
      expect(list).toHaveLength(1);
      expect(Math.abs(list[0].cx - list[0].drawnX)).toBeLessThanOrEqual(1);
      expect(Math.abs(list[0].cy - list[0].drawnY)).toBeLessThanOrEqual(1);
    });
  }

  for (const radius of [6, 9]) {
    test(`enemy shot r${radius} body is centred on the drawn shot`, async ({ game }) => {
      await startRun(game);
      await control(game, 'spawnProbeShot', 120, 500, radius);
      await sleep(game, 100);
      const list = (await bodies(game)).filter((b) => b.kind === 'shot');
      expect(list).toHaveLength(1);
      expect(Math.abs(list[0].cx - list[0].drawnX)).toBeLessThanOrEqual(2);
      expect(Math.abs(list[0].cy - list[0].drawnY)).toBeLessThanOrEqual(2);
    });
  }

  // Stationary r-6 shot vs stationary player: the old hit at drawn offset
  // (+14,+20) is gone, and hits/misses mirror about the player's body centre.
  test('enemy shot hit zone is mirror-symmetric about the player body', async ({ game }) => {
    test.setTimeout(120_000);
    await startRun(game);
    await control(game, 'placePlayer', 400, 300);
    await sleep(game, 100);
    const centre = await control(game, 'playerBodyCenter');
    const probe = async (dx, dy) => {
      // A hit gives 400 ms of game-time i-frames, and the game runs slower than
      // wall time on software WebGL, so wait for them to end and then for game
      // steps, not milliseconds, before reading the result.
      await game.page.waitForFunction(() => !window.__arena.state.player.invulnerable);
      await control(game, 'refillPlayerHp');
      await control(game, 'placePlayer', 400, 300);
      await control(game, 'drainEvents');
      await control(game, 'spawnProbeShot', centre.x + dx, centre.y + dy, 6);
      await waitSteps(game.page, 8);
      const events = await control(game, 'drainEvents');
      await control(game, 'clearProbeShots');
      return events.some((e) => e.source === 'projectile:probe');
    };
    // Drawn offset (+14,+20) from the player's drawn centre (400,300).
    await control(game, 'spawnProbeShot', 414, 320, 6);
    await waitSteps(game.page, 8);
    const events = await control(game, 'drainEvents');
    expect(events.some((e) => e.source === 'projectile:probe')).toBe(false);
    await control(game, 'clearProbeShots');
    // Margins exceed the shot's pulse tween (about +-1.5 px of reach); each
    // pair of mirrored points must give the same, expected, result.
    for (const [dx, dy, hit] of [
      [10, 0, true],
      [18, 0, false],
      [0, 14, true],
      [0, 22, false],
    ]) {
      expect(await probe(dx, dy), `(${dx},${dy})`).toBe(hit);
      expect(await probe(-dx, -dy), `(${-dx},${-dy})`).toBe(hit);
    }
    expect(await probe(0, 0)).toBe(true);
  });
});

// AF-0102: the enemy body is centred on the art centroid, which mirrors when
// the sprite flips to face the player. Arcade bodies do not follow flipX.
test.describe('enemy hitbox follows facing', () => {
  for (const [facing, flipped, playerX, enemyX] of [
    ['right (flipX=false)', false, 700, 200],
    ['left (flipX=true)', true, 100, 600],
  ]) {
    test(`swarmer body is centred on its art facing ${facing}`, async ({ game }) => {
      await startRun(game);
      await control(game, 'placePlayer', playerX, 300);
      await control(game, 'spawnProbeEnemy', enemyX, 300);
      // Wait for the probe to reach its facing, then for the physics step that
      // absorbs the body offset change (a loaded runner can sample in between).
      await expect
        .poll(async () => (await control(game, 'probeEnemyBodies'))[0]?.flipX)
        .toBe(flipped);
      await sleep(game, 150);
      const list = await control(game, 'probeEnemyBodies');
      expect(list).toHaveLength(1);
      expect(list[0].flipX).toBe(flipped);
      const [e] = list;
      expect(Math.abs(e.bodyX - e.artX)).toBeLessThanOrEqual(1);
      expect(Math.abs(e.bodyY - e.artY)).toBeLessThanOrEqual(1);
    });
  }
});
