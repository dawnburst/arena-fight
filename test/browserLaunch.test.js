import { describe, expect, it } from 'vitest';
import { chromiumLaunchOptions, RENDER_NODE } from '../scripts/lib/browserLaunch.mjs';

const GPU_ARGS = ['--use-angle=gl-egl', '--ignore-gpu-blocklist'];
const withDevice = (path) => path === RENDER_NODE;
const noDevice = () => false;
const options = (platform, deviceExists, env = {}) =>
  chromiumLaunchOptions({ platform, deviceExists, env });

describe('chromium launch options', () => {
  it('uses the GPU on Linux with a render node', () => {
    expect(RENDER_NODE).toBe('/dev/dri/renderD128');
    expect(options('linux', withDevice)).toEqual({ args: GPU_ARGS });
  });

  it('changes nothing on Linux without a render node (CI)', () => {
    expect(options('linux', noDevice, { CI: 'true' })).toEqual({});
  });

  it('changes nothing when AF_NO_GPU is set to any non-empty value', () => {
    for (const value of ['1', 'true', '0']) {
      expect(options('linux', withDevice, { AF_NO_GPU: value }), value).toEqual({});
    }
  });

  it('treats an empty AF_NO_GPU as not set', () => {
    expect(options('linux', withDevice, { AF_NO_GPU: '' })).toEqual({ args: GPU_ARGS });
  });

  it('changes nothing on macOS, even if the device is reported present', () => {
    expect(options('darwin', noDevice)).toEqual({});
    expect(options('darwin', withDevice)).toEqual({});
  });
});
