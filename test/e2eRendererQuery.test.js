import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// AF-0363: the daily workflow's forced-WebGL job sets E2E_RENDERER, and
// E2E_QUERY carries it as `&renderer=`. A spec may use BASE_QUERY only when the
// same URL names its own renderer; otherwise it boots on Canvas on GPU-less
// runners in the WebGL job and the fixture fails it (daily runs of 2026-12-31 and
// 2027-01-01, e2e/reduceEffects.spec.js).
const dir = join(import.meta.dirname, '..', 'e2e');
const specs = readdirSync(dir).filter((f) => f.endsWith('.spec.js'));

function urlsWithoutRenderer(src) {
  return src
    .split('\n')
    .map((line, i) => ({ line: line.trim(), n: i + 1 }))
    .filter(({ line }) => line.includes('${BASE_QUERY') && !line.includes('renderer='));
}

describe('e2e specs boot with a renderer (AF-0363)', () => {
  it('finds the specs', () => {
    expect(specs.length).toBeGreaterThan(10);
  });

  it('flags a BASE_QUERY URL without renderer=', () => {
    expect(urlsWithoutRenderer('await page.goto(`${BASE_QUERY}&seed=7`);')).toHaveLength(1);
    expect(urlsWithoutRenderer('await page.goto(`${BASE_QUERY}&renderer=canvas`);')).toHaveLength(
      0,
    );
  });

  it.each(specs)('%s: every BASE_QUERY URL names a renderer (else use E2E_QUERY)', (f) => {
    expect(urlsWithoutRenderer(readFileSync(join(dir, f), 'utf8'))).toEqual([]);
  });
});
