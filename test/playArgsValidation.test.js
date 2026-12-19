import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { parseArgs } from '../scripts/play/lib/args.mjs';
import { BOT_NAMES, VIEWPORTS } from '../scripts/play/lib/names.mjs';

describe('play harness: argument validation', () => {
  it('rejects an unknown bot and lists the valid ones', () => {
    expect(() => parseArgs(['--bot', 'figther'])).toThrow(/figther.*fighter.*idle/s);
  });

  it('rejects an unknown viewport entry and lists the valid ones', () => {
    expect(() => parseArgs(['--viewports', 'tablet'])).toThrow(/tablet.*desktop.*mobile/s);
    expect(() => parseArgs(['--viewports', 'desktop,tablet'])).toThrow(/tablet/);
  });

  it('rejects a seed spec that parses to no seeds and names it', () => {
    expect(() => parseArgs(['--seeds', '5-1'])).toThrow(/5-1/);
    expect(() => parseArgs(['--seeds', 'abc'])).toThrow(/abc/);
  });

  it('accepts the valid forms', () => {
    expect(parseArgs(['--bot', 'idle']).bot).toBe('idle');
    expect(parseArgs(['--viewports', 'mobile']).viewports).toBe('mobile');
    expect(parseArgs(['--seeds', '7']).seeds).toBe('7');
  });

  it('keeps every documented npm run play command parsing', () => {
    const cmds = [
      '--bot fighter --seeds 1-10,22 --viewports desktop,mobile',
      '--crawl-only --viewports desktop,mobile',
      '--bot fighter --seeds 1-5 --max-wave 20',
      '--shots --seeds 1 --max-wave 12 --out x',
    ];
    for (const c of cmds) expect(() => parseArgs(c.split(' ')), c).not.toThrow();
    expect(() =>
      parseArgs(['--seeds', '1-10', '--loadouts', 'pistol;spread+stride', '--workers', '4']),
    ).not.toThrow();
  });

  it('keeps BOT_NAMES in step with the bots in runtime.js', () => {
    const src = readFileSync('scripts/play/lib/runtime.js', 'utf8');
    const block = src.slice(src.indexOf('const bots = {'));
    for (const name of BOT_NAMES) {
      expect(block, name).toMatch(new RegExp(`^\\s{4}${name}\\(`, 'm'));
    }
  });

  it('exposes the viewports without Playwright', () => {
    expect(Object.keys(VIEWPORTS)).toEqual(['desktop', 'mobile']);
  });
});
