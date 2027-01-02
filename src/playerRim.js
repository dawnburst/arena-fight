// Hard-edged pixel rim for the player body on the dark boss "hell arena" floor.
//
// The rim is a ring of flat-coloured silhouette copies of the player's current
// frame, pushed out by `thickness` screen px in the 8 compass directions and
// drawn just behind the real sprite, so only the outer outline shows. The
// silhouette is a small cached canvas texture (source-in fill), not a tint-fill
// or preFX glow, so it renders identically under WebGL and Canvas. Cost: eight
// extra quads on boss waves only, plus one 64x64 canvas per frame the first
// time that frame is shown.

const OFFSETS = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
];

const POST_UPDATE = 'postupdate'; // Phaser.Scenes.Events.POST_UPDATE

export function playerRimEnabled(cfg) {
  return !!cfg && cfg.enabled !== false && cfg.thickness > 0;
}

function hex6(color) {
  return (color & 0xffffff).toString(16).padStart(6, '0');
}

// The silhouette cache is bounded (<= 48 frames per skin, 64x64 each) and
// intentionally never freed: it is reused across boss waves and runs.
// Returns the texture key of a flat-`color` silhouette of `texKey`, creating and
// caching it on first use. Falls back to the source key if it cannot be built
// (the rim then simply hides behind the sprite instead of throwing).
export function silhouetteKey(scene, texKey, frameName, color) {
  const key = `rim-${hex6(color)}-${texKey}`;
  const textures = scene.textures;
  if (!textures) return texKey;
  if (textures.exists(key)) return key;
  try {
    const frame = textures.getFrame(texKey, frameName);
    const src = frame?.source?.image;
    if (!frame || !src) return texKey;
    const w = frame.cutWidth;
    const h = frame.cutHeight;
    const tex = textures.createCanvas(key, w, h);
    const ctx = tex.getContext();
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(src, frame.cutX, frame.cutY, w, h, 0, 0, w, h);
    ctx.globalCompositeOperation = 'source-in';
    ctx.fillStyle = `#${hex6(color)}`;
    ctx.fillRect(0, 0, w, h);
    ctx.globalCompositeOperation = 'source-over';
    tex.refresh();
    return key;
  } catch {
    return texKey;
  }
}

// Returns a rim controller for `sprite`, or null when the config disables it.
// `liftY` (optional) returns the screen px the sprite is drawn above its position (the
// walk bob, AF-0352); the copies are lifted with it.
export function createPlayerRim(scene, sprite, cfg, liftY = null) {
  if (!playerRimEnabled(cfg)) return null;
  const t = Math.max(1, Math.round(cfg.thickness));
  const copies = OFFSETS.map(([dx, dy]) => {
    const copy = scene.add.sprite(sprite.x + dx * t, sprite.y + dy * t, sprite.texture.key);
    copy.setDepth(sprite.depth - 0.01);
    return { copy, dx: dx * t, dy: dy * t };
  });
  const rim = {
    copies,
    // Mirrors frame, flip, scale, alpha, visibility and position of the player.
    sync: () => {
      const key = silhouetteKey(scene, sprite.texture.key, sprite.frame?.name, cfg.color);
      const lift = liftY ? liftY() : 0;
      for (const { copy, dx, dy } of copies) {
        if (copy.texture?.key !== key) copy.setTexture(key);
        copy.setPosition(sprite.x + dx, sprite.y + dy - lift);
        copy.setScale(sprite.scaleX, sprite.scaleY);
        copy.setFlip(sprite.flipX, sprite.flipY);
        copy.setAlpha(sprite.alpha);
        copy.setVisible(sprite.visible);
      }
    },
  };
  // Arcade moves the sprite in its own POST_UPDATE (after the scene update), so
  // sync after that or the rim trails the player by a frame while moving/dashing.
  // Registered after the physics plugin's listener, so it runs later.
  rim.destroy = () => {
    scene.events?.off(POST_UPDATE, rim.sync);
    for (const { copy } of copies) copy.destroy();
    copies.length = 0;
  };
  scene.events?.on(POST_UPDATE, rim.sync);
  rim.sync();
  return rim;
}
