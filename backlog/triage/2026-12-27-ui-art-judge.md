# UI art triage, judge (2026-12-27, run 1 of the owner's 10-run UI art loop)

Inputs: `2026-12-27-ui-art-candidates.md`, `2026-12-27-ui-art-adversary.md`, `docs/autodev/VISION.md`, DESIGN.md D15/D23/§9.1, crawl shots in `play-reports/triage-2026-12-27-ui-art/shots/` (viewed: desktop menu, game-hud, game-boss, game-over, intro; mobile game-boss, game-over).

Owner (verbatim): "I want you to trigger the loop session 10 times to improve the UI and create a new visual element using codex images. Inspired by the games I mentioned." (NIMRODS: GunCraft Survivor, Onslaught! Arena.) This run's rules, relayed from the owner, override the D23 merge class: samples come first and the owner's approval is quoted in the item. Wiring approved art into existing UI with no balance change is `auto`. Anything that changes gameplay is `owner`. At least one element must be new. The menu logo and backdrop are un-parked.

## Facts checked by the judge (these correct the candidates)
- `startBossWave` (GameScene 2323-2327) already calls `showWaveBanner('⚠ BOSS — NAME', '#ff5252', '30px')`. The banner sits at y 60, holds for 600 ms and fades over 1200 ms (4045-4069). A boss "intro banner" therefore already exists (see also the AF-0246 verdict of 2026-12-26).
- `CFG.boss.variants` order (config 531-648): warden, juggernaut, hexweaver, bombardier, phantom, overlord, tempest, colossus, voidcaller, annihilator. The candidate's order is wrong.
- `CFG.coin.radius` = 4 (config 815), so a coin is 8 px across. `spawnBigCoin` scale-tweens a physics body (4907-4914). `spawnCoins` draws `Math.random` per coin (4884-4885).
- Hearts: `hp-heart`/`hp-heart-empty` are white generated textures, tinted with `cfg.fillColor` and flashed with `cfg.flashColor` (GameScene 6501-6546). The Canvas tint cache (`src/canvasTint.js`) covers whole-frame tints on images, so white-base art keeps both the tint and the flash on Canvas and WebGL.
- `src/buttonFrames.js` `sliceRects()` is size-generic. Only `compose()`/`FRAME_SOURCES` are tied to buttons.
- Layout at 800x600 logical size (mobile uses the same 600 logical height): the title glyphs span about x 58-415, y 78-125. On game over the result panel starts at about y 128 (`crawl_desktop__game-over.png`; the mobile shot has the same gap). Any logo must stay inside about 360x60.

## Score table

| # | Candidate (as narrowed) | Imp | Evid | Vis | Risk | Cost | Total | Verdict | Class | Pri | ID |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1a | Pixel "ARENA FIGHT" logo (menu, game over, intro) | 4 | 4 | 4 | 4 | 4 | **20** | approved | auto | P2 | AF-0250 |
| 2 | HUD icons: white-base hearts (full/empty), white-base shield, gold coin icon | 4 | 4 | 4 | 4 | 4 | **20** | approved | auto | P2 | AF-0251 |
| 4 | Boss plate and per-boss emblems on the existing boss banner and bar (NEW) | 3 | 4 | 4 | 4 | 3 | **18** | approved | auto | P2 | AF-0252 |
| 3 | One nine-slice panel frame, MainMenuScene panels only | 3 | 4 | 4 | 4 | 4 | **19** | approved | auto | P3 | AF-0253 |
| 1b | Painted menu backdrop | 3 | 3 | 3 | 2 | 4 | 15 | needs-owner | — | — | AF-0254 |
| 5 | Coin and gem sprites | 3 | 3 | 3 | 2 | 3 | 14 | rejected | — | — | AF-0255 |
| 6 | Muzzle, spark and burst sprites | 2 | 2 | 3 | 3 | 3 | 13 | rejected | — | — | AF-0256 |
| 7 | Slot frames with rarity border | 2 | 3 | 3 | 3 | 4 | 15 | rejected | — | — | AF-0257 |
| 8 | Pickup sprites (shield orb, gift crate, heart) | 3 | 3 | 4 | 3 | 3 | 16 | rejected | — | — | AF-0258 |
| 9 | Wave ribbon, GAME OVER title, phase chip | 2 | 3 | 3 | 3 | 4 | 15 | rejected | — | — | AF-0259 |

## Cross-cutting rebuttal (adversary: "D23 makes all new UI art owner class")
**Conceded for D23 in general; overridden for this run.** The owner's relayed rule says approved art wired into existing UI with no balance change is `auto`. The gate that D23 protects, the owner's eye on new art, is kept: every element starts with a sample, and that approval is quoted in the item and the PR. Any item that would change gameplay is reclassified `owner`.

On "play:smoke proves nothing about art": **conceded.** Smoke stays only as a regression gate, to show that no gameplay or random-number order moved. Each item below therefore adds the crawl at both viewports, a missing-art fallback check, and a Canvas/WebGL comparison.

---

## 1a. Pixel logo (AF-0250), approved, auto, P2

**Judge verdict.** 4/4/4/4/4 = 20. Evidence: `crawl_desktop__menu.png`, `crawl_desktop__game-over.png`, `crawl_mobile__game-over.png` and `crawl_desktop__intro.png` all show the same plain monospace title. It is the most-seen screen, and it sits beside the pixel button frames of AF-0214. **Adversary's strongest point:** "two assets, and the backdrop reverses the AF-0215/0216/0220 contrast work". **Rebuttal:** accepted in part. The item is split, so this one is the logo only. The logo replaces the title text inside the title's own bounding box and touches no panel, fill or background, so no contrast fix is affected. On the "generic pistol-and-shield motif" point: the motif is optional. The sample asks for letters plus a small own emblem, and the owner judges resemblance to either reference game.

**Sample job** (`art-work/AF-0250/sample-1`):
- `- out: .../out/logo.png 720x120` RGBA. Chunky pixel letters "ARENA FIGHT" in gold with a 2-tone dark outline (outline at least 8 source px, so it stays at least 4 px at display size and about 2.6 px on a phone). Transparent background, hard edges, no glow or soft shadow. It must read on dark green (menu) and on near-black (intro).
- Labelled sheet (`- mock:` line, not read by art:check): the logo at 1x, at 0.5x (desktop display, 360x60) and at about 0.33x (effective phone size). The 0.5x copy is shown on a crop of `crawl_desktop__menu.png`, on `crawl_desktop__game-over.png` with the panel top visible, and on the intro image. Each copy is labelled with its scale.
- References: `public/assets/ui/button.png`, `button-selected.png` (style), the menu and game-over shots.
- Full set: 1 image (the approved sample, re-run only if the owner asks for changes). Target `public/assets/ui/logo.png` 720x120.

**Acceptance criteria**
- [ ] The owner's sample approval is quoted in the item History and in the PR.
- [ ] `npm run art:check -- art-work/AF-0250/full --max-partial 5` passes; exactly 720x120 RGBA, all corners alpha 0.
- [ ] MainMenuScene (menu and game over) shows the logo at 360x60 logical size with NEAREST filtering, inside the old title box (about x 58-418, y 70-130). Its bottom edge is at least 4 px above the game-over result panel at desktop and mobile. IntroScene shows the same texture centred where the title is now, no wider than the old text.
- [ ] Missing-art fallback: with `logo` absent, both scenes draw today's text title with no console errors (unit or e2e check, or a crawl run with the file renamed).
- [ ] `npm run play -- --crawl-only --viewports desktop,mobile`: 0 layout issues, 0 asset failures; menu, game-over and intro shots show the logo.
- [ ] Canvas/WebGL parity: the menu shot with `?e2e=1&renderer=canvas` and `renderer=webgl` shows the same logo (no tint used).
- [ ] Low path: not applicable (static); the logo is the same with `?quality=low`.
- [ ] `npm run check`, `npm run build`, unit tests pass. `npm run play:smoke` green, baseline unchanged. `npm run perf:nogpu` green.
- [ ] `git diff --stat` lists only the logo PNG, the two scenes and their preload, and docs. CODEBASE.md notes the asset.

## 1b. Painted menu backdrop (AF-0254), needs-owner

**Judge verdict.** 3/3/3/2/4 = 15. Evidence is only 3: no shot shows that the menu background hurts play, and the risk is concrete: the panels and button column sit on whatever is behind them, and the cover-fit crop removes about 35 % of the height on phones. **Adversary's strongest point:** "a detailed painting reverses AF-0215/0216/0220". **Conceded** until a mock shows otherwise. **Question for the owner:** "You un-parked the backdrop. Do you still want a painted menu backdrop behind the BEST and game-over panels, given the contrast risk? If yes, the first sample will be the backdrop with the real menu and game-over UI mocked on top, at the 800x600 frame and the phone cover-fit crop, before any wiring." If yes, it takes the spare run (run 10).

## 2. HUD icons (AF-0251), approved, auto, P2

**Judge verdict.** 4/4/4/4/4 = 20. Evidence: `crawl_desktop__game-hud.png` and `crawl_mobile__game-hud.png` (generic polygon hearts, a text `¢` coin) and GameScene 1007-1044 and 6501-6546. **Adversary's strongest point:** "final-colour hearts kill the damage flash and the CFG colour tuning". **Rebuttal:** respecified so hearts and the shield icon are drawn white or light grey with a dark outline. The existing `setTint(cfg.fillColor / cfg.flashColor / CFG.shieldBonus.color)` code stays unchanged; the Canvas tint cache covers whole-frame image tints, so the flash and config colours keep working on both renderers and no flash frame is needed. Only the coin icon is final gold, because it is never tinted. Dropped: the shatter frame (duplicates a working pop), the combo plate (its width would have to track variable-width text), and the flame badge. Grid drift is answered by art:check's exact size plus a per-frame look; the sheet has only 4 frames.

**Sample job** (`art-work/AF-0251/sample-1`):
- `- out: .../out/hud-icons.png 112x28` RGBA, four 28x28 frames, left to right:
  0. heart full: white/light-grey body, 1-2 grey shade steps, dark outline (no coloured pixels; the tint gives the colour);
  1. heart empty: the same outline only, interior alpha 0;
  2. shield icon: white/grey body, dark outline;
  3. coin icon: final gold coin, about 20 px, centred, dark outline.
- Labelled sheet (`- mock:`): each frame at 28 px and at about 18 px (effective phone size); hearts tinted with `CFG.hud` fillColor and flashColor, shield tinted `CFG.shieldBonus.color`, over meadow and hell-arena crops, plus a HUD row mock "♥♥♥ [coin] 0".
- Full set: the same 1 file, re-run only on requested changes. Target `public/assets/ui/hud-icons.png` 112x28, spritesheet with 28x28 frames.

**Acceptance criteria**
- [ ] The owner's sample approval is quoted.
- [ ] `npm run art:check -- art-work/AF-0251/full --max-partial 5` passes.
- [ ] When `hud-icons` exists, hearts use frames 0 and 1 and the shield icon frame 2, at the current 28 px cell. The `setTint` calls are byte-identical in the diff. When missing, `createHeartTextures` and the current shield texture are used (fallback checked).
- [ ] The coin HUD shows frame 3 left of the number; the number stays live text; the icon+number group stays centred at the top; the `¢` glyph only in the fallback.
- [ ] Damage flash: an e2e check or probe screenshot after a hit shows the flash colour on Canvas (`renderer=canvas`) and WebGL, and the resting colour afterwards.
- [ ] Crawl at desktop and mobile: 0 layout issues, 0 asset failures; game-hud, game-boss and game-paused shots show the new icons with no overlap with Score, Wave/Combo, the MENU button or the boss bar.
- [ ] Low path: the HUD is never shed; hearts identical with `quality=low`.
- [ ] check, build, unit tests pass. play:smoke green, baseline unchanged. perf:nogpu green.

## 3. Panel frame (AF-0253), approved, auto, P3

**Judge verdict.** 3/4/4/4/4 = 19. Evidence: in `crawl_desktop__menu.png` and `crawl_desktop__game-over.png` the pixel-framed buttons sit beside soft flat panels on the same screen (Vision pillar 4: "new art and UI match the existing pixel style"). **Adversary's strongest point:** "about 10 call sites in 5 scenes, the largest overlap exposure, and AF-0215 just fixed the game-over layout". **Rebuttal:** narrowed to one scene (MainMenuScene: BEST panel, game-over result panel, bottom info panel), one frame, no gold plate. The frame has a fully transparent centre and is drawn as a border around today's panel rectangles; fills, padding and text positions stay unchanged, so contrast and layout cannot regress. Nine-slice stretching does not apply: `sliceRects` keeps 16 px corners and stretches only edge strips with NEAREST, the same path as the menu buttons at about 220x46.

**Sample job** (`art-work/AF-0253/sample-1`):
- `- out: .../out/panel.png 48x48` RGBA, 16 px slices. Light-grey rim (so `colorRim` can colour it), dark outline, 1-2 px pixel bevel; centre and inner area alpha 0; style matches `public/assets/ui/button.png`.
- Labelled sheet (`- mock:`): the frame composed at 198x198 (BEST), 445x320 (game-over result) and 445x64 (bottom info), drawn over the real panel crops from `crawl_desktop__game-over.png` and `crawl_mobile__game-over.png`, labelled.
- Full set: 1 image. Target `public/assets/ui/panel.png`.

**Acceptance criteria**
- [ ] The owner's sample approval is quoted.
- [ ] `npm run art:check -- art-work/AF-0253/full --max-partial 5` passes; all centre pixels alpha 0.
- [ ] A small generic wrapper reuses `sliceRects`/`colorRim` and the cached-canvas, NEAREST, LRU pattern of `buttonFrames.js`, no `setTint`. Button frames unaffected (their e2e and `framesBuilt` tests pass).
- [ ] Only the MainMenuScene panels are framed; fill rectangles and text coordinates unchanged in the diff. With `panel` missing, today's panels are drawn (fallback checked).
- [ ] Crawl at desktop and mobile: 0 layout issues, 0 asset failures; menu and game-over shots show the frame and text keeps its padding; the 844x390 game-over layout is unchanged apart from the border.
- [ ] Canvas/WebGL parity: menu and game-over shots under both renderers match.
- [ ] Low path: not applicable (UI).
- [ ] check, build, unit tests pass. play:smoke green, baseline unchanged. perf:nogpu green.

## 4. Boss plate and emblems (AF-0252), approved, auto, P2, NEW visual element

**Judge verdict.** 3/4/4/4/3 = 18, Evidence 4. Evidence: `crawl_desktop__game-boss.png` and `crawl_mobile__game-boss.png` show red name text on a red bar for all ten bosses; the `startBossWave` banner is text only (GameScene 2323). VISION pillar 1: "Bosses are spectacles with distinct moves, phases and art"; the ten bosses have full art but no identity outside the field. **Adversary's strongest point:** "an intro banner is the rejected AF-0246 without sound, it hides the spawn, and a ten-emblem strip is the job most likely to fail". **Rebuttal:** the intro banner is dropped. No new beat, timer, motion or sound. The plate and emblem are drawn behind the existing boss banner, which keeps its text, position, 600 ms hold and 1200 ms fade; the plate shares that fade, so time covering the field does not change. A small emblem also sits beside the boss-bar name. The ten-emblem risk is handled by staging: 3 emblems in the sample, then the full ten in one job with the approved three as references; if that job drifts, split into two jobs of five in the same run. The Monsters-screen change is dropped as scope creep.

**Sample job** (`art-work/AF-0252/sample-1`):
- `- out: .../out/boss-plate.png 480x80` RGBA: neutral iron/stone plate, a 56x56 emblem socket on the left, a clear text field. Not red, so the red banner text stays readable on it.
- `- out: .../out/boss-emblems-sample.png 144x48` RGBA: three 48x48 emblems (Warden, Colossus, Annihilator), each in its boss's own palette taken from `public/assets/enemies/boss/<id>/` frames (given as references). Final colours.
- Labelled sheet (`- mock:`): the plate at 360x60 with live text "⚠ BOSS — THE WARDEN" and the emblem at 48 px, over the hell arena; the emblem at 24 px beside a boss-bar name crop from `crawl_desktop__game-boss.png`; the same at effective phone scale; the 3 emblems side by side at 24 px to show they read as distinct.
- Full set: `public/assets/ui/boss-plate.png` 480x80 and `public/assets/ui/boss-emblems.png` 480x48, ten 48x48 frames in `CFG.boss.variants` order (warden, juggernaut, hexweaver, bombardier, phantom, overlord, tempest, colossus, voidcaller, annihilator). Frames chosen by `variant.id`, not by position.

**Acceptance criteria**
- [ ] The owner's sample approval is quoted (plate and emblem style).
- [ ] `npm run art:check -- art-work/AF-0252/full --max-partial 5` passes for both files.
- [ ] Boss banner: the plate (360x60 display) and emblem (48 px) sit behind the existing banner text, in the same tween as the text. `showWaveBanner`'s text, colour, font size, delay and duration unchanged. No new timer, no sound, no delay to the boss spawn, no `Math.random`.
- [ ] The boss-bar name has a 24 px emblem at its left for the whole fight, removed in `teardownBossState`, `endGame` and SHUTDOWN.
- [ ] Probe screenshots at about 0.1 s, 0.7 s and 1.5 s after `startBossWave` (wave 10 and final wave 100, desktop and mobile) show no overlap of the plate with hearts, Score, coin, Wave/Combo, the MENU/pause button or the boss bar; if the bar is up while the banner shows, the plate goes below it. Crawl at both viewports: 0 layout issues, 0 asset failures.
- [ ] Fallback: with either file missing, today's text-only banner and plain bar name, no errors.
- [ ] Canvas/WebGL parity: the probe shots match under both renderers (no tint, alpha tween only).
- [ ] Low path: plate and emblem are information and shown with `quality=low`; nothing new depends on quality.
- [ ] check, build, unit tests pass. play:smoke green, baseline unchanged. perf:nogpu green.
- [ ] Docs: CLAUDE.md and CODEBASE.md boss notes mention the plate and emblem assets.

---

## Rejected
- **5. Coins and gems (AF-0255):** "coins are 8 px physics objects in the hundreds: art is invisible there and risks the smoke, Canvas perf and hitbox match. Gems invent a value tier." The adversary's size finding is verified (radius 4); no shot shows coins on the field. The useful part, a HUD coin icon, is folded into AF-0251.
- **6. Muzzle, spark and burst (AF-0256):** "AF-0248 precondition still unmet: no firing screenshot showing the AF-0233 primitives as weak." Take the shot (zero art cost) before any re-proposal.
- **7. Slot frames (AF-0257):** "a rarity border is a strokeRect. Art adds little at a 36 px store row, and the pips are unbuildable (#557)."
- **8. Pickup sprites (AF-0258):** "wait for AF-0249 (hitbox offset) and a field screenshot of the pickups. The heart and supply-crate frames depend on unmerged owner PRs #554 and #557." Re-propose the shield orb and gift crate after AF-0249 merges.
- **9. Ribbon and titles (AF-0259):** "lowest dwell time, and the ribbon cannot fit the mobile HUD row. The plate language lives in AF-0252."

## Run order for runs 2-10 (one item advanced per run, one Codex job at a time, `autodev:codex-gate` before every job)

| Run | Work | Why this slot |
|---|---|---|
| 2 | AF-0250 logo sample-1 → owner | Highest impact, 1 image |
| 3 | AF-0252 boss plate + 3-emblem sample-1 → owner | New element early; needs a second (full) job |
| 4 | AF-0251 HUD sample-1 → owner | Codex stays busy while runs 2-3 wait |
| 5 | AF-0253 panel sample-1 → owner | Last sample; from here approvals feed builds |
| 6 | Build and merge the first approved element (expected AF-0250) | |
| 7 | AF-0252 full job (ten emblems, final plate), wire, merge | Longest Codex job, while the owner reviews others |
| 8 | Build and merge the next approved element (AF-0251) | |
| 9 | Build and merge the next approved element (AF-0253) | |
| 10 | Spare: a re-sample for any sample sent back, or the AF-0254 backdrop sample if the owner says yes; otherwise any build that slipped | Buffer |

Rules for the order:
- Builds follow approval order, not table order. A run never waits for an answer: with no approval in, it takes the next sample or a re-sample.
- A sample sent back gets the next free run as `sample-2`, with the reason added to `job.md`.
- If the Codex gate is at 50 % or more, the run builds an already-approved element (no Codex needed when the approved sample is the full set, as for AF-0250, AF-0251, AF-0253) or stops and reports.
- Each build follows WIP = 1, and its PR quotes the owner's approval.
- Any build whose diff turns out to touch gameplay is reclassified `owner`.
