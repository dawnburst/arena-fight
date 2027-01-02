# Arena Fight — Codebase Overview & Implementation State

> Self-contained context dump for the Arena Fight browser game. Load this into any LLM and it should have enough to continue development without reading source files.
>
> Companion docs in the repo: `plan-game.md` (original Phase 1 design plan), `plan-store.md` (store/meta-progression plan), `README.md` (player-facing summary). This document supersedes both — it describes what is actually implemented today.

---

## Current update note — 2026-06-20

Recent implementation has moved beyond the original Phase 1 notes below:

- The game now boots through `IntroScene`, using `public/assets/intro/intro.png`, then transitions to `MainMenuScene`. While a preload is in flight on a cold cache, `IntroScene` (~10 MB of art + music), `MainMenuScene` (~7 MB) and `GameScene` (~16 MB) each show a "LOADING... N%" bar via `attachLoadingIndicator` (in `src/scenes/sceneUtils.js`, called once at the end of each `preload()`: only when files are queued and after a 150 ms delay, destroyed on loader `complete` or scene SHUTDOWN).
- `MainMenuScene` is the only menu flow and also renders game-over details after death. **Boss checkpoints:** when `Save.getCheckpointWave() > 0` it shows **CONTINUE** (resume at `checkpointWave + 1`) and **NEW GAME** (fresh wave-1 run, keeps the checkpoint) instead of a single START/RETRY; the death screen surfaces "You'll continue from Wave N". The start wave is threaded to `GameScene` via `scene.start('GameScene', { startWave })` and through `LoadoutScene`'s START (`GameScene.create` reads `data.startWave`, defaulting to 1).
- Music is loaded from `public/assets/music/retro_game_music.mp3` (normal soundtrack) and `public/assets/music/boss_battle_music.mp3` (boss soundtrack) through `src/audio.js`.
- Boss waves swap to the intense boss track: `GameScene.startBossWave()` calls `enterBossMusic(scene)` (cross-fades the normal track out, the boss track in) and every boss-end path resolves back via `exitBossMusic(scene)` — `teardownBossState()` (boss death + the `jumpToWave` cheat), `endGame()` (player death mid-boss), and the scene `SHUTDOWN` handler. The music manager (registry singleton in `src/audio.js`) tracks a `bossMode` flag so `syncMusic`/the music toggle keep the correct track audible and obey `musicEnabled`/`musicVolume`; only one track plays at a time. `musicReady(scene)` is true only when both MP3s are cached; if either download failed, `getMusicManager` returns `null` (and registers nothing, so a later scene's `preloadMusic` retry can still create it) and `syncMusic`/`enterBossMusic`/`exitBossMusic` no-op — the game runs silent instead of blanking at boot. The Suno generation prompt for the boss track is in `plan_docs/ui_ux_top20_prompts/ui_ux_task16.md`.
- Boss waves also swap the arena field to a hostile **"hell arena"** background in lockstep with the boss music. `startBossWave()` calls `enterBossBackground()` (cross-fades a `hell-arena.png` overlay in over the player's selected background across `CFG.boss.transitionMs`) and every boss-end path calls `exitBossBackground()` next to `exitBossMusic` — `teardownBossState()`, `endGame()`, and the `SHUTDOWN` handler (immediate, no fade). A `this.bossBackgroundActive` flag mirrors the music `bossMode`; `handleResize()` cover-fits whichever backgrounds are live. The hell background is the `BOSS_BACKGROUND` export in `src/backgrounds.js` (kept out of the Settings picker), loaded in `GameScene.preload()`. While the flag is set, standard player bullets use `CFG.bullet.bossColor` (light) instead of `CFG.bullet.color` so fire stays readable over the dark floor; AoE/boomerang bullets keep their own colour. While the flag is set the player also gets a hard-pixel **rim** (`src/playerRim.js`, tuned by `CFG.boss.playerRim` `{ enabled, color, thickness }`): eight flat-colour silhouette copies of the current player frame, offset `thickness` px in the 8 compass directions behind the sprite and re-synced each `updatePlayerVisuals()`. The silhouette is a cached canvas texture (source-in fill), so it renders the same under WebGL and Canvas (no preFX glow, no tintFill). `enterBossBackground()` shows it and `exitBossBackground()` (hence `teardownBossState`, `endGame`, `SHUTDOWN`) removes it; its colour is deliberately distinct from the shield ring, `CFG.bullet.bossColor` and the weak points. The generation prompt is in `plan_docs/boss-retro-art-prompts.md`. **Boss plate and emblems (AF-0252):** `public/assets/ui/boss-plate.png` (480x80 iron plate with an emblem socket) and `boss-emblems.png` (480x48, ten 48x48 frames) are loaded by `src/bossPlate.js` (`preloadBossPlate`). The boss banner (`showWaveBanner(..., emblemId)`) is drawn on the plate (three slices, 60 px high, at least 360 wide, widened and clamped to x 92..width-98 so the long final-boss text fits and Score/Combo stay clear) with the variant's 48 px emblem in the socket, found by `variant.id` (`bossEmblemFrame`), and both ride the text's alpha tween; a 24 px emblem sits left of the boss-bar name for the whole fight (`showBossBar`, removed in `hideBossBar`/`teardownBossState`, `endGame` and `SHUTDOWN`; the fading plate is dropped when the bar shows, so it never overlaps the bar). No tint, nothing quality-gated; with either file missing the banner is text-only and the bar name plain. Test: `test/bossPlate.test.js`; probe `scripts/probe/boss-plate-shots.mjs`.
- Sound effects are loaded from `public/assets/sounds/*.wav` through `src/audio.js` (the `SFX` map) and played via `playSfx(scene, id)`. Gameplay cues (enemy hit/death, boss hit/spawn/phase/defeat, player hit, shield block, dash ready, combo up/break, big coin, mod grant, shield pickup, wave start/clear, game start) fire from `GameScene`; UI cues (`uiMove`/`uiConfirm`/`uiCancel`, `purchase`/`purchaseFail`) fire from the menu, store, loadout, settings, and monsters scenes (each calls `preloadSfx` in `preload`). Generation prompts and target durations are in `plan_docs/sound-effects-prompts.md`.
- Music settings persist in `Save.settings` as `musicEnabled` and `musicVolume`.
- Sound-effect settings persist in `Save.settings` as `sfxEnabled` and `sfxVolume`.
- `SettingsScene` controls arena background, music on/off and volume, sound-effect on/off and volume, the touch-controls mode (Auto / On / Off), the fullscreen toggle (On / Off), the quality setting (Auto / High / Low, `Q`, in the header), the effects setting (Full / Reduced, `E`, in the header left of QUALITY) and, on desktop only, the **CONTROLS: MOUSE / KEYS** row (`K`, header, above QUALITY; hidden in touch mode). Volume keys: `+`/`=` and `-`/`_` step music volume, `[` / `]` (or the physical bracket keys) step SFX volume, 0.05 per press, clamped 0..1; the key-to-action mapping is the pure `volumeKeyAction` in `src/scenes/settingsKeys.js`, and desktop (non-touch) shows small `+/-` and `[/]` labels right of the sliders.
- Touch/mobile mode persists in `Save.settings` as `touchControls` (`'auto' | 'on' | 'off'`); resolved at boot by `src/input/touchMode.js`.
- **Reduce effects and hit-stop** (`src/fx.js`, `src/hitStop.js`, AF-0237): `Save.settings.reduceEffects` is an optional field (default false; Settings row **EFFECTS: FULL / REDUCED**, key `E`; `?reduceEffects=1|0` overrides it for one page and is never stored) is read through `src/fx.js`. Every `cameras.main.shake`/`flash` in `GameScene` goes through `shakeCamera`/`flashCamera` (`cameraShake`/`cameraFlash`): reduced means shake amplitude 0 (`CFG.fx.reduced.shakeScale`), flashes at `flashAlpha` 0.3 and 0.6x as long, the boss-kill slow-mo skipped (only the dimmed flash stays) and no hit-stop. Small decorations (hit sparks, rings, combo pop, edge tick, boss weak-point cues) stay. Hit-stop (`src/hitStop.js`, `CFG.hitStop`) freezes the simulation (`time.timeScale` 0, Arcade `world.timeScale` `freezeWorldScale`) for `frames` game updates (counted in `update`, never wall-clock) on tank, shielded and bomber kills and a boss shield break; it is skipped for more than `crowdKills` kills in `crowdWindowMs`, within `cooldownMs` of the last stop, in the demo and tutorial, while paused, over or in slow-mo, and it also runs on Low quality (it is timing, not decoration). The scales are saved at the start and restored exactly by `step()` or by `cancelSlowMo()`, which every pause, game-over, exit, slow-mo and shutdown path calls, so time is never left at 0. New shakes and flashes must use the two helpers. `AF_PLAY_QUERY=reduceEffects=1 npm run play:smoke` runs the play harness with the setting on (`AF_PLAY_QUERY` appends URL parameters to bot sessions).
- **Quality** (`src/quality.js`, AF-0226) persists as the optional `Save.settings.quality` (`'auto' | 'high' | 'low'`; an unknown value reads as auto); `?quality=` overrides it for one page and is never stored. Low drops decoration only: kill-burst shards are capped at `CFG.quality.low.shardsPerKill`, no boss muzzle flash or death rings, and the boss background swaps without a cross-fade. It draws the same random numbers as High, so gameplay is the same. Auto is low on the Canvas renderer, or once frame times say the machine is slow (`CFG.quality.detect`: 3 of the last 5 one-second windows either average under 24 fps or spend more than a quarter of their time in frames over 75 ms). It reads raw animation-frame timestamps while GameScene is running and unpaused, ignores frames over 900 ms and the first second after any break, and stays low until the page is reloaded or the setting changes.
- **Hit and kill FX** (AF-0233, `src/hitFx.js` helpers + `GameScene.spawnMuzzleFlash/spawnHitSparks/spawnDeathRing/updateHitFx`, tuned by `CFG.hitFx`): a muzzle flash per fire event (not per pellet, hitscan weapons excluded), 2 sparks (1 above `crowdThreshold` live enemies) on every non-lethal hit of a non-boss enemy, and one expanding ring when a non-boss enemy with `maxHp > 1` dies. Each has its own small pool and cap (flash 2, sparks 40, rings 8), separate from `killShards`, so a kill never loses shards. Drawn from fills and strokes only (no tint, so Canvas shows it), nothing random (spark angles are the source-to-enemy direction plus fixed offsets), advanced by `updateHitFx` after the paused guard and destroyed on SHUTDOWN. Low quality creates none of it. The play harness summary reports the peak live FX count (`snapshotForTests().fx.peak`). **Enemy hit flash** (AF-0339, `CFG.hitFx.enemyFlash` `{ color, durationMs, minIntervalMs }`, `GameScene.flashEnemyFill`): a non-lethal, non-boss, not front-blocked hit draws a light `setTintFill(color)` silhouette for `durationMs` (<= 50), then `applyDamageTint` restores the look (a white multiply tint is the identity, so the old flash showed nothing). Per enemy at most one flash per `minIntervalMs` (>= 333, so <= 3 per second); a hit inside the flash or the interval does nothing, so it is never extended or restarted. Skipped while the enemy is in a windup (`windupEndsAt` for dasher, firecaster, teleporter; `explodingAt` for the bomber), with reduce effects (`?reduceEffects=1` or the setting), and it does not depend on Quality. Nothing random. The shielded front-block flash (grey `0xb0bec5` tint, 90 ms) is unchanged. Tests: `e2e/enemyHitFlash.spec.js`; the `hitFlash` test event and `control.foes()` `fill` field report it, `spawnFoe` takes `{ hp }`.
- **Combo milestones and coin-chain audio** (AF-0234, `src/comboFx.js` helpers + `GameScene.comboStepFeedback/popComboText/flashComboBreak/playCoinChain/spawnCoinGlint`, tuned by `CFG.combo.milestones` and `CFG.coin.chainPitch`): `killEnemyScoring` no longer plays `comboUp` on every step. Up to `effectScaleCap` (8) each step plays it at most once per `sfxMinGapMs` (100); above it only the milestones x5/10/20/30/40/50 play, at a rising pitch, and each pops the HUD combo text (scale 1.4 to 1 over 200 ms, origin right-middle so it stays in the combo line). A lost combo turns the text red for 300 ms with `setColor` (never a tint, so Canvas shows it). `coin` pickups within 400 ms of the last raise the pitch one step (cap 1.5x, reset after the gap; `coinBig` and tutorial coins are plain) and spawn a 120 ms fill-circle glint (pool of 6). `playSfx(scene, id, volumeMult, rate)` gained the optional `rate`. The sounds and the red break colour always run; the pop and the glint do not exist in Low quality. Tweens and the timer follow the scene clock (frozen on pause); `updateCoinGlints` runs after the paused guard; all is torn down on SHUTDOWN. Nothing is random, and score, coin values, magnet and combo timing are unchanged. `snapshotForTests().comboFx` reports scale, colour, pops, breaks, glints and `sfx {steps, played}` (steps = what the old rule played); the play harness result carries it as `comboSfx`.
- **Kill messages** (AF-0368, `src/killMessage.js` + `GameScene.noteKillMessage/showKillMessage/placeKillMessage/updateKillMessage`, tuned by `CFG.killMessage`): fast kills show **DOUBLE! / TRIPLE! / AWESOME! / UNSTOPPABLE! / LEGENDARY!** (2 / 3 / 5 / 8 / 12 kills). A streak counts kills and every kill re-arms a 1100 ms window; a longer gap starts again at 1; each tier shows once per streak and a higher tier replaces the lower one (one `Text`, one message at a time; held 1000 ms, fades over 350 ms). **Not the AF-0234 milestones:** those trigger on the combo count (which survives a 2.5 s lull) and pop the small HUD `Combo: xN` line top-right; kill messages trigger on the speed of kills and are a separate large coloured, outlined text in the middle of the arena. Placement: two slot centres from `this.scale` (`arenaW/arenaH`), upper at y 128 (below the boss bar, its name and the wave banner; between the MENU and Combo/"N left" columns) and lower at `arenaH - 130` (above the dash text); the text goes to the upper slot unless the player sprite or a touch control (rest hints, DASH, SW, pause) is in the way, then the lower one, and moves only when its slot becomes blocked. `layoutHud` re-places it on resize. It is hidden while paused (under the pause menu) and on game over, and is not shown in the demo or tutorial. Time is game time: the window and the text's age add the frame delta times `time.timeScale` (a frame adds at most `maxStepMs`), in `update` after the hit-stop/pause guards, never `time.now + X` or a `delayedCall`, so pause and hit-stop hold them. Low quality keeps the words, colour and outline and drops the drop shadow and the scale pop; Reduce effects drops the pop (static text). Text colour and stroke only (no `setTint`, so Canvas shows it). No sound, no random, no save change; score, damage and spawns are untouched. `snapshotForTests().killMessage` reports text, slot, bounds and the bounds of the HUD pieces it must clear. Tests: `test/killMessage.test.js`, `e2e/killMessage.spec.js`, the crawl state `game-kill-message`; probe `scripts/probe/kill-message-shots.mjs`.
- **Player-hit feedback** (AF-0236, `src/playerHitFx.js` helpers + `GameScene.playerHitConfirm/spawnHitTick/updatePlayerHitFx/spawnFatalBeat`, tuned by `CFG.playerHitFx`): both damage paths (`damagePlayer` and `onPlayerHitEnemy`) call `playerHitConfirm()` after the shake. A non-fatal hit shows four red edge strips (primitive rectangles, 10 px thick, cap 12, alpha 0.35, 140 ms) at depth -10, above only the background, so they cannot hide an enemy or cover the HUD or the touch controls; `updatePlayerHitFx` advances them after the paused guard. A hit the shield absorbs, a Phoenix revive, the demo and the tutorial show nothing. A fatal hit (no Phoenix charge) shows a white-to-red disc and ring on the player (320 ms), driven by a scene tween because `update()` returns early on `gameOver`; it ends inside `endGame`'s wait, now `CFG.playerHitFx.deathDelayMs` (400, unchanged). No freeze, no timeScale write, nothing random, no tint. Low quality creates neither. Torn down on SHUTDOWN. `snapshotForTests().playerHitFx` reports the live state; the e2e hooks `control.grantShield` and `control.setPhoenixCharges` set up the absorbed and revived cases.
- **Pixel explosions** (AF-0364, `src/explosion.js` + `GameScene.spawnExplosion/spawnBossExplosion/updateExplosions`, tuned by `CFG.explosion`): bomber blasts (`CFG.bomber.explosionRadius`), Plasma splashes (`aoeRadius`) and the boss death (`CFG.boss.radius x bossScale`, plus two smaller delayed satellite blasts) replace the old flat orange circles; later the barrels (AF-0369) reuse `spawnExplosion(x, y, radius)`. Layers: a hot core (3 squares, 150 ms), fire squares (white-yellow to orange to red, 260-480 ms), dark smoke squares (start 80 ms late, 500-800 ms), 5 slow embers (0.7-1.1 s) and two thin rings (outer one ends exactly on the radius). Every shape ends inside the radius it is given (`blastExtent`, unit and e2e tested), so the picture is the damage area. Caps: 60 squares per blast, 160 live squares and 8 rings in all (pooled rectangles and circle strokes, flat fills, no tint, so Canvas draws them), drawn at depth 3.4, below aim lines and telegraphs (3.8+), enemies (4) and enemy shots (4.5). Low quality keeps 1 core square, about a third of the fire and the outer ring (no smoke, no embers); reduce effects halves the squares, drops embers and the inner ring and dims the core (no shake, flash or slow-mo is added). Jitter is a local hash of position and a per-scene blast counter through a small mulberry32 generator (`hashSeed`, `makeJitter`), never `Math.random` or Phaser RND, so `play:smoke` is unchanged; positions are closed-form functions of age, advanced by frame `delta` in `updateExplosions` (no scene-clock deadline, so AF-0353 has nothing to convert). Damage, speed, spawns and score are untouched. `snapshotForTests().explosionFx` reports `{ particles, rings, peak, blasts, extent }`; the e2e hook `control.plasmaHit()` fires a real Plasma hit on the first staged enemy. Tests: `test/explosion.test.js`, `e2e/explosion.spec.js`.
- **Light flashes** (AF-0365, `src/lightFlash.js` + `GameScene.initLightFlashes/spawnLightFlash/updateLightFlashes`, tuned by `CFG.lightFlash`): a soft additive glow (pooled `Image`, cached radial-gradient canvas texture `light-glow-<hex>`, `ADD` blend, alpha x0.8 on Canvas) at the player muzzle and at blasts (hooked into `spawnExplosion`, delay 0 only). `createFlashLimiter` is the global 3-per-second rolling window on the scene's frame-delta clock (shots get 2 of the 3 slots), `planFlash` gives size/alpha/life or null (Low: null; reduce: no shots, dim and short blasts), `flashFrame` the fade. Cap 4 live glows, radius <= 130, depth 3.3 (below telegraphs and enemy shots). `snapshotForTests().lightFx` reports `{ live, peak, started, denied, maxRadius, inWindow }`; e2e hook `control.fireShots(n)`. Tests: `test/lightFlash.test.js`, `e2e/lightFlash.spec.js`.
- **Colour splats** (AF-0366, `src/splat.js`, `CFG.splat`, `GameScene.initSplats/spawnSplat/updateSplats`): bright flat paint where a non-boss enemy dies, one colour per type (`CFG.splat.colors`: pinks, violets, blues, teals; never a red hue, no lime/yellow-green, orange, gold or grey). One pooled `Graphics` per splat, drawn once from flat squares (plus-shaped lumps and small drops, no outline, alpha 0.7, at most about 25 px across) and faded through the object alpha by frame delta over the last 2 s of a 7 s life (no scene-clock deadline, no tint, so Canvas draws it). It must never read as a hazard: the poison puddle is one round lime disc (0.45 alpha, 34 px, cream ring), so `test/splat.test.js` checks every colour against `CFG.splat.hazardColors` (puddle, fireball, dot field, gravity well, heal zone, teleport flash, shield, weak point, blast) with a redmean distance >= `minHazardDistance` and rejects red hues. Depth `CFG.splat.depth` = -11: above the arena backgrounds (-20/-19), below everything else including the red edge strips (-10) (coins are depth 0, the puddle 2.5, telegraphs 3.x, enemies 4). Cap 40 live (oldest recycled); Low keeps 10 small ones; reduce effects keeps 20 paler ones (still decoration, no motion or flash). The boss leaves none. Jitter is `hashSeed`/`makeJitter` from `src/explosion.js` (position + counter), never `Math.random`. `state.splatFx` exposes the live splats to e2e. Screenshots: `scripts/probe/splat-shots.mjs`.
- **Shell casings** (AF-0367, `src/shell.js`, `CFG.shell`, `GameScene.initShells/ejectShell/updateShells`): one small casing per trigger pull, thrown out to the player's right of the aim, hopping twice and settling, then fading. `ejectShell()` is called once next to `spawnMuzzleFlash()` in `handleFire` (plain branch, after the loop over the pellet angles) and in `fireWeaponShot` (the burst path, so one per salvo shot): a shotgun, spread or twin-pulse pull is one, never per pellet, and never inside `fireBullet`. Only `CFG.shell.weapons` eject one (pistol, burst, shotgun, spread, rapid, twin-pulse); the sniper laser (hitscan), beam, plasma and boomerang are energy or thrown weapons with no casing. Motion is 2.5D (floor x/y plus height z; gravity 330, bounce 0.5, floor speed halved per landing, rest below 30 px/s) stepped by the frame delta (`stepShell`, steps of at most 50 ms) and the alpha fades linearly over the last 1 s of a 4 s life: no scene-clock deadline, no tween, no `Math.random` (throw jitter is `hashSeed`/`makeJitter` from `explosion.js`, position + counter). Pooled flat `rectangle`s (6x3 px, 8x4 for a shotgun shell, sized with `setSize` because `setDisplaySize` would scale the 1 px edge; fill `0xb4beff` periwinkle, edge `0x3949ab`, no tint, so Canvas draws it). It is never gold (coin), pink (gift), cyan (shield), orange or red (enemy shots) or dark grey (player bullet): `test/shell.test.js` measures the colour against `CFG.shell.pickupColors` and the splat hazard colours. Depth `CFG.shell.depth` = -5: above the splats (-11) and the red edge strips (-10), below the coins (0), puddle (2.5), telegraphs (3.x), enemies (4), all shots and the player (5), so a casing never covers a pickup or a warning. Cap 20 live (a new casing is skipped at the cap); Low keeps 6 that live 2 s; reduce effects keeps 10 that drop once and lie still (no hop, no spin: it is motion). Stays inside the arena (6 px inset). `state.shellFx` exposes them to e2e (`e2e/shell.spec.js`); screenshots: `scripts/probe/shell-shots.mjs`. Step dust (the other half of AF-0367) is not built yet; it waits for the walk steps (AF-0352).
- **Super power** (AF-0370, `src/superPower.js`, `CFG.superPower`, `GameScene.initSuperPower/chargeSuperPower/releaseSuperPower/updateSuperPower`): a run-local bar filled by kills (`killsToFill` 25; boss kills count, storm kills do not) that releases a lightning storm. It is shown at the bottom centre above the dash text (POWER label, bar, `READY [E]` or `READY` on touch; laid out from `this.scale` in `layoutPowerHud`, called from `layoutHud`) and is not saved: no save field, no localStorage key; it starts empty in every run and `endGame` empties it. Key **E** releases it (Q is the AZERTY move-left key, so it was not free; the key is read in `onKeyDown`, ignored while paused or in the cheat prompt, and kept as a request until the next simulated frame). Touch: a **ZAP** button (`CFG.touch.powerRadiusCss` 32, `TouchControls.powerBtn`, `consumePower`, `setPowerReady`) stacked above SW in the left column (beside SW on a short phone, so it stays under the HP/score column), dimmed like DASH cooling until the bar is full, and part of `isOccluded`. The storm strikes the nearest live enemies within `radius` 300 of the player (`pickTargets`: nearest first, ties by list order, up to `maxTargets` 8, a boss in range always included; decoys and missiles are skipped); with nothing in range it does nothing and the bar stays full. Each target takes `damage` 6 through `damageEnemy` (so kills score normally; a shielded enemy is hit from behind, so the front does not block it); a boss takes a flat `boss.damage` 4 through `damageBoss(..., weak=false)` at most `boss.maxBolts` 3 times, never a weak-point multiplier. A bomber the storm kills never hurts the player (`stormStriking` switches off its blast's player damage). Bolts are staggered by `staggerMs` 70 as negative ages counted by frame delta (game time), so pause, hit-stop, the tutorial freeze and game over freeze the storm; `updateSuperPower` runs after those early returns. No `time.now + X`, `delayedCall` or tween, no `Math.random`: a bolt's shape is `hashSeed`/`makeJitter` of position and a counter. Visuals are pooled flat Graphics squares (violet edge `0x6a3df0`, pale core `0xe9e4ff`, no tint, so Canvas draws them; checked against the splat hazard and shell pickup colours in `test/superPower.test.js`), depth 6.5 (above enemies and shots, below the HUD), cap 8; Low draws at most 3 bolts without the edge; reduce effects dims them, shortens them and drops the impact plus; gameplay damage is identical in all three. The release makes one `flashCamera` and one `shakeCamera` (so under 3 flashes a second, and the helpers apply reduce effects) and plays the `bossPhase` sound. Off in the tutorial and the Monsters demo (`superPowerOn()`), and bot sessions never release it (the harness runtime has no power input), so `play:smoke` is unchanged. Test hooks: `control.fillPower()`, `control.releasePower()`, `testInput.power` (one-shot), `state.powerFx`. Tests: `test/superPower.test.js`, `test/touchControlsPower.test.js`, `e2e/superPower.spec.js`; screenshots: `scripts/probe/power-shots.mjs`. The OQ-015 defaults (25 kills, empties at run end, capped boss damage) are not yet confirmed by the owner.
- **Boss hit confirmation** (AF-0235, `src/bossHitFx.js` helpers + `GameScene.bossHitConfirm/spawnBossPain/spawnBossWeakRing/spawnBossMarker/updateBossHitFx`, tuned by `CFG.boss.hitFx`): `damageBoss` passes the hit kind to `bossHitFx`, which keeps its colour spark and adds one cue. A body hit with the shield down shows one red ellipse (alpha 0.35, 90 ms; a new hit restarts it). A weak-point hit shows a larger ring (white with a black outline, 2 pooled) plus `x{CFG.boss.weakPoint.damageMult}` text (pool of 4, at most one per 150 ms, clamped inside the canvas and below the boss bar and name label). A shielded non-weak hit shows neither; phase changes add nothing. Primitives and Text colour only (no tint, so Canvas shows it), nothing random, advanced by `updateBossHitFx` after the paused guard and destroyed on SHUTDOWN. Low quality draws no ellipse or ring; the text stays, capped at 2. Damage, shield and phase arithmetic are untouched. `snapshotForTests().bossFx` reports the live counts, and the e2e hook `control.hitBoss(kind)` forces a `weak`, `body` or `shield` hit (the `laserAtNode` hook fires a real Sniper laser through the first node, AF-0162).
- Achievements are tiered (`src/achievements.js`): tiered entries declare ascending `tiers` targets + a `progress(ctx)` evaluator (one unlockable id per tier, `<id>-N`), boolean entries declare `check(ctx)` + `points`. Tier metals carry points (Bronze 10 / Silver 25 / Gold 50 / Diamond 100). `evaluateAchievements(ctx, unlockedIds)` returns newly-passing ids; helpers `tierProgress`, `unlockedPoints`, `bestUnlock`, `playerLevel` drive the UI. `AchievementsScene` (reached via the menu **ACHIEVEMENTS** button / `A`) is a category-tabbed grid of badge tiles — full colour when unlocked, grey-tinted while locked — with a tap-to-open detail popup showing a `current/target` progress bar. Badges are PNGs at `public/assets/achievements/<tierId>.png`; `sceneUtils.addBadge`/`applyBadgeState` render them (with a drawn-medallion fallback when a PNG is missing). `MainMenuScene` adds a "Best" showcase (Best Wave / Best Score / Bosses Defeated, rarest badge, achievement level/points) and a grey→colour badge reveal for new unlocks at game over. `Save.achievements` is still an array of ids; the `v3 → v4` migration (`CURRENT_VERSION = 6`) remaps the old flat ids to tiers (recomputed from lifetime stats). `CFG.achievements.pointsPerLevel` tunes the points→level curve.
- Static generated assets live under `public/assets/...`; Phaser code resolves them through `src/assetPath.js` so builds work at `/arena-fight/` on GitHub Pages. Windows `*:Zone.Identifier` sidecars are ignored.
- **Button frames (AF-0214):** `public/assets/ui/button.png` and `button-selected.png` (48x48 nine-slices, 16 px slices, light-grey rim on a dark centre) frame the main-menu and pause buttons. `src/buttonFrames.js` composes each button at its size plus 2 px per side onto a cached canvas texture, rim multiplied by the action colour (no `setTint`, so WebGL and Canvas match), with nearest filtering. Both menu and `GameScene` preload them; if a file is missing the buttons are drawn with Graphics as before. `addTouchButton` does not use them.
- **Panel frame (AF-0253):** `public/assets/ui/panel.png` (48x48 nine-slice, 16 px slices, light-grey rim, fully transparent centre) is drawn as a border on the `MainMenuScene` summary plates (BEST, game-over result, bottom info) by `src/panelFrames.js`, over the unchanged plate rectangle (fill, text and padding untouched). It reuses `sliceRects`/`colorRim` from `buttonFrames.js`, composes one cached NEAREST canvas texture per size (LRU, no `setTint`), and uses a smaller slice when a plate is under 32 px high. If the file is missing the plates are drawn as before. Loadout and Store plates are not framed. `scripts/probe/panel-parity-shot.mjs` takes menu and game-over shots under Canvas and WebGL.
- **Logo (AF-0250):** `public/assets/ui/logo.png` (720x120 RGBA pixel "ARENA FIGHT") replaces the text title. `src/logo.js` preloads it (`preloadLogo`) and `addLogo` draws it at 360x60 logical with nearest filtering and no tint, so WebGL, Canvas and Low quality match. `MainMenuScene` (menu and game over) puts it at x 58, y 62, 6 px above the game-over plate (top 128); `IntroScene` centres it at (width/2, 94), narrower than the old 66 px text. If the `logo` texture is missing both scenes draw the old text title, with no errors. Tests: `test/logo.test.js`, `e2e/logo.spec.js` (hooks `__arena.logos()`, `control.hideTexture`).
- **HUD icons (AF-0251):** `public/assets/ui/hud-icons.png` (112x28 RGBA, four 28x28 frames: 0 heart full, 1 heart empty, 2 shield, 3 coin) is a spritesheet loaded by `src/hudIcons.js` (`preloadHudIcons`). Hearts and the shield are white/grey art, so the unchanged `setTint(fillColor / flashColor / CFG.shieldBonus.color)` calls colour them; the Canvas tint cache copies a frame by `cutX/cutY`, so spritesheet frames tint the same on Canvas and WebGL. `GameScene.renderHpPips`/`flashLostPip` pick frames 0/1 via `heartTexture`, the shield timer icon uses frame 2 (`shieldTexture`, drawn 16x16), and the coin icon (frame 3, 22 px, never tinted) sits left of the live coin number, the pair centred by `layoutCoinHud` (`coinGroupLayout`). Without the sheet the generated `hp-heart`/`hp-heart-empty`/`shield-icon` textures and the "¢ N" text are used. Low quality changes nothing. Tests: `test/hudIcons.test.js`, `e2e/hudIcons.spec.js` (hook `__arena.hudIcons()`).
- The player-held weapon overlay now swaps per equipped weapon. `GameScene.preload()` loads the two equipped held sprites from `public/assets/player/weapons/<weaponId>.png` with texture keys `weapon-held-<weaponId>`; `setBarrelTexture()` falls back to `player-rifle` (`public/assets/player/rifle.png`) if a dedicated texture is missing.
- The wave-10 Warden and wave-20 Juggernaut each have complete 21-frame 256×256 sprite sets, the wave-30 Hexweaver and wave-40 Bombardier each have 23 frames, the wave-50 Phantom, wave-60 Overlord, wave-70 Tempest, and wave-80 Colossus each have 25 frames, the wave-90 Voidcaller has 27 frames, and the wave-100 final boss Annihilator has 31 frames under `public/assets/enemies/boss/`; `BOSS_SPRITES` registers their directional idle, movement, power, enrage, and death frames.
- Boss art is not preloaded (AF-0094). `GameScene.preload()` skips `BOSS_SPRITES` and the ten boss `idle_s` sheets; `create()` calls `queueBossArt()`, which feeds the shared background loader in `src/bossArt.js` (plain `Image` fetches added to the game-wide texture manager, next boss tier first, so it survives scene restarts without duplicate-key errors). `createBoss` uses art only when the variant's `idle_s` texture exists, else the drawn fallback; every frame swap goes through `bossFrameReady`/`textures.exists`. The hit radius is identical either way (`bossBodyGeometry`). A fallback boss stays drawn for that whole fight even if the art arrives mid-fight.
- `src/viewport.js` owns the responsive scale strategy. **Desktop windowed** stays `Scale.NONE` 800×600 (unchanged); **desktop fullscreen** switches to `Scale.FIT` (4:3 scaled up, centered) and back to 800×600 on exit; **mobile/touch** uses `Scale.FIT` with a fixed logical height (600) and a width set to `round(600 × innerW/innerH)` (clamped 600–1400) so the canvas fills the device with no letterbox bars — the arena simply gets wider. On mobile, window resize/rotate recomputes that width via `game.scale.setGameSize(w, 600)`, which emits Phaser's `RESIZE` event. `applyMobileSize` first calls `scale.getParentBounds()` (Phaser's window listener only marks the manager dirty, so its `parentSize` is stale) and, when the logical size is unchanged but the window changed, calls `scale.refresh()` once, so the FIT canvas always matches the current window. `GameScene` reflows live on resize (`handleResize` updates `this.arenaW/arenaH`, world bounds, background fit, HUD via `layoutHud()`, and touch-control anchors) with **no scene restart**; menu scenes rebuild via restart-on-resize. **Visible-area sizing (AF-0193):** on touch, the logical width comes from `visibleViewportSize()` (`window.visualViewport` where available, else `innerWidth/innerHeight`; iOS `innerHeight`/`100vh` include the toolbar area) and the `#game` container is pinned (`position: fixed`) to the visual viewport minus `env(safe-area-inset-*)` (`containerBox`, `fitTouchContainer`), re-applied on window `resize`/`orientationchange` and on `visualViewport` `resize` (toolbar show/hide). Desktop is untouched. Fullscreen defaults **on for mobile/touch, off for desktop**: `Save.settings.fullscreen` is `null` (device default, resolved by `fullscreenPreferred(setting, touch)`) until the player picks On/Off via `F` or the Settings row; it auto-enters on the first Intro tap only when the resolved preference is on. Where the browser has no element fullscreen (every iPhone browser; `fullscreenSupported()` in `src/viewport.js`, feature detection on `document.fullscreenEnabled` / `webkitFullscreenEnabled`, AF-0232) the Settings FULLSCREEN row and the `F` hint are hidden, `F` does nothing (Settings and `GameScene`) and the first Intro tap does not auto-enter; the saved preference is left untouched. Shared cover-fit background helper: `src/scenes/sceneUtils.js` → `coverBackground(scene, key, existing?)`.
- **Touch has no keyboard**, so `src/scenes/sceneUtils.js` also exposes `isTouchMode()` and `addTouchButton(scene, {...})` (a screen-anchored, high-depth tappable button). When touch is active each scene adds on-screen equivalents for its keyboard actions: `GameScene` a top-left **MENU** button (opens the pause menu, whose Resume/Restart/Settings/Quit buttons are all tappable); `StoreScene` makes the tabs (140x36 zones from the shared `addTab()`, also used by `AchievementsScene`) and each list row directly tappable (click a row to select + buy, with a touch-only BUY/CANCEL confirm dialog) plus a BACK button; `LoadoutScene` makes each slot tappable to select with inline ◀/▶ arrows to cycle its choice, plus BACK and START buttons; `MonstersScene`/`SettingsScene` a BACK button. `TouchControls.handleDown` ignores pointers over depth ≥ 1500 UI buttons so taps don't also drive the movement stick.

---

## Table of contents

1. [What this is](#1-what-this-is)
2. [Tech stack & dependencies](#2-tech-stack--dependencies)
3. [How to run](#3-how-to-run)
4. [File layout](#4-file-layout)
5. [Architecture](#5-architecture)
6. [Game subsystem reference](#6-game-subsystem-reference)
7. [Catalog: weapons & mods](#7-catalog-weapons--mods)
8. [Config reference (CFG)](#8-config-reference-cfg)
9. [Save schema](#9-save-schema)
10. [Scene transitions](#10-scene-transitions)
11. [Known issues / caveats](#11-known-issues--caveats)
12. [How to extend](#12-how-to-extend)
13. [Glossary](#13-glossary)

---

## 1. What this is

**Arena Fight** is a top-down, single-screen, browser-based arena shooter inspired by *Onslaught! Arena* (Lost Decade Games, 2010). Built with Phaser 3 and Vite. Player, enemies, bosses, held weapons, store icons, backgrounds and badges use generated PNG art under `public/assets/`; a few effects (bullets, coins, pickups, shield ring, weak points, un-arted bosses) are still code-drawn primitives. Tuning lives in `src/config.js`.

**Genre & loop:**

- **Keys control mode** (AF-0238, optional `Save.settings.keyAim`, default `false`, set by `Save.setKeyAim`, toggled by the Settings CONTROLS row or `K`): `GameScene.keyAim` is read once at `create`. Mouse mode is unchanged (arrows move, mouse aims and fires). In Keys mode movement reads WASD/ZQSD only; the held arrows give the aim angle through the pure `arrowAimAngle` (`src/keyAim.js`: one arrow cardinal, two a diagonal, opposite arrows cancel, none = null) and `handleFire` fires while any arrow is held. With no arrow held the mouse aims and its button fires as before. Touch ignores the mode (the row is hidden there), `testInput` bot input wins over it, and the pause menu keeps its own arrow handling (the paused `update` returns early, so no arrow reaches gameplay). `tutorialBody(step, keyAim)` swaps the move and aim tutorial text in Keys mode only. `snapshotForTests()` reports `keyAim` and `shotsFired`; `probePause()` reports `pauseIndex`.
- WASD (ZQSD on AZERTY)/arrows to move, mouse aim, hold-click to fire, `Space` to dash, `C` to swap between two equipped weapons, `E` to release the super power once its bar is full (touch: ZAP button; floating twin sticks, floating twin sticks, left half moves / right half aims).
- Survive escalating waves on the arena (800×600 on desktop; wider on mobile). New enemy types unlock as waves climb; every 10th wave is a multi-phase boss.
- Build a combo multiplier by chaining kills without taking damage.
- Grab mid-wave pickups: a **gift** (temporary random mod) and a **gold-star shield**.
- Coins are banked to the wallet as you collect them; between runs spend them in the Store on weapons, mods (equipment) and cosmetic skins, then pick a loadout.
- Roguelite meta-progression: wallet, owned items, loadout, settings, stats, achievements and the boss checkpoint persist in `localStorage`.

**Current state:** full game loop with intro, main menu (doubling as the game-over screen), store, loadout, settings, monster bestiary (with a per-enemy demo sandbox), tiered achievements, interactive tutorial, music + SFX (`src/audio.js`), 10 boss archetypes, boss checkpoints, touch controls and responsive scaling.

---

## 2. Tech stack & dependencies

| Layer | Choice | Version |
|---|---|---|
| Game framework | Phaser | `^3.80.1` (resolved: 3.90.0) |
| Build tool / dev server | Vite | `^8.0.16` |
| Language | JavaScript ESM (no TypeScript) | — |
| Physics / renderer | Phaser Arcade Physics; `Phaser.AUTO` with a real GPU, `Phaser.CANVAS` without (`src/rendererChoice.js`) | — |
| Persistence | `localStorage` (single key, see §9) | — |
| Unit tests | Vitest (+ `@vitest/coverage-v8`, happy-dom) | `^4.1.8` |
| E2E tests | Playwright (Chromium) | `^1.50.0` |
| Lint/format | Biome (`biome.json`), run by lefthook git hooks | `2.5.0` |

Main `package.json` scripts: `dev`, `build`, `preview`, `test`, `test:run`, `test:e2e`, `test:e2e:ui`, `format`, `lint`, `check`, `play`, `play:smoke`, `perf:nogpu` (see `package.json` for the full list). CI: `pr-build.yml` (Biome check, `npm audit`, build, unit tests), `deploy.yml` (manual `workflow_dispatch` GitHub Pages deploy with a version-increment input; it does not run on push), `e2e-daily.yml`. A `Dockerfile` + `docker/nginx.conf` serve the static build.

---

## 3. How to run

```bash
npm install
npm run dev      # http://localhost:5173/  (also bound to 0.0.0.0)
npm run build    # produces ./dist
npm run preview  # serves built ./dist
npm run check    # Biome lint + format (run before committing)
npm run test:run # Vitest unit suite with coverage
npm run test:e2e # Playwright end-to-end suite (builds + previews, drives Chromium)
npm run play      # play harness: bots + reports (scripts/play/, see docs/autodev/DESIGN.md §5)
npm run play:smoke # fixed bot suite + UI crawl compared to scripts/play/baselines/smoke.json
npm run perf:nogpu # no-GPU check: Canvas, error-free crawl, >= 30 fps (docs/autodev/DESIGN.md §5.9)
```

**End-to-end tests** live in `e2e/` (Playwright) and exercise the real built game:
smoke/boot, scene navigation, gameplay (enemies spawn + score climbs), and save
persistence across reloads. They drive the game through a test hook,
`window.__arena` (`src/testHooks.js`), which is installed **only** when the page is
opened with `?e2e=1` and exposes `activeSceneKeys`, live `state`, and the `save`
snapshot. The hook is inert and absent for real players.

The hook also serves the autodev **play harness** (`docs/autodev/DESIGN.md` §5):

- `state` merges `GameScene.snapshotForTests()`: player (position, hp, dash,
  shield, weapon, aim), nearest enemies / enemy projectiles / coins (capped),
  hazards, pickups, boss (variant, phase, hp, shield, weak points), combo, fps.
- `errors`: ring buffer of page errors and `console.error` calls.
- `control`: `startRun({ loadout, startWave })` (grants + equips the loadout),
  `startScene`, `jumpToWave`, `addCoins`, `input({ moveX, moveY, aim, fire,
  dash, switchWeapon })` (bot input overriding keyboard/mouse/touch; `null`
  hands control back), `drainEvents()` (waveStart / waveClear / kill / damage
  with `source` / pickup / bossPhase / gameOver).
- Renderer checks: `control.castBossPower(name)` (any boss power, now),
  `control.holdSpawns()`, `spawnFoe(type, x, y, { windup,
  hurt })`, `foes({ clear })` and `freeze(on)` (pauses GameScene, which is still
  drawn) stage a still picture.
- `?seed=<int>` seeds `Math.random` before Phaser boots (`src/testing/seededRandom.js`).
- `?renderer=canvas` / `?renderer=webgl` force that renderer and skip the GPU
  probe; without them the game picks Canvas when there is no real GPU
  (`src/rendererChoice.js`). `E2E_RENDERER=webgl` adds the parameter to a whole
  e2e run.
  Canvas ignores tints by itself; `src/canvasTint.js` draws them from cached
  pre-tinted frames and `e2e/canvasTint.spec.js` checks the pixels.
- `?quality=low|high|auto` (also without `e2e=1`) overrides the quality setting.
  With `?e2e=1&fps=…` Auto never measures frame times; Canvas is still low.
- `?fps=30` caps the game loop for lighter browser tests (e2e and the UI crawl
  use it; performance measurements and seeded bot runs do not).
- `?renderer=headless` boots Phaser HEADLESS (logic only) for faster stats runs;
  `IntroScene` and `GameScene` skip renderer-only work (blend mode, generated
  textures) when `game.renderer` is null.
- Runs go faster than real time by driving Playwright's fake clock
  (`page.clock.install()` + `runFor(ms)`); see `e2e/harness.spec.js`. The suite runs daily via
`.github/workflows/e2e-daily.yml` (06:00 UTC cron) twice, with the default renderer
(Canvas on GitHub's GPU-less runners) and with forced WebGL, and opens/updates one
GitHub issue unless both pass. Note: the Intro screen is left by **clicking the canvas** (its
`pointerdown` handler) once `IntroScene` is active — Playwright key events only reach
Phaser after the canvas has been focused by that first click.

**Controls** (also documented in `README.md`):

| Action | Key |
|---|---|
| Move | `W` `A` `S` `D`, `Z` `Q` `S` `D` (AZERTY) or arrow keys (in Keys mode the arrows aim instead) |
| Aim / Fire (hold) | Mouse / left mouse button |
| Recall boomerang | Click again while one is out |
| Dash | `Space` (brief invulnerability, cooldown-gated) |
| Swap weapon | `C` (when two weapons are equipped) |
| Super power | `E` once the POWER bar is full (touch: the ZAP button) |
| Fullscreen | `F` |
| Pause menu / Resume | `P` or `Esc` |
| Main menu (also game-over screen) | Arrows + `Enter`/`Space`; shortcuts `N` new run, `T` tutorial, `S` store, `L` loadout, `M` monsters, `A` achievements, `O` settings |
| Dev cheat console | `` ` `` (dev builds only, §6.17) |

On touch devices (phones/tablets) the game auto-switches to on-screen **twin-stick**
controls (AF-0194, floating sticks): touching the left half moves, touching the right half
aims and auto-fires while held. The stick base is placed where the thumb lands, vectors
are measured from it, and the base follows the thumb past the radius (`CFG.touch.dragFollow`).
Sizes are CSS px in `CFG.touch` (stick radius 60, deadzone, rest-hint alpha, button radii)
scaled by `touchScaleFor(displayHeight)` = clamp(600 / displayed canvas height, 1, `scaleMax`),
so the stick is about 90 logical px / 60 CSS px on a phone. Faint rest hints mark the
natural thumb spots (bottom corners) and, with the buttons and MENU rect, are the zones
`isOccluded` keeps pickups out of. A button tap never starts a stick and a stick drag over a
button presses nothing. Plus dash, pause, and
a weapon-switch (SW) button that shows only with a two-weapon loadout. Their faces come from
`CFG.touch.button` via `buttonStyle(held, cooling)` (AF-0219): a dark disc, bright rim and white label
at rest, a bright green disc with a dark label while held. DASH only (AF-0272): while
`now < player.dashReadyAt` (`GameScene` calls `touch.setDashCooling` each update) the disc, rim and label
are dimmed (`CFG.touch.button.cooling*`, label alpha >= 0.5); cooling wins over held. The game is landscape-only there — a "rotate your device"
overlay shows and the game loop sleeps while held in portrait. Desktop/web is
unchanged. Touch mode is auto-detected (`pointer: coarse`) and overridable in
`SettingsScene` (Auto / On / Off, persisted as `Save.settings.touchControls`);
the value is latched at boot (`lockTouchModeAtBoot()`), so a change applies on reload.
In touch mode a live run (not tutorial or demo) auto-pauses when the device turns to
portrait (`orientation-portrait` on `game.events`) or the game is hidden (Phaser
`HIDDEN`), so combo, shield and temp-mod timers freeze; the player taps RESUME.

**Aim crosshair (AF-0195):** touch mode only. `GameScene.updateAim()` feeds `AimReticle` (`src/input/aimReticle.js`), which draws a hard-edged, semi-transparent reticle (soft grey-blue `color`, per-fill `coreAlpha`/`outlineAlpha`, 2 CSS px faint dark outline) (about 32 CSS px across, scaled by `touchScaleFor`) at `reticlePosition(player, aimAngle, CFG.touch.crosshair.distance)` clamped inside the arena, plus an optional dotted aim line (`aimLine`). Alpha is `activeAlpha` (0.6) while the aim thumb is down; on release it fades to 0 over `fadeOutMs` and is hidden (never idle-visible); it is also hidden while paused and in `endGame`. Not gated by Low quality (aiming information). Depth 4.8: above enemies/pickups, below the player and HUD. `state.aimReticle` exposes `{visible, x, y, alpha, size}` (null on desktop) for e2e.

**Touch aim assist (AF-0196):** touch mode only. In `GameScene.updateAim()` the right stick's angle goes through `assistAngle(raw, player, enemies, CFG.touch.aimAssist)` (`src/input/aimAssist.js`, pure, one allocation-free pass): among live, visible, on-arena enemies (boss body included, weak points not) within `range` whose bearing is within `coneDeg` of the raw angle each such enemy pulls the angle toward itself by `strength` (0.85; cone 25 deg, range 480 px, full pull to half the cone, fading to zero at the edge); the pulls are summed and divided by `max(1, summed fade weights)`, so one enemy is pulled to as above (5/10/15/20/25 deg off ends 0.8/1.5/4.8/13.2/25 deg off), enemies on opposite sides cancel (aim between them stays put) and there is no lock-on; model/probe: `scripts/probe/aimAssistHitShare.mjs`; with no target or `enabled: false` it returns the raw angle. `aimAngle` (shots, barrel, crosshair) is the assisted angle. Desktop mouse aim and `testInput.aim` are unchanged. `state.player.aim` exposes it for e2e.

See `src/input/touchMode.js`, `src/input/touchControls.js`, and
`src/input/orientationLock.js`.

---

## 4. File layout

Main files only; not exhaustive (list `src/` for every module).

```
arena-fight/
├── package.json / package-lock.json
├── vite.config.js            # dev port 5173; production base /arena-fight/
├── biome.json, lefthook.yml  # lint/format config + git hooks
├── playwright.config.js      # E2E config: builds+previews, baseURL /arena-fight/
├── index.html                # mounts #game div, loads /src/main.js
├── Dockerfile, docker/       # nginx image serving dist
├── README.md, CODEBASE.md    # player readme / this document
├── CLAUDE.md, AGENTS.md, GEMINI.md   # agent instructions (keep consistent)
├── plan-game.md, plan-store.md       # original plans (predate implementation)
├── plan_docs/                # feature plans + art/music/SFX generation prompts
├── docs/autodev/             # autonomous-development design + plan
├── scripts/                  # play harness (scripts/play/) and autodev helpers (scripts/autodev/)
├── .claude/skills/           # project skills: update-readme, git-commit
├── .github/workflows/        # deploy.yml, pr-build.yml, e2e-daily.yml
├── e2e/                      # Playwright specs (smoke, navigation, gameplay, persistence) + fixtures
├── test/                     # Vitest unit tests (achievements, catalog, config, save, viewport, …)
├── public/assets/            # intro, music, sounds, player (+skins, weapons), enemies (+boss), backgrounds, achievements, store icons, ui (button frames)
└── src/
    ├── main.js               # Phaser.Game config; registers scenes; installs viewport, orientation lock, test hooks
    ├── assetPath.js          # prefixes public asset paths with Vite's base URL
    ├── config.js             # all tunable constants (CFG, §8)
    ├── catalog.js            # weapons + mods, prices, buildRuntimeStats (§7)
    ├── enemies.js            # enemy/boss sprite registries (ENEMY_SPRITES, BOSS_SPRITES, RUNE_PROWLER_SPRITES) + ENEMY_BESTIARY
    ├── skins.js              # character skins (SKINS, SKINS_BY_ID, skinThumb)
    ├── save.js               # localStorage wrapper, defaults, migrations, persistence API (§6.14, §9)
    ├── achievements.js       # tiered/boolean achievement definitions + evaluators
    ├── audio.js              # music manager (normal/boss tracks) + SFX map, playSfx
    ├── backgrounds.js        # selectable arena backgrounds + BOSS_BACKGROUND
    ├── bossStats.js          # bossMaxHp(tier), shared by GameScene and MonstersScene
    ├── weakPointSweep.js     # pure segment-vs-circle helpers for boss weak-point hits (swept bullet, beam near-side first node)
    ├── tutorial.js           # TUTORIAL_SCRIPT + TutorialController
    ├── viewport.js           # responsive scale strategy + fullscreen
    ├── testHooks.js          # window.__arena (only with ?e2e=1)
    ├── canvasTint.js         # tint support for the Canvas renderer (cached pre-tinted frames)
    ├── buttonFrames.js       # pixel-art frames for the menu and pause buttons (cached textures)
    ├── panelFrames.js        # pixel-art border for the main menu summary plates (AF-0253)
    ├── rendererChoice.js     # Canvas without a real GPU, else Phaser.AUTO
    ├── quality.js            # low-quality mode: Auto/High/Low, ?quality=, slow-frame detection
    ├── keyAim.js             # arrow keys to an 8-direction aim angle (Keys control mode)
    ├── input/
    │   ├── touchMode.js      # resolves touch mode (auto/on/off)
    │   ├── touchControls.js  # floating twin sticks + buttons (CFG.touch)
    │   ├── aimAssist.js      # touch aim assist: assistAngle (CFG.touch.aimAssist)
    │   ├── aimReticle.js     # touch aim crosshair + dotted aim line (CFG.touch.crosshair)
    │   └── orientationLock.js# portrait "rotate device" overlay
    └── scenes/
        ├── IntroScene.js     # splash; tap/Enter → MainMenuScene
        ├── MainMenuScene.js  # main menu + game-over details, CONTINUE/NEW GAME
        ├── GameScene.js      # very large: gameplay, bosses, tutorial, demo sandbox, HUD, pause
        ├── StoreScene.js     # buy weapons / equipment / skins
        ├── LoadoutScene.js   # 2 weapons + 2 mods + skin
        ├── SettingsScene.js  # background, audio, touch mode, fullscreen, quality, effects
        ├── MonstersScene.js  # bestiary + per-enemy demo
        ├── AchievementsScene.js # tabbed badge gallery
        └── sceneUtils.js     # coverBackground, touch buttons, badge helpers
```

---

## 5. Architecture

### 5.1 Phaser game lifecycle

`src/main.js` creates one `Phaser.Game` instance with:

- Scale: `resolveInitialScaleConfig(touch)` from `src/viewport.js` (desktop `Scale.NONE` 800×600; touch `Scale.FIT`, height 600, aspect-matched width); `parent`/`fullscreenTarget: 'game'`.
- Background `#1a1a1a`; Arcade Physics, no debug.
- Scenes in order: `[IntroScene, MainMenuScene, GameScene, StoreScene, LoadoutScene, SettingsScene, MonstersScene, AchievementsScene]` (Intro boots first).
- After creation: `installViewport`, `installOrientationLock` (touch only), `installTestHooks`.

Phaser owns the requestAnimationFrame loop; scenes use `preload()` / `create()` / `update(time, delta)`.

### 5.2 Scene graph

```
IntroScene ──tap/Enter──▶ MainMenuScene ◀──────────── back (B/Esc) ───────────┐
                           │  START / RETRY / CONTINUE / NEW GAME / TUTORIAL     │
                           ├──────────────▶ GameScene ──die──▶ MainMenuScene     │
                           │                 (QUIT in pause menu → MainMenu)     │
                           ├─▶ StoreScene ───────────────────────────────────────┤
                           ├─▶ LoadoutScene ──Enter──▶ GameScene ────────────────┤
                           ├─▶ AchievementsScene ────────────────────────────────┤
                           ├─▶ SettingsScene ────────────────────────────────────┤
                           └─▶ MonstersScene ──DEMO──▶ GameScene{demo} ──Esc──▶ MonstersScene
```

Notes:
- On death, `GameScene.endGame()` calls `finalizeRun()` (records the run + achievements) immediately, then after 400ms `scene.start('MainMenuScene', { gameOver: true, score, wave, coinsEarned, walletSaved, summary, newAchievements, cause })`.
- `MainMenuScene` keeps that payload as `gameOverData` and forwards it (plus `returnScene`, `startWave`) to Store/Loadout/Achievements so returning re-renders the game-over view. Nothing is persisted on re-entry, so there is no double-credit risk.
- `LoadoutScene` saves the loadout on every change (`cycle()` → `Save.setLoadout`), so `B`/`Esc`/BACK and resize restarts keep the picks; `Enter` then starts `GameScene` with `{ tutorial: false, startWave }`.
- `GameScene.create(data)` reads the loadout (`computeRuntime`) and `data.startWave` / `data.tutorial` / `data.demo`.

### 5.3 Per-frame data flow in `GameScene.update(time, delta)`

```
if gameOver or cheatPromptActive → return
touch?.update()
P/Esc/touch-pause → demo: back to Monsters; tutorial: exit to menu; else togglePause (or close settings sub-panel)
if paused → return
if tutorial panel frozen → updateAim + updateHUD, return
C / touch switch → switchWeapon()

updateAim, handleMovementAndDash, handleFire, updatePlayerVisuals,
updateEnemies (per-type AI + boss), updateBossEffects, updateBullets,
updateEnemyProjectiles, updateHazards, updateCoins, updateKillShards,
despawnExpiredBullets, maybeDecayCombo, updateShield, updateTempMod,
maybeStartNextWave, updateTutorial (tutorial only), updateHUD
```

Overlaps (registered in `create()`): `bullets × enemies` → `onBulletHitEnemy`; `player × enemies` → `onPlayerHitEnemy`; `player × enemyProjectiles` → `onPlayerHitEnemyProjectile`; `player × hazards` → `onPlayerHitHazard`; `player × coins` → `onPlayerCoin`; per-pickup overlaps for the gift (`pickupGift`) and shield star (`pickupShieldBonus`).

### 5.4 Runtime stats (mod effects)

`computeRuntime(extraModId = null)` reads `Save.get().loadout.mods` (plus an optional temporary gift mod), runs `buildRuntimeStats(ids)` from `catalog.js`, and sets `this.modStats` and:

```js
this.runtime = {
  maxHp:            Math.max(1, CFG.player.hp + m.maxHpDelta),
  playerSpeed:      CFG.player.speed * m.moveSpeedMult,
  dashSpeed:        CFG.player.dashSpeed * m.dashSpeedMult,
  dashCooldownMs:   CFG.player.dashCooldownMs * m.dashCooldownMult,
  bulletSpeed:      CFG.bullet.speed * m.bulletSpeedMult,
  bulletLifetimeMs: CFG.bullet.lifetimeMs * m.bulletLifetimeMult,
  fireRateMult, coinDropMult, luckyChance, giftRateMult,
  magnetRadius:     CFG.coin.magnetRadius * m.magnetRangeMult,
  comboResetMs:     CFG.combo.resetMs + m.comboResetMsDelta,
};
```

`phoenixCharges` is managed separately (seeded at run start) so recomputing mid-run (gift grant/expiry) never resets a used revive. Use `this.runtime.*` instead of `CFG.*` wherever a mod can change the value.

---

## 6. Game subsystem reference

All inside `GameScene.js` unless noted.

### 6.1 Player movement

- Visual: a directional sprite (8 directions × 6 poses, key `player-<dir>-<pose>` or the equipped skin's `player-skin-<id>-<dir>-<pose>` via `playerFrameKey()`), plus a held-weapon overlay (`player.barrel`). Pose/facing updated in `updatePlayerVisuals()`.
- Physics: Arcade body sized by `PLAYER_HITBOX` (18x26, centred on the drawn character per the opaque-pixel centroid, AF-0112; check with `node scripts/probe/player-hitbox.mjs`), collides with a player-only bounds rectangle (`body.setBoundsRectangle`): the arena inset per side by `PLAYER_BOUNDS_INSET` (from `PLAYER_ART_MARGIN`, the tightest opaque margin across all skins × `PLAYER_BODY_SCALE`) so the drawn character never leaves the canvas (AF-0191); `handleResize` resizes it and clamps the player back inside.
- Movement: `handleMovementAndDash(time)` reads WASD/ZQSD/arrows (or the touch stick), normalizes diagonals, multiplies by `runtime.playerSpeed`.
- Dash (`tryDash`): on `Space` when `time >= dashReadyAt`; direction = movement intent or aim if idle; sets `dashEndsAt`, `dashReadyAt` (`runtime.dashCooldownMs`), `invulnerableUntil = dashEndsAt`; velocity = `dashDir × runtime.dashSpeed` for `CFG.player.dashDurationMs`.

### 6.2 Aiming & firing

- `updateAim()` sets `this.aimAngle` toward the pointer (or right stick); the held weapon art (`weapon-held-<id>`, fallback `player-rifle`) rotates and flips when aiming left. Desktop uses a custom reticle cursor in the arena.
- `handleFire(time, delta)` is gated by `player.nextFireAt`. All fire timers (normal, hitscan, burst cooldown and intra-delay) are set by one helper, `nextFireDue`, which carries the sub-frame remainder: a shot that fell due inside this frame schedules the next at `due + interval` (never in the past, still at most one shot per frame), otherwise (idle, hitch, weapon swap) at `time + interval`. So the catalog `rateMs` is the real cadence at any refresh rate and Quick Draw applies in full:
  - **Burst** (`fire.burst`): salvo state machine (`burstShotsRemaining`, `burstNextAt`), then `cooldownMs`.
  - **Hitscan** (`bulletMods.hitscan`, Sniper): `fireLaser()` damages every enemy whose body intersects the aim line across the arena (`bulletMods.damage`), drawing a fading blue beam. Each laser counts as one `runStats.shotsFired` and, if any target took damage, one `shotsHit` (piercing counts once; demo excluded). These per-run counters feed the game-over "Accuracy" line and the Sharpshooter achievement (80%+ over 50+ shots, bullets and lasers blended); they are not persisted.
  - **Normal**: fire every angle in `fire.angles`, then `nextFireAt = time + rateMs × runtime.fireRateMult`.
- `switchWeapon()` (key `C` / touch) toggles between `loadout.weapons[0..1]`; firing is blocked for `CFG.player.weaponSwapDelayMs`.
- Clicking while a boomerang is out recalls it (`recallBoomerangs`, desktop only).

`fireBullet(time, offsetDeg)`: spawns a circle at `PLAYER_BULLET_OFFSET` along the aim; velocity `runtime.bulletSpeed × speedMult`; lifetime `lifetimeMsOverride` or `runtime.bulletLifetimeMs`; radius `CFG.bullet.radius × sizeMult`; color `CFG.bullet.color` (dark gray with light outline), `CFG.bullet.bossColor` while the hell background is active, orange for AoE. Boomerang bullets render a spinning texture. `isHomingSecond` marks the `+offset` bullet of Twin Pulse.

### 6.3 Weapons

`WEAPONS` in `src/catalog.js`:

```js
{ id, name, tier, price, description,
  fire: { rateMs, angles, burst?: { count, intraDelayMs, cooldownMs },
          bulletMods?: { piercing, hitscan, damage, boomerang, returningAfterMs,
                         homingSecondShot, aoeRadius, sizeMult, speedMult, lifetimeMsOverride } } }
```

Per-frame bullet logic: `updateBullets` (boomerang homing return, legacy reverse-on-return, homing); on-hit: `onBulletHitEnemy` (pierce, AoE splash) → `damageEnemy`. See §7.

### 6.4 Gift pickup (temporary random mod)

Replaces the old green-bonus fire-rate ladder (no `CFG.bonus`/`buffLevel` code remains).

- Visual: pink box (`CFG.gift.color 0xff80ab`, radius 13) with a gold ribbon cross, pulsing.
- Cadence: `scheduleNextGift()` waits `Between(45000, 90000)ms × runtime.giftRateMult` (Lucky Charm ×0.9). One at a time; arena lifetime 6s, blinks for the last 1.5s; respawn is rescheduled on pickup or despawn.
- `pickupGift()` → `grantRandomMod()`: picks a random mod not in the loadout, not the current temp mod, and **not Legendary**, then `activateTempMod(mod)`: `computeRuntime(mod.id)`, clamp HP to the new max (a max-HP penalty such as Glass Cannon is held as `tempModHpDebt` and refunded at expiry, AF-0084; a max-HP gain such as Steel Plate adds that many real HP as `tempModHpBonus`, which soaks hits first and whose unspent part expiry removes, capping HP at the HP the player had at pickup, AF-0163), show the mod icon + countdown in the gift HUD for `CFG.gift.durationMs` (30s). `updateTempMod` → `expireTempMod()` recomputes runtime without it. (Temp Phoenix charges are tracked via `tempPhoenixActive`/`clearTempPhoenix`.)

### 6.5 Shield (gold star pickup)

- Visual: rotating, pulsing gold star (outer 14 / inner 6). Cadence 60–120s, 6s lifetime with a 1.5s blink. `pickupShieldBonus()` → `activateShield(true)`.
- Active: `shieldHitsRemaining = 5`, `shieldEndsAt = now + 20000`, gold ring follows the player (`updateShield`), shield icon + `hits / seconds` text in the left HUD column.
- Hits: `onPlayerHitEnemy` destroys a non-boss contact enemy and spends a hit; `damagePlayer` (projectiles, hazards, explosions, boss slams) also spends a hit instead of HP. No combo break while shielded.
- `endShield()`: a **pickup** shield pays `CFG.shieldBonus.coinsPerUnusedHit` (30¢) per unused hit (not the Phoenix shield, not in the tutorial).

### 6.6 Enemies: roster

All non-boss stats live in per-type `CFG` blocks (§8); sprite sheets in `ENEMY_SPRITES`; bestiary text in `ENEMY_BESTIARY` (`src/enemies.js`). Each has `createX(x, y)` and (if it has AI beyond chasing) `updateX(...)`, dispatched from `updateEnemies()`.

| Type | From wave | HP | Behavior |
|---|---|---|---|
| `swarmer` | 1 | 1 | Chases the player (default fallback type; `monster` sprite). |
| `tank` | 10 | 8 | Slow, large chaser. |
| `firecaster` | 15 | 1 | Keeps range/strafes, windup flash, fires a fireball (`CFG.enemyFireball`). |
| `splitter` | 20 | 2 | On death spawns 3 fast `splitter-child` (1 HP). |
| `bomber` | 25 | 2 | Flashes and explodes near the player or on death (radius 78). |
| `egg` | 35 | 5 | Stationary; periodically hatches 2 minions. |
| `slime` | 40 | 2 | Leaves damaging poison puddles (hazards). Puddle look is config-driven via `CFG.slime.puddleFillColor`, `puddleFillAlpha`, `puddleStrokeWidth`, `puddleStrokeColor`, `puddleStrokeAlpha` (static ring, no tween). |
| `healer` | 45 | 2 | Keeps distance, heals nearby enemies. |
| `summoner` | 50 | 2 | Keeps distance, summons minions (capped). |
| `dasher` | 55 | 1 | Walks at 0.5× speed; 400ms flashing windup, then a 600px/s lunge. |
| `shielded` | 65 | 3 | Takes ×0.25 damage from the front. |
| `teleporter` | 70 | 2 | Telegraphed short blinks around the player. |
| `sniper` | 75 | 2 | Long range; warning line (`aimMs` 850) then a fast shot. |

Base swarmer speed: `CFG.enemy.speed + CFG.waves.enemySpeedGrowth × (min(wave, speedCapWave) − 1)` (stops growing at wave 15). Damage goes through `damageEnemy()` (hit flash, damage tint, death → `onEnemyKilled`).

### 6.7 Enemies: spawning, projectiles & hazards

- `spawnEnemy()` → `pickSpawnEdge()` + `pickEnemyType()`: iterates `ENEMY_TYPE_ORDER` (sniper → teleporter → shielded → summoner → healer → slime → egg → bomber → splitter → tank → firecaster → dasher), skipping types below `appearFromWave` or at `maxAlive`, and rolls each type's `spawnRatio`; falls back to `swarmer`. `createEnemyByType(type, x, y)` dispatches.
- Range-holders (`updateFirecaster`, and `keepRange` for healer/summoner/sniper/boss decoy) spawn past the edge and retreat freely, so `enemyInwardVelocity()` overrides their steering toward the nearest point inside the arena rect inset by `CFG.arena.enemyInset` (40) while they are outside it; firecasters also skip starting a windup while outside. Inside the inset their steering is unchanged.
- Enemy shots (`fireEnemyFireball`/`fireEnemyShot`, boss projectiles) live in `this.enemyProjectiles`; puddles/boss fields in `this.hazards`. Both hit the player through `damagePlayer(amount)`.
- `explodeEnemy()` handles bomber blasts; `phoenixBlast()` clears nearby non-boss enemies on a Phoenix revive.

### 6.8 Wave system

State: `wave`, `pendingSpawns`, `waveTotalEnemies`, `enemySpeedThisWave`, `activeSpawnEvent`, `nextWaveScheduled`, `nextWaveDelayedCall`, `bossSpawning`.

1. `beginAtWave(n)` (from `create` with `startWave`, and the cheat) sets `wave = n − 1` and calls `startNextWave()`.
2. `startNextWave()`: `wave += 1`; set speed; boss wave (`isBossWave`: `wave % CFG.boss.everyNWaves === 0`) → `startBossWave(n)` and return. Else `count = baseCount + growthPerWave × (n − 1)`, repeating spawn event every `spawnIntervalMs`, "WAVE N" banner, `waveStart` SFX.
3. `maybeStartNextWave()` (each frame + after kills): returns if game over, demo/tutorial, boss shadow telegraphing, spawns pending, enemies alive, or already scheduled. Otherwise `payWaveClearBonus()` (`(25 + 10 × wave) × coinDropMult`, credited immediately), `waveClear` SFX (non-boss), and schedule `startNextWave` after `interWaveDelayMs`.

The HUD's top-right "N left" bar tracks wave progress (hidden on boss waves).

### 6.9 Combo multiplier

- `comboMultiplier ∈ [1, CFG.combo.maxMultiplier]` (50).
- On kill (`killEnemyScoring`): +1 (`comboUp` SFX), `lastKillAt = now`, `score += scorePerKillBase × comboMultiplier`, `dropCoinsForKill`. `runStats.longestCombo` tracks the best.
- **Effect-scaling clamp:** kill-burst shards (`spawnKillBurst`) and per-kill coins scale on `min(comboMultiplier, CFG.combo.effectScaleCap) − 1` (cap 8), while score keeps scaling to x50.
- **Boss kill bonus:** a real boss kill (`onEnemyKilled('boss')`, once per boss; `killBoss` is guarded against a second call in the same frame) adds `CFG.boss.scorePerTier` (30000) × `floor(wave / CFG.boss.everyNWaves)` to the score on top of the normal `scorePerKillBase × combo`, flat (not × combo). Nothing is paid in demo (early return; the tutorial has no boss) or on non-kill boss exits (`jumpToWave`, death, `endGame`, SHUTDOWN).
- **Combo fade (AF-0271):** the HUD combo text alpha falls linearly from 1 to `CFG.combo.fadeMinAlpha` (0.4) over the last `CFG.combo.fadeMs` (800) before the reset (`comboHudAlpha` in `src/comboFx.js`, time from `GameScene.comboMsLeft()`, freeze-safe). Only alpha is touched (the AF-0234 pop tween owns scale, the break flash owns colour); a kill or a reset restores 1 at once. Not tied to Low quality or reduceEffects. `snapshotForTests().comboFx.alpha`.
- `breakCombo()` on unshielded damage; `maybeDecayCombo` resets after `runtime.comboResetMs` (2500ms, +1000 with Combo Glove).
- The tiered "combo" achievement rewards x5/x8/x16/x50.

### 6.10 Coins & economy

- Per kill (`dropCoinsForKill`): `amount = max(1, round((coinDropPerKillBase + min(combo, 8) − 1) × coinDropMult))`, doubled on a `luckyChance` roll (the wave-clear bonus gets its own roll); spawned as individual 1¢ coins. **No coins** while a boss is active (minions), in demo, or in the tutorial.
- Bosses drop one big coin (`spawnBigCoin`, radius 13) worth `reward.baseCoins + coinsPerTier × (tier − 1)` (350 + 100/tier); it never expires.
- Small coins expire after `CFG.coin.lifetimeMs` (5s), blinking for the last 1.2s.
- Attraction (`updateCoins`): inside `runtime.magnetRadius` (180) coins steer toward the player at `magnetSpeed`; inside `magnetRadius × gravityRadiusMult` (306) a gentler `gravitySpeed` pull; otherwise drag. Speed capped at `maxSpeed`.
- **Coins are banked live:** `onPlayerCoin`, `payWaveClearBonus`, shield payouts and the coins cheat all call `Save.addToWallet()` immediately and bump `coinsThisRun` (HUD `¢ N`). At death `finalizeRun()` calls `Save.recordRun({..., persistCoins: false})` so the wallet is not credited twice.

### 6.11 Game over flow

- `endGame()`: `gameOver = true`, cancel slow-mo, `exitBossMusic` + `exitBossBackground`, cancel boss action, `lose` SFX + death pose, pause physics, despawn pickups, end shield, `finalizeRun()`.
- `finalizeRun()`: `buildRunSummary()` (wave, score, coins, duration, kills by type, bosses, longest combo, shots fired/hit, boss no-hit) → `Save.recordRun(...)` (stats only) → `evaluateAchievements` → `Save.unlockAchievements(new)`. The one persisted-state achievement (Arsenal) is also evaluated in `StoreScene` right after a weapon purchase (`evaluateStoreUnlocks`, no run ctx, so run-only ids cannot fire); the Store flashes the unlock in its hint line for 2.5 s.
- After 400ms → `MainMenuScene` with `{ gameOver: true, score, wave, coinsEarned, walletSaved, summary, newAchievements, cause }`. `MainMenuScene.createGameOverDetails` renders the results, a "Killed by: <label>" subtitle (`src/deathCause.js` `deathCauseLabel(cause)`, from `lastDamageSource`; unknown/test sources keep "run ended"), the checkpoint line ("You'll continue from Wave N"), and the grey→colour badge reveal; its first button reads RETRY (or CONTINUE/NEW GAME when a checkpoint exists).
- **Summary plates:** the game-over details, the footer lines and the idle menu's BEST block sit on code-drawn dark plates (`COLUMN` in `MainMenuScene.js`; depth -10, above the backdrop dim at -15, below text and badges). Plates are sized from the laid-out content and end left of the menu selection caret. With the larger touch text, rows flow from real text heights and the footer takes two rows instead of three. Touch canvases narrower than `COLUMN.largeTextMinWidth` (880 logical px; a 480x320 phone is 900) keep the desktop layout and font sizes, and the badge row shrinks (`layoutBadges`, below 28 px only when needed) to stay above the footer. Below 720 logical px the column stops narrowing and runs under the buttons. `e2e/menuPlate.spec.js` checks containment and font sizes.
- Leaving mid-run via the pause menu's QUIT (`exitToMainMenu`) also records the run (skipped in tutorial/demo).

### 6.12 Store

`StoreScene`:
- Top: wallet (`¢ N`). Tabs WEAPONS / EQUIPMENT / SKINS (`Tab` or `←/→`).
- Weapons/equipment grouped by tier, color-coded, with item icons. Badges: `[OWNED]`, `[BUY]`, `[NEED ¢X]`, or locked. **Legendary items are locked until `stats.bestWave ≥ 25`.** The weapons tab lists every weapon (the free Pistol shows as owned); price-0 items are hidden elsewhere.
- `↑/↓` select, `Enter` buys immediately (`Save.buyWeapon`/`buyMod`) with `purchase`/`purchaseFail` SFX; on touch a row tap opens a BUY/CANCEL confirm (`pendingBuy`, `Y`/`Enter` / `N`/`Esc`). `B`/`Esc` returns to `data.returnScene` (MainMenu). `R` → reset-save confirm (`Y` wipes).

**Skins tab** (`src/skins.js`): flat list sorted cheapest → most expensive, each row with the skin's `south-idle` thumbnail (`skinThumb()`), name, price and a badge: `[EQUIPPED]`, `[EQUIP]` (owned → `Save.equipSkin`), `[BUY]` (`Save.buySkin` + auto-equip), `[NEED ¢X]`. The default "Recruit" skin is free and always owned.

**Backdrop** (Store and Loadout): the arena picked in Settings, cover-fit under a black dim (`CFG.menu.arenaDim` 0.5), with the content on dark plates (`addPlate` in `sceneUtils.js`, also used by `MainMenuScene`'s summary column). Everything is built once per scene start (`preloadArenaBackdrop` / `addArenaBackdrop`, then each scene's `addPlates`). Store: a header bar across the canvas and one panel for tabs, list and detail (its description wraps at 820 px at most, so it stays on the panel). Loadout: header, slots and footer hint. The plates are `CFG.menu.arenaPlateAlpha` 0.97 opaque because the dimmest text (`#666`, epic `#ab47bc`) needs a backdrop no lighter than `#1a1a1a`, so new text must sit on a plate. If the arena image fails to load, neither is drawn and the flat `#1a1a1a` game background shows. `e2e/menuBackdrop.spec.js` checks this.

### 6.13 Loadout

`LoadoutScene`:
- Five slots: `WEAPON 1`, `WEAPON 2`, `EQUIPMENT 1`, `EQUIPMENT 2`, `SKIN`. `↑/↓` slot, `←/→` cycle (touch: tap slot + ◀/▶).
- Weapon choices from `ownedWeapons`; mod choices `[null, ...ownedMods minus the other slot's mod]`; skin choices from `ownedSkins` (price-ordered).
- Every successful `cycle()` calls `Save.setLoadout(weapons, mods, skin)` (saved on change; an unowned skin is never saved). `Enter` → `GameScene` with `{ tutorial: false, startWave }`. `B`/`Esc` → `data.returnScene` without discarding edits (footer: "B back (saved)").

### 6.14 Save module

`src/save.js` exports a synchronous `Save` object; state is cached in module scope.

- `get()` (lazy load + migrate + deep-merge defaults), `set(updater)` (function or object; writes the whole JSON).
- Economy: `addToWallet`, `buyWeapon`, `buyMod`, `buySkin`, `equipSkin`, `setLoadout(weapons, mods, skin)`.
- Settings: `setBackground`, `setMusicEnabled`, `setMusicVolume`, `setSfxEnabled`, `setSfxVolume`, `setTouchControls`, `setFullscreen`, `setQuality`, `setReduceEffects`, `setKeyAim`.
- Progress: `recordRun({ wave, score, coinsEarned, persistCoins = true, longestCombo, kills, bosses, runId })` (updates stats; adds coins only if `persistCoins`; with a `runId` from `newRunId()` it is idempotent per run: `runsPlayed` once, kills/bosses/coins as deltas since the last call, bests stay maxima; the id and what it already recorded live in memory only, never persisted), `unlockAchievements(ids)`, `markTutorialSeen` / `resetTutorial`, `getCheckpointWave` / `setCheckpointWave` (monotonic, boss-wave-validated, capped at `CFG.boss.finalWave`) / `resetCheckpoint`, `reset()`.

Storage key `arenaFight.save.v1`; pre-migration backup `arenaFight.save.backup`.
- `isReadOnly()`: true when the stored save is from a newer build (`version > CURRENT_VERSION`). `write()` then updates only the in-memory cache and never touches `arenaFight.save.v1`, so progress that session is lost on reload; `MainMenuScene` shows a one-line notice.

### 6.15 HUD

Built in `createHUD()`, positioned in `layoutHud()` (reflows on resize), refreshed by `updateHUD(time)` each frame.

- Top-left: HP heart pips (`renderHpPips`, `CFG.hud.hpPips`; shifted right on touch for the MENU button) and `Score: N`. **Touch HUD scale:** `GameScene.hudScale = hudScaleFor(touchMode, scale.displaySize.height)` (`src/viewport.js`) is `clamp(600 / displayedCanvasHeight, 1, CFG.hud.touchScaleMax)` (cap 1.6) on touch and exactly 1 on desktop. It scales only the HP pips (size/gap), shield/gift status lines + shield icon, and the "N left" counter (its bar moves down to stay clear); score/wave/combo/coins/boss bar keep their size. Recomputed in `handleResize` (`updateHudScale`/`applyHudScale`), which also rebuilds the pip row. **Touch menu text scale:** `menuFontScale(touch, displayHeight)` (`src/viewport.js`, cap `CFG.menu.touchFontScaleMax` = 1.3, exactly 1 off touch) boosts the <=15px text in `StoreScene` and `MonstersScene`, and the <=16px game-over and BEST text in `MainMenuScene` (via `sceneMenuScale`/`menuFont` in `sceneUtils.js`, read once in `create()`; these scenes restart on resize so it is recomputed, never compounded). Monster card names step down to fit the card; the detail text shrink loop works in scaled sizes. Below them: shield icon + text, gift (temp mod) icon + countdown.
- Top-right: `Wave: N`, `Combo: xN`, then the "N left" wave-progress bar (`CFG.hud.waveProgress`).
- Top-center: `¢ N` (coins this run; bold with a dark outline, `CFG.hud.coins`); boss HP/shield bar + name + phase pips during boss waves (`CFG.boss.bar`).
- Bottom: the POWER bar (AF-0370) above the dash cooldown text; bottom-left loadout icons (weapons + mods, active weapon highlighted) and weapon name (`[C swap]` when two are equipped).
- Also: pause menu (§6.16), cheat console (§6.17), wave banner, touch MENU button.

### 6.16 Pause

- `togglePause()` toggles `this.paused`, `physics.pause()/resume()`, `time.paused`, `tweens.pauseAll()/resumeAll()` (so wave/boss banners and telegraph fills freeze with the clock; `openCheat`/`closeCheat` and `leaveRun` follow the same flags), and the pause menu (`setPauseMenuVisible`). `update()` and `onPointerDown()` ignore input while paused. All timers and tweens freeze.
- **Pause menu** (`buildPauseMenu()`, `layoutPauseMenu()`): dimmed backdrop (depth `CFG.pause.depth` 1400) with **RESUME**, **RESTART RUN** (`restartRun()` → `leaveRun('GameScene')`, a fresh `GameScene` at the same start wave), **SETTINGS** (inline MUSIC / SOUND toggles + ‹ BACK), **QUIT TO MENU** (`exitToMainMenu()` → `leaveRun('MainMenuScene')`). Both exits go through the once-only `leaveRun()` (guarded by `leaving`/`gameOver`), which records the run via `finalizeRun()` (stats + achievements; none for tutorial/demo). Achievements unlocked this way are persisted but skip the game-over reveal. Keyboard (arrows/`W`/`S`, or `Z`/`S` on AZERTY, + `Enter`/`Space`), mouse, and touch. `P`/`Esc` resume (or back out of the settings sub-panel). Tuning in `CFG.pause`.
- The cheat console hides the overlay while open and restores it if the game was already paused (`preCheatPaused`).

### 6.17 Dev-only cheat console: jump to wave / add coins (backtick)

Gated by `import.meta.env.DEV` (`CHEATS_ENABLED`) — absent from production builds.

- Backtick toggles the prompt (`cheatPromptActive`; `update()` returns early, physics + timers paused). Type, `Backspace` to delete, `Esc` cancels, `Enter` → `submitCheat()`.
- Input: a bare number or `wave N` / `w N` → `jumpToWave(N)`; `coins N` / `c N` → `addCheatCoins(N)` (≤ 999999, banked to the wallet).
- `jumpToWave(N)`: cancel slow-mo, spawn event and pending next-wave call, `teardownBossState()` (no checkpoint), clear enemies/bullets/projectiles/hazards and the banner, then `beginAtWave(N)`. Pickup timers keep their cadence.

### 6.18 Phoenix revive

With Phoenix equipped, `phoenixCharges` starts at 1. On a lethal hit (`onPlayerHitEnemy` or `damagePlayer`), if a charge remains: consume it, `hp = 1`, `phoenixBlast()` (destroys non-boss enemies within `CFG.player.phoenixBlastRadius` 150), `activateShield()` (5 hits / 20s, no coin payout), "PHOENIX" text. Otherwise `endGame()`.

### 6.19 Bosses (per-wave archetypes)

Large, multi-phase bosses appear on every boss wave (`CFG.boss.everyNWaves`, default 10 → waves 10, 20, 30, …). Each boss wave runs a different **archetype** with its own colours, weak-point counts, and move set; the final boss (**The Annihilator**) is at `CFG.boss.finalWave` (100). All tuning is in `CFG.boss`.

- **Wave flow:** `startBossWave(n)` shows a harmless shadow telegraph (`shadowMs`, `bossSpawning` holds the wave), then creates the boss (`createBoss(tier)`); it also calls `enterBossMusic` and `enterBossBackground`. No edge spawns happen; only variants whose `phasePowers` include `'summon'` (Warden, Voidcaller, Annihilator) spawn adds, and the other bosses use their own powers. `tier = floor(n / everyNWaves)`. The wave advances only when the boss and adds are dead (the boss is a normal member of `this.enemies`).
- **Variants & scaling:** `CFG.boss.variants[]` holds 10 archetypes (Warden, Juggernaut, Hexweaver, Bombardier, Phantom, Overlord, Tempest, Colossus, Voidcaller, Annihilator); `bossVariant(tier)` clamps, so tiers past 10 repeat the final boss. Each variant defines `id`, `name`, palette (`body`/`accent`/`core`/`proj`), `weakPointsByPhase`, and `phasePowers`. HP (`baseHp 126` + `hpPerTier 105`, retuned x1.4 in AF-0016/0162 once weak points began to land, plus a quadratic ramp `hpRampPerTier2 48 * (tier - hpRampFromTier 5)^2` for tiers past 5, so waves 10-50 are 126/231/336/441/546 and wave 100 is 2271; computed by `bossMaxHp(tier)` in `src/bossStats.js`, shared with the Monsters screen), shield (`45` + `30`/tier), cadence (`bossCadence`), projectile speed, move and orbit speed all scale with tier.
- **Rendering:** all ten variants have 256×256 sprite sets registered in `BOSS_SPRITES` (21–31 frames: eight directional idles, four movement frames, telegraph/release power pairs, enrage, four death frames). `GameScene` preserves world-space collision size while scaling sprites, delays art-backed powers through their telegraphs, and blocks additional casts until the pending release fires. A palette-tinted `Arc` remains the fallback for any variant without art. Shield rings and orbiting weak points are code-drawn overlays.
- **Hexweaver phase 2:** `mirrorClones` summons two one-hit Rune Prowlers (`RUNE_PROWLER_SPRITES`, eight player-facing frames, 26px collision radius).
- **Damage model (`damageBoss`):** a weak-point hit always damages HP (×`weakPoint.damageMult` 2.5 for projectiles, ×`weakPoint.laserDamageMult` 1.3 for the Sniper laser, passed as the 6th argument and shown in the hit marker), bypassing the shield. The verdict comes from a *path* test, not a point test (AF-0016/AF-0162, `src/weakPointSweep.js`): the boss body (`hitRadius` 66) fires its overlap before a bullet can be within a node's `hitRadius` 8 (orbit 58 + 8 = 66), so `onBulletHitEnemy` calls `bulletNodeHit()` (before the bullet is destroyed), which tests the segment from the bullet body's previous to current centre, carried `weakPoint.sweepAheadPx` (16) further along its direction, against each node and keeps the first node on that path (nodes on the far side of the body stay out of reach). The Sniper's hitscan uses `laserBossHit()`: the first *near-side* node along the beam counts, once per laser shot (`nearSideNodes()`: a node counts only if it is on the shooter's side of the line through the boss centre perpendicular to the beam, i.e. `(node - centre) . (B - A) <= 0`, the same limit a bullet has because it stops at the body; far-side nodes the beam crosses are ignored); Beam is a stream of projectiles, so each bullet (one per 60 ms fire event) is its own swept shot. Both pass the verdict to `damageBoss(boss, x, y, amount, weak)`; with `weak` undefined (plasma splash, the `hitBoss` hook) the old point test runs. The hit spark is drawn at the node's entry point, or for a non-weak laser hit at the point the beam enters the body, so it is always on the boss. Shielded normal enemies still front-block the Sniper using the player as the direction. Otherwise, if `shieldUp`, the hit chips the shield (shatters at 0); once down, hits damage HP. The shield is restored each new phase. Piercing bullets are throttled per-bullet (`pierceHitCooldownMs`); other enemies use `CFG.bullet.pierceRehitMs` per enemy.
- **Phases (3):** `bossTryPhaseChange` advances at 66% / 33%: restore shield, idle `transitionMs`, reconfigure weak points, `resetBossPowerTimers`, flash/shake, `bossPhase` SFX.
- **Powers (`updateBoss` → `castBossPower`):** each power in the variant's current-phase list runs on its own scaled cooldown (`bossPowerCooldown`). Library (`CFG.boss.powers`): `summon`, `barrage`, `spiral`, `aimedVolley`, `charge` (→ `bossSlam` shockwave), `nova`, `beamSweep`, `mirrorClones`, `gravityWell`, `dotField`, `missiles` (Overlord homing missiles, sprite `overlord_missile.png`), `shieldSlam`.
- **Charge edge stop:** a `charge` runs `durationMs` at `speed` toward the player, but ends early once the boss centre would leave `[edgePad, arenaW - edgePad] x [edgePad, arenaH - edgePad]` (`CFG.boss.powers.charge.edgePad`, = `hitRadius`; live `arenaW/arenaH`). `chargeStop` (`src/bossGeometry.js`) returns the clamped centre; `updateBoss` resets the body there and the normal slam + cooldown branch runs, so the boss is never off-screen/unhittable after a charge.
- **Wave-gated summons:** `bossSummonPool(wave)` returns only enemy types whose `appearFromWave` is **strictly below** the boss's wave (a wave-10 boss can only summon swarmers). The pool is a fixed candidate list in `bossSummonPool`, not derived from `ENEMY_TYPE_ORDER`, so `healer`, `summoner` and `egg` are never summoned.
- **Contact:** `onPlayerHitEnemy` never destroys the boss.
- **Death:** `damageEnemy → killBoss → onEnemyKilled('boss')`: `bossDefeat` SFX, `payBossReward` (big coin), `bossDeathBurst` + death frames, bullet-time slow-mo (`CFG.bulletTime`), `clearBossAdds`, `clearBossProjectiles` (destroys every in-flight `enemyProjectiles` bullet, or only `sourceType === 'boss'` when `CFG.boss.clearAddsOnBossDeath` is false; boss-kill branch only, so `jumpToWave`/`endGame` leave bullets alone), **`Save.setCheckpointWave(this.wave)`** (only on a genuine kill), then `teardownBossState()` (exit boss music/background, clear effects, hide bar). `jumpToWave` and `endGame` tear down without setting the checkpoint.

The boss is **not** in `ENEMY_TYPE_ORDER`; it is only created by `startBossWave()`. The bestiary shows real south-facing portraits for all ten bosses.

### 6.20 Onboarding (interactive scripted tutorial)

A fully scripted, step-by-step tutorial that reuses `GameScene` via `{ tutorial: true }` (no hints during normal runs).

- **Script + sequencer** (`src/tutorial.js`, unit-tested): `TUTORIAL_SCRIPT` steps `move`, `aim-fire`, `dash`, `combo`, `coin`, `gift`, `shield`, `boss`, each with `title`, `body`, `task`, `success`, and a `goal` (`{type, amount}`). `TutorialController` drives `explain → act → (next) → done` via `acknowledge()` / `complete()`.
- **Per-step flow:** `startTutorial()` marks `Save.markTutorialSeen()` and disables waves/random pickups. `enterTutorialStep()` freezes the arena and shows the panel; SPACE/ENTER/click → `acknowledgeTutorial()`; `setupTutorialGoal()` spawns the scenario (target dummies, coins, forced gift/shield); `updateTutorial()` polls `checkTutorialGoal()`; `completeTutorialStep()` shows praise and holds 2s (`TUTORIAL_STEP_DELAY_MS`, arena live) before the next panel. `finishTutorial()` shows the completion panel.
- **Invulnerable & isolated:** `onPlayerHitEnemy`/`damagePlayer` no-op; targets die only to bullets; coins/gift/shield are illustrative (no wallet credit, no shield payout); waves, kill coins and pickup scheduling early-return. `Esc` → `exitToMainMenu` (skips `recordRun`).
- **Entry point:** only `MainMenuScene`'s **TUTORIAL** (shortcut `T`); no auto-launch.

**Demo sandbox** (related): `MonstersScene` → `GameScene { demo: true, demoEnemyId, returnScene }` spawns one enemy type that respawns on kill or Bomber self-detonation (`startDemo`, `scheduleDemoRespawn`); no waves, scoring, coins or damage; `P`/`Esc` returns.

Persistence: `Save.tutorialSeen` (§9).

---

## 7. Catalog: weapons & mods

Defined in `src/catalog.js`. Each item has `id`, `name`, `tier`, `price`, `description`. Weapons have `fire`; mods have `apply(ctx)`. Store icons are loaded under the `store-item-<id>` key.

### 7.1 Tier color codes (UI)

`TIERS = ['common','uncommon','rare','epic','legendary']`; `TIER_COLORS`: common `#aaaaaa`, uncommon `#4caf50`, rare `#2196f3`, epic `#ab47bc`, legendary `#ffb300`. Legendary items are store-locked until best wave 25.

### 7.2 Weapons (10 total, 1 free starter)

| ID | Name | Tier | Price | Fire |
|---|---|---|---|---|
| `pistol` | Pistol | common | **0** (default) | 455ms, `[0]` |
| `burst` | Burst | common | 700 | burst: 3 shots, 100ms apart, 600ms cooldown; fire-rate mods speed only the cooldown |
| `shotgun` | Shotgun | uncommon | 1600 | 800ms, 6 pellets in ±12° (`[-12,-7.2,-2.4,2.4,7.2,12]`), lifetime 350ms |
| `spread` | Spread | uncommon | 1800 | 510ms, `[-25,0,25]` |
| `rapid` | Rapid | rare | 3200 | 130ms, `[0]` |
| `sniper` | Sniper | rare | 3800 | 900ms, **hitscan laser**, piercing, 3 damage |
| `boomerang` | Boomerang | epic | 7200 | 700ms, large (size ×2.2) piercing boomerang, returns after 500ms; click to recall |
| `beam` | Beam | epic | 8500 | 60ms, speed ×1.4, lifetime 600ms (fast-fire stand-in, not a true beam) |
| `plasma` | Plasma Cannon | legendary | 16000 | 385ms, **aoeRadius 60**, size ×2.5, speed ×0.7 |
| `twin-pulse` | Twin Pulse | legendary | 20000 | 250ms, `[-8,8]`, the +8° bullet homes on the nearest enemy |

Behavior notes:
- **Piercing:** bullet isn't destroyed on hit. Re-hits are throttled per projectile: the boss by `CFG.boss.pierceHitCooldownMs` (120 ms, `bullet.bossHitAt`), every other enemy by `CFG.bullet.pierceRehitMs` (120 ms, per-enemy `bullet.pierceHitAt` map, game time; AF-0139). Before AF-0139 a non-boss enemy took a hit on every physics step, so one Boomerang throw killed a Tank. The Sniper is hitscan and unaffected.
- **Hitscan:** `fireLaser()` — segment/circle test against every enemy, `bulletMods.damage` each.
- **Boomerang:** after `returningAfterMs` (or on recall, 1.9× speed) it homes back to the player and is destroyed on arrival.
- **AoE:** on hit, damages all enemies within `aoeRadius` (orange splash).
- **Homing:** the `+offset` bullet lerps toward the nearest enemy (turn 0.08).

### 7.3 Mods (11 total)

`apply(ctx)` mutates the stats context from `buildRuntimeStats` (multipliers 1, deltas 0).

| ID | Name | Tier | Price | Effect |
|---|---|---|---|---|
| `quick-draw` | Quick Draw | common | 600 | `fireRateMult *= 0.9` |
| `pocket-wallet` | Pocket Wallet | common | 900 | `coinDropMult *= 1.2` (kill and wave-clear coins; not the boss reward coin) |
| `stride` | Stride | common | 650 | `moveSpeedMult *= 1.1` |
| `steel-plate` | Steel Plate | uncommon | 1500 | `maxHpDelta += 1` |
| `rocket-boots` | Rocket Boots | uncommon | 1400 | `dashSpeedMult *= 1.35` (dash faster/farther) |
| `combo-glove` | Combo Glove | rare | 3000 | `comboResetMsDelta += 1000` |
| `extra-dash` | Extra Dash | rare | 3600 | `dashCooldownMult *= 0.5` (800→400ms) |
| `eagle-eye` | Eagle Eye | epic | 6800 | bullet speed and lifetime ×1.25 (Shotgun/Beam: speed only, fixed lifetime; no effect on Sniper) |
| `glass-cannon` | Glass Cannon | epic | 8000 | −1 max HP, `fireRateMult *= 1/1.4` |
| `lucky-charm` | Lucky Charm | legendary | 15000 | `luckyChance = 0.3` (double kill and wave-clear coins, not the boss reward), `giftRateMult *= 0.9` |
| `phoenix` | Phoenix | legendary | 18000 | `phoenixCharges += 1` (revive at 1 HP + blast + shield for 20s or 5 hits) |

Mods on the same field stack multiplicatively; the loadout disallows the same mod twice. `magnetRangeMult` remains in the context but no mod uses it now.

### 7.4 Helpers exported from catalog

`WEAPONS`, `MODS`, `WEAPONS_BY_ID`, `MODS_BY_ID`, `getWeapon(id)` (falls back to pistol), `getMod(id)` (null if unknown), `buildRuntimeStats(modIds)`, `TIERS`, `TIER_COLORS`.

---

## 8. Config reference (CFG)

`src/config.js` exports a single `CFG` object (several hundred lines). It is the truth source; this is a summary of its top-level blocks and key defaults.

| Block | Key values |
|---|---|
| `achievements` | `pointsPerLevel: 100` |
| `player` | `speed 220`, `hp 3`, `dashSpeed 600`, `dashDurationMs 150`, `dashCooldownMs 800`, `hitFlashMs 200`, `phoenixBlastRadius 150`, `phoenixBlastDamage 99`, `weaponSwapDelayMs 500` (`fireRateMs 500` is legacy; weapons set rates) |
| `hud` | `hpPips` (size/gap/colors/flash), `waveProgress` (bar size, colors, `lowFraction 0.25`) |
| `bullet` | `speed 520`, `radius 4`, `color 0x37474f`, `bossColor 0xfff3b0`, `lifetimeMs 1200` |
| `enemy` (swarmer) | `speed 60`, `hp 1`, `radius 12`, `contactDamage 1` |
| Enemy types | `tank`, `firecaster`, `splitter`, `bomber`, `egg`, `slime`, `healer`, `summoner`, `dasher`, `shielded`, `teleporter`, `sniper` — each with `hp`, `radius`, `speed`, `appearFromWave`, `spawnRatio`, `maxAlive` plus type-specific timings (see §6.6) |
| `enemyFireball` | `speed 230`, `damage 1`, `lifetimeMs 2600` |
| `boss` | `everyNWaves 10`, `finalWave 100`, `radius 46`/`hitRadius 66`, `shadowMs 1500`, `introMs 1200`, `transitionMs 700`, `contactInvulnMs 700` (i-frames after a boss touch, HP hit or shield block; other contact stays `hitFlashMs × 2`), `baseHp 126`+`hpPerTier 105`, `baseShield 45`+`shieldPerTier 30`, cadence/proj/move/orbit per-tier scaling, `phaseThresholds [0.66, 0.33]`, `hpRampFromTier 5`+`hpRampPerTier2 48`, `weakPoint` (`damageMult 2.5`, `laserDamageMult 1.3`, `sweepAheadPx 16`), `powers{…}`, `reward {baseCoins 350, coinsPerTier 100}`, `bar` (`width 560` is a cap: `GameScene.bossBarWidth(w)` shrinks it to `w - 2 * (sideClearance 112 + 3)` on narrow canvases so it clears MENU and Combo / "N left"), `variants[10]` |
| `waves` | `baseCount 5`, `growthPerWave 3`, `spawnIntervalMs 600`, `interWaveDelayMs 1500`, `enemySpeedGrowth 4`, `speedCapWave 15` |
| `combo` | `resetMs 2500`, `maxMultiplier 50`, `effectScaleCap 8`, `scorePerKillBase 100` |
| `bulletTime` | `scale 0.3`, `durationMs 1000` (boss-kill slow-mo) |
| `kill` | kill-burst shard counts/sizes/speeds, `maxShards 140`, per-type `shardColors` |
| `pause` | button size/gap/offsets, `backdropAlpha 0.66`, `depth 1400`, `accent` |
| `arena` | `800 × 600` (desktop logical size; use `scale.width/height` at runtime) |
| `coin` | `radius 4`, `bigRadius 13`, `magnetRadius 180`, `magnetSpeed 430`, `gravityRadiusMult 1.7`, `gravitySpeed 90`, `drag 0.9`, `maxSpeed 520`, `lifetimeMs 5000`, `warnLastMs 1200` |
| `store` | `waveClearBase 25`, `waveClearPerWave 10`, `coinDropPerKillBase 1` |
| `gift` | spawn `45000–90000ms`, `lifetimeMs 6000`, `warnLastMs 1500`, `radius 13`, `color 0xff80ab`, `durationMs 30000` |
| `shieldBonus` | spawn `60000–120000ms`, `lifetimeMs 6000`, `durationMs 20000`, `maxHits 5`, `coinsPerUnusedHit 30`, star/ring visuals |

---

## 9. Save schema

Storage key: `arenaFight.save.v1`. Example value:

```json
{
  "version": 6,
  "wallet": 587,
  "ownedWeapons": ["pistol", "burst", "spread"],
  "ownedMods": ["quick-draw", "steel-plate"],
  "ownedSkins": ["default", "ninja"],
  "loadout": { "weapon": "spread", "weapons": ["spread", null], "mods": ["quick-draw", null], "skin": "ninja" },
  "settings": {
    "backgroundId": "meadow", "musicEnabled": true, "musicVolume": 0.55,
    "sfxEnabled": true, "sfxVolume": 0.75, "touchControls": "auto", "fullscreen": null, "quality": "auto", "keyAim": false
  },
  "stats": {
    "runsPlayed": 12, "bestWave": 18, "bestScore": 8400, "totalCoinsEarned": 4321,
    "bestCombo": 8, "totalKills": 1840, "bossesDefeated": 6
  },
  "achievements": ["first-blood", "wave-climber-1", "combo-1"],
  "progress": { "checkpointWave": 10 },
  "tutorialSeen": true
}
```

Defaults on first launch: `wallet 0`, `ownedWeapons ['pistol']`, `ownedMods []`, `ownedSkins ['default']`, `loadout { weapon: 'pistol', weapons: ['pistol', null], mods: [null, null], skin: 'default' }`, the settings shown above, all stats 0, `achievements []`, `progress.checkpointWave 0`, `tutorialSeen false`.

- `stats.*` and `achievements` (unlocked ids; tiered ids are `<id>-N`, definitions in `src/achievements.js`) are folded in by `Save.recordRun()` / `Save.unlockAchievements()` at run end (`Save.unlockAchievements()` is also called by `StoreScene` after a weapon purchase completes Arsenal). The game-over panel reads the per-run `summary`/`newAchievements` from the payload (accumulated in `GameScene.runStats`).
- `tutorialSeen` — set when the tutorial starts (§6.20).
- `progress.checkpointWave` — highest boss wave cleared (0 = none); CONTINUE starts at `checkpointWave + 1`. Set only on a confirmed boss kill; monotonic, boss-wave-validated, capped at `CFG.boss.finalWave`.
- `ownedSkins` / `loadout.skin` — cosmetic skins (`'default'` always owned).
- `settings` — background, music/SFX on+volume, touch mode, fullscreen preference, quality.

Migrations (`MIGRATIONS`, keyed by source version): `v1 → v2` two-slot `weapons` array; `v2 → v3` adds `progress`; `v3 → v4` remaps flat achievement ids to tiers (recomputed from stats); `v4 → v5` backfills skins; `v5 → v6` turns the old stored `fullscreen: false` default into `null` (device default; explicit `true` kept). `CURRENT_VERSION` is **6**.

Resilience: corrupt JSON, a non-object, or a missing/failed migration → defaults with a `console.warn`; the unreadable raw bytes are kept in `arenaFight.save.backup` (written before any migration; for corrupt/non-object saves **write-once**: an existing backup that still parses is never replaced). A too-new `version` → defaults in memory plus **read-only mode** (see `isReadOnly()`); the stored bytes are never overwritten. `Save.reset()` is unchanged (no backup). Nothing reads the backup back; restoring is manual. All known fields are deep-merged against defaults.

Compatibility rule: the format is frozen at version 6 and grows only by adding optional fields (see `CLAUDE.md`, enforced by `test/saveCompat.test.js`), so an older open tab can read and rewrite a newer save without loss.

Cross-tab: `Save` refreshes its cache on `storage` events for the save key, adopting only a valid current-version save (never migrating, backing up or resetting), so a stale second tab no longer overwrites the first tab's progress.

---

## 10. Scene transitions

### 10.1 Data passed between scenes

- `IntroScene` → `MainMenuScene`: none.
- `MainMenuScene` → `GameScene`: `{ tutorial, startWave }` (CONTINUE: `checkpointWave + 1`; START/RETRY/NEW GAME: `1`; TUTORIAL: `{ tutorial: true }`).
- `MainMenuScene` → `StoreScene` / `LoadoutScene` / `AchievementsScene`: `{ returnScene: 'MainMenuScene', startWave, ...gameOverData }`; their Back calls `scene.start(data.returnScene, data)`, restoring the game-over view.
- `LoadoutScene` → `GameScene`: `{ tutorial: false, startWave }`.
- `GameScene` → `MainMenuScene` (death): `{ gameOver: true, score, wave, coinsEarned, walletSaved, summary, newAchievements, cause }`; (pause QUIT / tutorial exit): no data.
- `MonstersScene` → `GameScene`: `{ demo: true, demoEnemyId, returnScene: 'MonstersScene' }`.
- `SettingsScene` / `MonstersScene` → `MainMenuScene`: no data.

### 10.2 No double-crediting

Coins are added to the wallet live during play, and `finalizeRun()` records the run once with `persistCoins: false`. `GameScene` also calls `flushRun()` (a `finalizeRun()` under the same `runId`) when the page is hidden (`visibilitychange` to hidden, `pagehide`; unsubscribed on SHUTDOWN) so a reload, tab close or mobile discard keeps the run's stats and achievements; it is skipped for the tutorial, demo, game over and an exit in progress, never touches the wallet and never pauses. Achievements unlocked at a flush are remembered in an in-memory per-run list (`unannouncedAchievements`, never persisted) and `endGame()` passes them, flushed first then the final unlocks, de-duplicated, as the game-over `newAchievements`; quitting or restarting from the pause menu does not reveal them. A flush evaluates achievements with `runEnded: false`, so checks marked `runEnd` (Sharpshooter, which judges the finished run's accuracy) wait for game over or quit; checks that only grow (tiers, First Blood, Untouchable, Arsenal) can unlock at a flush. Menu re-entries (Store/Loadout/Achievements → back) only re-render the passed `gameOverData`; nothing is persisted again.

---

## 11. Known issues / caveats

- **Beam weapon is fake.** It's a very high fire rate with longer-lived bullets, not a true beam.
- **Boomerang may miss on the return path** at high speed — its body is small. Mostly works in practice.
- **Cheat console is dev-only and in-run only**; there is no equivalent on the menu/game-over screen.
- **Touch settings apply on reload.** Scale mode, multitouch pointer count, and the orientation lock are boot-time decisions; changing the touch-controls mode takes effect on the next reload.
- **The store catalog is hard-coded** in `catalog.js`. No external content.
- **Lucky Charm's double-drop** doubles the *count* of 1¢ coin objects spawned (more visual chaos). It also applies to the wave-clear bonus (`payWaveClearBonus`), which is credited straight to the wallet (no coin objects) with its own `luckyChance` roll.
- **`magnetRangeMult` is always 1** (no mod changes it since Magnet Boots became Rocket Boots) but is still multiplied into the magnet radius; `CFG.player.fireRateMs` and `CFG.firecaster.preferredRange` are legacy values nothing reads (firecaster AI uses only `minRange`/`maxRange`).
- **Glass Cannon + Steel Plate** net to `maxHp 3`; deltas are additive so order doesn't matter. Max HP is clamped to ≥ 1.
- **Menu scenes restart on resize** (only `GameScene` reflows live). Store and Loadout carry their tab/selection and slot cursor through the restart via a one-shot `resumeUi` key (`src/scenes/resizeState.js`); a fresh entry opens at the defaults and confirm prompts are dropped.
- **`GameScene.js` is very large** (thousands of lines) and hosts gameplay, bosses, tutorial, demo, HUD and pause; read it with grep + line ranges.

---

## 12. How to extend

### 12.1 Add a new weapon

1. Add an entry to `WEAPONS` in `src/catalog.js` (`id`, `name`, `tier`, `price`, `description`, `fire: { rateMs, angles, bulletMods? }`).
2. For exotic behavior add a `bulletMods` flag and handle it in `handleFire` / `fireBullet` (spawn), `updateBullets` (per-frame), and `onBulletHitEnemy` / `damageEnemy` (on-hit).
3. Add a `128x48` held sprite at `public/assets/player/weapons/<id>.png` (falls back to the rifle overlay) and a store icon.
4. Store and Loadout pick it up automatically. Update `README.md` and §7.

### 12.2 Add a new mod

1. Add an entry to `MODS` with `apply(ctx)`.
2. For a new stat, add it to the initial `ctx` in `buildRuntimeStats` and to `this.runtime` in `GameScene.computeRuntime()`.
3. Read `this.runtime.<field>` where it takes effect. Note gifts can grant any non-legendary mod mid-run, so the effect must tolerate `computeRuntime` being re-run.

### 12.3 Add a new enemy type

1. Add a `CFG.<type>` block with `hp`, `radius`, `speed`, `contactDamage`, `appearFromWave`, `spawnRatio`, `maxAlive`, and any timings.
2. Add `createX(x, y)` (usually via `createEnemySprite`) and an `updateX(...)` branch in `updateEnemies`; add the case to `createEnemyByType`.
3. Insert the type into `ENEMY_TYPE_ORDER` (rarer/later types first).
4. Register sprites in `ENEMY_SPRITES`, a bestiary entry in `ENEMY_BESTIARY`, and a `CFG.kill.shardColors` tint. It is not boss-summonable via `appearFromWave` alone: add it to the `candidates` list in `GameScene.bossSummonPool` if bosses should summon it.

### 12.4 Add a new pickup type

Pattern (used by gift and shield):
1. Config block: spawn delay range, lifetime, warn window, visuals, effect params.
2. Scene state: pickup ref, despawn/warn event refs, overlap ref, active-effect state.
3. Methods: `scheduleNextX`, `spawnX`, `pickupX`, `despawnX`, `clearXTimers`, `activateX`, `endX`/`expireX`, `updateX`.
4. Wire into `create()` (initial schedule, skipped in demo/tutorial), `endGame()` (cleanup) and `update()`; add a HUD indicator.

### 12.5 Tune balance

All numbers live in `src/config.js` (Vite HMR). Common knobs:
- Difficulty: `CFG.enemy.speed`, `CFG.waves.*`, each type's `appearFromWave`/`spawnRatio`/`maxAlive`, `CFG.boss.*` scaling.
- Player feel: `CFG.player.speed`, `dashCooldownMs`, `dashSpeed`; weapon rates in `catalog.js`.
- Economy: `CFG.store.*`, `CFG.boss.reward`, `CFG.coin.lifetimeMs`, `CFG.shieldBonus.coinsPerUnusedHit`; prices in `catalog.js` / `skins.js`.
- Pickups: `CFG.gift.*`, `CFG.shieldBonus.*`.
- Combo: `CFG.combo.*`.

### 12.6 Add a new scene

1. Create `src/scenes/MyScene.js` extending `Phaser.Scene` with `super('MyScene')`.
2. Import it in `src/main.js` and add it to `scene: [...]`.
3. Transition with `this.scene.start('MyScene', data)`; pass `returnScene` if it should return somewhere other than the main menu.
4. Remove `keydown` and `scale` `RESIZE` listeners on `SHUTDOWN`; for responsive layout use `this.scale.width/height` and restart-on-resize; add touch buttons via `sceneUtils.addTouchButton`; start each `keydown` handler with `if (hasCommandModifier(event)) return;` (`sceneUtils.js`) so Ctrl/Cmd/Alt browser shortcuts pass through; call `preloadSfx` for UI sounds.
5. Add the source file to the `src` filter in `.github/workflows/pr-build.yml` if needed.

---

## 13. Glossary

- **Wave** — a batch of `baseCount + (N−1)×growthPerWave` enemies spawned every `spawnIntervalMs`; every 10th wave is a boss wave instead.
- **Boss / boss wave / tier** — a 3-phase shielded boss with weak points; tier = wave / 10; variant from `CFG.boss.variants`.
- **Hell arena** — the boss-wave background overlay (`BOSS_BACKGROUND`).
- **Checkpoint** — `progress.checkpointWave`, the highest boss wave cleared; enables CONTINUE.
- **Combo** — multiplier 1–50, +1 per kill, reset on damage or after `runtime.comboResetMs`. Scales score fully; coins/shards only up to 8.
- **Gift** — pink box pickup granting a **temp mod**: a random non-legendary, unequipped mod active for 30s.
- **Shield (gold star)** — pickup granting 5 absorbed hits over 20s; unused hits pay 30¢ each.
- **Loadout** — 2 weapon slots (swap with `C`), 2 equipment (mod) slots, 1 skin. Read into `this.weapons`/`this.runtime` at `GameScene.create()`.
- **Runtime stats** — per-run values derived from CFG + mods (+ temp mod) in `computeRuntime()`.
- **Coins this run / wallet** — `coinsThisRun` is the in-run counter; the persistent `wallet` is credited live as coins are collected.
- **Owned** — an id in `ownedWeapons`, `ownedMods` or `ownedSkins`.
- **Skin** — cosmetic player sprite set (`src/skins.js`).
- **Phoenix charges** — revives remaining this run.
- **Achievement tier** — Bronze/Silver/Gold/Diamond unlock (`<id>-N`) of a tiered achievement.
- **Demo** — the Monsters-scene sandbox (`GameScene { demo: true }`).
- **Cheat console** — dev-only backtick overlay: jump to wave / add coins.
- **Swarmer** — basic chaser, the fallback spawn type. Other types: see §6.6.

---

## 14. Quick-start for new contributors / LLMs

If you're picking this up, in priority order:

1. Skim §5 (architecture) and §6 (subsystems).
2. Open `src/config.js` for current tunables.
3. Open `src/catalog.js` for all items.
4. Open `src/scenes/GameScene.js` and look at `create()`, `update()`, and the per-system methods named in §6.
5. Make a small change (tweak a CFG value, add a weapon entry) and verify Vite HMR reflects it.
6. Run the game (`npm run dev`), open `http://localhost:5173`, die quickly, navigate Store→Loadout→back. That covers all major scene transitions.

**Recurring patterns** the codebase uses:
- One physics group per entity type (`enemies`, `bullets`, `coins`).
- `time.delayedCall` for one-shot timers (wave delay, despawns). Reference stored on the scene so it can be cancelled.
- `time.addEvent({delay, repeat, callback})` for repeating timers (wave spawns).
- Overlap callbacks via `physics.add.overlap(a, b, callback, null, this)`.
- Visual feedback via `this.tweens.add({...})` — alpha, scale, position.
- Per-frame UI refresh via `updateHUD(time)`; text elements created in `createHUD()`.
- Pause-safe time via `this.time.paused = true`; all events freeze.

---

*End of codebase overview.*
