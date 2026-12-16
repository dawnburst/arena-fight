import { describe, expect, it } from 'vitest';
import { VOLUME_STEP, volumeKeyAction } from '../src/scenes/settingsKeys.js';

describe('volumeKeyAction', () => {
  it('maps [ and ] (key or physical code) to SFX volume', () => {
    expect(volumeKeyAction({ key: '[' })).toEqual({ target: 'sfx', delta: -VOLUME_STEP });
    expect(volumeKeyAction({ key: ']' })).toEqual({ target: 'sfx', delta: VOLUME_STEP });
    expect(volumeKeyAction({ key: 'x', code: 'BracketLeft' })).toEqual({
      target: 'sfx',
      delta: -0.05,
    });
    expect(volumeKeyAction({ key: 'x', code: 'BracketRight' })).toEqual({
      target: 'sfx',
      delta: 0.05,
    });
  });

  it('maps the +/= and -/_ family to music volume', () => {
    for (const key of ['+', '=']) {
      expect(volumeKeyAction({ key })).toEqual({ target: 'music', delta: 0.05 });
    }
    for (const key of ['-', '_']) {
      expect(volumeKeyAction({ key })).toEqual({ target: 'music', delta: -0.05 });
    }
  });

  it('lets the typed character win over the physical code', () => {
    expect(volumeKeyAction({ key: '+', code: 'BracketRight' })).toEqual({
      target: 'music',
      delta: 0.05,
    });
    expect(volumeKeyAction({ key: '=', code: 'BracketRight' })).toEqual({
      target: 'music',
      delta: 0.05,
    });
    expect(volumeKeyAction({ key: '-', code: 'BracketLeft' })).toEqual({
      target: 'music',
      delta: -0.05,
    });
    expect(volumeKeyAction({ key: ']', code: 'Backslash' })).toEqual({
      target: 'sfx',
      delta: 0.05,
    });
    expect(volumeKeyAction({ key: 'ü', code: 'BracketLeft' })).toEqual({
      target: 'sfx',
      delta: -0.05,
    });
  });

  it('ignores unrelated keys', () => {
    for (const e of [{ key: 'a' }, { key: 'Enter' }, { key: ' ', code: 'Space' }, {}, null]) {
      expect(volumeKeyAction(e)).toBeNull();
    }
  });
});
