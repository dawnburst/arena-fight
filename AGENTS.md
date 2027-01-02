# Arena Fight — Codex Agent Instructions

## Scope

These instructions apply to the entire repository. Follow them when working as an OpenAI Codex agent in this project.

## Project Overview

Arena Fight is a Phaser 3 + Vite browser game using JavaScript ES modules. The desktop windowed canvas is fixed at `800x600`; on mobile/touch the game is responsive (fixed height 600, width grows to match the device aspect via `Scale.FIT`, sized from the visible viewport inside the safe area) and fullscreen-capable — see `src/viewport.js`. The main code lives in `src/`, while browser-served assets live in `public/assets/`.

Important files:

- `src/main.js` registers Phaser scenes.
- `src/scenes/IntroScene.js` shows the first-load intro.
- `src/scenes/MainMenuScene.js` owns the main menu and game-over details. When a boss checkpoint exists (`Save.getCheckpointWave() > 0`) it shows **CONTINUE** (resume at `checkpointWave + 1`) and **NEW GAME** (fresh wave-1 run, keeps the checkpoint) and surfaces the checkpoint on the death screen. It also renders a "Best" showcase and the end-of-run grey→colour achievement-badge reveal.
- `src/scenes/GameScene.js` owns gameplay, including the boss fights that replace every `CFG.boss.everyNWaves`th wave (default 10) — large, 3-phase, shielded bosses with orbiting weak points that summon their own minions. Each boss wave uses a different archetype from `CFG.boss.variants` (distinct colours/powers, difficulty scaling with the wave; final boss at wave 100), and bosses only summon enemy types from earlier waves, from the fixed `bossSummonPool` candidate list (not healer, summoner or egg). Generated boss art now covers all ten variants (Warden through The Annihilator); the primitive remains only as a fallback for a future variant without art. See `plan_docs/plan-boss.md` for the design and `plan_docs/boss-image-prompts.md` for per-wave sprite prompts. Boss waves also cross-fade the field to a hostile **"hell arena"** background (the `BOSS_BACKGROUND` export in `src/backgrounds.js`, kept out of the Settings picker) in lockstep with the boss music — `enterBossBackground()`/`exitBossBackground()` sit beside every `enterBossMusic`/`exitBossMusic` call — and switch standard player bullets to `CFG.bullet.bossColor` for readability over the dark floor; the player also gets a hard-pixel rim (`src/playerRim.js`, `CFG.boss.playerRim`) shown/removed with the background (WebGL and Canvas safe); prompt in `plan_docs/boss-retro-art-prompts.md`. The boss banner sits on `public/assets/ui/boss-plate.png` with the variant's 48 px emblem (`boss-emblems.png`, frame by `variant.id`) and a 24 px emblem stands left of the boss-bar name (`src/bossPlate.js`, AF-0252); missing art falls back to plain text.
- `src/canvasTint.js` makes `setTint`/`setTintFill` work on the Canvas renderer, which ignores them: on Canvas only, tinted objects are drawn from cached pre-tinted copies of their frames (WebGL is untouched; call sites keep using `setTint`). Not covered: per-corner tints, cropped objects, particles, tinted `Text`, and textures redrawn in place.
- `src/scenes/StoreScene.js`, `LoadoutScene.js`, `SettingsScene.js`, `MonstersScene.js`, and `AchievementsScene.js` own secondary screens. The Store has a third **SKINS** tab and the Loadout a fifth **SKIN** slot for character skins.
- `src/scenes/AchievementsScene.js` is the tiered-achievement badge gallery (category tabs, grey-while-locked / colour-when-unlocked badges, tap-to-detail progress bars). `src/achievements.js` holds the tiered/boolean definitions, `evaluateAchievements`, and progress/points helpers (`tierProgress`, `unlockedPoints`, `bestUnlock`, `playerLevel`). Badge images live at `public/assets/achievements/<tierId>.png`; `src/scenes/sceneUtils.js` exposes `addBadge`/`applyBadgeState` (PNG with a drawn-medallion fallback).
- `src/config.js` contains gameplay tuning.
- `src/input/touchControls.js` builds the touch-mode floating twin sticks (AF-0194): touching the left half moves, the right half aims and fires while held; the stick base is placed at touch-down and follows the thumb past the radius. Tunables are in `CFG.touch` (CSS px scaled by `touchScaleFor(displayHeight)`, stick radius 60 CSS px, deadzone, drag-follow, rest-hint alpha, button radii). Rest hints and buttons are the `isOccluded` pickup-clearance zones; the `getMove/getAim/isFiring/consume*` intent API is unchanged and a button tap never starts a stick. DASH dims while cooling down (AF-0272: `buttonStyle(held, cooling)`, `CFG.touch.button.cooling*`, set per update by `GameScene`; cooling wins over held; display only). Touch mode also draws an aim crosshair (AF-0195, `src/input/aimReticle.js`, `CFG.touch.crosshair`): a soft, see-through pixel reticle (`color` 0xdfe6ea, a faint dark outline, held alpha `activeAlpha` 0.6) about 32 CSS px across at the player plus `distance` (160 logical px) along `aimAngle`, clamped inside the arena, with a dotted aim line from the gun (`aimLine`). Visible only while the aim thumb is down; on release it fades out over `fadeOutMs` (160) and is hidden (no idle crosshair); it stays on Low quality (aiming information); hidden while paused and after death; depth 4.8 (below the player and HUD). Desktop has no reticle object (`state.aimReticle` is null). Touch aim also has a light **aim assist** (AF-0196, `src/input/aimAssist.js`, `CFG.touch.aimAssist` `{ enabled, coneDeg 25, range 480, strength 0.85 }`): `GameScene.updateAim()` passes the right stick's angle through the pure `assistAngle(raw, player, enemies, cfg)`, which bends it up to 85% of the way toward each live enemy (boss body included, weak points and decoys not) inside the 25 deg cone and 480 px range: full pull to 12.5 deg off, fading to zero at 25 deg; pulls from enemies on opposite sides cancel (summed, divided by max(1, summed weights)), so the player can still aim between enemies. A thumb 5/10/15/20/25 deg off one enemy ends up 0.8/1.5/4.8/13.2/25 deg off. It leaves the angle raw with no enemy in the cone. The crosshair and shots use the assisted `aimAngle`. Desktop mouse aim and `testInput.aim` (bots/harness) are untouched; there is no Settings toggle (it would need a new optional save field).
- `src/catalog.js` contains weapons and mods.
- `src/skins.js` contains the character-skins catalog (`SKINS`) — coin-bought cosmetic player-body swaps. Owned/equipped state is `Save.ownedSkins`/`Save.loadout.skin` (`v4 → v5` migration). All seven non-default skins now ship full per-skin frame sets under `public/assets/player/skins/<id>/<dir>-<pose>.png` and are `assetsReady: true` (the `tint` placeholder remains only for any future skin added before its art lands); prompts in `plan_docs/skin-image-prompts.md`.
- `src/enemies.js` contains enemy sprite metadata and monster-menu copy.
- `src/save.js` contains localStorage persistence (versioned migrations, `CURRENT_VERSION` 6). Boss checkpoints live in `progress.checkpointWave` (accessors `getCheckpointWave` / `setCheckpointWave` / `resetCheckpoint`); `setCheckpointWave` is monotonic, boss-wave-validated, and capped at `CFG.boss.finalWave`. Recorded on confirmed boss defeat in `GameScene`. The `v3 → v4` migration remaps the old flat achievement ids onto the tiered scheme (recomputed from lifetime stats; `Save.achievements` stays an array of unlocked ids); `v4 → v5` backfills character skins; `v5 → v6` turns the old stored `fullscreen: false` default into `null` (device default: on for mobile, off for desktop).
- `src/audio.js` owns shared background music loading, setting synchronization, and gameplay sound-effect helpers.

Read `CODEBASE.md` for a broad map, but verify against source before changing behavior because implementation may move faster than the documentation.

## Commands

Run commands from the repo root:

```bash
npm install
npm run dev
npm run build
npm run preview
```

Before finishing any code change, run:

```bash
npm run build
```

If the change is documentation-only, no build is required.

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

Quality (AF-0226): `src/quality.js` picks High or Low from the optional `Save.settings.quality` (`auto`/`high`/`low`), which `?quality=` overrides (also without `e2e=1`). Low drops decoration only (kill shards, boss muzzle flash and death rings, boss background cross-fade) and draws the same random numbers as High; new effects that carry information (telegraphs, warnings, hitbox areas, status colours, pickups) must not depend on it. Auto is low on Canvas, or when frames are slow or keep stalling for several seconds (`CFG.quality.detect`). With `?e2e=1&fps=…` frame times are not measured.

Reduce effects and hit-stop (AF-0237): the optional `Save.settings.reduceEffects` (default false; Settings row **EFFECTS: FULL / REDUCED**, key `E`; `?reduceEffects=1|0` overrides it for one page and is never stored) is read through `src/fx.js`. Every `cameras.main.shake`/`flash` in `GameScene` goes through `shakeCamera`/`flashCamera` (`cameraShake`/`cameraFlash`): reduced means shake amplitude 0 (`CFG.fx.reduced.shakeScale`), flashes at `flashAlpha` 0.3 and 0.6x as long, the boss-kill slow-mo skipped (only the dimmed flash stays) and no hit-stop. Small decorations (hit sparks, rings, combo pop, edge tick, boss weak-point cues) stay. Hit-stop (`src/hitStop.js`, `CFG.hitStop`) freezes the simulation (`time.timeScale` 0, Arcade `world.timeScale` `freezeWorldScale`) for `frames` game updates (counted in `update`, never wall-clock) on tank, shielded and bomber kills and a boss shield break; it is skipped for more than `crowdKills` kills in `crowdWindowMs`, within `cooldownMs` of the last stop, in the demo and tutorial, while paused, over or in slow-mo, and it also runs on Low quality (it is timing, not decoration). The scales are saved at the start and restored exactly by `step()` or by `cancelSlowMo()`, which every pause, game-over, exit, slow-mo and shutdown path calls, so time is never left at 0. New shakes and flashes must use the two helpers. `AF_PLAY_QUERY=reduceEffects=1 npm run play:smoke` runs the play harness with the setting on (`AF_PLAY_QUERY` appends URL parameters to bot sessions).

**Practice room** (AF-0371, `GameScene` with `data.practice`, `CFG.practice`): a **[TRY]** button on every Store weapon row (also key `T` on the selected row) starts `GameScene` with `{ practice: true, practiceWeapon, returnScene: 'StoreScene', returnData }`. It is the Monsters demo sandbox (`this.demo` is also true, so every demo guard applies: no damage, coins, score, combo, runStats, waves, gifts, shields, hit-stop, slow-mo, `finalizeRun`, `flushRun` or save write; the wallet cheat prompt is off) with six dummy targets instead of one monster (`startPractice`, `updatePractice`, `updatePracticeDummy`): four still and two that walk a sine lane on the room's own clock (frame delta, no scene-clock deadline). A dummy is a swarmer sprite with `CFG.practice.dummyHp` (5) that comes back `respawnMs` (900) of frame time after it dies, plus faint distance rings. Every weapon is in the room, owned or not, in Store order: `C` next, `X` back, `1`-`0` pick, touch `SW`; the HUD shows the weapon strip and a caption with its description. **Weapons only:** equipped mods are ignored (`computeRuntime` uses none, no mod icons). Leaving: Esc/P, or the touch **EXIT** button (the MENU button's label), returns to the Store on the same tab and row (`returnData.resumeUi`). A kill plays the death sound and leaves a splat and a ring; it skips the shard burst (that draws `Math.random`), so the room draws no random numbers. The save is never touched (`e2e/practice.spec.js` compares the stored JSON and the in-memory save before and after); `test/practiceRoom.test.js` scans the room's source for random, timers and `Save` writes. `snapshotForTests().practice` reports it; crawl states `store-practice` and `store-practice-sniper`.

Test frame-rate cap (AF-0224): `?e2e=1&fps=30` caps the game loop at 30 fps to save CPU. It is off without the parameter and ignored without `e2e=1`. The e2e specs (`E2E_QUERY` in `e2e/fixtures.js`), the UI crawl and `scripts/probe/player-hitbox-shot.mjs` use it. Play-harness bot sessions, `e2e/harness.spec.js`, `pauseCheck.mjs` and `giftHpCheck.mjs` stay uncapped: they draw nothing, so the cap saves nothing, and it shifts seeded bot results. Leave `fps` out of the URL for performance measurements.

## Workflow & Git Standards

Follow these rules for all development tasks:

- **Branching:** Always create a new branch for every task using best practice naming conventions (e.g., `feat/description`, `fix/description`, `ci/description`, `docs/description`, `refactor/description`). Never work directly on the `main` branch.
- **Logical Commits:** Break your changes into small, logical units. Do not bundle unrelated changes into a single commit.
- **Sign-off:** Every commit must include the Developer Certificate of Origin (DCO) sign-off. Use the `-s` flag with `git commit`.
- **Code Formatting:** This project uses [Biome](https://biomejs.dev/). Before committing, ensure you run `npm run check` to format and lint your changes.
- **CI Maintenance:** If you add new source directories or files that should trigger a full build/test run, ensure you update the `src` filter in `.github/workflows/pr-build.yml`.
- **Security:** Do not store sensitive data in `localStorage`. Follow strict XSS prevention when manipulating the DOM. Validate all external inputs.

## Coding Guidelines

- Use `rg` for searches.
- Use `apply_patch` for manual file edits.
- Keep edits narrow and avoid unrelated refactors.
- Respect existing user changes in the working tree.
- Do not run destructive git commands such as `git reset --hard` or `git checkout --` unless explicitly requested.
- Prefer existing project patterns over new architecture.
- Keep gameplay values configurable through `src/config.js` where practical.
- Keep persistent state changes centralized in `src/save.js`.
- **Save compatibility (owner rule, 2026-12-16):** the save format is frozen at `CURRENT_VERSION = 6`. Change the save only by **adding optional fields** with a default in `DEFAULTS()`; never remove, rename or change the type or meaning of an existing field, and do not raise `CURRENT_VERSION` or add a migration. An older build left open in a tab must read a newer save and write it back unchanged (`mergeDefaults` keeps unknown fields). `test/saveCompat.test.js` enforces this; editing its frozen version or field list needs the owner's explicit approval.
- Keep static images, sprite sheets, and music under `public/assets/...`, and load them through `src/assetPath.js` when referencing them from Phaser code.
- Use Phaser scene transitions rather than DOM overlays for in-game screens.

## Documentation Maintenance

Major changes must update the relevant docs in the same work item. Check these files before finishing:

- `CODEBASE.md`
- `README.md`
- `CLAUDE.md`
- `AGENTS.md`

Update them when changing:

- Scene flow, boot order, menus, or game-over behavior.
- Enemy roster, monster-menu details, wave appearance rules, weapons, mods, or power-ups.
- Save schema, wallet persistence, store/loadout logic, or settings.
- Asset locations, generated images, music, sprite dimensions, or loading conventions.
- Development, build, preview, verification, or deployment commands.

If a rule belongs in both Claude and Codex instructions, update both `CLAUDE.md` and `AGENTS.md` together.

## Verification Checklist

For code changes:

1. Run `npm run build`.
2. If a dev server is already running, refresh the local game and sanity-check the affected scene when feasible.
3. Report any verification that could not be run.

For visual changes:

1. Check the affected screen at the desktop `800x600` canvas, and (for layout work) confirm it still reflows on a wider mobile canvas — use `this.scale.width/height` (or `GameScene.arenaW/arenaH`) instead of hard-coded `CFG.arena.width/height`.
2. Ensure text is readable and does not overlap important UI or gameplay.
3. Keep the retro game feel unless the user explicitly asks for a different style.

## Art jobs (Codex)

Codex generates the game's images on request from the autonomous loop
(`docs/autodev/DESIGN.md` §9.1). When a message starts with `Art job:` it names
a `job.md` file under `art-work/`:

- Read `job.md` and produce exactly the files it lists, with the image
  generation tool, at the listed pixel size, as PNG with a transparent
  background and hard pixel edges. Open the reference images it names first.
- Write only inside that job's folder. Leave game code, assets under
  `public/`, the backlog and git untouched; the loop moves approved images
  into the game.
- Finish by writing `DONE.txt` in the job folder: one line per file (absolute
  path, pixel size, alpha channel yes/no), or the reason a file could not be
  made.

The loop drives this with `npm run art:job -- <job dir>` (queues the message,
waits for `DONE.txt`), `npm run art:check -- <job dir>` (size, alpha, corners,
soft-edge share of every `- out: <abs path> <W>x<H>` line in `job.md`) and
`npm run -s autodev:codex-gate` (weekly Codex usage). Job template:
`scripts/art/job-template.md`.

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
