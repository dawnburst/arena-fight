import { describe, expect, it, vi } from 'vitest';
import { applyBadgeState } from '../src/scenes/sceneUtils.js';

vi.mock('phaser', () => ({ default: {} }));

// The parts of a Phaser object that applyBadgeState touches. Tint 0xffffff is
// Phaser's "no tint".
const image = () => ({
  tint: 0xffffff,
  alpha: 1,
  setTint(color) {
    this.tint = color;
  },
  clearTint() {
    this.tint = 0xffffff;
  },
  setAlpha(alpha) {
    this.alpha = alpha;
  },
});

// Containers and Shapes (the fallback medallion's ring) have no tint methods.
const untinted = (list) => ({ ...image(), setTint: undefined, clearTint: undefined, list });

describe('applyBadgeState', () => {
  it('locked: tints and dims a badge image', () => {
    const badge = image();
    expect(applyBadgeState(badge, false)).toBe(badge);
    expect(badge).toMatchObject({ tint: 0x808080, alpha: 0.7 });
  });

  it('unlocked: clears the tint of a locked badge and restores alpha', () => {
    const badge = applyBadgeState(image(), false);
    applyBadgeState(badge, true);
    expect(badge).toMatchObject({ tint: 0xffffff, alpha: 1 });
  });

  it('fallback medallion: dims the ring and tints the glyph, then restores both', () => {
    const ring = untinted();
    const glyph = image();
    const badge = untinted([ring, glyph]);

    applyBadgeState(badge, false);
    expect(badge.alpha).toBe(0.7);
    expect(ring.alpha).toBe(0.5);
    expect(glyph).toMatchObject({ tint: 0x808080, alpha: 1 });

    applyBadgeState(badge, true);
    expect(badge.alpha).toBe(1);
    expect(ring.alpha).toBe(1);
    expect(glyph.tint).toBe(0xffffff);
  });
});
