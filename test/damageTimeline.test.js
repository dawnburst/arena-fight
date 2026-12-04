import { describe, expect, it } from 'vitest';
import {
  fmtPct,
  isBossSource,
  pushDamage,
  summarizeBossTimeline,
  TIMELINE_CAP,
} from '../scripts/play/lib/damageTimeline.mjs';
import { aggregate, summaryMarkdown } from '../scripts/play/lib/report.mjs';

const hit = (atMs, source = 'contact:boss', bossState = 'drift') => ({ atMs, source, bossState });

describe('damageTimeline', () => {
  it('recognises boss-sourced damage', () => {
    expect(isBossSource('contact:boss')).toBe(true);
    expect(isBossSource('boss:charge')).toBe(true);
    expect(isBossSource('projectile:boss')).toBe(true);
    expect(isBossSource('contact:grunt')).toBe(false);
    expect(isBossSource(undefined)).toBe(false);
  });

  it('pushDamage maps the event and caps at the 50 most recent', () => {
    let tl = [];
    for (let i = 0; i < 60; i++) {
      tl = pushDamage(tl, { t: 1000 + i, source: 's', amount: 1, hp: 3, px: 1, py: 2 }, 1000, 5);
    }
    expect(tl).toHaveLength(TIMELINE_CAP);
    expect(tl[0].atMs).toBe(10);
    expect(tl[49]).toMatchObject({ atMs: 59, wave: 5, px: 1, py: 2, source: 's' });
  });

  it('computes median gap, % within 800 ms and contact:boss by state', () => {
    const s = summarizeBossTimeline([
      [
        hit(0, 'contact:boss', 'charge'),
        hit(400, 'contact:boss', 'charge'),
        hit(900, 'projectile:boss'),
        hit(1000, 'contact:grunt'),
        hit(3000, 'contact:boss', 'drift'),
      ],
      [hit(100, 'contact:boss', 'windup'), hit(10100, 'boss:charge')],
    ]);
    expect(s.hits).toBe(6);
    // gaps: 400, 500, 2100 | 10000
    expect(s.gaps).toBe(4);
    expect(s.medianGapMs).toBe(1300);
    expect(s.withinPct).toBe(50);
    expect(s.contactByState).toEqual({ charge: 2, drift: 1, windup: 1 });
  });

  it('does not bridge gaps across boss waves within a session', () => {
    const w = (atMs, wave) => ({ ...hit(atMs), wave });
    const s = summarizeBossTimeline([[w(1000, 10), w(1400, 10), w(500000, 20)]]);
    expect(s.hits).toBe(3);
    expect(s.gaps).toBe(1);
    expect(s.medianGapMs).toBe(400);
  });

  it('handles empty input', () => {
    const s = summarizeBossTimeline([[], undefined]);
    expect(s).toMatchObject({ hits: 0, gaps: 0, medianGapMs: null, withinPct: null });
    expect(fmtPct(null)).toBe('—');
    expect(fmtPct(66.666)).toBe('66.7%');
  });

  it('renders a summary section only when boss hits exist', () => {
    const base = {
      bot: 'fighter',
      loadout: 'l',
      viewport: 'v',
      startWave: 80,
      waveReached: 80,
      score: 0,
      gameMs: 1,
      endReason: 'death',
      errors: [],
      shots: [],
    };
    const md = (damageTimeline) =>
      summaryMarkdown({
        generatedAt: 't',
        commit: 'c',
        sessions: [base],
        crawls: [],
        wallMs: 0,
        anomalies: [],
        groups: aggregate([{ ...base, damageTimeline }]),
      });
    expect(md([])).not.toContain('Boss hit timing');
    const out = md([hit(0), hit(400), hit(5000)]);
    expect(out).toContain('Boss hit timing');
    expect(out).toContain('| 3 | 2 | 2500 | 50.0% | drift 3 |');
  });
});
