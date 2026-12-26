import { describe, expect, it } from 'vitest';
import { CFG } from '../src/config.js';
import TouchControls, { buttonStyle } from '../src/input/touchControls.js';

function lum(hex) {
  const ch = [(hex >> 16) & 255, (hex >> 8) & 255, hex & 255].map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
}
const ratio = (a, b) => {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};
const hexNum = (s) => Number.parseInt(s.slice(1), 16);

describe('button styling (AF-0219)', () => {
  it('idle: dark disc at 0.6-0.75, bright rim, readable label', () => {
    const s = buttonStyle(false);
    expect(s.discAlpha).toBeGreaterThanOrEqual(0.6);
    expect(s.discAlpha).toBeLessThanOrEqual(0.75);
    expect(ratio(hexNum(s.labelColor), s.discColor)).toBeGreaterThanOrEqual(4.5);
    expect(ratio(s.rimColor, s.discColor)).toBeGreaterThanOrEqual(3);
    expect(s.labelAlpha).toBe(1);
  });

  it('held: clearly different from idle and the label stays readable', () => {
    const idle = buttonStyle(false);
    const held = buttonStyle(true);
    expect(held.discColor).not.toBe(idle.discColor);
    expect(ratio(held.discColor, idle.discColor)).toBeGreaterThan(4);
    expect(ratio(hexNum(held.labelColor), held.discColor)).toBeGreaterThanOrEqual(4.5);
  });

  it('draw() paints a held button with the held fill and label colour only', () => {
    const fills = [];
    const colors = [];
    const obj = {};
    for (const m of ['setDepth', 'setScrollFactor', 'setOrigin', 'setPosition', 'setAlpha']) {
      obj[m] = () => obj;
    }
    obj.setColor = (c) => {
      colors.push(c);
      return obj;
    };
    obj.fillStyle = (c, a) => fills.push([c, a]);
    for (const m of ['clear', 'fillCircle', 'lineStyle', 'strokeCircle', 'destroy']) {
      obj[m] = () => {};
    }
    const scene = {
      scale: { width: 800, height: 600 },
      add: { graphics: () => obj, text: () => obj },
      input: { addPointer() {}, on() {}, off() {} },
    };
    const t = new TouchControls(scene, { hasSwitch: true });
    const B = CFG.touch.button;
    fills.length = 0;
    t.draw();
    const isHeldFace = ([c, a]) => c === B.heldDiscColor && a === B.heldDiscAlpha;
    expect(fills.some(isHeldFace)).toBe(false);
    expect(fills.filter(([c, a]) => c === B.discColor && a === B.discAlpha)).toHaveLength(3);
    t.pressed.set(1, t.dashBtn);
    fills.length = 0;
    colors.length = 0;
    t.draw();
    expect(fills.filter(isHeldFace)).toHaveLength(1);
    expect(colors).toContain(B.heldLabelColor);
  });
});
