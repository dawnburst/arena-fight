// biome-ignore-all lint/suspicious/noTemplateCurlyInString: the samples are spec source text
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

// AF-0372: the same rule for every page.goto(...) and every literal `?e2e=1`
// boot. A goto must name E2E_QUERY, RENDERER_PARAM or `renderer=` (BASE_QUERY
// alone is not enough); a goto of a bare variable is checked where the variable
// is built, by the BASE_QUERY and `?e2e=1` rules. Daily run 53204457051: the touch
// specs booted with a hard-coded `?e2e=1&seed=7` and failed in the WebGL job.
const NAMES_RENDERER = /E2E_QUERY|RENDERER_PARAM|renderer=/;

function gotosWithoutRenderer(src) {
  const bad = [];
  for (const m of src.matchAll(/\.goto\(([^;]*?)\);/gs)) {
    const arg = m[1].trim();
    if (/^[A-Za-z_$][\w$]*$/.test(arg)) continue;
    if (!NAMES_RENDERER.test(arg)) bad.push(arg);
  }
  return bad;
}

function literalBootsWithoutRenderer(src) {
  return src
    .split('\n')
    .map((line, i) => ({ line: line.trim(), n: i + 1 }))
    .filter(({ line }) => line.includes('e2e=1') && !NAMES_RENDERER.test(line));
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

  it('flags a goto or a literal ?e2e=1 without a renderer', () => {
    const bad = 'await page.goto(`${baseURL}?e2e=1&seed=7`);';
    expect(gotosWithoutRenderer(bad)).toHaveLength(1);
    expect(literalBootsWithoutRenderer(bad)).toHaveLength(1);
    expect(gotosWithoutRenderer('await page.goto(`${baseURL}${BASE_QUERY}&seed=7`);')).toHaveLength(
      1,
    );
    for (const ok of [
      'await page.goto(`${baseURL}${E2E_QUERY}&seed=7`);',
      'await page.goto(`${baseURL}?e2e=1&seed=7${RENDERER_PARAM}`);',
      'await page.goto(`${BASE_QUERY}&renderer=canvas`);',
      'await page.goto(url);',
    ]) {
      expect(gotosWithoutRenderer(ok)).toEqual([]);
      expect(literalBootsWithoutRenderer(ok)).toEqual([]);
    }
  });

  it.each(specs)('%s: every page.goto and literal ?e2e=1 names a renderer', (f) => {
    const src = readFileSync(join(dir, f), 'utf8');
    expect(gotosWithoutRenderer(src)).toEqual([]);
    expect(literalBootsWithoutRenderer(src)).toEqual([]);
  });
});
