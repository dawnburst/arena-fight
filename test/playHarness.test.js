import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { parseArgs, parseSeeds } from '../scripts/play/lib/args.mjs';
import {
  findLayoutIssues,
  issueKey,
  missingTextureIssues,
  playerFrameIssues,
} from '../scripts/play/lib/issues.mjs';
import {
  aggregate,
  baselineFrom,
  compareToBaseline,
  findAnomalies,
  summaryMarkdown,
  zeroShotWarning,
} from '../scripts/play/lib/report.mjs';
import {
  defaultShotWaves,
  parseLoadout,
  watchAssetFailures,
} from '../scripts/play/lib/session.mjs';

describe('play harness: visual checks', () => {
  it('turns missing-texture objects into one issue per scene/type/name', () => {
    const m = (name) => ({ scene: 'GameScene', type: 'Sprite', name, x: 0, y: 0 });
    const issues = missingTextureIssues([m('player'), m('player'), m('')], 'game-hud');
    expect(issues.map(issueKey)).toEqual([
      'game-hud | missingTexture | GameScene | Sprite | player',
      'game-hud | missingTexture | GameScene | Sprite | ',
    ]);
  });

  it('reports missing and fallback player frames', () => {
    const issues = playerFrameIssues(
      { missing: ['player-north-walk1'], fallback: ['player-skin-ninja-north-hit'] },
      'sprites-ninja',
    );
    expect(issues.map(issueKey)).toEqual([
      'sprites-ninja | missingFrame | GameScene | player-north-walk1 | ',
      'sprites-ninja | fallbackFrame | GameScene | player-skin-ninja-north-hit | ',
    ]);
    expect(playerFrameIssues({}, 's')).toEqual([]);
  });

  it('records failed game asset requests on the preview origin only', () => {
    const page = new EventEmitter();
    const failures = watchAssetFailures(page, 'http://localhost:4310/arena-fight/');
    const res = (url, status, type = 'image/png') => ({
      url: () => url,
      status: () => status,
      headers: () => ({ 'content-type': type }),
    });
    page.emit('response', res('http://localhost:4310/arena-fight/assets/a.png', 200));
    page.emit('response', res('http://localhost:4310/arena-fight/assets/b.png', 404));
    page.emit('response', res('https://fonts.example/x.woff', 500));
    page.emit('response', res('http://localhost:4310/arena-fight/assets/d.png', 200, 'text/html'));
    page.emit('response', res('http://localhost:4310/arena-fight/', 200, 'text/html'));
    page.emit('requestfailed', {
      url: () => 'http://localhost:4310/arena-fight/assets/c.png',
      failure: () => ({ errorText: 'net::ERR_FAILED' }),
    });
    expect(failures).toEqual([
      'asset 404: /arena-fight/assets/b.png',
      'asset missing (got HTML): /arena-fight/assets/d.png',
      'asset failed (net::ERR_FAILED): /arena-fight/assets/c.png',
    ]);
  });
});

const session = (over = {}) => ({
  label: 'fighter|pistol|desktop|w1|s1',
  bot: 'fighter',
  loadout: 'pistol',
  viewport: 'desktop',
  startWave: 1,
  waveReached: 8,
  score: 1000,
  gameMs: 100_000,
  endReason: 'maxWave',
  deathCause: null,
  damageBySource: {},
  killsByType: { swarmer: 10 },
  errors: [],
  shots: [],
  ...over,
});

describe('play harness: args', () => {
  it('parses seed ranges and lists', () => {
    expect(parseSeeds('1-3')).toEqual([1, 2, 3]);
    expect(parseSeeds('1,4,6-7')).toEqual([1, 4, 6, 7]);
  });

  it('parses CLI flags', () => {
    const o = parseArgs(['--bot', 'idle', '--max-wave', '12', '--shots', '--no-build']);
    expect(o).toMatchObject({
      bot: 'idle',
      maxWave: 12,
      shots: true,
      renderer: 'rendered',
      build: false,
    });
    expect(() => parseArgs(['--nope'])).toThrow(/unknown argument/);
  });

  it('parses every value flag and crawl-only mode', () => {
    const o = parseArgs([
      '--seeds',
      '4-5',
      '--loadouts',
      'spread',
      '--viewports',
      'mobile',
      '--renderer',
      'rendered',
      '--start-wave',
      '9',
      '--max-minutes',
      '3',
      '--workers',
      '2',
      '--out',
      'out-dir',
      '--port',
      '4999',
      '--crawl-only',
    ]);
    expect(o).toMatchObject({
      seeds: '4-5',
      loadouts: 'spread',
      viewports: 'mobile',
      renderer: 'rendered',
      startWave: 9,
      maxMinutes: 3,
      workers: 2,
      out: 'out-dir',
      port: 4999,
      crawl: true,
      crawlOnly: true,
    });
    expect(parseArgs(['--crawl'])).toMatchObject({ crawl: true, crawlOnly: false });
  });

  it('parses loadout specs', () => {
    expect(parseLoadout('pistol')).toEqual({ weapons: ['pistol', null], mods: [null, null] });
    expect(parseLoadout('spread,rapid+stride,quick-draw')).toEqual({
      weapons: ['spread', 'rapid'],
      mods: ['stride', 'quick-draw'],
    });
  });
});

describe('play harness: layout check', () => {
  const layout = (texts) => ({ width: 800, height: 600, texts });
  const t = (text, x, y, w = 100, h = 20, scene = 'MainMenuScene') => ({ text, x, y, w, h, scene });

  it('flags overlapping texts in the same scene', () => {
    const issues = findLayoutIssues(layout([t('A', 0, 0), t('B', 10, 5)]), 'menu');
    expect(issues).toEqual([
      { state: 'menu', kind: 'overlap', scene: 'MainMenuScene', a: 'A', b: 'B' },
    ]);
    expect(issueKey(issues[0])).toBe('menu | overlap | MainMenuScene | A | B');
  });

  it('ignores identical labels (drop shadows) and other scenes', () => {
    expect(findLayoutIssues(layout([t('A', 0, 0), t('A', 3, 3)]), 's')).toEqual([]);
    expect(findLayoutIssues(layout([t('A', 0, 0), t('B', 0, 0, 100, 20, 'Other')]), 's')).toEqual(
      [],
    );
  });

  it('ignores small touches and flags off-canvas text', () => {
    expect(findLayoutIssues(layout([t('A', 0, 0), t('B', 95, 15)]), 's')).toEqual([]);
    const off = findLayoutIssues(layout([t('Wide', 750, 10)]), 's');
    expect(off[0]).toMatchObject({ kind: 'offCanvas', a: 'Wide' });
  });
});

describe('play harness: touch button overlap', () => {
  const t = (text, x, y, w = 100, h = 20, scene = 'S', labelOf) => ({
    text,
    x,
    y,
    w,
    h,
    scene,
    labelOf,
  });
  const btn = { scene: 'S', id: 'tb1', x: 0, y: 0, w: 100, h: 40 };
  const run = (texts, buttons = [btn]) =>
    findLayoutIssues({ width: 800, height: 600, texts, buttons }, 'st');

  it('flags text covered by a touch button past the threshold', () => {
    const issues = run([t('Stat', 50, 20), t('BACK', 30, 0, 40, 20, 'S', 'tb1')]);
    expect(issues).toEqual([
      { state: 'st', kind: 'underButton', scene: 'S', a: 'Stat', b: 'BACK' },
    ]);
  });

  it('ignores the button own label', () => {
    expect(run([t('BACK', 30, 10, 40, 20, 'S', 'tb1')])).toEqual([]);
  });

  it('ignores other scenes and edge touches below threshold', () => {
    expect(run([t('Stat', 50, 10, 100, 20, 'Other')])).toEqual([]);
    expect(run([t('Stat', 95, 38)])).toEqual([]);
  });

  it('is a no-op for layouts without buttons', () => {
    expect(findLayoutIssues({ width: 800, height: 600, texts: [t('A', 0, 0)] }, 's')).toEqual([]);
  });
});

describe('play harness: report', () => {
  it('aggregates sessions per group', () => {
    const g = aggregate([
      session(),
      session({ waveReached: 4, endReason: 'death', deathCause: 'contact:tank' }),
    ]);
    const group = g['fighter · pistol · desktop · from w1'];
    expect(group).toMatchObject({ runs: 2, waveMin: 4, waveMax: 8, waveMedian: 6 });
    expect(group.deathCauses).toEqual({ 'contact:tank': 1 });
    expect(group.killsByType).toEqual({ swarmer: 20 });
  });

  describe('error sessions (AF-0181)', () => {
    const KEY = 'fighter · pistol · desktop · from w1';
    const errored = (over) =>
      session({
        waveReached: 0,
        score: 0,
        gameMs: 0,
        endReason: 'error',
        errors: ['boom'],
        ...over,
      });

    it('leaves error sessions out of wave, score and minutes stats', () => {
      const g = aggregate([
        session({ waveReached: 10, score: 100, gameMs: 60_000 }),
        session({ waveReached: 12, score: 300, gameMs: 120_000 }),
        errored(),
      ])[KEY];
      expect(g).toMatchObject({
        runs: 3,
        errorRuns: 1,
        waveMedian: 11,
        waveMin: 10,
        waveMax: 12,
        scoreMedian: 200,
        gameMinutesMedian: 1.5,
      });
      expect(g.endReasons.error).toBe(1);
    });

    it('still counts stuck sessions in the wave stats', () => {
      const g = aggregate([
        session({ waveReached: 10 }),
        session({ waveReached: 2, endReason: 'stuck' }),
      ])[KEY];
      expect(g).toMatchObject({ errorRuns: 0, waveMin: 2, waveMax: 10 });
    });

    it('shows the error count in the Runs cell only when above zero', () => {
      const base = { generatedAt: 't', commit: 'c', wallMs: 0, crawls: [], anomalies: [] };
      const mixed = [session(), errored()];
      const md = summaryMarkdown({ ...base, sessions: mixed, groups: aggregate(mixed) });
      expect(md).toMatch(/\| 2 \(1 error\) \| 8 \(8–8\)/);
      const clean = [session()];
      const md2 = summaryMarkdown({ ...base, sessions: clean, groups: aggregate(clean) });
      expect(md2).not.toMatch(/error\)/);
    });

    it('renders an all-error group with dashes, never Infinity or NaN', () => {
      const sessions = [errored(), errored()];
      const groups = aggregate(sessions);
      const md = summaryMarkdown({
        generatedAt: 't',
        commit: 'c',
        wallMs: 0,
        sessions,
        crawls: [],
        anomalies: [],
        groups,
      });
      expect(md).not.toMatch(/Infinity|NaN/);
      expect(md).toMatch(/\| 2 \(2 error\) \| — \| — \| — \|/);
      expect(JSON.stringify(groups)).not.toMatch(/Infinity|NaN/);
    });
  });

  it('passes a run that matches its own baseline', () => {
    const report = {
      sessions: [session()],
      crawls: [{ viewport: 'desktop', issues: [], errors: [] }],
    };
    expect(compareToBaseline(report, baselineFrom(report))).toEqual({ ok: true, failures: [] });
  });

  it('fails on wave drift, slow runs, errors and new UI issues', () => {
    const base = baselineFrom({ sessions: [session()], crawls: [] });
    const current = {
      sessions: [session({ waveReached: 4, gameMs: 200_000, errors: ['boom'] })],
      crawls: [
        {
          viewport: 'mobile',
          errors: [],
          issues: [{ state: 'hud', kind: 'overlap', scene: 'G', a: 'A', b: 'B' }],
        },
      ],
    };
    const r = compareToBaseline(current, base);
    expect(r.ok).toBe(false);
    expect(r.failures.join('\n')).toMatch(/waveReached 4/);
    expect(r.failures.join('\n')).toMatch(/gameMs/);
    expect(r.failures.join('\n')).toMatch(/errors/);
    expect(r.failures.join('\n')).toMatch(/new UI issue: mobile \| hud/);
  });

  describe('endReason gate', () => {
    const labels = ['s1', 's2', 's3'];
    const three = (over) => labels.map((label) => session({ label, ...over }));

    it('fails an early death against a maxWave baseline (3 x death at wave 6)', () => {
      const base = baselineFrom({ sessions: three(), crawls: [] });
      const current = {
        sessions: three({ waveReached: 6, gameMs: 78_000, endReason: 'death' }),
        crawls: [],
      };
      const r = compareToBaseline(current, base);
      expect(r.ok).toBe(false);
      for (const l of labels) {
        expect(r.failures).toContain(`${l}: endReason death vs baseline maxWave`);
        expect(r.failures.join('\n')).toMatch(new RegExp(`${l}: waveReached 6 vs baseline 8`));
      }
    });

    it('requires an exact wave for a maxWave baseline', () => {
      const base = baselineFrom({ sessions: [session()], crawls: [] });
      const current = { sessions: [session({ waveReached: 7 })], crawls: [] };
      const r = compareToBaseline(current, base);
      expect(r.ok).toBe(false);
      expect(r.failures.join('\n')).toMatch(/waveReached 7 vs baseline 8/);
    });

    it('keeps the wave tolerance for death baselines', () => {
      const base = baselineFrom({
        sessions: [session({ waveReached: 4, endReason: 'death' })],
        crawls: [],
      });
      const current = { sessions: [session({ waveReached: 5, endReason: 'death' })], crawls: [] };
      expect(compareToBaseline(current, base)).toEqual({ ok: true, failures: [] });
    });

    it('does not check endReason when the baseline session has none', () => {
      const base = baselineFrom({ sessions: [session()], crawls: [] });
      delete base.sessions[0].endReason;
      const current = { sessions: [session({ endReason: 'death' })], crawls: [] };
      expect(compareToBaseline(current, base)).toEqual({ ok: true, failures: [] });
    });
  });

  it('tolerates UI issues already recorded in the baseline', () => {
    const crawls = [
      {
        viewport: 'mobile',
        errors: [],
        issues: [{ state: 'hud', kind: 'overlap', scene: 'G', a: 'A', b: 'B' }],
      },
    ];
    const report = { sessions: [], crawls };
    expect(compareToBaseline(report, baselineFrom(report)).ok).toBe(true);
  });

  it('fails when a known UI issue no longer appears in its crawled viewport', () => {
    const issue = { state: 'hud', kind: 'overlap', scene: 'G', a: 'A', b: 'B' };
    const base = baselineFrom({
      sessions: [],
      crawls: [{ viewport: 'mobile', errors: [], issues: [issue] }],
    });
    const fixed = { sessions: [], crawls: [{ viewport: 'mobile', errors: [], issues: [] }] };
    expect(compareToBaseline(fixed, base).failures).toEqual([
      'known UI issue resolved, remove it from knownUiIssues: mobile | hud | overlap | G | A | B',
    ]);
    const desktopOnly = { sessions: [], crawls: [{ viewport: 'desktop', errors: [], issues: [] }] };
    expect(compareToBaseline(desktopOnly, base).ok).toBe(true);
  });

  it('fails on missing sessions, stuck runs and crawl errors', () => {
    const base = baselineFrom({ sessions: [session(), session({ label: 'gone' })], crawls: [] });
    const current = {
      sessions: [session({ endReason: 'stuck' })],
      crawls: [{ viewport: 'desktop', errors: ['crawl boom'], issues: [] }],
    };
    const text = compareToBaseline(current, base).failures.join('\n');
    expect(text).toMatch(/missing session gone/);
    expect(text).toMatch(/: stuck/);
    expect(text).toMatch(/crawl desktop: errors/);
  });

  it('lists errors, stuck runs and UI issues as anomalies', () => {
    const anomalies = findAnomalies(
      [
        session({ label: 'a', errors: ['e1'] }),
        session({ label: 'b', endReason: 'stuck', waveReached: 3 }),
        session({ label: 'c', endReason: 'error', errors: ['harness'] }),
      ],
      [
        {
          viewport: 'mobile',
          errors: ['crawl'],
          issues: [{ state: 'hud', kind: 'overlap', scene: 'G', a: 'A', b: 'B' }],
        },
      ],
    );
    expect(anomalies.map((a) => a.kind)).toEqual([
      'error',
      'stuck',
      'error',
      'harness-error',
      'error',
      'ui-overlap',
    ]);
    expect(anomalies[1].detail).toBe('wave 3');
  });

  it('renders a markdown summary', () => {
    const sessions = [
      session({ deathCause: 'contact:tank', damageBySource: { 'contact:tank': 5 } }),
    ];
    const crawls = [{ viewport: 'desktop', visited: ['menu'], issues: [], errors: [], shots: [] }];
    const report = {
      generatedAt: '2026-01-01T00:00:00Z',
      commit: 'abc123',
      wallMs: 12_000,
      sessions: [{ ...sessions[0], shots: ['s.png'] }],
      crawls,
      anomalies: [{ kind: 'stuck', where: 'x', detail: 'wave 2' }],
      groups: aggregate(sessions),
    };
    const md = summaryMarkdown(report, { ok: false, failures: ['drift'] });
    expect(md).toMatch(/^# Play report — 2026-01-01T00:00:00Z/);
    expect(md).toMatch(/Baseline: ❌ FAIL/);
    expect(md).toMatch(/- drift/);
    expect(md).toMatch(/\*\*stuck\*\* — x: wave 2/);
    expect(md).toMatch(/\| fighter · pistol · desktop · from w1 \| 1 \| 8 \(8–8\)/);
    expect(md).toMatch(/contact:tank 5/);
    expect(md).toMatch(/desktop: 1 states, 0 layout issues, 0 errors/);
    expect(md).toMatch(/Screenshots: 1/);
    const clean = summaryMarkdown({ ...report, anomalies: [] });
    expect(clean).toMatch(/## Anomalies\n\nNone\./);
    expect(clean).not.toMatch(/Baseline/);
  });
});

describe('play harness: wave-start shots (AF-0039)', () => {
  it('keeps 1/5/10 from wave 1 and is start-relative otherwise', () => {
    expect(defaultShotWaves()).toEqual([1, 5, 10]);
    expect(defaultShotWaves(1)).toEqual([1, 5, 10]);
    expect(defaultShotWaves(41)).toEqual([41, 45, 50]);
  });

  it('warns in summary.md when --shots is set but nothing was captured', () => {
    const base = {
      generatedAt: '2026-01-01T00:00:00Z',
      commit: 'abc123',
      wallMs: 1000,
      sessions: [],
      crawls: [],
      anomalies: [],
      groups: [],
    };
    expect(summaryMarkdown({ ...base, options: { shots: true } })).toContain(zeroShotWarning());
    expect(zeroShotWarning()).toMatch(/^WARNING: --shots set but 0 screenshots taken/);
    expect(summaryMarkdown({ ...base, options: { shots: false } })).not.toMatch(/WARNING/);
  });
});
