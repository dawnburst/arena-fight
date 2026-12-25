import { describe, expect, it, vi } from 'vitest';
import { chooseRendererType, hasHardwareWebGL } from '../src/rendererChoice.js';

const TYPES = { AUTO: 0, CANVAS: 1, WEBGL: 2, HEADLESS: 3 };

function canvasGiving(context) {
  const getContext = vi.fn(() => context);
  return { getContext, create: () => ({ getContext }) };
}

describe('hasHardwareWebGL', () => {
  it('asks for a context without a performance caveat, then releases it', () => {
    const loseContext = vi.fn();
    const getExtension = vi.fn(() => ({ loseContext }));
    const { getContext, create } = canvasGiving({ getExtension });
    expect(hasHardwareWebGL(create)).toBe(true);
    expect(getContext).toHaveBeenCalledWith('webgl', { failIfMajorPerformanceCaveat: true });
    expect(getExtension).toHaveBeenCalledWith('WEBGL_lose_context');
    expect(loseContext).toHaveBeenCalledOnce();
  });

  it('is true when the context cannot be released', () => {
    expect(hasHardwareWebGL(canvasGiving({ getExtension: () => null }).create)).toBe(true);
  });

  it('is false when the context is refused or the request throws', () => {
    expect(hasHardwareWebGL(canvasGiving(null).create)).toBe(false);
    const throwing = () => ({
      getContext: () => {
        throw new Error('blocked');
      },
    });
    expect(hasHardwareWebGL(throwing)).toBe(false);
  });
});

describe('chooseRendererType', () => {
  it('picks AUTO with hardware WebGL and CANVAS without', () => {
    expect(chooseRendererType(null, TYPES, () => true)).toBe(TYPES.AUTO);
    expect(chooseRendererType(null, TYPES, () => false)).toBe(TYPES.CANVAS);
  });

  it('takes an override without probing', () => {
    const probe = vi.fn();
    for (const type of [TYPES.CANVAS, TYPES.WEBGL, TYPES.HEADLESS, TYPES.AUTO]) {
      expect(chooseRendererType(type, TYPES, probe)).toBe(type);
    }
    expect(probe).not.toHaveBeenCalled();
  });
});
