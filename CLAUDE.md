# Arena Fight — Claude Code Instructions

## Project Context

Arena Fight is a browser-based Phaser 3 arena shooter built with Vite and JavaScript ES modules. The game uses Phaser scenes for intro, menu, gameplay, store, loadout, settings, and monster reference screens.

Start by reading:

- `CODEBASE.md` for the broad project map. Treat source files as the final authority if the doc is stale.
- `src/main.js` for scene registration and boot order.
- `src/scenes/GameScene.js` for gameplay logic.
- `src/config.js`, `src/catalog.js`, `src/enemies.js`, and `src/save.js` for tuning, inventory, enemy metadata, and persistence.

## Commands

Use these commands from the repository root:

```bash
npm install
npm run dev
npm run build
npm run preview
```

`npm run build` is the required verification command before finishing code changes unless the change is documentation-only.

Play harness (headless Chromium, see `docs/autodev/DESIGN.md` §5):

```bash
npx playwright install chromium   # once
npm run play -- --bot fighter --seeds 1-5 --max-wave 20   # bot runs → play-reports/<ts>/summary.md
npm run play -- --crawl-only --viewports desktop,mobile   # UI screenshots, text-overlap + missing-art checks, sprite sheet
npm run play:smoke                # fixed suite vs scripts/play/baselines/smoke.json (gate for gameplay PRs)
npm run play:smoke -- --update-baseline   # only when a gameplay change is intentional
npm run perf:nogpu                # no-GPU check, ~1 min: Canvas chosen, 0 errors in the desktop crawl, >= 30 fps in a wave
npm run perf:nogpu -- --compare   # also GPU and High/Low quality numbers, when available (~1.5-3 min)
```

On Linux with a GPU render node (`/dev/dri/renderD128`), the play harness, the check and probe scripts and e2e run headless Chromium on the GPU (`scripts/lib/browserLaunch.mjs`). macOS and machines without the node keep Playwright's default. Set `AF_NO_GPU` to any non-empty value to force the default, e.g. `AF_NO_GPU=1 npm run play:smoke`.

Renderer (AF-0225): before booting, the game asks for a WebGL context with `failIfMajorPerformanceCaveat` (`src/rendererChoice.js`). If it is refused (no real GPU) it boots `Phaser.CANVAS`, otherwise `Phaser.AUTO`. With `e2e=1`, `?renderer=canvas|webgl|headless` forces one and skips the probe. `E2E_RENDERER=webgl` forces WebGL on a whole e2e run, and every test asserts the renderer of each game it boots (`e2e/fixtures.js`). The daily workflow (`e2e-daily.yml`) runs the suite twice on GPU-less runners, with the default (Canvas) and with forced WebGL, and reports both in one issue: it is closed only when both pass.

No-GPU performance check (AF-0227, `docs/autodev/DESIGN.md` §5.9): `npm run perf:nogpu` forces software rendering itself, so `AF_NO_GPU` need not be set. It exits non-zero unless the game picks the Canvas renderer by itself, the desktop crawl and the measured wave have no page or console errors, and the wave averages at least 30 game steps per second over 20 s, uncapped. Limits: `LIMITS` in `scripts/play/lib/noGpu.mjs`. fps numbers from one machine are not comparable with another's.

Reduce effects and hit-stop (AF-0237): the optional `Save.settings.reduceEffects` (default false; Settings row **EFFECTS: FULL / REDUCED**, key `E`; `?reduceEffects=1|0` overrides it for one page and is never stored) is read through `src/fx.js`. Every `cameras.main.shake`/`flash` in `GameScene` goes through `shakeCamera`/`flashCamera` (`cameraShake`/`cameraFlash`): reduced means shake amplitude 0 (`CFG.fx.reduced.shakeScale`), flashes at `flashAlpha` 0.3 and 0.6x as long, the boss-kill slow-mo skipped (only the dimmed flash stays) and no hit-stop. Small decorations (hit sparks, rings, combo pop, edge tick, boss weak-point cues) stay. Hit-stop (`src/hitStop.js`, `CFG.hitStop`) freezes the simulation (`time.timeScale` 0, Arcade `world.timeScale` `freezeWorldScale`) for `frames` game updates (counted in `update`, never wall-clock) on tank, shielded and bomber kills and a boss shield break; it is skipped for more than `crowdKills` kills in `crowdWindowMs`, within `cooldownMs` of the last stop, in the demo and tutorial, while paused, over or in slow-mo, and it also runs on Low quality (it is timing, not decoration). The scales are saved at the start and restored exactly by `step()` or by `cancelSlowMo()`, which every pause, game-over, exit, slow-mo and shutdown path calls, so time is never left at 0. New shakes and flashes must use the two helpers. `AF_PLAY_QUERY=reduceEffects=1 npm run play:smoke` runs the play harness with the setting on (`AF_PLAY_QUERY` appends URL parameters to bot sessions).

Test frame-rate cap (AF-0224): `?e2e=1&fps=30` caps the game loop at 30 fps to save CPU. It is off without the parameter and ignored without `e2e=1`. The e2e specs (`E2E_QUERY` in `e2e/fixtures.js`), the UI crawl and `scripts/probe/player-hitbox-shot.mjs` use it. Play-harness bot sessions, `e2e/harness.spec.js`, `pauseCheck.mjs` and `giftHpCheck.mjs` stay uncapped: they draw nothing, so the cap saves nothing, and it shifts seeded bot results. Leave `fps` out of the URL for performance measurements.

Art jobs and Codex usage (`docs/autodev/DESIGN.md` §9.1; images are made by the owner's Codex session, work files live in the git-ignored `art-work/`):

```bash
npm run art:job -- art-work/<ID>/<job>     # queue the job to the "Arena Fight Codex" session, wait for DONE.txt (--timeout <min>)
npm run art:check -- art-work/<ID>/<job>   # verify each output in job.md: exists, size, RGBA, clear corners, partly transparent share, limit 12 % for new art (--max-partial <pct> overrides)
npm run -s autodev:codex-gate              # Codex weekly usage as JSON; exit 0 below 50%, 2 at/above, 3 unreadable
```

## Development Rules

- Keep changes scoped to the requested feature or bug fix.
- Preserve user work in the working tree. Do not revert unrelated edits.
- Use existing Phaser scene patterns and config-driven tuning before adding new abstractions.
- Put static game assets under `public/assets/...` and load them through `src/assetPath.js` so production builds work under the GitHub Pages `/arena-fight/` base path.
- **Workflow:** Always create a new branch for any task (e.g., `feat/`, `fix/`, `docs/`, `ci/`) and never commit directly to `main`.
- **Commits:** Break changes into small, logical units and avoid unrelated refactors in the same commit.
- **DCO Sign-off:** Every commit must include the sign-off flag (`git commit -s`).
- **Formatting:** This project uses Biome. Run `npm run check` before committing to ensure code quality and consistent styling.
- **CI Maintenance:** Automatically update the `src` filter in `.github/workflows/pr-build.yml` when adding new source files or configuration that require a full build/test cycle.
- **Security:** Avoid storing sensitive tokens in `localStorage`. Sanitize all user-provided strings before DOM insertion.
- Keep persistent player state in `src/save.js` and avoid creating new localStorage keys unless there is a migration plan.
- **Save compatibility (owner rule, 2026-12-16):** the save format is frozen at `CURRENT_VERSION = 6`. Change the save only by **adding optional fields** with a default in `DEFAULTS()`; never remove, rename or change the type or meaning of an existing field, and do not raise `CURRENT_VERSION` or add a migration. An older build left open in a tab must read a newer save and write it back unchanged (`mergeDefaults` keeps unknown fields). `test/saveCompat.test.js` enforces this; editing its frozen version or field list needs the owner's explicit approval.
- Prefer changing `src/config.js` for gameplay tuning values such as wave timing, enemy appearance waves, prices, movement, and coin behavior.
- For visual UI work, keep the game-first retro style and verify text does not overlap at the fixed `800x600` canvas size.

## Documentation Maintenance

When a major change is made, update documentation in the same change. A major change includes:

- Scene flow, menu structure, or boot behavior.
- Save schema, coin persistence, store/loadout behavior, or settings.
- Enemy types, wave appearance rules, weapons, mods, or power-ups.
- Asset pipeline, generated assets, or required public asset paths.
- Run, build, deployment, or verification commands.

At minimum, check whether `CODEBASE.md`, `README.md`, `CLAUDE.md`, and `AGENTS.md` need updates. If the change only affects one agent file, keep the other agent file consistent when the guidance applies to both.

## Current Architecture Notes

- `IntroScene` runs first and transitions to `MainMenuScene`.
- `MainMenuScene` is the single menu and also renders game-over details when reached after death.
- `GameScene` owns gameplay and records completed runs before returning to `MainMenuScene`.
- Store, loadout, settings, monsters, and achievements are separate scenes reached from the main menu.
- Achievements are tiered (Bronze/Silver/Gold/Diamond). `src/achievements.js` defines each achievement as either tiered (`tiers` of ascending targets + `progress(ctx)`, one unlockable id per tier `<id>-N`) or boolean (`check(ctx)` + `points`, a single id). `evaluateAchievements` emits the newly-passing ids; tier metals carry points (Bronze 10 / Silver 25 / Gold 50 / Diamond 100). `AchievementsScene` is a category-tabbed badge gallery: badges are full-colour when unlocked and grey-tinted while locked (one PNG per tier at `public/assets/achievements/<tierId>.png`, with a drawn-medallion fallback via `sceneUtils.addBadge`). `MainMenuScene` adds a "Best" showcase (Best Wave / Best Score / Bosses, rarest badge, achievement level) and animates a grey→colour badge reveal for new unlocks at game over.
- `Save.achievements` stays an array of unlocked ids. Schema is at `CURRENT_VERSION = 6`; the v3→v4 migration remaps the old flat achievement ids onto the tiered scheme (recomputing tier unlocks from the persisted lifetime stats, no unlocks lost), v4→v5 backfills character skins, and v5→v6 turns the old stored `fullscreen: false` default into `null` (device default; an explicit `true` is kept). `CFG.achievements.pointsPerLevel` tunes the points→level curve.
- **Touch controls (AF-0194):** `src/input/touchControls.js` builds floating twin sticks in touch mode only: touch anywhere on the left half moves, anywhere on the right half aims and fires while held. The stick base is placed at touch-down, vectors are measured from it, and it follows the thumb past the radius. Tunables live in `CFG.touch` (CSS px, scaled by `touchScaleFor(displayHeight)`; stick radius 60 CSS px, deadzone, drag-follow, rest-hint alpha, button radii). Rest hints and buttons are the `isOccluded` pickup-clearance zones. The intent API (`getMove/getAim/isFiring/consume*`) is unchanged; a button tap never starts a stick. DASH dims while cooling down (AF-0272: `buttonStyle(held, cooling)`, `CFG.touch.button.cooling*`, set per update by `GameScene`; cooling wins over held; display only). Touch mode also draws an aim crosshair (AF-0195, `src/input/aimReticle.js`, `CFG.touch.crosshair`): a soft, see-through pixel reticle (`color` 0xdfe6ea, a faint dark outline, held alpha `activeAlpha` 0.6) about 32 CSS px across at the player plus `distance` (160 logical px) along `aimAngle`, clamped inside the arena, with a dotted aim line from the gun (`aimLine`). Visible only while the aim thumb is down; on release it fades out over `fadeOutMs` (160) and is hidden (no idle crosshair); it stays on Low quality (aiming information); hidden while paused and after death; depth 4.8 (below the player and HUD). Desktop has no reticle object (`state.aimReticle` is null). Touch aim also has a light **aim assist** (AF-0196, `src/input/aimAssist.js`, `CFG.touch.aimAssist` `{ enabled, coneDeg 25, range 480, strength 0.85 }`): `GameScene.updateAim()` passes the right stick's angle through the pure `assistAngle(raw, player, enemies, cfg)`, which bends it up to 85% of the way toward each live enemy (boss body included, weak points and decoys not) inside the 25 deg cone and 480 px range: full pull to 12.5 deg off, fading to zero at 25 deg; pulls from enemies on opposite sides cancel (summed, divided by max(1, summed weights)), so the player can still aim between enemies. A thumb 5/10/15/20/25 deg off one enemy ends up 0.8/1.5/4.8/13.2/25 deg off. It leaves the angle raw with no enemy in the cone. The crosshair and shots use the assisted `aimAngle`. Desktop mouse aim and `testInput.aim` (bots/harness) are untouched; there is no Settings toggle (it would need a new optional save field).
- **Autopause on a hidden page (AF-0279, owner-approved):** on every device a live run opens the normal pause menu when the page becomes hidden (Phaser `HIDDEN` on `game.events`: another tab, minimised), through `GameScene.watchInterrupts`/`onInterrupt` and the pure decision `shouldAutoPause` in `src/autoPause.js` (touch mode adds the portrait turn). A plain window blur while the page stays visible never pauses (AF-0049). No pause in the tutorial, the demo, at game over or while leaving, with the cheat prompt open, or when already paused. It is always on (no setting). The handler runs synchronously in `visibilitychange`, before any frame with Phaser's hidden-tab time jump, and `beginFreeze` keeps the last frame's `time.now`, so the existing `endFreeze` shift covers the hidden span: the feature adds no shift of its own, and new deadlines must follow the same rule. Headless pages never fire HIDDEN (Phaser reads `document.hidden`, not `visibilityState`), so bots and e2e are unaffected; `e2e/autoPause.spec.js` sets `document.hidden` and dispatches `visibilitychange`.
- Background music and gameplay sound effects are loaded through `src/audio.js`; music and sound-effect enabled state and volume persist in `Save.settings`.
- `src/viewport.js` owns the responsive scale strategy and fullscreen: desktop windowed stays `Scale.NONE` 800×600 (unchanged); mobile/touch uses `Scale.FIT` with a fixed height (600) and an aspect-matched width so the canvas fills the device with no bars; desktop fullscreen switches to `Scale.FIT`. Use `this.scale.width/height` (or `GameScene.arenaW/arenaH`, updated in `handleResize`) for any centered/right/bottom-anchored layout instead of `CFG.arena.width/height`. Fullscreen defaults **on for mobile/touch and off for desktop**: `Save.settings.fullscreen` is `null` (device default) until the player picks On/Off via `F` or the Settings row; `viewport.js` `fullscreenPreferred(setting, touch)` resolves it. When the resolved preference is on, `requestFullscreenIfEnabled` auto-enters on the first Intro tap (browsers require a gesture). Where the browser has no element fullscreen (every iPhone browser; `fullscreenSupported()` in `src/viewport.js`, feature detection on `document.fullscreenEnabled` / `webkitFullscreenEnabled`, AF-0232) the Settings FULLSCREEN row and the `F` hint are hidden, `F` does nothing (Settings and `GameScene`) and the first Intro tap does not auto-enter; the saved preference is left untouched. `GameScene` reflows live on resize (no restart); menu scenes restart-on-resize. **Visible-area sizing (AF-0193):** on touch, the logical width comes from `visibleViewportSize()` (`window.visualViewport` where available, else `innerWidth/innerHeight`; iOS `innerHeight`/`100vh` include the toolbar area) and the `#game` container is pinned (`position: fixed`) to the visual viewport minus `env(safe-area-inset-*)` (`containerBox`, `fitTouchContainer`), re-applied on window `resize`/`orientationchange` and on `visualViewport` `resize` (toolbar show/hide). Desktop is untouched. Shared cover-fit background helper: `src/scenes/sceneUtils.js`.
- The saved wallet should survive death; avoid double-crediting coins at game over.
- **Quality** (`src/quality.js`, AF-0226): Settings Auto / High / Low (`Save.settings.quality`, optional field; `?quality=` wins and is not stored). Low drops decoration only (kill shards, boss muzzle flash and death rings, boss background cross-fade) and must keep drawing the same random numbers as High. Never make telegraphs, warning flashes, hitbox areas, status colours, hearts or pickups depend on it, and do not change tweens on physics objects (their scale resizes the Arcade body). Auto is Low on Canvas, or after several seconds under about 24 fps or with repeated stalls (`CFG.quality.detect`); a steady 30 fps must never trigger it (owner rule). With `?e2e=1&fps=…` frame times are not measured; Canvas is still Low.
- **Tints on Canvas** (`src/canvasTint.js`): Phaser's Canvas renderer ignores `setTint`/`setTintFill`, so on Canvas only (a `postBoot` callback in `src/main.js`; WebGL is untouched) `renderer.batchSprite` is wrapped to draw a tinted object from a cached, pre-tinted copy of its frame. Call sites keep using `setTint`. The cache is bounded by pixels (LRU), tint colours are rounded to 5 bits per channel, and a removed texture's copies are freed. Not covered, so do not rely on them on Canvas: per-corner tints (top-left applies), cropped objects, particles, tinted `Text`, and a texture redrawn in place after it has been tinted.
- **Character skins** (`src/skins.js`, `SKINS`/`SKINS_BY_ID`) are coin-bought cosmetic player-body swaps. The Store has a third **SKINS** tab (flat list sorted cheapest→most expensive; buy auto-equips, owned skins one-tap EQUIP); `LoadoutScene` has a fifth **SKIN** slot. Owned/equipped state lives in `Save.ownedSkins` and `Save.loadout.skin` (the `v4 → v5` migration backfills `['default']`/`'default'`). The default skin (`default`/"Recruit", price 0, always owned) keeps the original `assets/player/body/` art. A skin is a full alternate set of the 48 player frames under `public/assets/player/skins/<id>/<dir>-<pose>.png`; `GameScene.playerFrameKey()` resolves to the equipped skin's frame when `skin.assetsReady` and the texture exists, else falls back to the default frame per-pose. **All seven non-default skins (ninja, girl/Ranger, panda, robot/Mech, knight, pirate, astronaut) now ship full frame sets and are `assetsReady: true`.** Store rows/preview and the loadout SKIN slot show each skin's own `south-idle` thumbnail via `skinThumb()`. The `tint` field is retained only as the placeholder look for any future skin added before its art lands — set such a skin's `assetsReady` to `false` until then. Generation prompts/paths/sizes: `plan_docs/skin-image-prompts.md`.
- **Boss checkpoints:** clearing a boss wave records a persistent checkpoint (`Save.progress.checkpointWave`, set via `Save.setCheckpointWave(this.wave)` on confirmed boss defeat in `GameScene.onEnemyKilled('boss')` — monotonic, boss-wave-validated, capped at `CFG.boss.finalWave`). When `checkpointWave > 0`, `MainMenuScene` offers **CONTINUE** (resume at `checkpointWave + 1`) and **NEW GAME** (fresh wave-1 run, which keeps the checkpoint). The start wave flows via `scene.start('GameScene', { startWave })`; `GameScene.create` reads `data.startWave` (default 1) and `beginAtWave()` is shared with the `jumpToWave` cheat.
- Every `CFG.boss.everyNWaves`th wave (default 10) is a boss wave: `GameScene.startBossWave()` spawns a large, 3-phase, shielded boss (orbiting weak points, summons its own minions) instead of the normal spawn cadence. Each boss wave uses a different archetype from `CFG.boss.variants` (`bossVariant(tier)`), with distinct colours/powers and difficulty scaling with the wave; the final boss is **The Annihilator** at `CFG.boss.finalWave` (100). Bosses can only summon enemy types whose `appearFromWave` is below the boss's wave (`bossSummonPool`). The boss is created only by `startBossWave()` and is not in `ENEMY_TYPE_ORDER`. Art-backed variants set an `id` and register frames in `BOSS_SPRITES`; generated boss art now covers all ten variants, Warden through The Annihilator; the palette-tinted primitive remains only as a fallback for a future variant without art. Per-wave sprite-generation prompts are in `plan_docs/boss-image-prompts.md` and `plan_docs/boss-retro-art-prompts.md` (overall design in `plan_docs/plan-boss.md`).
- Boss waves also swap the arena field to a hostile **"hell arena"** background in lockstep with the boss music: `startBossWave()` calls `enterBossBackground()` (cross-fades `hell-arena.png` over the player's selected background across `CFG.boss.transitionMs`) and every `exitBossMusic` site also calls `exitBossBackground()` (`teardownBossState`, `endGame`, `SHUTDOWN`). The hell background is the `BOSS_BACKGROUND` export in `src/backgrounds.js`, kept out of the Settings picker. A `bossBackgroundActive` flag mirrors the music `bossMode`; while set, standard player bullets use `CFG.bullet.bossColor` (light) for readability over the dark floor. While the flag is set the player also gets a hard-pixel **rim** (`src/playerRim.js`, tuned by `CFG.boss.playerRim` `{ enabled, color, thickness }`): eight flat-colour silhouette copies of the current player frame, offset `thickness` px in the 8 compass directions behind the sprite and re-synced each `updatePlayerVisuals()`. The silhouette is a cached canvas texture (source-in fill), so it renders the same under WebGL and Canvas (no preFX glow, no tintFill). `enterBossBackground()` shows it and `exitBossBackground()` (hence `teardownBossState`, `endGame`, `SHUTDOWN`) removes it; its colour is deliberately distinct from the shield ring, `CFG.bullet.bossColor` and the weak points. Generation prompt: `plan_docs/boss-retro-art-prompts.md`. **Boss plate and emblems (AF-0252):** `public/assets/ui/boss-plate.png` (480x80 iron plate with an emblem socket) and `boss-emblems.png` (480x48, ten 48x48 frames) are loaded by `src/bossPlate.js` (`preloadBossPlate`). The boss banner (`showWaveBanner(..., emblemId)`) is drawn on the plate (three slices, 60 px high, at least 360 wide, widened and clamped to x 92..width-98 so the long final-boss text fits and Score/Combo stay clear) with the variant's 48 px emblem in the socket, found by `variant.id` (`bossEmblemFrame`), and both ride the text's alpha tween; a 24 px emblem sits left of the boss-bar name for the whole fight (`showBossBar`, removed in `hideBossBar`/`teardownBossState`, `endGame` and `SHUTDOWN`; the fading plate is dropped when the bar shows, so it never overlaps the bar). No tint, nothing quality-gated; with either file missing the banner is text-only and the bar name plain. Test: `test/bossPlate.test.js`; probe `scripts/probe/boss-plate-shots.mjs`.

## Autonomous development

Arena Fight is also developed by an autonomous loop (orchestrator + sub-agents).
When working on the loop, the backlog, or an `AF-NNNN` item, read
`docs/autodev/DESIGN.md` (how the loop works) and `docs/autodev/VISION.md`
(what the game should become; the judging rubric).

- Backlog: `backlog/BACKLOG.md` (all items, rejected included) + `backlog/items/`.
- Owner decisions: `backlog/DECISIONS.md`; unanswered questions: `backlog/OPEN-QUESTIONS.md`. Check both before asking the owner.
- Loop procedure: `.claude/skills/autodev-cycle/SKILL.md`; sub-agents in `.claude/agents/`.
- Kill switch: create `backlog/PAUSE`.
- Owner-gated: save schema/migrations and dependencies never ship without the owner.
- Gameplay changes keep `npm run play:smoke` green; update its baseline only for intended changes.
