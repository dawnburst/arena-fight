import { describe, expect, it } from 'vitest';
import {
  achievementsHint,
  loadoutHint,
  loadoutKeyAction,
  loadoutNoSecondaryText,
  storeHint,
} from '../src/scenes/menuHints.js';

const KEYBOARD_TOKENS = /enter|tab\b|B back|R reset|[↑↓←→]|\bC\b/;

describe('menuHints', () => {
  it('keeps the keyboard strings byte-identical', () => {
    expect(storeHint(false)).toBe(
      '↑/↓ select  •  enter to buy  •  T try weapon  •  tab/←→ switch  •  B back  •  R reset',
    );
    expect(loadoutHint(false)).toBe(
      '↑/↓/W/S slot  •  ←/→/A/D cycle  •  enter start run  •  B back (saved)  •  swap weapons in-game with C',
    );
    expect(achievementsHint(false)).toBe(
      '←/→/↑/↓ select  •  enter details  •  tab switch  •  B back',
    );
    expect(loadoutNoSecondaryText(false)).toBe(
      'no secondary weapon — equip one to swap with C in-game',
    );
  });

  it('fits the desktop loadout hint on one 800px line at 12px mono', () => {
    expect(20 + loadoutHint(false).length * 7.2).toBeLessThan(800); // drawn at x=20, 12px mono ≈ 7.2px/char
  });

  it('maps loadout keys to actions, arrows and WASD in either case', () => {
    const table = [
      [['ArrowUp', 'w', 'W'], { type: 'slot', dir: -1 }],
      [['ArrowDown', 's', 'S'], { type: 'slot', dir: 1 }],
      [['ArrowLeft', 'a', 'A'], { type: 'cycle', dir: -1 }],
      [['ArrowRight', 'd', 'D'], { type: 'cycle', dir: 1 }],
      [['b', 'B', 'Escape'], { type: 'back' }],
      [['Enter'], { type: 'start' }],
    ];
    for (const [keys, action] of table) {
      for (const k of keys) expect(loadoutKeyAction(k)).toEqual(action);
    }
    expect(loadoutKeyAction('x')).toBeNull();
  });

  it('uses tap strings without keyboard tokens on touch', () => {
    expect(storeHint(true)).toBe(
      'tap a row to buy  •  tap TRY to test a weapon  •  tap tabs to switch',
    );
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
