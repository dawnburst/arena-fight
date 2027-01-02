export const CFG = {
  // Achievement showcase: total earned achievement points divide into "levels".
  achievements: {
    pointsPerLevel: 100,
  },
  player: {
    speed: 220,
    hp: 3,
    radius: 14,
    color: 0x4fc3f7,
    fireRateMs: 500,
    dashSpeed: 600,
    dashDurationMs: 150,
    dashCooldownMs: 800,
    hitFlashMs: 200,
    phoenixBlastRadius: 150, // Phoenix revive: blast radius that clears nearby enemies
    phoenixBlastDamage: 99, // high enough to destroy any non-boss enemy
    weaponSwapDelayMs: 500, // cannot fire for this long after switching weapons
  },
  // Touch-only font boost for small (<=15px) Store/Monsters menu text; see
  // menuFontScale in viewport.js. Desktop is always exactly 1.
  menu: {
    touchFontScaleMax: 1.3,
    // Store and Loadout: black over the arena, and the opacity of the plates
    // behind the content. 0.97 keeps the backdrop under text no lighter than
    // #1a1a1a even on the arena's near-white pixels, so no text loses contrast.
    arenaDim: 0.5,
    arenaPlateAlpha: 0.97,
  },
  // Low-quality mode (src/quality.js). Low drops decoration only.
  quality: {
    // When Auto switches to Low on a WebGL machine (Canvas is always Low). Frame
    // times are judged in windows of about 1 s, in ms, so the screen's refresh
    // rate does not matter.
    detect: {
      minFps: 24, // a window averaging under this is bad; 25 and 30 fps are fine
      // A window is also bad when more than `maxStallShare` of its time goes in
      // frames longer than `stallMs`. That is above one missed refresh on a 30 Hz
      // screen (66.7 ms), so a phone in battery saver stays High; at 60 Hz it takes
      // 5 refreshes. Three 100 ms stalls in a second are bad, two are not.
      stallMs: 75,
      maxStallShare: 0.25,
      windowMs: 1000,
      badWindows: 3, // this many bad windows ...
      ofWindows: 5, // ... among the last this many switch to Low
      maxFrameMs: 900, // longer frames are pauses or 1 Hz throttled tabs: ignored
      settleMs: 1000, // ignored after a run starts, a pause or a hidden tab
    },
    low: {
      shardsPerKill: 3, // cap on kill-burst shards (High: 6 to 20, by combo)
    },
  },
  // Touch twin sticks (src/input/touchControls.js, AF-0194). Sizes are in CSS
  // px and converted to logical px with scale = clamp(600 / displayedHeight,
  // 1, scaleMax), so they stay thumb-sized on any phone. Sticks float: the base
  // is where the thumb lands and follows it past the radius (dragFollow).
  touch: {
    stickRadiusCss: 60, // stick ring radius
    knobRatio: 0.55, // knob radius / stick radius
    deadzone: 0.18, // fraction of the radius with no input
    dragFollow: true, // base follows a thumb dragged past the radius
    scaleMax: 2.2, // cap on the CSS-px -> logical-px scale
    // Kept see-through so the sticks do not hide the game (owner, 2026-12-25;
    // half the first values of 0.22 / 0.6 / +0.2).
    restHintAlpha: 0.11, // faint idle rings at the natural thumb spots
    activeAlpha: 0.3, // stick knob alpha while a thumb is down
    ringAlphaBoost: 0.1, // a stick's ring is drawn this much more opaque than its knob
    hintInsetCss: 24, // rest-hint ring edge distance from the side and bottom
    buttonMarginCss: 14, // gap between buttons and the screen edge
    dashRadiusCss: 36,
    switchRadiusCss: 32,
    pauseRadiusCss: 26,
    powerRadiusCss: 32, // ZAP (AF-0370): stacked above SW; dimmed until the power bar is full
    // DASH / SW / pause faces (AF-0219). Idle: a dark disc (0.6-0.75 opacity), a
    // bright rim and a full-opacity white label. Held: a bright green disc with
    // a dark label, so the press reads at a glance on grass and on boss lava.
    // Stick opacities above are unchanged.
    button: {
      discColor: 0x0b100b,
      discAlpha: 0.75,
      rimColor: 0xf2ffee,
      rimAlpha: 1,
      rimWidth: 3,
      labelColor: '#ffffff',
      labelAlpha: 1,
      heldDiscColor: 0x69f0ae,
      heldDiscAlpha: 0.9,
      heldRimColor: 0xffffff,
      heldLabelColor: '#06140a',
      // DASH only, while the dash cools down (AF-0272). Label stays >= 0.5.
      coolingDiscAlpha: 0.3,
      coolingRimAlpha: 0.45,
      coolingLabelAlpha: 0.6,
    },
    // Touch aim assist (src/input/aimAssist.js, AF-0196). Bends the thumb's aim
    // toward live enemies within coneDeg of it and within range (logical px);
    // strength 0..1 (1 = full snap). Full pull up to half the cone, fading to
    // zero at the edge; enemies on opposite sides cancel. Touch only.
    aimAssist: { enabled: true, coneDeg: 25, range: 480, strength: 0.85 },
    // Aim crosshair (src/input/aimReticle.js, AF-0195). Touch only. sizeCss/
    // outlineCss/lineDotCss are CSS px scaled like the sticks; distance is in
    // logical px from the player. Colour is distinct from the boss rim (pink),
    // shield ring (blue) and boss bullets (pale yellow).
    crosshair: {
      distance: 160,
      sizeCss: 32,
      outlineCss: 2,
      // AF-0195 v2: soft, see-through. Object alpha x per-fill alpha gives the
      // on-screen opacity (core ~0.54, outline ~0.18 while the thumb is down).
      color: 0xdfe6ea, // soft grey-blue, not pure white
      outlineColor: 0x000000,
      coreAlpha: 0.9,
      outlineAlpha: 0.3, // subtle dark edge so it still reads on Meadow
      activeAlpha: 0.6, // aim thumb held
      fadeOutMs: 160, // after release: fade to 0, then hidden (no idle crosshair)
      aimLine: true, // dotted line from the gun to the reticle
      lineDotCss: 3,
      lineAlphaScale: 0.8,
      depth: 4.8, // above floor/enemies/pickups, below the player (5) and HUD (16)
    },
  },
  // Top-left HUD HP indicator. HP is rendered as discrete pips (one per max HP)
  // instead of "HP: N/M" text so it reads at a glance mid-fight. A lost pip
  // flashes before going dim. Pip count is dynamic (mods change runtime.maxHp).
  hud: {
    // Depth of the HUD text/bars; matches the shield/gift icons so a label never
    // draws under gameplay objects (enemies 4, player 5) while its icon is on top.
    // Stays below HP pips/boss bar (20+), pause (1400) and touch controls (1500+).
    depth: 16,
    // Wave / boss warning banner outline + drop shadow so it reads over any arena.
    waveBanner: {
      stroke: '#000000',
      strokeThickness: 5,
      shadow: { offsetX: 2, offsetY: 3, color: '#000000', blur: 6 },
    },
    // Touch-only HUD scale cap. GameScene computes
    // hudScale = clamp(arena height / displayed canvas height, 1, touchScaleMax)
    // so phone HUD extras (HP pips, shield/gift status lines, "N left") stay
    // legible at the ~0.65x Scale.FIT draw size. Desktop is always 1.
    touchScaleMax: 1.6,
    // Top-centre coin count. A dark outline separates it from grass, flowers and
    // enemies; bold keeps enough gold inside the outline on a phone. Not scaled
    // by hudScale: the coin font is not scaled either.
    coins: {
      y: 7, // top edge, px; the text must end above the boss shield strip (29.5)
      fontStyle: 'bold',
      textStroke: 2, // px
      textStrokeColor: '#000000',
    },
    hpPips: {
      size: 16, // heart icon width/height in px
      gap: 18, // center-to-center spacing between pips
      y: 16, // center y of the pip row (clears the score row at y=28)
      fillColor: 0xff5252, // tint for both filled hearts and the empty outline
      flashColor: 0xffffff, // bright pop on the just-lost heart
      flashMs: 220,
    },
    // Thin "enemies left this wave" bar + counter under the top-right Wave label.
    // Drains right→left as the wave is cleared; hidden on boss waves (the boss HP
    // bar shows that progress) and in the demo/tutorial sandbox.
    waveProgress: {
      barWidth: 90, // px
      barHeight: 5,
      bgColor: 0x000000,
      bgAlpha: 0.5,
      fillColor: 0x9ccc65, // normal: matches the green "left" label
      lowColor: 0xffb74d, // amber when the wave is nearly cleared (anticipation)
      lowFraction: 0.25, // switch to lowColor at/under this remaining fraction
      textStroke: 2, // px dark outline on the "N left" label (x hudScale on touch)
      textStrokeColor: '#000000',
      barOutlineColor: 0x000000, // 1px dark outline on the bar track
      barOutlineAlpha: 0.85,
    },
  },
  bullet: {
    speed: 520,
    radius: 4,
    color: 0x37474f, // normal-wave color
    bossColor: 0xfff3b0, // light/bright color used over the dark hell arena on boss waves
    lifetimeMs: 1200,
    // A piercing projectile (Boomerang) hits a given non-boss enemy at most once per
    // this gap (AF-0139). The boss keeps CFG.boss.pierceHitCooldownMs.
    pierceRehitMs: 120,
  },
  enemy: {
    speed: 60,
    hp: 1,
    radius: 12,
    color: 0xe53935,
    contactDamage: 1,
  },
  dasher: {
    color: 0x2e7d32,
    radius: 12,
    hp: 1,
    contactDamage: 1,
    walkSpeedFactor: 0.5,
    dashSpeed: 600,
    dashDurationMs: 150,
    dashCooldownMinMs: 3000,
    dashCooldownMaxMs: 5000,
    windupMs: 400,
    windupFlashMs: 80,
    appearFromWave: 55,
    spawnRatio: 0.25,
  },
  firecaster: {
    color: 0xff7043,
    radius: 12,
    hp: 1,
    contactDamage: 1,
    speed: 52,
    minRange: 135,
    preferredRange: 230,
    maxRange: 310,
    strafeSpeed: 44,
    windupMs: 350,
    windupFlashMs: 70,
    // Windup flash alternates the untinted sprite with this dark grey (AF-0338).
    // A multiply tint leaves red art almost unchanged, so only a dark one reads.
    windupTint: 0x555555,
    fireCooldownMinMs: 1300,
    fireCooldownMaxMs: 1800,
    appearFromWave: 15,
    spawnRatio: 0.18,
    maxAlive: 3,
  },
  tank: {
    radius: 18,
    hp: 8,
    contactDamage: 1,
    speed: 34,
    appearFromWave: 10,
    spawnRatio: 0.12,
    maxAlive: 4,
  },
  splitter: {
    radius: 13,
    hp: 2,
    contactDamage: 1,
    speed: 72,
    appearFromWave: 20,
    spawnRatio: 0.13,
    maxAlive: 5,
    childCount: 3,
    childHp: 1,
    childRadius: 8,
    childSpeed: 120,
  },
  bomber: {
    radius: 13,
    hp: 2,
    contactDamage: 1,
    speed: 60,
    appearFromWave: 25,
    spawnRatio: 0.12,
    maxAlive: 4,
    triggerRadius: 44,
    explosionRadius: 78,
    explosionDamage: 1,
    windupMs: 420,
    flashMs: 70,
    // Windup flash alternates the base look (untinted, or the damage tint when
    // hurt) with this dark grey (AF-0338).
    windupTint: 0x555555,
  },
  healer: {
    radius: 12,
    hp: 2,
    contactDamage: 1,
    speed: 48,
    minRange: 175,
    healRadius: 125,
    healAmount: 1,
    healCooldownMs: 2800,
    appearFromWave: 45,
    spawnRatio: 0.1,
    maxAlive: 2,
  },
  summoner: {
    radius: 12,
    hp: 2,
    contactDamage: 1,
    speed: 44,
    minRange: 190,
    summonCooldownMs: 3600,
    summonCount: 2,
    maxMinionsAlive: 4, // a summoner won't add minions past this many splitter-children alive
    appearFromWave: 50,
    spawnRatio: 0.1,
    maxAlive: 2,
  },
  shielded: {
    radius: 14,
    hp: 3,
    contactDamage: 1,
    speed: 48,
    frontDamageMult: 0.25,
    appearFromWave: 65,
    spawnRatio: 0.12,
    maxAlive: 4,
  },
  teleporter: {
    radius: 12,
    hp: 2,
    contactDamage: 1,
    speed: 64,
    blinkCooldownMs: 3400,
    windupMs: 460,
    blinkMinDistance: 95,
    blinkMaxDistance: 150,
    appearFromWave: 70,
    spawnRatio: 0.1,
    maxAlive: 3,
  },
  sniper: {
    radius: 12,
    hp: 2,
    contactDamage: 1,
    speed: 42,
    minRange: 250,
    maxRange: 440,
    aimMs: 850,
    cooldownMs: 2600,
    shotSpeed: 520,
    shotRadius: 4,
    shotDamage: 1,
    shotLifetimeMs: 1800,
    aimLine: {
      length: 900,
      width: 2,
      color: 0xff1744,
      alpha: 0.65,
      underWidth: 4,
      underColor: 0x000000,
      underAlpha: 0.5,
    },
    appearFromWave: 75,
    spawnRatio: 0.09,
    maxAlive: 2,
  },
  egg: {
    radius: 16,
    hp: 5,
    contactDamage: 1,
    hatchCooldownMs: 3200,
    hatchCount: 2,
    appearFromWave: 35,
    spawnRatio: 0.09,
    maxAlive: 3,
  },
  slime: {
    radius: 13,
    hp: 2,
    contactDamage: 1,
    speed: 42,
    puddleCooldownMs: 1400,
    puddleRadius: 34,
    puddleDamage: 1,
    puddleLifetimeMs: 4200,
    // Readability: bright toxic fill plus a static light ring (AF-0024).
    puddleFillColor: 0xb2ff2e,
    puddleFillAlpha: 0.45,
    puddleStrokeWidth: 3,
    puddleStrokeColor: 0xfff9c4,
    puddleStrokeAlpha: 0.95,
    appearFromWave: 40,
    spawnRatio: 0.12,
    maxAlive: 4,
  },
  enemyFireball: {
    radius: 6,
    color: 0xff8a00,
    coreColor: 0xfff176,
    speed: 230,
    damage: 1,
    lifetimeMs: 2600,
  },
  boss: {
    everyNWaves: 10, // boss appears on waves 10, 20, 30, ...
    // Flat score for a real boss kill, x floor(wave / everyNWaves), on top of the
    // normal per-kill score and not multiplied by combo. Anchor: about one normal
    // wave's score (a wave-10 pistol run is ~316,800 by wave 10).
    scorePerTier: 30000,
    finalWave: 100, // The Annihilator (final boss) appears here; beyond it repeats, harder
    radius: 46, // visual body radius (large)
    hitRadius: 66, // physics overlap radius; covers the orbiting weak points
    contactDamage: 1,
    shieldColor: 0x40c4ff,
    anchorY: 185, // resting height: low enough that a phase-1 boss clears the HP bar
    edgeMargin: 90, // keeps the tracked target x inside the arena
    shadowMs: 1500, // harmless shadow telegraph shown before the boss materializes
    introMs: 1200, // entrance / first-attack delay
    // Hard-pixel outline on the player while the dark hell-arena floor is up (AF-0052).
    // Colour is deliberately distinct from shield 0x80d8ff/0x40c4ff, bullets 0xfff3b0, weak points 0xffeb3b.
    playerRim: { enabled: true, color: 0xff9af2, thickness: 2 },
    // I-frames after a boss touch (HP hit or shield block). Normal contact is
    // hitFlashMs * 2 = 400 ms, which let one overlap take two hearts (AF-0190).
    contactInvulnMs: 700,
    transitionMs: 700, // per-phase telegraph window (boss invulnerable-ish, idle)
    pierceHitCooldownMs: 120, // throttles piercing bullets re-hitting the big body
    clearAddsOnBossDeath: true, // boss death clears remaining summoned minions

    // Difficulty scales with tier (tier = wave / everyNWaves; 1 at wave 10 .. 10 at wave 100).
    baseHp: 126,
    hpPerTier: 105, // + per subsequent boss appearance
    // Steeper HP at high tiers (AF-0016 owner tune, 2026-12-30): from tier hpRampFromTier
    // on, add hpRampPerTier2 * (tier - hpRampFromTier)^2. Tiers up to hpRampFromTier
    // (waves 10-50) are unchanged; the ramp mostly lifts waves 60-100, where weak
    // hits land far more often (faster orbit) and the linear curve left the boss too soft.
    hpRampFromTier: 5,
    hpRampPerTier2: 48,
    baseShield: 45,
    shieldPerTier: 30,
    cadenceScalePerTier: 0.05, // attack cooldowns shrink with tier ...
    cadenceScaleMin: 0.45, // ... down to this floor
    projSpeedPerTier: 14, // projectiles get faster with tier
    moveSpeedPerTier: 4,
    orbitSpeedPerTier: 8,

    phaseThresholds: [0.66, 0.33], // enter phase 2 below 66% hp, phase 3 below 33%
    phaseMoveSpeed: [28, 42, 56], // by phase index
    phaseOrbitSpeed: [55, 95, 140], // deg/s by phase index
    phaseCadenceScale: [1, 0.8, 0.62], // later phases attack faster

    weakPoint: {
      orbitRadius: 58,
      nodeRadius: 6, // visual size
      hitRadius: 8, // small => skill shortcut; bullets here bypass the shield
      color: 0xffeb3b,
      damageMult: 2.5, // weak-point hits deal extra HP damage (projectiles)
      // Sniper laser weak-point multiplier (AF-0016 owner tune, 2026-12-30). The laser
      // lands a weak hit on ~100 % of its shots (hitscan, no flight time), so the
      // projectile 2.5 made Sniper bosses die ~4x faster than before weak points worked.
      laserDamageMult: 1.3,
      // A bullet's path is tested against the nodes (AF-0016), carried this far past
      // its position when the body overlap fires: the body (hitRadius 66) is touched
      // before a node (orbit 58 + hitRadius 8 = 66) is within reach of that step.
      sweepAheadPx: 16,
    },

    // Hit confirmation on the boss (AF-0235, src/bossHitFx.js + GameScene). Pure
    // decoration: nothing here touches damage, shield or phases. Primitives and
    // Text colour only (Canvas draws them), nothing random. Low quality keeps only
    // the marker text, capped at marker.lowMax.
    hitFx: {
      // Body hit with the shield down: one red ellipse, a new hit restarts it.
      pain: { color: 0xff1744, alpha: 0.35, lifeMs: 90, width: 78, height: 58 },
      // Weak-point hit: a ring larger than the 5 px spark, dark fill-less outline
      // over a white one so it reads against the yellow node and the hell floor.
      ring: {
        max: 2,
        startRadius: 12,
        endRadius: 30,
        lifeMs: 200,
        alpha: 0.95,
        width: 3,
        color: 0xffffff,
        outlineWidth: 6,
        outlineColor: 0x000000,
      },
      // "x2.5" text, from weakPoint.damageMult. Clamped below the boss bar and its
      // name label (bar y 44, name y 66) and inside the canvas.
      marker: {
        max: 4,
        lowMax: 2,
        minGapMs: 150,
        lifeMs: 700,
        rise: 24,
        offsetY: 18,
        minY: 96,
        edgePad: 28,
        fontSize: '18px',
        color: '#ffeb3b',
        stroke: '#000000',
        strokeThickness: 5,
      },
    },

    // Move / "weapon" library. Cooldowns are scaled by tier and current phase.
    powers: {
      summon: { cooldownMs: 6000, count: 3, maxAdds: 9, glow: 0xab47bc },
      barrage: { cooldownMs: 4200, count: 9, radius: 7, speed: 240, lifetimeMs: 3000, damage: 1 },
      spiral: {
        cooldownMs: 2600,
        count: 5,
        stepDeg: 26,
        radius: 6,
        speed: 235,
        lifetimeMs: 3200,
        damage: 1,
      },
      aimedVolley: {
        cooldownMs: 3200,
        count: 5,
        spreadDeg: 24,
        radius: 6,
        speed: 320,
        lifetimeMs: 2600,
        damage: 1,
      },
      charge: {
        cooldownMs: 6500,
        windupMs: 500,
        speed: 540,
        durationMs: 650,
        edgePad: 66, // charge ends when the boss centre is this far from a wall (= hitRadius)
        slamRadius: 120,
        slamDamage: 1,
      },
      nova: { cooldownMs: 5200, radius: 150, damage: 1, windupMs: 430 },
      // Hexweaver kit (one per phase).
      beamSweep: {
        cooldownMs: 4200,
        beams: 3,
        durationMs: 3000,
        sweepDegPerSec: 60,
        hitWidth: 16,
        damage: 1,
      },
      mirrorClones: {
        cooldownMs: 6500,
        count: 2,
        lifetimeMs: 6000,
        fireCooldownMs: 1400,
        radius: 26,
      },
      gravityWell: {
        cooldownMs: 5500,
        durationMs: 3000,
        pullSpeed: 130,
        damageRadius: 36,
        damage: 1,
        radius: 150,
        // Harmless gray warning before the well starts pulling/damaging.
        telegraphMs: 1000,
        // Distance from the player the well spawns, so it never appears on top
        // of the player and they start outside its damaging core.
        spawnDist: 170,
      },
      // Phantom phase-3 red-dot field.
      dotField: {
        cooldownMs: 2600,
        count: 4,
        spread: 90,
        telegraphMs: 1000,
        activeMs: 500,
        radius: 26,
        damage: 1,
      },
      // Overlord homing missiles (replaces summon).
      missiles: {
        cooldownMs: 3200,
        count: 3,
        speed: 170,
        turnDegPerSec: 180,
        radius: 7,
        lifetimeMs: 6000,
        damage: 1,
      },
      shieldSlam: { cooldownMs: 9000 },
    },

    reward: {
      baseCoins: 350,
      coinsPerTier: 100, // big-coin value = baseCoins + coinsPerTier * (tier - 1)
    },
    bar: {
      x: 400,
      // Bar rides high, just under the coins counter, so a phase-1 boss spawning
      // below it is never hidden. Name label sits just below the bar.
      y: 44,
      nameY: 66,
      width: 560,
      // Min free px on each side of the bar (MENU button, Combo / "N left" text);
      // the bar shrinks below `width` on canvases narrower than width + 2 * this.
      sideClearance: 112,
      height: 16,
      // Outline + soft drop shadow for the boss name and "PHASE n/3" labels so
      // they read over the hell-arena lava (fill colours are unchanged).
      label: {
        stroke: '#000000',
        strokeThickness: 6,
        pipStrokeThickness: 4,
        shadow: { offsetX: 1, offsetY: 2, color: '#000000', blur: 4 },
      },
    },

    // One archetype per boss wave (index 0 = wave 10 ... index 9 = wave 100 final).
    // Each has distinct colours, weak-point counts, and a per-phase power set, so
    // every boss fights differently. Difficulty also scales continuously by tier.
    variants: [
      {
        id: 'warden',
        name: 'The Warden',
        body: 0x4a148c,
        accent: 0x9575cd,
        core: 0xff5252,
        proj: 0xb388ff,
        weakPointsByPhase: [2, 2, 3],
        phasePowers: [['summon'], ['summon', 'barrage'], ['summon', 'barrage']],
      },
      {
        id: 'juggernaut',
        name: 'The Juggernaut',
        body: 0x1b5e20,
        accent: 0x66bb6a,
        core: 0xffee58,
        proj: 0x9ccc65,
        weakPointsByPhase: [2, 2, 3],
        phasePowers: [['barrage'], ['barrage', 'charge'], ['barrage', 'charge']],
      },
      {
        id: 'hexweaver',
        name: 'The Hexweaver',
        body: 0x0d47a1,
        accent: 0x42a5f5,
        core: 0x80d8ff,
        proj: 0x64b5f6,
        weakPointsByPhase: [2, 3, 3],
        // Unique kit, one ability per phase (no overlap with other bosses).
        phasePowers: [['beamSweep'], ['mirrorClones'], ['mirrorClones', 'gravityWell']],
      },
      {
        id: 'bombardier',
        name: 'The Bombardier',
        body: 0xbf360c,
        accent: 0xff8a65,
        core: 0xffd54f,
        proj: 0xff7043,
        weakPointsByPhase: [2, 2, 3],
        phasePowers: [
          ['aimedVolley'],
          ['aimedVolley', 'barrage'],
          ['aimedVolley', 'barrage', 'charge'],
        ],
      },
      {
        id: 'phantom',
        name: 'The Phantom',
        body: 0x004d40,
        accent: 0x4db6ac,
        core: 0xb2ff59,
        proj: 0x1de9b6,
        weakPointsByPhase: [3, 3, 3],
        phasePowers: [
          ['barrage', 'nova'],
          ['barrage', 'nova'],
          ['barrage', 'nova', 'charge', 'dotField'],
        ],
      },
      {
        id: 'overlord',
        name: 'The Overlord',
        body: 0xb71c1c,
        accent: 0xef5350,
        core: 0xffca28,
        proj: 0xff5252,
        weakPointsByPhase: [2, 3, 3],
        // Summons homing missiles instead of enemies.
        phasePowers: [
          ['missiles', 'barrage'],
          ['missiles', 'barrage', 'charge'],
          ['missiles', 'barrage', 'charge', 'nova'],
        ],
      },
      {
        id: 'tempest',
        name: 'The Tempest',
        body: 0x006064,
        accent: 0x26c6da,
        core: 0xe0f7fa,
        proj: 0x00e5ff,
        weakPointsByPhase: [3, 3, 4],
        phasePowers: [
          ['spiral', 'aimedVolley'],
          ['spiral', 'aimedVolley', 'charge'],
          ['spiral', 'aimedVolley', 'charge', 'nova'],
        ],
      },
      {
        id: 'colossus',
        name: 'The Colossus',
        body: 0x37474f,
        accent: 0x90a4ae,
        core: 0xff8a65,
        proj: 0xb0bec5,
        weakPointsByPhase: [2, 3, 4],
        phasePowers: [
          ['charge', 'barrage'],
          ['charge', 'barrage', 'shieldSlam'],
          ['charge', 'barrage', 'shieldSlam', 'spiral'],
        ],
      },
      {
        id: 'voidcaller',
        name: 'The Voidcaller',
        body: 0x4a0072,
        accent: 0xce93d8,
        core: 0xea80fc,
        proj: 0xe040fb,
        weakPointsByPhase: [3, 3, 4],
        phasePowers: [
          ['spiral', 'summon', 'nova'],
          ['spiral', 'summon', 'nova', 'aimedVolley'],
          ['spiral', 'summon', 'nova', 'aimedVolley', 'charge'],
        ],
      },
      {
        id: 'annihilator',
        name: 'The Annihilator',
        body: 0x311b92,
        accent: 0xffd740,
        core: 0xff1744,
        proj: 0xffea00,
        weakPointsByPhase: [3, 4, 4],
        phasePowers: [
          ['barrage', 'spiral', 'aimedVolley'],
          ['barrage', 'spiral', 'aimedVolley', 'charge', 'summon'],
          ['barrage', 'spiral', 'aimedVolley', 'charge', 'summon', 'nova', 'shieldSlam'],
        ],
      },
    ],
  },
  waves: {
    baseCount: 5,
    growthPerWave: 3,
    spawnIntervalMs: 600,
    interWaveDelayMs: 1500,
    enemySpeedGrowth: 4,
    speedCapWave: 15, // enemy speed stops increasing past this wave (bosses unaffected)
  },
  combo: {
    resetMs: 2500,
    // HUD combo text fades over the last fadeMs before the reset, down to
    // fadeMinAlpha at 0 ms (AF-0271, src/comboFx.js comboHudAlpha).
    fadeMs: 800,
    fadeMinAlpha: 0.4,
    maxMultiplier: 50, // hard ceiling on the streak; score keeps scaling up to this
    // Effects (kill-burst shards, per-kill coins) stop scaling past this combo so
    // they stay performant/balanced while the multiplier itself can climb to 50.
    effectScaleCap: 8,
    scorePerKillBase: 100,
    // Combo feedback (AF-0234, src/comboFx.js). Score and timing are not touched.
    // Up to effectScaleCap every step plays comboUp, at most once per sfxMinGapMs;
    // above it only the milestone steps do, each at a higher pitch (rate grows
    // rateStep per milestone from rateBase) and each pops the HUD combo text.
    milestones: {
      steps: [5, 10, 20, 30, 40, 50],
      sfxMinGapMs: 100,
      rateBase: 1.1,
      rateStep: 0.1,
      popScale: 1.4, // HUD combo text scale at the pop, easing back to 1
      popMs: 200,
      breakColor: '#ff5252', // the combo text turns this colour (Text colour, not a tint)
      breakMs: 300,
      textColor: '#ffffff',
    },
  },
  // Kill messages for fast kills (AF-0368, src/killMessage.js, OD-038). A streak counts
  // kills; every kill re-arms a window of windowMs, a longer gap starts a new streak. The
  // highest tier whose `kills` the streak has reached shows once per streak, a higher tier
  // replaces the lower one, and at most one message exists. Different from the AF-0234
  // milestones (combo count, pops the HUD "Combo" line top-right): this is the speed of
  // kills and a separate, large, coloured text in a band of its own. The window and the
  // life of the text add frame delta (game time, no scene-clock deadline). Low quality
  // keeps the words and outline and drops the shadow and pop; Reduce effects drops the pop.
  killMessage: {
    windowMs: 1100, // max gap between kills that keeps the streak alive
    maxStepMs: 100, // a long frame adds at most this much game time
    holdMs: 1000, // fully visible
    fadeMs: 350, // then a linear fade, then gone
    tiers: [
      { kills: 2, text: 'DOUBLE!', color: '#ffffff', fontPx: 24 },
      { kills: 3, text: 'TRIPLE!', color: '#ffe066', fontPx: 26 },
      { kills: 5, text: 'AWESOME!', color: '#ffb347', fontPx: 28 },
      { kills: 8, text: 'UNSTOPPABLE!', color: '#ff8a65', fontPx: 30 },
      { kills: 12, text: 'LEGENDARY!', color: '#ff9ff3', fontPx: 32 },
    ],
    pop: { scale: 1.3, ms: 160 }, // High quality, not reduced: starts at scale and eases to 1
    stroke: { color: '#000000', thickness: 5 },
    shadow: { offsetX: 2, offsetY: 3, color: '#000000', blur: 4, fill: true, stroke: true },
    // Slot centres: upper sits below the boss bar and name (to y ~82) and the wave banner
    // (to y ~92); lower sits above the dash text and the bottom HUD. The lower one is used
    // only when the player or a touch control is in the way of the upper one.
    upperY: 128,
    lowerInset: 130, // lower slot centre = arena height - this
    margin: 8, // clearance kept around the text and the player / touch controls
    depth: 16.2, // HUD depth 16; under the pause menu (1400) and the touch controls (1500+)
  },
  // Super power (AF-0370, src/superPower.js + GameScene). A run-local bar filled by kills
  // (killsToFill); when full, key E or the touch ZAP button calls a lightning storm on the
  // nearest enemies around the player. Nothing is saved; the bar empties with the run.
  // OQ-015 defaults not yet confirmed by the owner: 25 kills, empties at run end, bosses
  // take capped damage. Bolts are staggered by game time (frame delta), never a deadline.
  superPower: {
    enabled: true,
    killsToFill: 25,
    radius: 300, // strikes enemies within this many px of the player
    maxTargets: 8, // nearest first
    damage: 6, // per bolt on a normal enemy (a tank has 8 hp, so it survives one)
    staggerMs: 70, // game time between one bolt and the next
    // Bosses: a flat amount per bolt through damageBoss(weak = false) (no weak-point
    // multiplier), at most `maxBolts` bolts per release, so one storm never does more
    // than damage * maxBolts to a boss (and the shield soaks it while it is up).
    boss: { damage: 4, maxBolts: 3 },
    // Bolt look: flat pixel squares on a pooled Graphics, drawn once, no tint (Canvas draws
    // it). Electric violet edge with a pale core: apart from the shield (cyan), the
    // teleport flash (purple 0xab47bc), pickups and shots (test/superPower.test.js).
    color: 0xe9e4ff,
    edgeColor: 0x6a3df0,
    minHazardDistance: 60, // redmean distance to every colour in CFG.splat.hazardColors
    depth: 6.5, // above enemies (4) and shots (4.5 / 5), below the HUD (16)
    bolt: { lifeMs: 260, fadeMs: 140, segments: 7, sway: 16, step: 3, top: 380, maxBolts: 8 },
    low: { maxBolts: 3, edge: false }, // Low: fewer bolts drawn, no edge, same damage
    reduced: { alpha: 0.6, lifeScale: 0.6, impact: false }, // reduce effects: quieter
    flash: { ms: 120, rgb: [150, 120, 255], shake: { ms: 140, intensity: 0.004 } },
    hud: {
      barWidth: 100,
      barHeight: 8,
      bottomInset: 34, // row bottom above the screen bottom; clears the dash text
      bgColor: 0x000000,
      bgAlpha: 0.5,
      outlineColor: 0xb9b0ff,
      fillColor: 0x7c4dff,
      readyColor: 0xe9e4ff,
      labelColor: '#b9b0ff',
      readyLabelColor: '#ffffff',
    },
  },
  // "Bullet time" — a dominant slow-motion of the whole arena on the climactic boss
  // kill. scale is the playback speed (0.3 = 30% speed); durationMs is real wall-clock.
  // See GameScene.triggerSlowMo().
  bulletTime: {
    scale: 0.3,
    durationMs: 1000,
  },
  // Hit-stop (AF-0237): a short freeze of the whole simulation (Clock and Arcade step)
  // on the big kills. Counted in game frames (updates), never wall-clock, so seeded
  // runs stay machine-independent. See src/hitStop.js. Off with Reduce effects, in the
  // tutorial and demo, on pause, at game over and while slow-mo owns time. It also
  // runs on Low quality: it is timing, not decoration.
  hitStop: {
    enabled: true,
    frames: 3, // 50 ms at 60 Hz
    kinds: ['tank', 'shielded', 'bomber', 'bossShield'],
    crowdWindowMs: 500, // more than crowdKills kills in this window: no stop
    crowdKills: 6,
    cooldownMs: 250, // scene time between two stops
    freezeWorldScale: 1e6, // Arcade timeScale while frozen (larger = slower; 0 would divide)
  },
  // Reduce effects (AF-0237, Save.settings.reduceEffects). See src/fx.js: every camera
  // shake, flash and the boss slow-mo goes through it. Hit-stop is off when reduced.
  fx: {
    reduced: {
      shakeScale: 0, // camera shake amplitude multiplier
      flashAlpha: 0.3, // flash strength (full is 1)
      flashDurationScale: 0.6,
      // The boss-kill slow-mo is skipped, not shortened: it dilates all of time for a
      // second, which is the effect people turn this setting on to avoid.
      slowMo: false,
    },
  },
  // Kill-burst particle pops (GameScene.spawnKillBurst): a short shower of small
  // colored shards at each non-boss kill. Count and size scale with the combo
  // multiplier so chained kills feel bigger. Pooled and capped to avoid leaks.
  kill: {
    burstBaseCount: 6, // shards emitted at combo x1
    burstPerCombo: 2, // extra shards per combo step above x1
    lifespanMs: 380, // shard lifetime
    speedMin: 80, // initial shard speed (px/s), min
    speedMax: 220, // initial shard speed (px/s), max
    shardSize: 3, // base shard square size (px) at combo x1
    shardSizePerCombo: 0.4, // extra px of size per combo step
    drag: 3.2, // per-second velocity damping factor
    maxShards: 140, // hard pool cap (object-leak guard)
    defaultColor: 0xe53935, // fallback shard tint when type has no entry
    // Per-type shard tint. Types with an explicit CFG color reuse it; sprite-only
    // types use an approximation of their art palette (tunable).
    shardColors: {
      swarmer: 0xe53935,
      'splitter-child': 0xb71c1c,
      dasher: 0x2e7d32,
      firecaster: 0xff7043,
      tank: 0x607d8b,
      splitter: 0x8e24aa,
      bomber: 0xff8a00,
      healer: 0x26c6da,
      summoner: 0x7e57c2,
      shielded: 0x90a4ae,
      teleporter: 0xab47bc,
      sniper: 0xc62828,
      egg: 0xc0ca33,
      slime: 0x7cb342,
    },
  },
  // Player-hit feedback (AF-0236, src/playerHitFx.js + GameScene). Decoration only:
  // no freeze, no timeScale, nothing random, no tint (Canvas draws it). Low quality
  // creates neither effect. `deathDelayMs` is endGame()'s wait before the menu (the
  // value it always had); the fatal beat must finish inside it.
  playerHitFx: {
    deathDelayMs: 400,
    // Non-fatal hit: four thin red strips on the canvas edges, drawn under the
    // enemies, player, HUD and touch controls so they can cover none of them.
    tick: {
      thickness: 10,
      maxThickness: 12,
      lifeMs: 140,
      alpha: 0.35,
      color: 0xff1744,
      depth: -10,
    },
    // Fatal hit (no Phoenix): a disc going white to red and a ring, on the player.
    fatal: {
      durationMs: 320,
      colorFrom: 0xffffff,
      colorTo: 0xff1744,
      flashStartRadius: 12,
      flashEndRadius: 40,
      flashAlpha: 0.85,
      ringStartRadius: 16,
      ringEndRadius: 72,
      ringAlpha: 0.9,
      ringWidth: 3,
      depth: 7.4,
    },
  },
  // Hit and kill FX (AF-0233, src/hitFx.js + GameScene). Decoration only, drawn
  // from fill colours and strokes (no tint, so Canvas shows it). Every effect owns
  // its pool and cap; none of it touches the kill shards (CFG.kill.maxShards).
  // Nothing here is random: spark angles are the source-to-enemy direction plus
  // the fixed offsets below, so the seeded stream is unchanged. Low quality
  // creates none of it.
  hitFx: {
    // One flash per fire event (not per pellet) at the bullet spawn point.
    muzzle: { max: 2, lifeMs: 50, color: 0xfff59d, radius: 7, alpha: 0.9 },
    // AF-0339: a short light silhouette fill (setTintFill; a white multiply tint is
    // the identity) on a non-lethal, non-boss hit. Per enemy: never within
    // minIntervalMs of the last (<= 3 per second), a re-hit never extends it,
    // skipped in any windup and with reduceEffects. The shielded front block keeps
    // its own grey tint. Photosensitivity limits: durationMs <= 50, minIntervalMs >= 333.
    enemyFlash: { color: 0xffffff, durationMs: 50, minIntervalMs: 340 },
    // Non-lethal hits on non-boss enemies.
    sparks: {
      maxSparks: 40, // hard pool cap
      perHit: 2,
      perHitCrowd: 1, // when more than crowdThreshold enemies are live
      crowdThreshold: 25,
      offsets: [-0.45, 0.45], // radians from the push direction, by spark index
      speed: 150, // px/s
      drag: 4, // per-second velocity damping
      lifeMs: 160,
      size: 3,
      color: 0xffee58,
    },
    // Heavy death: a kill of a non-boss enemy with maxHp > 1.
    ring: {
      max: 8,
      lifeMs: 140,
      startRadius: 6,
      endRadius: 30,
      alpha: 0.5,
      width: 2,
      color: 0xffffff,
    },
  },
  // Pixel explosions (AF-0364, src/explosion.js + GameScene). Decoration only: flat
  // fill squares and thin ring strokes (no tint, so Canvas draws them), below every
  // telegraph and enemy bullet (`depth` 3.4; aim lines and the boss telegraph are 3.8,
  // enemies 4, shots 4.5). Every shape stays inside the blast radius it is given
  // (bomber explosionRadius, Plasma aoeRadius, boss radius x bossScale), so the
  // picture is the damage area. Jitter is a local hash of position and a per-scene
  // counter (never Math.random), and time advances by frame delta, not the clock.
  explosion: {
    depth: 3.4,
    maxParticles: 160, // hard cap on live squares, all blasts together
    maxRings: 8,
    maxPerBlast: 60, // squares one blast may start
    // Counts are per px of radius, then scaled by `low` / `reduced` below.
    core: { count: 3, sizeFrac: 0.3, lifeMs: 150, colors: [0xfff8d6, 0xffe082] },
    fire: {
      perRadius: 0.4,
      size: [4, 9],
      lifeMs: [260, 480],
      reach: [0.3, 1],
      colors: [0xffd54f, 0xff8a3d, 0xd84315, 0x8d2d12],
    },
    smoke: {
      perRadius: 0.2,
      size: [6, 10],
      lifeMs: [500, 800],
      reach: [0.25, 0.85],
      delayMs: 80,
      alpha: 0.65,
      colors: [0x4a4046, 0x2b272c],
    },
    embers: {
      count: 5,
      size: [2, 3],
      lifeMs: [700, 1100],
      reach: [0.5, 0.95],
      colors: [0xffd54f, 0xff8a3d, 0xa33b1a],
    },
    // Thin rings: end radius is a fraction of the blast radius (the first is 1).
    rings: [
      { startRadius: 8, endFrac: 1, lifeMs: 220, width: 2, color: 0xfff3c4, alpha: 0.9 },
      { startRadius: 4, endFrac: 0.7, lifeMs: 170, width: 2, color: 0xff8a3d, alpha: 0.9 },
    ],
    // Low quality keeps a small core, a few fire squares and the outer ring.
    low: { fireScale: 0.35, smoke: false, embers: false, rings: 1 },
    // Reduce effects: half the squares, no embers, a dimmer core, the outer ring only.
    reduced: { countScale: 0.5, embers: false, coreAlpha: 0.5, rings: 1 },
    bossScale: 2.2, // boss death blast radius = CFG.boss.radius x this
    bossSatellites: [
      { delayMs: 140, angle: 0.9, distFrac: 0.6, radiusFrac: 0.55 },
      { delayMs: 280, angle: 3.6, distFrac: 0.55, radiusFrac: 0.5 },
    ],
  },
  // Light flashes (AF-0365, src/lightFlash.js + GameScene). A weak, soft additive glow
  // (ADD blend, a radial-gradient texture) at the muzzle and at blasts. Decoration only:
  // local (never wider than maxRadius, never full screen), drawn at `depth` under the
  // enemies (4), telegraphs (3.8+), enemy shots (4.5) and the explosion squares (3.4),
  // at most `maxPerSecond` starts per second over a rolling window of frame time (shots
  // may use `shotSlots` of them), its own pool cap, none on Low quality, no shots and a
  // dim short blast when effects are reduced. Nothing is random.
  lightFlash: {
    depth: 3.3,
    maxRadius: 130, // px, a hard upper bound for any glow
    maxGlows: 4, // live glows, all kinds
    maxPerSecond: 3,
    windowMs: 1000,
    shotSlots: 2, // of maxPerSecond; the last slot is kept for a blast
    canvasAlphaScale: 0.8, // Canvas draws ADD as 'lighter', slightly weaker
    shot: { color: 0xffe08a, radius: 44, alpha: 0.4, lifeMs: 120 },
    blast: { color: 0xffa94d, minRadius: 50, radiusScale: 1.5, alpha: 0.4, lifeMs: 300 },
    reduced: { alphaScale: 0.35, lifeScale: 0.6 },
  },
  // Bouncing shell casings (AF-0367, src/shell.js + GameScene.ejectShell). One small
  // flat casing per trigger pull (a shotgun, spread or twin-pulse pull is one, a burst
  // salvo one per shot), thrown sideways out of the gun, it hops and settles, rests, then
  // fades. Only weapons that fire a solid round eject one (`weapons`): the sniper laser,
  // beam, plasma and boomerang have no casing. A casing is a 6x3 flat rectangle in cool
  // periwinkle with a dark edge, never gold (coin), pink (gift), orange or red (enemy
  // shots) or grey-dark (player bullet); `test/shell.test.js` measures it. Depth -5 sits
  // above the splats (-11) and the red edge strips (-10) and below the coins (0), the
  // puddle (2.5), telegraphs (3.x), enemies (4), every shot and the player (5), so a
  // casing can never cover a pickup or a warning. Ages and motion advance by frame delta
  // (no scene-clock deadline) and the jitter is a local hash, never Math.random.
  shell: {
    depth: -5,
    weapons: ['pistol', 'burst', 'shotgun', 'spread', 'rapid', 'twin-pulse'],
    sizeScale: { shotgun: 1.4 }, // a shotgun shell is fatter; default 1
    width: 6,
    height: 3,
    color: 0xb4beff,
    edgeColor: 0x3949ab,
    alpha: 0.95,
    maxShells: 20,
    lifeMs: 4000,
    fadeMs: 1000,
    eject: {
      angleDeg: 105, // from the aim direction, to the player's right side
      angleJitterDeg: 18,
      speed: [50, 95], // px/s along the floor
      height: 18, // px above the floor where it leaves the gun
      lift: [50, 90], // px/s upward
      floorOffsetY: 10, // the floor under the gun is this far below the player centre
      muzzle: 10, // px along the aim from the player centre
    },
    gravity: 330, // px/s^2
    bounce: 0.5, // of the landing speed
    settleSpeed: 30, // a landing slower than this (px/s) stops the hop
    groundFriction: 0.5, // of the floor speed, each landing
    spin: [9, 15], // rad/s while in the air
    maxStepMs: 50, // a long frame is split, not skipped
    inset: 6, // stays this far inside the arena
    // Low keeps a few, quickly gone. Reduce effects (a motion setting) keeps it calm:
    // fewer, and they drop and lie still with no hop and no spin.
    low: { maxShells: 6, lifeMs: 2000, fadeMs: 500 },
    reduced: { maxShells: 10 },
    // Every colour a casing must stay clear of (redmean distance, see splat.js).
    minPickupDistance: 70,
    pickupColors: {
      coin: 0xffd54f,
      gift: 0xff80ab,
      shield: 0x40c4ff,
      playerBullet: 0x37474f,
      playerBulletBoss: 0xfff3b0,
      enemyShot: 0xff7043,
      bossFireball: 0xff8a00,
      dotField: 0xff1744,
      weakPoint: 0xffeb3b,
    },
  },
  // Colour splats (AF-0366, src/splat.js + GameScene). Bright paint where an enemy dies,
  // one colour per type, never blood red. Decoration only, and never a hazard look:
  // irregular flat squares with no outline at alpha `alpha` (the poison puddle is one
  // round disc at 0.45 with a cream ring, the boss dot field and gravity well are
  // round too). Drawn at `depth` -11: above the arena backgrounds (-20, -19) and below
  // everything else, the red edge strips (-10), coins (0), the puddle (2.5), telegraphs, enemies, shots and the
  // player. Fades by frame delta over the last `fadeMs` of `lifeMs`; oldest is
  // recycled at the cap. Jitter is a local hash (never Math.random). The boss leaves
  // none (its death already has the big blast and the hell floor is a boss-only look).
  splat: {
    depth: -11,
    lifeMs: 7000,
    fadeMs: 2000,
    alpha: 0.7,
    maxSplats: 40,
    lumps: 7, // central lumps, each a flat plus shape of two squares
    drops: 4, // small satellite squares
    defaultRadius: 20,
    // Bigger bodies leave a bigger splat. Nothing reaches the puddle's 34 px disc.
    radii: { tank: 26, summoner: 24, shielded: 24, egg: 18, swarmer: 16, 'splitter-child': 14 },
    // Colours are tuned away from every hazard and telegraph colour (test/splat.test.js
    // measures it): no reds, no lime or yellow-green, no orange or gold, no grey.
    colors: {
      swarmer: 0xff3fd0,
      'splitter-child': 0xd080ff,
      splitter: 0xd500f9,
      dasher: 0x00bfa5,
      firecaster: 0x2979ff,
      tank: 0x651fff,
      bomber: 0x00e5ff,
      healer: 0xb388ff,
      summoner: 0x3d5afe,
      shielded: 0x8c9eff,
      teleporter: 0x7c4dff,
      sniper: 0x00b8d4,
      egg: 0x9c6bff,
      slime: 0x1de9b6,
    },
    defaultColor: 0x00e5ff,
    // Low quality keeps a few small ones; reduce effects keeps them (no motion, no flash)
    // but fewer and paler.
    low: { maxSplats: 10, lumps: 4, drops: 0 },
    reduced: { maxSplats: 20, alphaScale: 0.85 },
    // A splat must stay at least this far (redmean distance, 0 to ~765) from every
    // hazard colour, and outside the red hues.
    minHazardDistance: 90,
    hazardColors: {
      poisonFill: 0xb2ff2e,
      poisonStroke: 0xfff9c4,
      bossFireball: 0xff8a00,
      fireballCore: 0xfff176,
      dotField: 0xff1744,
      dotFieldRim: 0xff5252,
      gravityWell: 0x9e9e9e,
      gravityRim: 0xcfcfcf,
      gravityCore: 0xbdbdbd,
      healZone: 0x69f0ae,
      teleportFlash: 0xab47bc,
      shieldRing: 0x40c4ff,
      shieldRingLight: 0x80d8ff,
      weakPoint: 0xffeb3b,
      blast: 0xffd54f,
      bulletBoss: 0xfff3b0,
      giftPickup: 0xff80ab,
      bossPlayerRim: 0xff9af2,
    },
  },
  // In-game pause menu (GameScene.buildPauseMenu): Resume / Restart / Settings /
  // Quit, navigable by keyboard, mouse, and touch.
  pause: {
    buttonWidth: 240,
    buttonHeight: 46,
    buttonGap: 14,
    titleOffsetY: -150, // title center-y relative to canvas center
    firstButtonOffsetY: -68, // first button top relative to canvas center
    backdropAlpha: 0.66,
    depth: 1400,
    accent: 0x69f0ae, // selected caret / border accent (matches menu START)
  },
  arena: {
    width: 800,
    height: 600,
    enemyInset: 40, // range-holding enemies outside the arena rect inset by this are steered back in
  },
  coin: {
    radius: 4,
    bigRadius: 13, // large boss-reward coin (carries a value > 1)
    color: 0xffd54f,
    dropSpeed: 60,
    magnetRadius: 180,
    magnetSpeed: 430,
    gravityRadiusMult: 1.7,
    gravitySpeed: 90,
    gravityTurn: 0.045,
    magnetTurn: 0.18,
    drag: 0.9,
    maxSpeed: 520,
    lifetimeMs: 5000, // small kill-drop coins despawn after this if uncollected
    warnLastMs: 1200, // blink the coin during the last part of its life before despawn
    // Coin pickup pitch chain (AF-0234, src/comboFx.js). A `coin` pickup within
    // windowMs of the previous one raises the pitch one step (stepRate), capped
    // at maxRate; a longer gap resets it. `coinBig` is never pitched. The glint is
    // a short fill-circle flash at the pickup point (none in Low quality).
    chainPitch: {
      windowMs: 400,
      stepRate: 0.06,
      maxRate: 1.5,
      glint: { max: 6, lifeMs: 120, startRadius: 4, endRadius: 11, color: 0xfff59d, alpha: 0.85 },
    },
  },
  store: {
    waveClearBase: 25,
    waveClearPerWave: 10,
    coinDropPerKillBase: 1,
  },
  gift: {
    spawnDelayMinMs: 45000,
    spawnDelayMaxMs: 90000,
    lifetimeMs: 6000,
    warnLastMs: 1500,
    radius: 13,
    color: 0xff80ab,
    edgePadding: 60,
    durationMs: 30000,
  },
  shieldBonus: {
    spawnDelayMinMs: 60000,
    spawnDelayMaxMs: 120000,
    lifetimeMs: 6000,
    warnLastMs: 1500,
    outerRadius: 14,
    innerRadius: 6,
    color: 0xffd54f,
    edgePadding: 60,
    durationMs: 20000,
    maxHits: 5,
    coinsPerUnusedHit: 30, // coins awarded per unused hit when a pickup shield ends
    ringColor: 0xffd54f,
    ringWidth: 3,
    ringRadiusPad: 6,
  },
};
