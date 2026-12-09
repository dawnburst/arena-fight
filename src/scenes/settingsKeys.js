// Maps a Settings key event to a volume action, or null for unrelated keys.
// `[` / `]` step SFX volume (also matched by physical key for non-US layouts);
// `+`/`=` and `-`/`_` step music volume.
export const VOLUME_STEP = 0.05;

export function volumeKeyAction(event) {
  const key = event?.key;
  const code = event?.code;
  if (key === '[' || code === 'BracketLeft') return { target: 'sfx', delta: -VOLUME_STEP };
  if (key === ']' || code === 'BracketRight') return { target: 'sfx', delta: VOLUME_STEP };
  if (key === '+' || key === '=') return { target: 'music', delta: VOLUME_STEP };
  if (key === '-' || key === '_') return { target: 'music', delta: -VOLUME_STEP };
  return null;
}
