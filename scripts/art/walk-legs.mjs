// Walk check (AF-0373, AF-0352 metric): walk1/walk2 and walk/idle leg difference (legDiff.mjs) and the foot lift.
// usage: npm run art:walk -- <dir> <dir1,dir2,...>
// A direction is FLAGGED when walk1/walk2 < 0.20 without a foot lift >= 6 px on both steps, or when walk/idle
// < 0.10. A flag means "look at it at game scale", not a failure: the exit code is 0 unless a file is missing
// or unreadable.
import { load } from './frameIo.mjs';
import { centreX, flip, footRows, legDiff, walkFlags } from './legDiff.mjs';

const [dir, dirs] = process.argv.slice(2);
if (!dir || !dirs) {
  console.error('usage: npm run art:walk -- <dir> <dir1,dir2,...>');
  process.exit(1);
}
try {
  const flagged = [];
  for (const d of dirs.split(',')) {
    const w1 = load(`${dir}/${d}-walk1.png`);
    const id = load(`${dir}/${d}-idle.png`);
    const w2 = load(`${dir}/${d}-walk2.png`);
    const cx = centreX(id);
    const lift = (im) => {
      const [l, r] = footRows(im, cx);
      return Math.abs(l - r);
    };
    const txt = (im) => {
      const [l, r] = footRows(im, cx);
      return `L${l} R${r} lift ${Math.abs(l - r)}`;
    };
    const walk1Walk2 = legDiff(w1, w2);
    const walk1Idle = legDiff(w1, id);
    const idleWalk2 = legDiff(id, w2);
    const flags = walkFlags({ walk1Walk2, walk1Idle, idleWalk2, lift1: lift(w1), lift2: lift(w2) });
    console.log(
      `${d.padEnd(10)} walk1/walk2 ${walk1Walk2.toFixed(3)}  walk1/idle ${walk1Idle.toFixed(3)}  idle/walk2 ${idleWalk2.toFixed(3)}  walk1/flip ${legDiff(w1, flip(w1)).toFixed(3)} | feet idle ${txt(id)}; walk1 ${txt(w1)}; walk2 ${txt(w2)}${flags.length ? `  FLAG: ${flags.join('; ')}` : ''}`,
    );
    if (flags.length) flagged.push(d);
  }
  console.log(
    flagged.length
      ? `FLAGGED: ${flagged.join(', ')}. A flag means: look at it at game scale. It is not a failure by itself.`
      : 'No direction flagged.',
  );
} catch (e) {
  console.error(`art:walk: ${e.message}`);
  process.exit(1);
}
