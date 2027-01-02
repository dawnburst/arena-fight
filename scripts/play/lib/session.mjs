// One harness game session: boot a seeded run under Playwright's fake clock,
// let an in-page bot play, and collect metrics, events and screenshots
// (docs/autodev/DESIGN.md §5.3–5.5).

import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { pushDamage } from './damageTimeline.mjs';
import { VIEWPORTS } from './names.mjs';
import { bossProgressed, bossSnapshot } from './progress.mjs';
import { installHarnessRuntime } from './runtime.js';

const CHUNK_MS = 1000; // game time advanced between Node-side checks
const STUCK_MS = 60_000; // no kill, wave change or boss hp/phase/shieldUp/shield-pool drain/weak-point progress for this long = stuck

// "spread,rapid+stride,quick-draw" → { weapons: ['spread','rapid'], mods: ['stride','quick-draw'] }
export function parseLoadout(spec = 'pistol') {
  const [w, m = ''] = spec.split('+');
  const weapons = w.split(',').filter(Boolean);
  const mods = m.split(',').filter(Boolean);
  return {
    weapons: [weapons[0] || 'pistol', weapons[1] || null],
    mods: [mods[0] || null, mods[1] || null],
  };
}

export async function bootPage(page, url, query) {
  await page.clock.install({ time: new Date('2026-01-01T00:00:00Z') });
  await page.goto(`${url}?e2e=1&${query}`);
  for (let i = 0; i < 800; i++) {
    await page.clock.runFor(50);
    if (await page.evaluate(() => window.__arena?.activeSceneKeys?.length > 0)) return;
  }
  throw new Error('game did not boot');
}

// Records game assets that fail to load (HTTP ≥ 400 or a failed request) on
// the preview server. A missing image renders as Phaser's placeholder box.
export function watchAssetFailures(page, baseUrl) {
  const origin = new URL(baseUrl).origin;
  const failures = [];
  const short = (u) => u.replace(origin, '');
  page.on('response', (res) => {
    if (!res.url().startsWith(origin)) return;
    if (res.status() >= 400) failures.push(`asset ${res.status()}: ${short(res.url())}`);
    // `vite preview` answers a missing file with index.html (200), so an image
    // request (Phaser loads them over XHR) that gets HTML back is a missing asset too.
    else if (
      /\.(png|jpe?g|webp|gif|svg)(\?|$)/i.test(res.url()) &&
      (res.headers()['content-type'] || '').includes('text/html')
    )
      failures.push(`asset missing (got HTML): ${short(res.url())}`);
  });
  page.on('requestfailed', (req) => {
    if (req.url().startsWith(origin))
      failures.push(`asset failed (${req.failure()?.errorText}): ${short(req.url())}`);
  });
  return failures;
}

function bump(map, key, by = 1) {
  map[key] = (map[key] || 0) + by;
}

// Wave-start screenshot waves. Start-relative so a late --start-wave window
// still yields frames (AF-0039); startWave 1 keeps the original 1/5/10.
export function defaultShotWaves(startWave = 1) {
  const w = Number.isFinite(startWave) && startWave > 1 ? Math.floor(startWave) : 1;
  return [w, w + 4, w + 9];
}

export async function runSession(browser, url, opts) {
  const {
    seed = 1,
    bot = 'fighter',
    loadout = 'pistol',
    viewport = 'desktop',
    renderer = 'headless',
    startWave = 1,
    maxWave = 30,
    maxGameMs = 15 * 60_000,
    shotsDir = null,
    shotWaves = defaultShotWaves(startWave),
    immortal = false,
  } = opts;
  const label = `${bot}|${loadout}|${viewport}|w${startWave}|s${seed}`;
  const wall0 = Date.now();
  const context = await browser.newContext(VIEWPORTS[viewport] || VIEWPORTS.desktop);
  const page = await context.newPage();
  const pageErrors = [];
  page.on('pageerror', (e) => pageErrors.push(String(e.message || e)));
  const assetFailures = watchAssetFailures(page, url);
  // Generated textures are skipped under the headless renderer, so the
  // missing-texture check only runs when the game really renders.
  const missingSeen = new Set();

  const result = {
    label,
    seed,
    bot,
    loadout,
    viewport,
    renderer,
    startWave,
    waveReached: 0,
    score: 0,
    coins: 0,
    gameMs: 0,
    endReason: 'maxTime',
    deathCause: null,
    damageBySource: {},
    killsByType: {},
    barrelKills: 0, // enemies killed by barrel blasts (AF-0369)
    comboSfx: { steps: 0, played: 0 }, // comboUp: every step (the old rule) vs plays (AF-0234)
    fxPeak: 0, // most hit/kill FX objects (AF-0233) live at once
    waveStartMs: {},
    pickups: {},
    bossPhases: [],
    bossKills: [], // { wave, atMs } per boss kill (AF-0016 kill-time evidence)
    bossHits: {},
    damageTimeline: [],
    hpLostByWave: {},
    errors: [],
    shots: [],
    wallMs: 0,
  };

  const canShoot = shotsDir && renderer !== 'headless';
  const shot = async (name) => {
    if (!canShoot) return;
    mkdirSync(shotsDir, { recursive: true });
    const file = join(shotsDir, `${label.replace(/[|,+]/g, '_')}__${name}.png`);
    await page.screenshot({ path: file });
    result.shots.push(file);
  };

  try {
    // AF_PLAY_QUERY appends extra URL parameters (e.g. `reduceEffects=1`, AF-0237).
    const extra = process.env.AF_PLAY_QUERY ? `&${process.env.AF_PLAY_QUERY}` : '';
    const query = `seed=${seed}${renderer === 'headless' ? '&renderer=headless' : ''}${extra}`;
    await bootPage(page, url, query);
    await page.evaluate((o) => window.__arena.control.startRun(o), {
      loadout: parseLoadout(loadout),
      startWave,
    });
    for (let i = 0; i < 400; i++) {
      await page.clock.runFor(50);
      if (await page.evaluate(() => !!window.__arena.state)) break;
    }
    await page.evaluate(installHarnessRuntime, {
      bot,
      rendered: renderer !== 'headless',
      immortal,
    });

    let lastWave = 0;
    let lastProgressT = 0;
    let prevBoss = null;
    let t0 = null;
    const shotWaveSet = new Set(shotWaves);

    for (;;) {
      await page.clock.runFor(CHUNK_MS);
      const { last, events, missing } = await page.evaluate((rendered) => {
        const H = window.__harness;
        return {
          last: H.last,
          events: H.events.splice(0, H.events.length),
          missing: rendered ? window.__arena.missingTextures() : [],
        };
      }, renderer !== 'headless');
      for (const m of missing)
        missingSeen.add(`missing texture: ${m.scene} ${m.type} ${m.name}`.trim());
      if (!last) continue;
      if (t0 === null) t0 = Math.min(last.t, ...events.map((e) => e.t));
      result.gameMs = last.t - t0;
      if (last.bossHits) result.bossHits = last.bossHits;
      result.score = Math.max(result.score, last.score || 0);
      result.coins = Math.max(result.coins, last.coins || 0);
      result.fxPeak = Math.max(result.fxPeak, last.fxPeak || 0);
      if (last.comboSfx) result.comboSfx = last.comboSfx;

      for (const ev of events) {
        switch (ev.type) {
          case 'waveStart':
            result.waveStartMs[ev.wave] = ev.t - t0;
            lastProgressT = ev.t;
            break;
          case 'kill':
            bump(result.killsByType, ev.enemy);
            if (ev.enemy === 'boss') result.bossKills.push({ wave: last.wave, atMs: ev.t - t0 });
            lastProgressT = ev.t;
            break;
          case 'barrelBlast':
            result.barrelKills += ev.kills || 0;
            break;
          case 'damage':
            bump(result.damageBySource, ev.source, ev.amount);
            bump(result.hpLostByWave, last.wave, ev.amount);
            result.damageTimeline = pushDamage(result.damageTimeline, ev, t0, last.wave);
            break;
          case 'pickup':
            bump(result.pickups, ev.kind);
            break;
          case 'bossPhase':
            result.bossPhases.push({ wave: last.wave, phase: ev.phase, atMs: ev.t - t0 });
            await shot(`w${last.wave}-boss-phase${ev.phase}`);
            break;
          case 'gameOver':
            result.endReason = 'death';
            result.deathCause = ev.cause;
            break;
          default:
        }
      }

      if (bossProgressed(prevBoss, last.boss)) lastProgressT = last.t;
      prevBoss = last.boss ? { ...last.boss } : null;

      if (last.wave !== lastWave) {
        lastWave = last.wave;
        result.waveReached = last.wave;
        if (shotWaveSet.has(last.wave)) await shot(`w${last.wave}-start`);
      }
      if (last.gameOver || result.endReason === 'death') {
        result.endReason = 'death';
        await shot('death');
        break;
      }
      if (last.wave > maxWave) {
        result.endReason = 'maxWave';
        result.waveReached = last.wave - 1; // completed maxWave
        break;
      }
      if (result.gameMs >= maxGameMs) {
        result.endReason = 'maxTime';
        break;
      }
      if (last.t - (lastProgressT || t0) > STUCK_MS) {
        result.endReason = 'stuck';
        result.stuckBoss = bossSnapshot(last.boss);
        await shot('stuck');
        break;
      }
    }
    result.errors = [
      ...pageErrors,
      ...assetFailures,
      ...(await page.evaluate(() => window.__arena.errors.map((e) => e.msg))),
      ...missingSeen,
    ];
  } catch (err) {
    result.endReason = 'error';
    result.errors.push(String(err.message || err));
  } finally {
    result.errors = [...new Set(result.errors)];
    result.wallMs = Date.now() - wall0;
    await context.close();
  }
  return result;
}
