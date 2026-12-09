// Maps a Settings key event to a volume action, or null for unrelated keys.
// `[` / `]` step SFX volume; `+`/`=` and `-`/`_` step music volume. The typed
// character wins; the physical bracket key (event.code) is only a fallback
// for layouts where the key is none of those six characters.
export const VOLUME_STEP = 0.05;

export function volumeKeyAction(event) {
  const key = event?.key;
  const code = event?.code;
  if (key === '[') return { target: 'sfx', delta: -VOLUME_STEP };
  if (key === ']') return { target: 'sfx', delta: VOLUME_STEP };
  if (key === '+' || key === '=') return { target: 'music', delta: VOLUME_STEP };
  if (key === '-' || key === '_') return { target: 'music', delta: -VOLUME_STEP };
  if (code === 'BracketLeft') return { target: 'sfx', delta: -VOLUME_STEP };
  if (code === 'BracketRight') return { target: 'sfx', delta: VOLUME_STEP };
  return null;
}
