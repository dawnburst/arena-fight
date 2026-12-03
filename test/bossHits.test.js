import { describe, expect, it } from 'vitest';
import {
  fmtRate,
  hitRate,
  mergeBossHits,
  summarizeBossHits,
} from '../scripts/play/lib/bossHits.mjs';
import { aggregate, summaryMarkdown } from '../scripts/play/lib/report.mjs';

const c = (body, weak, aimedBody = 0, aimedWeak = 0) => ({ body, weak, aimedBody, aimedWeak });

describe('bossHits', () => {
  it('merges per-wave counters across sessions and ignores junk', () => {
    const m = mergeBossHits([
      { 30: c(10, 5, 8, 4) },
      { 30: c(10, 3, 2, 1), 40: c(4, 1) },
      null,
      { 30: { body: 'x' } },
    ]);
    expect(m[30]).toEqual(c(20, 8, 10, 5));
    expect(m[40]).toEqual(c(4, 1));
  });

  it('computes rates and handles zero body hits', () => {
    expect(hitRate(1, 4)).toBe(0.25);
    expect(hitRate(0, 0)).toBeNull();
    expect(fmtRate(1, 4)).toBe('1/4 (25.0%)');
    expect(fmtRate(0, 0)).toBe('—');
  });

  it('summarizes totals over waves', () => {
    const s = summarizeBossHits([{ bossHits: { 10: c(4, 2, 2, 1), 20: c(6, 1, 0, 0) } }, {}]);
    expect(s.total).toEqual(c(10, 3, 2, 1));
    expect(Object.keys(s.byWave)).toEqual(['10', '20']);
  });

  it('shows up in the summary only when there are body hits', () => {
    const base = {
      bot: 'fighter',
      loadout: 'l',
      viewport: 'v',
      startWave: 30,
      waveReached: 30,
      score: 0,
      gameMs: 1,
      endReason: 'maxWave',
      errors: [],
      shots: [],
    };
    const mk = (bossHits) => {
      const groups = aggregate([{ ...base, bossHits }]);
      return summaryMarkdown({
        generatedAt: 't',
        commit: 'c',
        sessions: [base],
        crawls: [],
        wallMs: 0,
        anomalies: [],
        groups,
      });
    };
    expect(mk({ 30: c(10, 5, 4, 3) })).toContain('| 30 | 5/10 (50.0%) | 3/4 (75.0%) |');
    expect(mk({})).not.toContain('Boss weak-point hits');
  });
});
