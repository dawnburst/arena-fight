import { describe, expect, it } from 'vitest';
import { settingsHint } from '../src/scenes/settingsHint.js';

describe('settingsHint', () => {
  it('keeps the keyboard hint unchanged for non-touch', () => {
    expect(settingsHint(false)).toBe(
      '←/→ select  •  enter apply  •  M music  •  S sound  •  T touch  •  F fullscreen  •  B / Esc back',
    );
  });

  it('shows a tap hint with no keyboard shortcuts in touch mode', () => {
    const hint = settingsHint(true);
    expect(hint).toBe('tap a card or row to change');
    expect(hint).not.toMatch(/enter|Esc|←/);
  });
});
