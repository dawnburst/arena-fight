// Pure aggregation of the harness per-hit damage timeline (backlog AF-0021).
// Each entry: { atMs, source, amount, hp, wave, px, py, bossX, bossY, bossState }.
// bossState is charge, windup, intro (boss entrance), phaseChange (a real phase
// transition) or drift; contactByState counts boss contact hits per state.

export const TIMELINE_CAP = 50;
export const CLOSE_GAP_MS = 800;

// Boss-sourced hits: body overlap, boss powers and boss projectiles.
export function isBossSource(source) {
  return (
    typeof source === 'string' &&
    (source === 'contact:boss' || source === 'projectile:boss' || source.startsWith('boss:'))
  );
}

// Appends a `damage` event to the timeline, keeping the 50 most recent.
export function pushDamage(timeline, ev, t0, wave) {
  const entry = {
    atMs: ev.t - t0,
    source: ev.source,
    amount: ev.amount,
    hp: ev.hp,
    wave,
    px: ev.px,
    py: ev.py,
    bossX: ev.bossX,
    bossY: ev.bossY,
    bossState: ev.bossState,
  };
  const next = [...timeline, entry];
  return next.length > TIMELINE_CAP ? next.slice(next.length - TIMELINE_CAP) : next;
}

function median(xs) {
  if (!xs.length) return null;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : Math.round((s[m - 1] + s[m]) / 2);
}

// Gaps are taken within one boss wave of one session (never across sessions
// or waves; a revive can carry a session across boss waves).
export function summarizeBossTimeline(timelines) {
  const gaps = [];
  const contactByState = {};
  let hits = 0;
  for (const tl of timelines) {
    let prev = null;
    let prevWave;
    for (const h of tl || []) {
      if (!isBossSource(h.source)) continue;
      hits += 1;
      if (h.source === 'contact:boss') {
        const st = h.bossState || 'none';
        contactByState[st] = (contactByState[st] || 0) + 1;
      }
      if (prev !== null && h.wave === prevWave) gaps.push(h.atMs - prev);
      prev = h.atMs;
      prevWave = h.wave;
    }
  }
  const close = gaps.filter((g) => g <= CLOSE_GAP_MS).length;
  return {
    hits,
    gaps: gaps.length,
    medianGapMs: median(gaps),
    withinPct: gaps.length ? (close / gaps.length) * 100 : null,
    contactByState,
  };
}

export function fmtPct(p) {
  return p === null || p === undefined ? '—' : `${p.toFixed(1)}%`;
}
