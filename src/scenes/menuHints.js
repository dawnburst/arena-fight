// Footer hints for the Store, Loadout and Achievements scenes. Touch players
// have no keyboard, so they get tap hints instead of the shortcut lists.
export function storeHint(touch) {
  return touch
    ? 'tap a row to buy  •  tap tabs to switch'
    : '↑/↓ select  •  enter to buy  •  tab/←→ switch  •  B back  •  R reset';
}

export function loadoutHint(touch) {
  return touch
    ? 'tap ◀/▶ to change  •  use SW in-game to swap weapons'
    : '↑/↓ slot  •  ←/→ cycle  •  enter start run  •  B back (saved)  •  swap weapons in-game with C';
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
