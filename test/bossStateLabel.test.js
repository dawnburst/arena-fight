import { describe, expect, it } from 'vitest';
import { bossStateLabel } from '../src/bossGeometry.js';

const boss = (o = {}) => ({
  chargeEndsAt: 0,
  chargeWindupUntil: 0,
  phaseChangingUntil: 0,
  inIntro: false,
  ...o,
});

describe('bossStateLabel', () => {
  it('labels charge, windup, intro, phaseChange and drift', () => {
    expect(bossStateLabel(boss({ chargeEndsAt: 500 }), 100)).toBe('charge');
    expect(bossStateLabel(boss({ chargeWindupUntil: 500 }), 100)).toBe('windup');
    expect(bossStateLabel(boss({ phaseChangingUntil: 500, inIntro: true }), 100)).toBe('intro');
    expect(bossStateLabel(boss({ phaseChangingUntil: 500 }), 100)).toBe('phaseChange');
    expect(bossStateLabel(boss(), 100)).toBe('drift');
  });

  it('charge and windup win over intro', () => {
    const b = boss({ phaseChangingUntil: 500, inIntro: true });
    expect(bossStateLabel({ ...b, chargeEndsAt: 500 }, 100)).toBe('charge');
    expect(bossStateLabel({ ...b, chargeWindupUntil: 500 }, 100)).toBe('windup');
  });

  it('a stale intro flag after the window is drift, a real transition is phaseChange', () => {
    expect(bossStateLabel(boss({ phaseChangingUntil: 500, inIntro: true }), 600)).toBe('drift');
    // real phase change starts: window reset, flag cleared
    expect(bossStateLabel(boss({ phaseChangingUntil: 1500, inIntro: false }), 600)).toBe(
      'phaseChange',
    );
  });
});
