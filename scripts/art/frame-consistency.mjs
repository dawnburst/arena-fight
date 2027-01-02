// Frame consistency vs the idle frame of the same direction (AF-0262 / AF-0260). Every skin PR pastes this table.
// usage: npm run art:frames -- <dir> <accentHueMin> <accentHueMax> <dir1,dir2> [--md out.md]
// Reports per frame: accent (plume/tabard) mean colour, saturation and distance from idle; head width
// (widest opaque row in the top 25 % of the box); torso median run (35-60 %); leg median run (bottom 30 %);
// body area vs idle; edge contrast (mean luminance jump between neighbouring opaque pixels).
import { writeFileSync } from 'node:fs';
import { load } from './frameIo.mjs';
import { TABLE_HEAD, tableRows } from './frames.mjs';

const args = process.argv.slice(2);
const mdAt = args.indexOf('--md');
const mdOut = mdAt >= 0 ? args[mdAt + 1] : null;
const [dir, hMin, hMax, dirList] = args;
if (!dir || hMin === undefined || hMax === undefined || !dirList || (mdAt >= 0 && !mdOut)) {
  console.error(
    'usage: npm run art:frames -- <dir> <accentHueMin> <accentHueMax> <dir1,dir2,...> [--md out.md]',
  );
  process.exit(1);
}
try {
  const lines = [...TABLE_HEAD];
  for (const d of dirList.split(','))
    lines.push(...tableRows(d, (p) => load(`${dir}/${d}-${p}.png`), hMin, hMax));
  const out = lines.join('\n');
  console.log(out);
  if (mdOut) writeFileSync(mdOut, `${out}\n`);
} catch (e) {
  console.error(`art:frames: ${e.message}`);
  process.exit(1);
}
