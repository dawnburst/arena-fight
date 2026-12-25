// Which Phaser renderer to boot (AF-0225).
//
// Without a real GPU the browser emulates WebGL on the CPU, which is far slower
// than Phaser's Canvas renderer. Phaser.AUTO cannot tell the difference, and
// `render.failIfMajorPerformanceCaveat` makes it throw instead of falling back,
// so the game asks before booting.

// True when the browser offers WebGL without a "major performance caveat". The
// probe context is released at once: browsers cap how many may be live.
export function hasHardwareWebGL(createCanvas = () => document.createElement('canvas')) {
  let gl = null;
  try {
    gl = createCanvas().getContext('webgl', { failIfMajorPerformanceCaveat: true });
  } catch {
    return false;
  }
  if (!gl) return false;
  gl.getExtension('WEBGL_lose_context')?.loseContext();
  return true;
}

// `override` is a forced renderer type or null; it skips the probe.
export function chooseRendererType(override, { AUTO, CANVAS }, probe = hasHardwareWebGL) {
  if (override !== null) return override;
  return probe() ? AUTO : CANVAS;
}
