# UI art triage, 2026-12-27 (run 1 of the owner's 10-run UI art loop)

Owner (verbatim): "I want you to trigger the loop session 10 times to improve the UI and create a new visual element using codex images. Inspired by the games I mentioned." Sources: NIMRODS: GunCraft Survivor and Onslaught! Arena (briefs: `2026-12-25-inspiration.md`, `2026-12-26-candidates.md`, `-judge.md`). Our own look and names only.

## Evidence base
Crawl on main `f58bdb1`: `play-reports/triage-2026-12-27-ui-art/` (desktop 15 states, mobile 14, 0 layout issues, 0 errors). Shots are under `.../shots/crawl_{desktop,mobile}__*.png`.

What already has art: menu/pause button frames (`public/assets/ui/button.png`, `button-selected.png`, 48x48 RGBA, nine-slice in `src/buttonFrames.js`, rim colour multiplied into a cached canvas texture, so identical on Canvas and WebGL); 24 achievement badges (256x256 RGBA); 4 backgrounds; 23 item icons (96x96, RGB, opaque); enemy/boss/player/skin frames; intro (1672x941 photo-real). Everything else is primitives: hearts (`createHeartTextures`, GameScene ~1040), shield icon, coin and bullets (`add.circle`, GameScene 4886, 1993), shield star (`add.polygon`, 5720), gift box (rectangle plus two ribbon rectangles, ~5896), boss name (`bossName` red text, 1237), wave banner (`showWaveBanner` text, 4046), all panels (flat dark rounded rects), the hit/kill FX of AF-0233..0236 (`src/hitFx.js`, `bossHitFx.js`, `comboFx.js`: pure decision helpers, scene draws circles/rings/text).

Style gap seen in the shots: the new button frames (menu, pause) are crisp pixel art, while the panels next to them (menu BEST, game over, loadout, store footer) are soft rounded flat boxes, the title is plain monospace text (`crawl_desktop__menu.png`), the HUD hearts/coin are generic, and the boss plate is red text on a red bar (`crawl_desktop__game-boss.png`). The intro (`crawl_desktop__intro.png`) is a photo-real image with the same plain title text over it, so the menu title and intro do not share a look.

Backlog check: AF-0214 (button frames, done), AF-0222 (button icons, rejected), AF-0221 (loadout silhouettes, rejected), AF-0248 (Codex muzzle/spark sprites, rejected 13/25: "queue art only after AF-0233 ships and is judged weak in a screenshot"), AF-0220 (dim behind Store/Loadout, done), AF-0216 (badge contrast, done). "UI art round 3" (menu backdrop and logo) was parked by the owner on 2026-12-25 (AF-0214 history); the owner's new instruction is explicit, so candidate 1 un-parks it. None of the other candidates repeats a rejected item except 6 (see its note on AF-0248).

General rules for all candidates: art is loaded through `src/assetPath.js` (`assetPath('assets/...')`) in the scene `preload`, checked with `textures.exists(key)` and falls back to the current primitive when missing (same pattern as `skins.assetsReady` and `buttonFrames.js`). Art is drawn in its final colours; no `setTint` on Canvas-visible art. Where a colour variant is needed, use the `buttonFrames.js` approach (rim multiply on a cached canvas texture) or draw separate frames. Fixed-size pixel art is shown at integer scale with `NEAREST`. No candidate adds a gameplay random: animation frames come from age/index, never `Math.random` (play:smoke replaces it, and `spawnCoins` already uses it, so do not add calls beside it).

Ordered by visual impact per cost. Images per sample = what the owner approves first.

---

## 1. Painted "ARENA FIGHT" logo plus menu arena backdrop (un-parks UI art round 3)
**Type:** art/ux. **Priority:** P2. **Merge class:** auto/UI (owner approves samples).
- **Evidence:** `shots/crawl_desktop__menu.png` and `crawl_mobile__menu.png`: the title is plain yellow monospace text over the same meadow tile used in play; the screen the player sees most has no identity. `crawl_desktop__intro.png` has the same plain text over a photo-real scene, so intro and menu title look unrelated. Code: title `add.text` in `src/scenes/MainMenuScene.js`; background via `src/scenes/sceneUtils.js` cover-fit helper.
- **Proposed files:** `public/assets/ui/logo.png`, 640x160 RGBA (transparent, one image, drawn for dark and green backdrops; chunky pixel letters, gold with dark outline, own motif: crossed pistol and shield, no resemblance to either reference game). `public/assets/backgrounds/menu-arena.png`, 800x600 opaque, a painted arena seen from above (stone ring, torches, gate, dark vignette) with the left column and the right button column kept low-detail so BEST panel and buttons stay readable. Optional later: a 844x390 crop-safe variant (the cover-fit helper already crops; keep the focal point central).
- **Where / loading:** MainMenuScene (menu and game over both, since game over is the menu scene) and optionally IntroScene title. Logo: `image` at the current title position, scaled by integer or by `scale.height/600` (mobile is 844x390 so logo displayed ~0.6x: draw with 2px minimum strokes so it survives). Fallback: today's text title when `logo` is missing. Backdrop: the existing cover-fit helper with a new key; fallback: the selected arena background as now.
- **Canvas/WebGL parity:** both final-colour PNGs, no tint. Safe.
- **Low-quality path:** not decoration to shed (static image). Optional torch flicker is a 2-frame swap and is skipped on Low.
- **Text overlap risk:** the logo must replace the title text at the same bounding box (about x 60-415, y 75-130 at 800x600; mobile about x 38-270, y 50-85) so it cannot collide with the BEST panel (starts y 145) or the game-over panel (starts y 128, title is already 15 px above it). Check the game-over shot: logo height must stay under 70 px there. Backdrop must keep the BEST panel and the button column on low-contrast areas (AF-0215/0220 reasoning).
- **Samples (2):** (a) the logo on a dark-green plate, (b) the backdrop with a rough UI mock laid over it. Full set: 2 images (3 if a mobile crop is wanted).
- **Determinism:** none, static.
- **Depends on:** nothing unmerged. Buildable now.

## 2. Pixel HUD set: hearts, coin icon, combo badge (new art for the always-visible HUD)
**Type:** art/ux. **Priority:** P2. **Merge class:** auto/UI.
- **Evidence:** `crawl_desktop__game-hud.png`, `crawl_mobile__game-hud.png`: hearts are a generated polygon (`createHeartTextures`, GameScene ~1020-1045, tinted at runtime), coins are the text `¢ 0` in yellow, combo is plain text `Combo: x1` (`hudCombo`, line 1110). These are the elements the eye rests on all run, and they are the least designed. The mobile shot shows the HUD on 844x390 at roughly 60% scale, so small hearts depend on crisp art.
- **Proposed files:** `public/assets/ui/hud-icons.png`, one sheet 192x32 RGBA, six 32x32 frames: heart full, heart empty (dark, outlined), heart shatter (used for the existing lost-heart pop), coin icon, shield-timer icon (final white-gold, replaces tinted `shield-icon`), combo flame badge. Plus `public/assets/ui/combo-plate.png` 96x32 RGBA plate behind the combo text. 2 files.
- **Where / loading:** `preload` adds `spritesheet('hud-icons', ..., {frameWidth:32, frameHeight:32})`. Replace `hp-heart`/`hp-heart-empty` generation only when `textures.exists('hud-icons')`; the coin HUD keeps its text but gets the icon left of it (text stays the live number). Fallback: current generated textures and `¢` text.
- **Canvas/WebGL parity:** hearts are tinted today; replace with final-colour frames so Canvas shows the same. The shield icon is tinted to `CFG.shieldBonus.color`, so ship it in that colour (or keep the tint path only if on WebGL: do not; the Canvas tint cache is documented as partial).
- **Low-quality path:** none, HUD is never shed.
- **Text overlap risk:** HUD icon cells are 28 px today (`size = 28`): keep the 32 art displayed at 28 so hearts/shield layout does not move. The coin icon adds about 20 px to the left of the `¢` text at the top centre; it sits on y 6-22 and the boss bar nameplate starts at y ~58 in `game-boss.png`, and the boss bar starts at x 118, so no overlap. Verify with the crawl's text-overlap check at both viewports.
- **Samples (2):** the 6-icon sheet at final size, and the same icons composited on the meadow and the hell arena (to check readability on grass, AF-0218's complaint). Full set: 2 images.
- **Determinism:** none.
- **Depends on:** nothing. The heal animation for a restored heart only matters if #554 merges; the sheet needs no change for it.

## 3. Nine-slice panel frames: dark panel, gold achievement plate, boss/title plate base (matches the AF-0214 buttons)
**Type:** art/ux. **Priority:** P2. **Merge class:** auto/UI.
- **Evidence:** `crawl_desktop__menu.png` (BEST panel), `crawl_desktop__game-over.png` (the big result panel and the Achievements/Wallet panel at the bottom), `crawl_desktop__loadout.png` (header plate, main list panel, key-hint bar), `crawl_desktop__store-tab1.png` (item-info row). All are flat rounded translucent rectangles next to pixel-framed buttons (the same screen shows both). The game-over unlock line uses a text trophy emoji (`MainMenuScene.js:402`), which differs per platform font.
- **Proposed files:** `public/assets/ui/panel.png` 48x48 RGBA (dark panel with a pixel bevel, light rim for runtime colouring like the button frames); `public/assets/ui/panel-gold.png` 48x48 RGBA (achievement unlock plate, with a notch for the badge). Slicing reuses `src/buttonFrames.js` (`spans`, `colorRim`, `frameTextureKey`), so no new nine-slice code beyond a generic wrapper.
- **Where / loading:** menu BEST panel, game-over panel and bottom info panel, Loadout panels, Store footer, Achievements detail, pause menu dim card. Loaded like the button frames; fallback: the current rounded rectangles.
- **Canvas/WebGL parity:** this is exactly the button approach (pre-coloured cached canvas copy), already verified on both renderers by AF-0214/#534.
- **Low-quality path:** none (UI).
- **Text overlap risk:** the frame rim eats about 6 px inside each edge: keep the existing text padding (panels today have 10-14 px), re-run the crawl's overlap check on every screen above at 800x600 and 844x390. The game-over panel at 844x390 is the tightest.
- **Samples (2):** `panel.png` and `panel-gold.png` flat on a grey sheet, plus a mock of the game-over screen. Full set: 2 images.
- **Determinism:** none.
- **Depends on:** nothing. Buildable now, and cheap because the slicing code exists.

## 4. Boss intro nameplate with a per-boss emblem (NEW visual element)
**Type:** art/feel. **Priority:** P2. **Merge class:** auto/UI (visual only; nothing about boss HP, shield, phases or timing changes).
- **Evidence:** `crawl_desktop__game-boss.png`: the boss name is red text `THE WARDEN · LV 1` (`bossName`, GameScene 1237, set at 3482) on a red bar, with `PHASE 1/3` in a tiny yellow label; the arrival is announced only by the generic `showWaveBanner('WAVE 10')`-style text (4046). Brief: "miniboss intro banner" (NIMRODS idea (e)) and "each boss has unique behaviours" (Onslaught idea (h)). Ten bosses exist with full art (`public/assets/enemies/boss/<variant>/`) but share one name style.
- **Proposed files:** `public/assets/ui/boss-plate.png` 512x96 RGBA (wide stone/iron plate with a notch for the emblem and a clear text field); `public/assets/ui/boss-emblems.png` 640x64 RGBA sheet, ten 64x64 emblems in variant order (Warden, Bombardier, Colossus, Hexweaver, Juggernaut, Overlord, Phantom, Tempest, Voidcaller, Annihilator; order follows `CFG.boss.variants`), each in the variant's own palette (final colours). 2 files, 11 images' worth of content.
- **Where / loading:** (a) a 1.4 s intro banner when `startBossWave()` begins: plate slides in with emblem and the live name text (kept as real text so it is localisable and test-readable), (b) a small version of the emblem left of the boss bar name; (c) the Monsters screen BOSSES tile, today a skull glyph (`crawl_desktop__monsters.png`), could show the Warden emblem. Fallback: current red text, no plate.
- **Canvas/WebGL parity:** final colours; the intro uses alpha/position tweens only (no tint).
- **Low-quality path:** the slide-in becomes a fade (no motion); the plate itself stays (it names the threat, so it is information, same rule as telegraphs).
- **Text overlap risk:** highest of the set. The boss bar sits at y 30-55 with the name at y 62, and the pause/Menu button and Score text live nearby on mobile (`crawl_mobile__game-boss.png`). Intro plate must be centred at y ~120-210 so it does not touch the bar or weak-point markers (`markerPosition` clamps to `minY` below the bar); it is `setScrollFactor`-free and depth above the arena but below the pause menu. At 844x390 scale it to 0.75. The intro must not pause the game or delay boss spawn, or play:smoke timing moves.
- **Samples (2):** `boss-plate.png`, and the emblem sheet with 3 emblems (Warden, Colossus, Annihilator) to approve the language; ask for the other 7 after approval. Full set: 2 images (the sheet counts as one image, drawn once).
- **Determinism:** timers use game time, not randoms.
- **Depends on:** nothing unmerged. It does not use weak points (#569), so it is buildable now. Phase text could later reuse the plate.

## 5. Coin and treasure-gem sprites (NEW: gems as a visual tier of the existing coin value)
**Type:** art/feel. **Priority:** P2. **Merge class:** auto/UI (coin values, radii, bodies and lifetimes unchanged; the art is a skin on existing drops).
- **Evidence:** coins are `add.circle` with a white stroke (`spawnCoins`, GameScene 4886; `CFG.coin.radius`, bigRadius 13 at config 816); the only coin glint is `spawnCoinGlint` (4367). In a dense wave a field of yellow circles reads as flat dots, and the big boss-reward coin differs only in size. Onslaught brief: "treasure for score ... pops with a sound"; NIMRODS: XP orbs, coin magnet. `CFG.coin.lifetimeMs 5000` with a last-1.2 s blink already exists, which the sprite must keep.
- **Proposed files:** `public/assets/items/coin.png` 128x16 RGBA sheet, 8 frames of 16x16 (spin loop, gold); `public/assets/items/coin-big.png` 208x26 RGBA, 8 frames of 26x26 (diameter 2*bigRadius); `public/assets/items/gems.png` 96x24 RGBA, 4 frames of 24x24 (green, blue, purple, red) used for boss-reward / high-value coins by `value`; optional `coin-pop.png` 5-frame 24x24 pickup flash (replaces glint). 3 required files.
- **Where / loading:** `spawnCoins`, boss reward drops, and the HUD coin. Replace circle with `physics.add.sprite`, keep `body.setCircle(CFG.coin.radius, offset)` so the hitbox is exactly today's; do not tween scale (AGENTS rule: scale resizes the Arcade body). Animation phase = coin index, never a random. Fallback: the circle, when `textures.exists('coin')` is false.
- **Canvas/WebGL parity:** final colours; the blink near despawn is alpha, not tint.
- **Low-quality path:** the 8-frame spin becomes a static first frame and the pickup flash is skipped (decoration). Coins themselves are gameplay and stay.
- **Text overlap risk:** none on screens; floating `+N` text is unchanged.
- **Samples (2):** the coin spin sheet + big coin on the meadow and hell arena; the gem row on the same two backgrounds. Full set: 3 to 4 images.
- **Determinism:** the existing `Math.random` in `spawnCoins` stays untouched; the art adds none. A smoke baseline should not move; if it does, the body offset is wrong.
- **Depends on:** nothing. Touches the same function as the AF-0234 coin-chain audio, which is merged.

## 6. Muzzle flash, hit spark and death-burst sprites replacing the AF-0233 primitives
**Type:** art/feel. **Priority:** P3 (conditional). **Merge class:** auto/UI.
- **Evidence:** the effects are circles, rings and `Phaser.GameObjects.Arc` objects (`bossHitFx` spark at GameScene 3390 is `add.circle(x, y, 5, color, 0.9)`; ring math in `src/hitFx.js` `ringFrame`). The crawl does not fire, so there is **no firing screenshot** in this report: AF-0248 was rejected because its entry condition was "judge AF-0233 weak in a screenshot". Before building, take that shot (`npm run play -- --bot fighter --seeds 1 --max-wave 3` with shots, or the e2e shot script) and attach it; if the primitives look fine, drop this candidate.
- **Proposed files:** `public/assets/fx/muzzle.png` 160x32 RGBA (5 frames 32x32, warm white/yellow, rotated at runtime by aim angle; one per weapon family would be 4 rows: pistol/rapid, shotgun/spread, beam/plasma, boomerang; start with one row); `public/assets/fx/spark.png` 96x16 RGBA (6 frames 16x16 white-hot to orange); `public/assets/fx/burst.png` 288x48 RGBA (6 frames 48x48, neutral grey-white shards and dust so it works on every enemy colour without a tint; the enemy colour comes from the existing tinted shards, which are already Low-shed).
- **Where / loading:** `hitFx.js` keeps all decisions; the scene replaces the primitive draw with a pooled sprite (existing `acquire(pool, cap, make)` helper, so the cap and crowd rules stay) and frame by age. Fallback: current circles.
- **Canvas/WebGL parity:** no tint; additive blend is acceptable on both (`BlendModes.ADD` works on Canvas as `lighter`), but check the Canvas look.
- **Low-quality path:** all three are decoration: skipped on Low like kill shards and the boss muzzle flash. Crowd guard `sparkCount` still applies on High. The AF-0233 note "Low must keep drawing the same random numbers" applies: no new `Math.random` either way.
- **Text overlap risk:** none; but crowd readability (NIMRODS complaint): cap bursts at the AF-0233 caps and keep alpha below 0.9 over enemies. Peak live FX count is already reported by the harness ("Peak live hit/kill FX objects"); require it not to rise.
- **Samples (2):** the muzzle row and the spark row over the meadow, mocked at game scale (a flash is about 24 px). Full set: 3 images (muzzle has 1 or 4 rows).
- **Determinism:** frame from age, angle from aim. No randoms.
- **Depends on:** AF-0233..0236 (all merged). Not on #559 hit-stop (a hit-stop freeze would show the burst's frame 0; fine). Buildable now once the screenshot condition holds.

## 7. Weapon and equipment slot frames with rarity border (and pip slots for AF-0240)
**Type:** art/ux. **Priority:** P3. **Merge class:** auto/UI for frames; the pips only draw when the gun-upgrade system exists (owner class, #557).
- **Evidence:** `crawl_desktop__game-hud.png`: the HUD weapon slot is a flat cyan square with `Pistol` under it. `crawl_desktop__store-tab1.png`: rarity is conveyed only by coloured heading text (COMMON/UNCOMMON/RARE/EPIC/LEGENDARY), the row icons are 96x96 opaque tiles (`public/assets/items/*.png` are RGB, not RGBA) with no frame; `crawl_desktop__loadout.png`: empty slots are plain dark squares (AF-0221 silhouettes was rejected, so only the frame is proposed, not silhouettes). NIMRODS brief: "the build is visible".
- **Proposed files:** `public/assets/ui/slot-frames.png` 280x56 RGBA (five 56x56 frames: common grey, uncommon green, rare blue, epic purple, legendary gold, plus transparent centre); `public/assets/ui/slot-pips.png` 32x8 RGBA (4 frames of 8x8: empty pip, filled pip, a max pip) only for later.
- **Where / loading:** HUD slot (bottom-left, scaled to the current slot size), Store rows (scaled to the 36 px icon), Loadout slots. Fallback: current squares.
- **Canvas/WebGL parity:** final colours, no tint.
- **Low-quality path:** none.
- **Text overlap risk:** the HUD slot label `Pistol` is right below the box; keep the frame outside the same bounds. Store rows are 30 px tall: 56 art shown at 36 so rows do not move.
- **Samples (1):** the five frames on a dark sheet, mocked on a Store row. Full set: 1 image (2 with pips).
- **Determinism:** none.
- **Depends on:** the pips need AF-0240 / #557, which is a design-only item (no code), so **pips are not buildable now**; frames are, and are useful alone.

## 8. Pickup sprites: shield orb, gift crate, healing heart (new silhouettes for the field pickups)
**Type:** art/feel. **Priority:** P3. **Merge class:** auto/UI for the shield and gift art (the pickups exist). A **healing heart** pickup is owner class and is not built until #554 merges.
- **Evidence:** the shield pickup is a yellow polygon star (`spawnShieldBonus`, GameScene ~5720) and the gift is a filled square with two ribbon rectangles on a pulse tween (~5896). Both are shapes: there is no read of what they do. AF-0249 (proposed) reports the shield star drawn ~14 px up-left of its hitbox; sprite-based pickups centred by `setOrigin(0.5)` and a `setCircle(r, offset)` would remove that class of bug (link: AF-0249). Brief: Onslaught "food that restores health", NIMRODS "airdrop crates".
- **Proposed files:** `public/assets/items/pickups.png` 192x48 RGBA, four 48x48 frames: shield orb, gift crate, supply crate (for the AF-0240 offer path, unused until it exists), healing heart (unused until #554). Draw the first two now; frames 3 and 4 are optional second pass.
- **Where / loading:** replace the star polygon and gift box; keep `body.setCircle(CFG.shieldBonus.outerRadius)` and the same hit radius; never scale-tween the physics object (existing pulse tween on scale is itself a risk to the body: keep a child glow sprite for the pulse instead of scaling the pickup). Fallback: the current shapes.
- **Canvas/WebGL parity:** the star's tint (`CFG.shieldBonus.color`) goes away in favour of final colours.
- **Low-quality path:** pickups stay; the glow pulse is shed.
- **Text overlap risk:** none (the field). Respect `isOccluded` clearance, unchanged.
- **Samples (2):** shield orb + gift crate on meadow and hell arena; the crate plus heart as a second look only after the first is approved. Full set: 1 sheet (2 images if split).
- **Determinism:** none; spawn rolls are unchanged.
- **Depends on:** #554 for the heart, #557 for the supply crate. **Shield and gift art is buildable now; heart and supply crate are not wired until their owners merge.**

## 9. Wave and phase ribbon, "WAVE CLEAR" and "GAME OVER" title art
**Type:** art/ux. **Priority:** P3. **Merge class:** auto/UI.
- **Evidence:** `showWaveBanner` (GameScene 4046) draws `WAVE n` as a 32 px stroked text at y 60; `crawl_desktop__game-over.png` has a plain red `GAME OVER` text; `crawl_desktop__game-boss.png` phase label is a tiny yellow `PHASE 1/3`. Brief: "wave and miniboss intro stings" (AF-0246 was rejected as sound-focused; this is only art).
- **Proposed files:** `public/assets/ui/ribbon.png` 320x64 RGBA (blank ribbon for wave text, white/neutral for text colour override), `public/assets/ui/title-game-over.png` 320x64 RGBA drawn in red, `public/assets/ui/phase-chip.png` 96x24 RGBA. 3 images.
- **Where / loading:** the ribbon sits behind the existing real banner text (text stays live), the game-over title swaps the red text, the chip sits behind the phase label. Fallbacks: text only.
- **Canvas/WebGL parity:** final-colour art. The banner uses a coloured text for warnings (`showWaveBanner(text, color)`), so the ribbon must stay neutral; the text keeps colour.
- **Low-quality path:** none; the existing fade tween stays.
- **Text overlap risk:** the wave banner at y 60 crosses the HUD row at the top on mobile (Score and hearts at y 6-30); a ribbon 64 px tall at y 60 spans 28-92, so move the banner to y >= 76 on 844x390 or skip the ribbon when `arenaH < 450`. Check the boss bar (y 30-55) on boss waves: use only the plain text banner there.
- **Samples (1):** the ribbon with "WAVE 12" and the game-over title on a mock. Full set: 3 images.
- **Determinism:** none.
- **Depends on:** nothing. Lower value than 1-5, because it is mostly text with a plate; fold it into 4 (same plate language) if the owner prefers fewer assets.

---

## Dependencies on unmerged owner PRs
- #554 (heal): only candidate 8's heart frame (and the HUD heart-restore pop in 2). Not buildable now beyond drawing the art; do not wire.
- #557 (gun upgrades design): candidate 7 pips and candidate 8 supply crate. Not buildable now; frames and the shield/gift art are.
- #559 (hit-stop): no art depends on it; candidate 6 frames are age-driven, so a freeze is harmless.
- #569 (weak points): candidate 4 does not depend on it. (A weak-point sprite replacing the yellow dots in `crawl_desktop__game-boss.png` could follow it, but it is not proposed here.)

## Recommended sample order for the owner (1-3 images each)
1. Logo + menu backdrop (cand 1, 2 samples). 2. HUD icon sheet (cand 2, 2 samples). 3. Panel frames (cand 3, 2 samples). Candidates 4 and 5 next, as new elements (nameplate + emblems, coins + gems). Candidate 6 only after a firing shot proves the primitives weak.

## New elements (at least two required)
Candidate 4 (boss nameplate and emblems), candidate 5 (treasure gems as a coin tier), candidate 8 (pickup sprites incl. supply crate), candidate 1 (the logo, which does not exist as art today).
