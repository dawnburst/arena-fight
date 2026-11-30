import { describe, expect, it } from 'vitest';
import { parseArgs, parseSeeds } from '../scripts/play/lib/args.mjs';
import { findLayoutIssues, issueKey } from '../scripts/play/lib/crawler.mjs';
import { aggregate, baselineFrom, compareToBaseline } from '../scripts/play/lib/report.mjs';
import { parseLoadout } from '../scripts/play/lib/session.mjs';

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
});
