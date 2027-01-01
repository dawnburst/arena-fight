import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import { ENEMY_BESTIARY } from '../src/enemies.js';

const WORDS = { two: 2, three: 3, four: 4 };
const WORD_RE = /\b(two|three|four)\b/g;

function variantFor(entry) {
  const id = entry.id === 'boss' ? 'warden' : entry.id.replace(/^boss-/, '');
  return CFG.boss.variants.find((v) => v.id === id);
}

// Weak-point counts stated in words, directly before "weak point(s)"
// (one optional adjective, e.g. "three orbiting weak points").
function statedCounts(text) {
  const counts = [];
  for (const m of text.matchAll(/\b(two|three|four)\b(?:\s+\w+)?\s+weak points?/g)) {
    counts.push(WORDS[m[1]]);
  }
  return counts;
}

describe('boss bestiary weak-point wording', () => {
  const bosses = ENEMY_BESTIARY.filter((e) => e.id === 'boss' || e.id.startsWith('boss-'));
  for (const entry of bosses) {
    const text = `${entry.movement} ${entry.power} ${entry.counter}`;
    const counts = statedCounts(text);
    if (counts.length === 0) continue;
    it(`${entry.name} states a true weak-point count`, () => {
      const per = variantFor(entry).weakPointsByPhase;
      const min = Math.min(...per);
      const max = Math.max(...per);
      if (min === max) {
        expect(counts.every((c) => c === min)).toBe(true);
      } else {
        // A range or phase-qualified wording names both the min and the max.
        const named = new Set([...text.matchAll(WORD_RE)].map((m) => WORDS[m[1]]));
        expect(named.has(min) && named.has(max)).toBe(true);
        expect(counts.every((c) => c >= min && c <= max)).toBe(true);
      }
    });
  }
});
