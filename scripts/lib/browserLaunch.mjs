// Chromium launch options shared by every headless launch in the repo.
//
// Headless Chromium renders WebGL in software (SwiftShader), which takes several
// CPU cores. On a Linux machine with a GPU render node these flags put it on the
// GPU. Everywhere else (macOS, CI runners without a GPU) the options are empty,
// so the launch is Playwright's default. Set AF_NO_GPU to any non-empty value
// (`AF_NO_GPU=0` counts too) to force the default.

import { existsSync } from 'node:fs';

export const RENDER_NODE = '/dev/dri/renderD128';

export function chromiumLaunchOptions({
  platform = process.platform,
  deviceExists = existsSync,
  env = process.env,
} = {}) {
  if (platform !== 'linux' || env.AF_NO_GPU || !deviceExists(RENDER_NODE)) return {};
  return { args: ['--use-angle=gl-egl', '--ignore-gpu-blocklist'] };
}
