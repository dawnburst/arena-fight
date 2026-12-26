import { beforeEach, describe, expect, it } from 'vitest';
import { arrowAimAngle } from '../src/keyAim.js';
import { Save } from '../src/save.js';
import { TUTORIAL_SCRIPT, tutorialBody } from '../src/tutorial.js';

const deg = (a) => Math.round((a * 180) / Math.PI);

describe('arrowAimAngle (AF-0238)', () => {
  it('maps one arrow to a cardinal direction', () => {
    expect(deg(arrowAimAngle(false, true, false, false))).toBe(0);
    expect(deg(arrowAimAngle(false, false, false, true))).toBe(90);
    expect(deg(arrowAimAngle(true, false, false, false))).toBe(180);
    expect(deg(arrowAimAngle(false, false, true, false))).toBe(-90);
  });

  it('maps two arrows to a diagonal', () => {
    expect(deg(arrowAimAngle(false, true, false, true))).toBe(45);
    expect(deg(arrowAimAngle(true, false, false, true))).toBe(135);
    expect(deg(arrowAimAngle(true, false, true, false))).toBe(-135);
    expect(deg(arrowAimAngle(false, true, true, false))).toBe(-45);
  });

  it('returns null with no arrow held and when opposite keys cancel', () => {
    expect(arrowAimAngle(false, false, false, false)).toBeNull();
    expect(arrowAimAngle(true, true, false, false)).toBeNull();
    expect(arrowAimAngle(false, false, true, true)).toBeNull();
    expect(arrowAimAngle(true, true, true, true)).toBeNull();
  });

  it('keeps the remaining axis when one axis cancels', () => {
    expect(deg(arrowAimAngle(true, true, true, false))).toBe(-90);
    expect(deg(arrowAimAngle(true, false, true, true))).toBe(180);
  });
});

describe('Save.settings.keyAim (AF-0238)', () => {
  beforeEach(() => {
    localStorage.clear();
    Save._clearCache();
  });

  it('defaults to false and persists through the setter', () => {
    expect(Save.get().settings.keyAim).toBe(false);
    Save.setKeyAim(true);
    expect(Save.get().settings.keyAim).toBe(true);
    Save.setKeyAim(false);
    expect(Save.get().settings.keyAim).toBe(false);
  });
});

describe('tutorialBody (AF-0238)', () => {
  it('leaves the Mouse-mode text untouched', () => {
    for (const step of TUTORIAL_SCRIPT) expect(tutorialBody(step, false)).toBe(step.body);
  });

  it('tells Keys players that arrows aim and WASD moves', () => {
    const move = TUTORIAL_SCRIPT.find((s) => s.id === 'move');
    const aim = TUTORIAL_SCRIPT.find((s) => s.id === 'aim-fire');
    expect(tutorialBody(move, true)).not.toContain('arrow');
    expect(tutorialBody(move, true)).toContain('WASD');
    expect(tutorialBody(aim, true)).toContain('arrow keys');
    expect(tutorialBody(aim, true)).toContain('On touch');
  });
});
