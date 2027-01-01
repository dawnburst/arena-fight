import { describe, expect, it } from 'vitest';
import { drawSniperAimLine } from '../src/sniperAim.js';

function fakeGraphics() {
  const calls = [];
  const rec =
    (name) =>
    (...args) =>
      calls.push([name, ...args]);
  return {
    calls,
    clear: rec('clear'),
    lineStyle: rec('lineStyle'),
    lineBetween: rec('lineBetween'),
  };
}

describe('drawSniperAimLine (AF-0336)', () => {
  it('draws a dark under-stroke first, then the red stroke, over the same segment', () => {
    const g = fakeGraphics();
    drawSniperAimLine(g, 100, 50, { x: 1, y: 0 });
    expect(g.calls.map((c) => c[0])).toEqual([
      'clear',
      'lineStyle',
      'lineBetween',
      'lineStyle',
      'lineBetween',
    ]);
    const [, under, underLine, red, redLine] = g.calls;
    expect(under[2]).toBe(0x000000);
    expect(red[2]).toBe(0xff1744);
    expect(under[1]).toBeGreaterThan(red[1]);
    expect(red[3]).toBeLessThanOrEqual(0.85);
    expect(underLine.slice(1)).toEqual([100, 50, 1000, 50]);
    expect(redLine.slice(1)).toEqual([100, 50, 1000, 50]);
  });
});
