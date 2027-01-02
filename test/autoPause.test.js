import { describe, expect, it } from 'vitest';
import { AUTO_PAUSE_BLOCKERS, shouldAutoPause } from '../src/autoPause.js';

// AF-0279: which game states open the pause menu when the page is hidden (desktop
// and touch) or the phone turns to portrait (touch).
const LIVE = {
  paused: false,
  gameOver: false,
  leaving: false,
  tutorial: false,
  demo: false,
  cheatPromptActive: false,
};

describe('shouldAutoPause', () => {
  it('pauses a live run', () => {
    expect(shouldAutoPause(LIVE)).toBe(true);
  });

  for (const flag of AUTO_PAUSE_BLOCKERS) {
    it(`does not pause when ${flag} is set`, () => {
      expect(shouldAutoPause({ ...LIVE, [flag]: true })).toBe(false);
    });
  }

  it('lists every state that blocks it', () => {
    expect([...AUTO_PAUSE_BLOCKERS].sort()).toEqual(
      ['cheatPromptActive', 'demo', 'gameOver', 'leaving', 'paused', 'tutorial'].sort(),
    );
  });

  it('treats a missing scene as nothing to pause', () => {
    expect(shouldAutoPause(null)).toBe(false);
  });
});
