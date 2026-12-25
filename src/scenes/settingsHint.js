// Footer hint for the Settings scene. Touch players have no keyboard, so they
// get a tap hint instead of the shortcut list. `fullscreen` false (AF-0232) drops
// the F shortcut where the browser cannot fullscreen.
export function settingsHint(touch, fullscreen = true) {
  return touch
    ? 'tap a card or row to change'
    : `←/→ select  •  enter apply  •  M music  •  S sound  •  T touch  •${
        fullscreen ? '  F fullscreen  •' : ''
      }  B / Esc back`;
}
