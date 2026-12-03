// In-page harness runtime (docs/autodev/DESIGN.md §5.4).
//
// `installHarnessRuntime` is serialized by Playwright and executed inside the
// game page, so it must be fully self-contained (no imports, no closures over
// Node values). It runs the selected bot on a 50 ms interval driven by the
// fake clock, drains the game's event buffer, and keeps the latest compact
// state in `window.__harness` for the Node side to read in batches.

export function installHarnessRuntime(cfg) {
  const A = window.__arena;
  const H = { events: [], last: null, ticks: 0 };
  window.__harness = H;

  const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
  const nearest = (p, list) => {
    let best = null;
    let bd = Number.POSITIVE_INFINITY;
    for (const o of list) {
      const d = dist(p, o);
      if (d < bd) {
        bd = d;
        best = o;
      }
    }
    return best;
  };

  // Picks what to shoot: an exposed boss weak point, else the boss, else the
  // nearest enemy.
  function pickTarget(s) {
    const p = s.player;
    if (s.boss) {
      if (s.boss.shieldUp && s.boss.weakPoints.length) return nearest(p, s.boss.weakPoints);
      return s.boss;
    }
    return s.enemies[0] || null;
  }

  function aimAt(p, t) {
    return t ? Math.atan2(t.y - p.y, t.x - p.x) : null;
  }

  const bots = {
    // Stands still and shoots the nearest target. Baseline for difficulty.
    idle(s) {
      const t = pickTarget(s);
      return { moveX: 0, moveY: 0, aim: aimAt(s.player, t), fire: !!t };
    },

    // Kites: repelled by enemies, projectiles, hazards, the boss and walls;
    // drawn to pickups and coins when it is safe; dashes through imminent hits.
    fighter(s) {
      const p = s.player;
      const W = s.arena.w;
      const Hh = s.arena.h;
      let fx = 0;
      let fy = 0;
      let danger = 0;
      let dash = false;

      for (const e of s.enemies) {
        const dx = p.x - e.x;
        const dy = p.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        const reach = 200 + (e.radius || 12);
        if (d < reach) {
          const w = (reach - d) / reach;
          fx += (dx / d) * w * w * 3;
          fy += (dy / d) * w * w * 3;
          danger = Math.max(danger, w);
        }
        if (d < (e.radius || 12) + 24) dash = true;
      }

      for (const b of s.enemyProjectiles) {
        const rx = p.x - b.x;
        const ry = p.y - b.y;
        const vv = b.vx * b.vx + b.vy * b.vy || 1;
        const tc = (rx * b.vx + ry * b.vy) / vv; // seconds to closest approach
        if (tc < 0 || tc > 0.7) continue;
        const cx = b.x + b.vx * tc - p.x;
        const cy = b.y + b.vy * tc - p.y;
        const miss = Math.hypot(cx, cy);
        if (miss < 46) {
          // Step sideways, perpendicular to the projectile's path.
          let nx = -b.vy;
          let ny = b.vx;
          const n = Math.hypot(nx, ny) || 1;
          nx /= n;
          ny /= n;
          if (nx * -cx + ny * -cy < 0) {
            nx = -nx;
            ny = -ny;
          }
          const w = (46 - miss) / 46 + (0.7 - tc);
          fx += nx * w * 2.5;
          fy += ny * w * 2.5;
          danger = Math.max(danger, w);
          if (tc < 0.18 && miss < (b.radius || 6) + 16) dash = true;
        }
      }

      for (const h of s.hazards) {
        const dx = p.x - h.x;
        const dy = p.y - h.y;
        const d = Math.hypot(dx, dy) || 1;
        const reach = (h.radius || 20) + 40;
        if (d < reach) {
          fx += (dx / d) * 2;
          fy += (dy / d) * 2;
        }
      }

      if (s.boss) {
        const dx = p.x - s.boss.x;
        const dy = p.y - s.boss.y;
        const d = Math.hypot(dx, dy) || 1;
        const reach = (s.boss.radius || 66) + 150;
        if (d < reach) {
          const w = (reach - d) / reach;
          fx += (dx / d) * w * 4;
          fy += (dy / d) * w * 4;
          danger = Math.max(danger, w);
        }
      }

      const margin = 90;
      if (p.x < margin) fx += ((margin - p.x) / margin) * 2;
      if (p.x > W - margin) fx -= ((p.x - (W - margin)) / margin) * 2;
      if (p.y < margin) fy += ((margin - p.y) / margin) * 2;
      if (p.y > Hh - margin) fy -= ((p.y - (Hh - margin)) / margin) * 2;

      if (danger < 0.35) {
        const want = s.pickups.length ? nearest(p, s.pickups) : nearest(p, s.coins);
        if (want) {
          const dx = want.x - p.x;
          const dy = want.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          fx += (dx / d) * 0.8;
          fy += (dy / d) * 0.8;
        }
      }

      const len = Math.hypot(fx, fy);
      const moveX = len > 0.12 ? fx / len : 0;
      const moveY = len > 0.12 ? fy / len : 0;
      const t = pickTarget(s);
      return {
        moveX,
        moveY,
        aim: aimAt(p, t),
        fire: !!t,
        dash: dash && p.dashReady,
      };
    },
  };

  const policy = bots[cfg.bot] || bots.fighter;

  setInterval(() => {
    const ev = A.control.drainEvents();
    if (ev.length) H.events.push(...ev);
    const s = A.state;
    if (!s) return;
    H.ticks += 1;
    H.last = {
      t: s.t,
      wave: s.wave,
      score: s.score,
      hp: s.player?.hp,
      gameOver: s.gameOver,
      enemyCount: s.enemyCount,
      combo: s.combo,
      coins: s.coinsThisRun,
      bossHits: s.bossHits,
      boss: s.boss
        ? {
            variant: s.boss.variant,
            phase: s.boss.phase,
            hp: s.boss.hp,
            shieldUp: s.boss.shieldUp,
            shield: s.boss.shield,
            weakPoints: s.boss.weakPoints ? s.boss.weakPoints.length : 0,
          }
        : null,
    };
    if (s.gameOver || !s.player) return;
    const input = policy(s);
    // Marks shots fired while targeting a weak point (same rule as pickTarget).
    input.aimWeak = !!(input.fire && s.boss?.shieldUp && s.boss.weakPoints.length);
    A.control.input(input);
  }, 50);
}
