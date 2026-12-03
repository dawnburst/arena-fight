// Pure aggregation of the harness boss hit counters (backlog AF-0019).
// Per session the game reports { [wave]: { body, weak, aimedBody, aimedWeak } }:
// hits on the shielded boss body, how many counted as weak-point hits, and the
// same for bullets fired while the bot targeted a weak point.

const FIELDS = ['body', 'weak', 'aimedBody', 'aimedWeak'];

const num = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

// Sums per-wave counters from many sessions into one { [wave]: counters }.
export function mergeBossHits(list) {
  const out = {};
  for (const hits of list) {
    for (const [wave, c] of Object.entries(hits || {})) {
      if (!out[wave]) out[wave] = { body: 0, weak: 0, aimedBody: 0, aimedWeak: 0 };
      const t = out[wave];
      for (const f of FIELDS) t[f] += num(c?.[f]);
    }
  }
  return out;
}

// weak / body as a fraction, or null when there were no body hits.
export function hitRate(weak, body) {
  return body > 0 ? weak / body : null;
}

export function fmtRate(weak, body) {
  const r = hitRate(weak, body);
  return r === null ? '—' : `${weak}/${body} (${(r * 100).toFixed(1)}%)`;
}

// Per-wave rows plus totals over all waves, for one group of sessions.
export function summarizeBossHits(sessions) {
  const byWave = mergeBossHits(sessions.map((s) => s.bossHits));
  const total = { body: 0, weak: 0, aimedBody: 0, aimedWeak: 0 };
  for (const c of Object.values(byWave)) for (const f of FIELDS) total[f] += c[f];
  return { byWave, total };
}
