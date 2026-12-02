// Footer hint for the Settings scene. Touch players have no keyboard, so they
// get a tap hint instead of the shortcut list.
export function settingsHint(touch) {
  return touch
    ? 'tap a card or row to change'
    : '←/→ select  •  enter apply  •  M music  •  S sound  •  T touch  •  F fullscreen  •  B / Esc back';
}
