import { describe, expect, it } from 'vitest';
import { ENEMY_BESTIARY } from '../src/enemies.js';

// AF-0312: a weak-point hit damages the boss directly and gets past the shield;
// only body hits wear the shield down. No Monsters text may teach that weak
// points break the shield, and none may pin the weak-point multiplier.
const texts = ENEMY_BESTIARY.flatMap((e) =>
  [e.movement, e.power, e.counter].filter(Boolean).map((t) => ({ id: e.id, t })),
);

describe('boss counter text matches the shield rule (AF-0312)', () => {
  it('finds the bestiary text', () => {
    expect(texts.length).toBeGreaterThan(20);
  });

  it.each(texts)('$id: no "weak points break the shield"', ({ t }) => {
    expect(t).not.toMatch(
      /break(s|ing)? (or bypass )?the shield (via|with|through) (the )?(orbiting )?weak/i,
    );
    expect(t).not.toMatch(/weak[- ]points? (to |that )?break/i);
  });

  it.each(texts)('$id: no fixed weak-point multiplier', ({ t }) => {
    expect(t).not.toMatch(/\b\d+(\.\d+)?\s*[x×]\b/i);
  });
});
