import { describe, expect, it } from 'vitest';
import { chargeStop } from '../src/bossGeometry.js';

const B = { arenaW: 800, arenaH: 600, pad: 66 };

describe('chargeStop (AF-0145)', () => {
  it('returns null while the boss centre is inside the padded arena', () => {
    expect(chargeStop({ x: 400, y: 300, ...B })).toBeNull();
    expect(chargeStop({ x: 66, y: 66, ...B })).toBeNull();
    expect(chargeStop({ x: 734, y: 534, ...B })).toBeNull();
  });

  it('clamps an overshoot past the left wall', () => {
    expect(chargeStop({ x: -231, y: 302, ...B })).toEqual({ x: 66, y: 302 });
  });

  it('clamps right, bottom and top edges', () => {
    expect(chargeStop({ x: 961, y: 300, ...B })).toEqual({ x: 734, y: 300 });
    expect(chargeStop({ x: 400, y: 846, ...B })).toEqual({ x: 400, y: 534 });
    expect(chargeStop({ x: 400, y: -44, ...B })).toEqual({ x: 400, y: 66 });
  });

  it('clamps both axes in a corner', () => {
    expect(chargeStop({ x: -20, y: -44, ...B })).toEqual({ x: 66, y: 66 });
  });

  it('uses the live arena size (mobile aspect, 600 wide)', () => {
    expect(chargeStop({ x: 650, y: 300, arenaW: 600, arenaH: 600, pad: 66 })).toEqual({
      x: 534,
      y: 300,
    });
    expect(chargeStop({ x: 650, y: 300, ...B })).toBeNull();
  });
});
