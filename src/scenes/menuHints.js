// Footer hints for the Store, Loadout and Achievements scenes. Touch players
// have no keyboard, so they get tap hints instead of the shortcut lists.
export function storeHint(touch) {
  return touch
    ? 'tap a row to buy  •  tap TRY to test a weapon  •  tap tabs to switch'
    : '↑/↓ select  •  enter to buy  •  T try weapon  •  tab/←→ switch  •  B back  •  R reset';
}

export function loadoutHint(touch) {
  return touch
    ? 'tap ◀/▶ to change  •  use SW in-game to swap weapons'
    : '↑/↓/W/S slot  •  ←/→/A/D cycle  •  enter start run  •  B back (saved)  •  swap weapons in-game with C';
}

export function achievementsHint(touch) {
  return touch
    ? 'tap a badge for details  •  tap tabs to switch'
    : '←/→/↑/↓ select  •  enter details  •  tab switch  •  B back';
}

// Description shown for an empty WEAPON 2 slot in the Loadout.
export function loadoutNoSecondaryText(touch) {
  return `no secondary weapon — equip one to swap with ${touch ? 'SW' : 'C'} in-game`;
}

// Loadout key -> action. Arrows and WASD (either case) share one mapping.
export function loadoutKeyAction(key) {
  switch (key) {
    case 'b':
    case 'B':
    case 'Escape':
      return { type: 'back' };
    case 'ArrowUp':
    case 'w':
    case 'W':
      return { type: 'slot', dir: -1 };
    case 'ArrowDown':
    case 's':
    case 'S':
      return { type: 'slot', dir: 1 };
    case 'ArrowLeft':
    case 'a':
    case 'A':
      return { type: 'cycle', dir: -1 };
    case 'ArrowRight':
    case 'd':
    case 'D':
      return { type: 'cycle', dir: 1 };
    case 'Enter':
      return { type: 'start' };
    default:
      return null;
  }
}
