// Aggregates harness sessions + crawls into report.json and summary.md, and
// compares against a baseline (docs/autodev/DESIGN.md §5.5–5.6).

import { fmtRate, summarizeBossHits } from './bossHits.mjs';
import { fmtPct, summarizeBossTimeline } from './damageTimeline.mjs';
import { issueKey } from './issues.mjs';

const median = (xs) => {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};

const groupKey = (r) => `${r.bot} · ${r.loadout} · ${r.viewport} · from w${r.startWave}`;

function addInto(target, src) {
  for (const [k, v] of Object.entries(src || {})) target[k] = (target[k] || 0) + v;
}

export function aggregate(sessions) {
  const groups = {};
  for (const r of sessions) {
    const key = groupKey(r);
    if (!groups[key]) {
      groups[key] = {
        runs: 0,
        errorRuns: 0,
        waves: [],
        scores: [],
        gameMs: [],
        endReasons: {},
        deathCauses: {},
        damageBySource: {},
        killsByType: {},
        bossHits: [],
        timelines: [],
        fxPeak: 0,
      };
    }
    const g = groups[key];
    g.bossHits.push(r.bossHits);
    g.timelines.push(r.damageTimeline);
    g.runs += 1;
    g.fxPeak = Math.max(g.fxPeak, r.fxPeak || 0);
    // A session that errored has no real wave, score or duration (boot errors
    // read as wave 0); keep it out of those stats and count it separately.
    if (r.endReason === 'error') g.errorRuns += 1;
    else {
      g.waves.push(r.waveReached);
      g.scores.push(r.score);
      g.gameMs.push(r.gameMs);
    }
    g.endReasons[r.endReason] = (g.endReasons[r.endReason] || 0) + 1;
    if (r.deathCause) g.deathCauses[r.deathCause] = (g.deathCauses[r.deathCause] || 0) + 1;
    addInto(g.damageBySource, r.damageBySource);
    addInto(g.killsByType, r.killsByType);
  }
  for (const g of Object.values(groups)) {
    const any = g.waves.length > 0; // null (shown as "—") when every session errored
    g.waveMedian = any ? median(g.waves) : null;
    g.waveMin = any ? Math.min(...g.waves) : null;
    g.waveMax = any ? Math.max(...g.waves) : null;
    g.scoreMedian = any ? median(g.scores) : null;
    g.gameMinutesMedian = any ? Math.round(median(g.gameMs) / 600) / 100 : null;
    g.bossHits = summarizeBossHits(g.bossHits.map((bossHits) => ({ bossHits })));
    g.bossTimeline = summarizeBossTimeline(g.timelines);
    delete g.timelines;
  }
  return groups;
}

// Anomalies are what a reader (human or agent) should look at first.
export function findAnomalies(sessions, crawls) {
  const out = [];
  for (const r of sessions) {
    if (r.errors.length) out.push({ kind: 'error', where: r.label, detail: r.errors.slice(0, 3) });
    if (r.endReason === 'stuck')
      out.push({ kind: 'stuck', where: r.label, detail: `wave ${r.waveReached}` });
    if (r.endReason === 'error')
      out.push({ kind: 'harness-error', where: r.label, detail: r.errors });
  }
  for (const c of crawls) {
    if (c.errors.length)
      out.push({ kind: 'error', where: `crawl ${c.viewport}`, detail: c.errors.slice(0, 3) });
    for (const i of c.issues)
      out.push({ kind: `ui-${i.kind}`, where: `crawl ${c.viewport}`, detail: issueKey(i) });
  }
  return out;
}

// Compares a smoke run against the baseline. Returns { ok, failures[] }.
export function compareToBaseline(current, baseline) {
  const failures = [];
  const tol = baseline.tolerance || { waveReached: 2, gameMsFraction: 0.3 };
  const byLabel = Object.fromEntries((current.sessions || []).map((s) => [s.label, s]));
  for (const b of baseline.sessions || []) {
    const c = byLabel[b.label];
    if (!c) {
      failures.push(`missing session ${b.label}`);
      continue;
    }
    if (c.errors.length)
      failures.push(`${b.label}: errors ${JSON.stringify(c.errors.slice(0, 2))}`);
    if (c.endReason === 'stuck' || c.endReason === 'error')
      failures.push(`${b.label}: ${c.endReason}`);
    if (b.endReason && c.endReason !== b.endReason)
      failures.push(`${b.label}: endReason ${c.endReason} vs baseline ${b.endReason}`);
    // A run that hit the wave cap must hit it at exactly the same wave.
    const waveTol = b.endReason === 'maxWave' ? 0 : tol.waveReached;
    if (Math.abs(c.waveReached - b.waveReached) > waveTol) {
      failures.push(
        `${b.label}: waveReached ${c.waveReached} vs baseline ${b.waveReached} (±${waveTol})`,
      );
    }
    if (b.gameMs > 0 && Math.abs(c.gameMs - b.gameMs) / b.gameMs > tol.gameMsFraction) {
      failures.push(
        `${b.label}: gameMs ${c.gameMs} vs baseline ${b.gameMs} (±${tol.gameMsFraction * 100}%)`,
      );
    }
  }
  const known = new Set(baseline.knownUiIssues || []);
  const seen = new Set();
  const crawled = new Set();
  for (const c of current.crawls || []) {
    crawled.add(c.viewport);
    if (c.errors.length)
      failures.push(`crawl ${c.viewport}: errors ${JSON.stringify(c.errors.slice(0, 2))}`);
    for (const i of c.issues) {
      const k = `${c.viewport} | ${issueKey(i)}`;
      seen.add(k);
      if (!known.has(k)) failures.push(`new UI issue: ${k}`);
    }
  }
  // A known issue that no longer appears was fixed: drop it from the baseline,
  // otherwise it would silently mask the same issue if it ever came back.
  for (const k of known) {
    if (crawled.has(k.split(' | ')[0]) && !seen.has(k))
      failures.push(`known UI issue resolved, remove it from knownUiIssues: ${k}`);
  }
  return { ok: failures.length === 0, failures };
}

export function baselineFrom(report) {
  return {
    generatedAt: report.generatedAt,
    tolerance: { waveReached: 2, gameMsFraction: 0.3 },
    sessions: report.sessions.map((s) => ({
      label: s.label,
      waveReached: s.waveReached,
      gameMs: s.gameMs,
      endReason: s.endReason,
    })),
    knownUiIssues: report.crawls.flatMap((c) =>
      c.issues.map((i) => `${c.viewport} | ${issueKey(i)}`),
    ),
  };
}

const fmtMap = (m) =>
  Object.entries(m || {})
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `${k} ${v}`)
    .join(', ') || '—';

export function zeroShotWarning() {
  return 'WARNING: --shots set but 0 screenshots taken (late --start-wave window with no death or boss, or headless renderer?)';
}

export function summaryMarkdown(report, comparison) {
  const L = [];
  L.push(`# Play report — ${report.generatedAt}`, '');
  L.push(
    `Commit \`${report.commit}\` · ${report.sessions.length} sessions · ${report.crawls.length} crawls · wall ${Math.round(report.wallMs / 1000)}s`,
    '',
  );
  if (comparison) {
    L.push(`## Baseline: ${comparison.ok ? '✅ PASS' : '❌ FAIL'}`, '');
    for (const f of comparison.failures) L.push(`- ${f}`);
    L.push('');
  }
  L.push('## Anomalies', '');
  if (!report.anomalies.length) L.push('None.');
  for (const a of report.anomalies)
    L.push(
      `- **${a.kind}** — ${a.where}: ${typeof a.detail === 'string' ? a.detail : JSON.stringify(a.detail)}`,
    );
  L.push('', '## Gameplay', '');
  L.push('| Group | Runs | Wave med (min–max) | Score med | Game min | End | Death causes |');
  L.push('|---|---|---|---|---|---|---|');
  for (const [k, g] of Object.entries(report.groups)) {
    const runs = g.errorRuns > 0 ? `${g.runs} (${g.errorRuns} error)` : `${g.runs}`;
    const wave = g.waveMedian == null ? '—' : `${g.waveMedian} (${g.waveMin}–${g.waveMax})`;
    L.push(
      `| ${k} | ${runs} | ${wave} | ${g.scoreMedian ?? '—'} | ${g.gameMinutesMedian ?? '—'} | ${fmtMap(g.endReasons)} | ${fmtMap(g.deathCauses)} |`,
    );
  }
  L.push('', '### Damage taken by source', '');
  for (const [k, g] of Object.entries(report.groups)) L.push(`- ${k}: ${fmtMap(g.damageBySource)}`);
  L.push('', '### Kills by type', '');
  for (const [k, g] of Object.entries(report.groups)) L.push(`- ${k}: ${fmtMap(g.killsByType)}`);
  L.push('', '### Peak live hit/kill FX objects', '');
  for (const [k, g] of Object.entries(report.groups)) L.push(`- ${k}: ${g.fxPeak}`);
  const hitGroups = Object.entries(report.groups).filter(
    ([, g]) => g.bossHits && g.bossHits.total.body > 0,
  );
  if (hitGroups.length) {
    L.push('', '### Boss weak-point hits (shield up)', '');
    L.push('| Group | Wave | Weak / body hits | Aimed weak / aimed body hits |');
    L.push('|---|---|---|---|');
    for (const [k, g] of hitGroups) {
      for (const [w, c] of Object.entries(g.bossHits.byWave)) {
        L.push(
          `| ${k} | ${w} | ${fmtRate(c.weak, c.body)} | ${fmtRate(c.aimedWeak, c.aimedBody)} |`,
        );
      }
      const t = g.bossHits.total;
      L.push(`| ${k} | all | ${fmtRate(t.weak, t.body)} | ${fmtRate(t.aimedWeak, t.aimedBody)} |`);
    }
  }
  const tlGroups = Object.entries(report.groups).filter(
    ([, g]) => g.bossTimeline && g.bossTimeline.hits > 0,
  );
  if (tlGroups.length) {
    L.push('', '### Boss hit timing (player damage from the boss)', '');
    L.push(
      '| Group | Boss hits | Gaps | Median gap (ms) | Within 800 ms | contact:boss by state |',
    );
    L.push('|---|---|---|---|---|---|');
    for (const [k, g] of tlGroups) {
      const t = g.bossTimeline;
      L.push(
        `| ${k} | ${t.hits} | ${t.gaps} | ${t.medianGapMs ?? '—'} | ${fmtPct(t.withinPct)} | ${fmtMap(t.contactByState)} |`,
      );
    }
  }
  if (report.crawls.length) {
    L.push('', '## UI crawl', '');
    for (const c of report.crawls) {
      L.push(
        `- ${c.viewport}: ${c.visited.length} states, ${c.issues.length} layout issues, ${c.errors.length} errors`,
      );
    }
  }
  const shots = [
    ...report.sessions.flatMap((s) => s.shots),
    ...report.crawls.flatMap((c) => c.shots),
  ];
  if (shots.length) L.push('', `Screenshots: ${shots.length} in \`shots/\``);
  else if (report.options?.shots) L.push('', zeroShotWarning());
  return `${L.join('\n')}\n`;
}
