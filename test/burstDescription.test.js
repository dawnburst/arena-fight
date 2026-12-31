import { describe, expect, it } from 'vitest';
import { getWeapon } from '../src/catalog.js';

describe('Burst description (AF-0346)', () => {
  it('says fire-rate mods speed only the cooldown, numbers unchanged', () => {
    const burst = getWeapon('burst');
    expect(burst.description).toContain('600ms cooldown');
    expect(burst.description).toMatch(/fire-rate mods speed only/);
    expect(burst.fire.burst).toEqual({ count: 3, intraDelayMs: 100, cooldownMs: 600 });
  });
});
