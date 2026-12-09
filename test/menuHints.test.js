import { describe, expect, it } from 'vitest';
import {
  achievementsHint,
  loadoutHint,
  loadoutNoSecondaryText,
  storeHint,
} from '../src/scenes/menuHints.js';

const KEYBOARD_TOKENS = /enter|tab\b|B back|R reset|[↑↓←→]|\bC\b/;

describe('menuHints', () => {
  it('keeps the keyboard strings byte-identical', () => {
    expect(storeHint(false)).toBe(
      '↑/↓ select  •  enter to buy  •  tab/←→ switch  •  B back  •  R reset',
    );
    expect(loadoutHint(false)).toBe(
      '↑/↓ slot  •  ←/→ cycle  •  enter start run  •  B back (saved)  •  swap weapons in-game with C',
    );
    expect(achievementsHint(false)).toBe(
      '←/→/↑/↓ select  •  enter details  •  tab switch  •  B back',
    );
    expect(loadoutNoSecondaryText(false)).toBe(
      'no secondary weapon — equip one to swap with C in-game',
    );
  });

  it('uses tap strings without keyboard tokens on touch', () => {
    expect(storeHint(true)).toBe('tap a row to buy  •  tap tabs to switch');
    expect(loadoutHint(true)).toBe('tap ◀/▶ to change  •  use SW in-game to swap weapons');
    expect(achievementsHint(true)).toBe('tap a badge for details  •  tap tabs to switch');
    expect(loadoutNoSecondaryText(true)).toBe(
      'no secondary weapon — equip one to swap with SW in-game',
    );
    for (const s of [
      storeHint(true),
      loadoutHint(true),
      achievementsHint(true),
      loadoutNoSecondaryText(true),
    ]) {
      expect(s).not.toMatch(KEYBOARD_TOKENS);
    }
  });

  it('touch strings are no longer than keyboard ones', () => {
    expect(storeHint(true).length).toBeLessThanOrEqual(storeHint(false).length);
    expect(loadoutHint(true).length).toBeLessThanOrEqual(loadoutHint(false).length);
    expect(achievementsHint(true).length).toBeLessThanOrEqual(achievementsHint(false).length);
  });
});
