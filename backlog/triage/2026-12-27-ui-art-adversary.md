# UI art triage, adversary review (2026-12-27)

Reviews `2026-12-27-ui-art-candidates.md`. Evidence is from source reads; no harness run was made. Claims marked (speculative) have no run behind them.

## Cross-cutting findings
- D23: UI and store art is `owner` class, so every candidate needs the owner's sample approval, and the Codex gate (>= 50% weekly stops all jobs) applies. The candidates' "Merge class: auto/UI" label is wrong for all new UI art (DESIGN.md D23, line 80). Candidate 1's "auto/UI (owner approves samples)" blurs this. The owner's 10-run order does override the parking, but not the class.
- Tints: the candidates say "replace tinted hearts with final-colour frames". The hearts are not only filled/empty. `GameScene.js` 6515-6546 `setTint(cfg.fillColor)` and `setTint(cfg.flashColor)` drive a damage flash and a configurable colour. A fixed-colour sheet loses the flash unless a flash frame is added, or the code keeps tinting on WebGL only. `CFG` colour tuning also stops working.
- The harness does not see most of this art. `play:smoke` runs bots with no drawing, so the "baseline unchanged" gate proves nothing about the art. Only the crawl (layout, missing art) and the owner's eye protect it.
- Mobile 844x390 shows the UI at about 0.6x. Any 1px detail in 32px icons or 16px coins is lost. Candidates 2, 5 and 6 put the finest detail where it is smallest.
- 8 candidates is more than the owner's 10 runs can absorb if each takes 2 to 3 Codex jobs plus a review round. WIP=1 and one art job at a time mean about one candidate per run at best.

---

## 1. Painted logo plus menu backdrop
**Strongest argument against.** It is two assets, a logo and an 800x600 painted scene, and the backdrop is the riskier half. The current menu draws a 54px text title at (58,72) over a dimmed arena background (`MainMenuScene.js` 118-130) and the same scene also renders game over, with BEST, achievements and wallet panels. A painted backdrop competes with all of it. AF-0215, AF-0216 and AF-0220 were all fixes for "text on busy art is unreadable", and a new detailed painting reverses that work. "Keep the left column and button column low-detail" is a request that image generators follow loosely (speculative). The generated image also has to survive the 800x600 to 844x390 cover-fit crop, which cuts about 35% of the height, so torches and gate at the edges disappear. The owner parked this exact item on 2026-12-25 and nothing in the loop has shown the park reason is gone.
**Risks.** Text contrast regressions on BEST/game over (the crawl overlap check does not measure contrast). Logo at 0.6x on mobile. Intro (photo-real) and menu (pixel logo) would still not match, so the stated gap is not closed. The logo has to be an exact "own motif" and a crossed pistol and shield is generic enough to be called a copy by someone.
**Narrower or safer version.** Logo only, 1 image, replacing the title text with a fallback, no new backdrop; keep the existing dim. Add a backdrop only if the logo sample is approved and the owner still wants it.
**What would change my mind.** A backdrop sample with the real menu mocked over it that keeps contrast of the BEST text and buttons, checked at 844x390 crop.

## 2. Pixel HUD set (hearts, coin icon, combo badge)
**Strongest argument against.** The proposal conflicts with how the hearts work now. Hearts are a white generated texture tinted by `CFG` colours, with a separate flash tint on damage (`GameScene.js` 6501-6546). The proposed "final-colour frames" would remove the damage flash or need a new frame set, which the candidate does not budget. The shield icon is tinted at line 1180 with `CFG.shieldBonus.color`; shipping it in a fixed colour breaks the config-driven tuning rule in CLAUDE.md. HUD icons are also the smallest art in the game (28 px, about 17 px on mobile), so a 32px painted sheet loses its detail. The "heart shatter" frame duplicates the existing lost-heart pop that works today.
**Risks.** Six frames from one image request often come out misaligned (grid drift), which `art:check` does not test (it checks size, alpha and corners). Layout: coin icon adds 20 px to the top-centre HUD, where AF-0218 only just fixed contrast. The combo plate adds a fixed-width plate behind variable-width text (`Combo: x12` vs `x1`).
**Narrower or safer version.** Coin icon only (one 16px frame) plus a heart outline for empty, tinted on WebGL as now; leave filled hearts and shield alone. Or two hearts only (full, empty) with a white base so the existing tint code still works on WebGL and Canvas (Canvas tint cache handles plain sprites).
**What would change my mind.** A decision on the flash tint (keep the white-base art and the tint path; the Canvas tint cache covers whole-frame tints), and a mock at 17 px showing the icons still read.

## 3. Nine-slice panel frames
**Strongest argument against.** The code reuse claim is optimistic. `src/buttonFrames.js` slices a 48x48 button frame with a rim colour; panels are different shapes (tall result panel, thin hint bar, badge plate) with text padding of 10-14 px, and the candidate itself says the frame eats about 6 px per edge. Every one of about 10 call sites (menu, game over x2, loadout x3, store, achievements, pause) must be changed and re-checked at two viewports, and the game-over panel at 844x390 is already the tightest layout (AF-0215 just fixed it). That is the largest text-overlap exposure of the set for the least new visual content. A 48x48 nine-slice scaled to 600 px wide panels shows stretched edge bands, so the "pixel look" can end up blurry unless scaled at integer sizes (speculative; check the button frame at its largest use).
**Risks.** Regressing layouts that were just repaired (AF-0215/0216/0220). Big diff touching 5 scenes for an auto/UI merge. The gold plate "with a notch for the badge" needs per-use geometry that nine-slice cannot give.
**Narrower or safer version.** One panel frame used in two places (menu BEST and game-over summary), nothing else, fallback kept. Drop the gold plate.
**What would change my mind.** The sample mocked on game over at 844x390 with padding intact. Of the eight this is the cheapest in Codex jobs (1 image), so it is the least bad to try.

## 4. Boss nameplate plus emblems
**Strongest argument against.** Ten emblems at 64x64 is a 10-subject art set from one image (a 640x64 strip). Image generators do not keep 10 distinct, consistent emblems on a strip at that size, so the likely result is a re-roll loop that burns Codex budget (speculative, but AF-0214-style jobs needed samples first). It overlaps with already-merged boss work: the boss has art, a bar, shield, weak points and music/background changes, and AF-0246 (wave and miniboss intro stings) and AF-0243 (boss hints) were rejected at 15-16/25. An intro banner is the same feature as the rejected AF-0246 with the sound removed. It also adds a new animated element in the busiest moment (boss spawn, minions, weak points), over y 120-210 where the player looks, on a screen with the bar, Score, and Menu button already close on mobile. The candidate says "no timing changes"; a 1.4 s banner over the arena obscures a boss spawn the player must react to.
**Risks.** Obstructs play on mobile. Needs ten finished emblems before the item is useful, or a nameplate with one emblem repeated (pointless). The Monsters-screen change is scope creep.
**Narrower or safer version.** Nameplate frame only (no emblems), drawn behind the existing `bossName` text at its current position, no intro banner. 1 image.
**What would change my mind.** A sample with 3 emblems that look clearly different at 32 px, plus the owner confirming they want an intro banner despite AF-0246.

## 5. Coin and treasure-gem sprites
**Strongest argument against.** The size numbers in the proposal do not match the code. `CFG.coin.radius` is 4 (`config.js` 815), so a normal coin is 8 px across; the proposed 16x16 spin frames would double its size and change pickup readability (the body would stay at radius 4, so the art would no longer match the hitbox, the exact bug AF-0249 describes for the shield star). At 8 px there is no room for an 8-frame spin that survives generation. The big coin is scale-tweened (`GameScene.js` 4907-4914, `scale: {from 0.8, to 1.15}`) on a physics body, which the candidate says not to do but the code does today; converting it to a sprite means redesigning that pulse. The gems are an invented value tier ("gems by value") which the candidate also calls "visual only", but the coin drop value logic would need a mapping to exist; it is a gameplay concept slipped in as art. On a dense wave coins are small, many and mostly off-screen quickly, so the owner gets the lowest visibility per image. Coin spawns also use `Math.random` (lines 4877ff), so any change to when a coin is created (sprite vs circle fallback) must not move those calls or `play:smoke` shifts.
**Risks.** `play:smoke` baseline shifts if the body offset, count or creation order changes. Blink-on-expire (last 1.2 s) uses alpha and must be re-checked on sprites. Performance on Canvas with hundreds of animated coins (no-GPU gate, `perf:nogpu` needs >= 30 steps/s).
**Narrower or safer version.** Big boss-reward coin and gems only (few on screen, large, no spin loop; use a static sprite with the existing glint), leave the small coin circle.
**What would change my mind.** Pick the real on-screen size first (8 px), and a sample showing a coin that reads at that size.

## 6. Muzzle, spark and burst sprites
**Strongest argument against.** This is AF-0248 again. AF-0248 was rejected (13/25) with the entry condition "queue art only after AF-0233 ships and is judged weak in a screenshot". The candidate admits there is no firing screenshot and that its own evidence is missing. These effects are 100-300 ms, about 24 px, at crowd density where NIMRODS-style readability is the stated risk. Adding more sprite frames raises clutter, not value, and Low quality sheds them, so on Canvas (Auto = Low on Canvas) most players on weak devices never see the art. The FX objects use pooled circles with caps (AF-0233 to 0236); sprites change blend mode and draw cost on a code path the no-GPU gate measures.
**Risks.** Re-opens a rejected item without its precondition. Visual noise in crowds. ADD blend on Canvas looks different (the candidate notes it needs checking). Duplicate of rejected AF-0247 concern (crowd FX budget).
**Narrower or safer version.** None worth a Codex job. Take the firing screenshot first (zero art cost) and decide on evidence.
**What would change my mind.** A real firing screenshot showing the circles reading poorly, plus the owner naming this as a priority.

## 7. Slot frames with rarity border
**Strongest argument against.** Rarity is already shown as coloured heading text in the Store, and AF-0221 (loadout silhouettes) was rejected for adding art to slots with little player value. The item icons are opaque 96x96 RGB tiles (`public/assets/items/*.png`), so a transparent-centre frame laid over them at 36 px (the store row) shrinks a 56 px frame to about 64% and its border to about 2 px, where a rarity colour difference is barely readable and not colour-blind safe (grey/green/blue/purple differ mainly by hue). The pips half is unbuildable (AF-0240 is design-only, #557), so only a frame is deliverable now. A flat border could be a coloured `strokeRect` for free, no Codex job.
**Risks.** Layout in Store rows (30 px tall), Loadout and the HUD slot; five frames in one image means one bad frame costs the whole job.
**Narrower or safer version.** Draw rarity borders in code (rectangles, using the existing rarity colours) and skip the art. If art is wanted, one neutral pixel frame recoloured with the button-frame rim multiply.
**What would change my mind.** The owner saying rarity is hard to read in the Store today, with a mock showing a 2 px border still reads at 36 px.

## 8. Pickup sprites (shield orb, gift crate, heart)
**Strongest argument against.** Half the sheet is unwired by design (supply crate waits for #557, heart for #554, both owner PRs), so the paid frames sit unused and may not match the final designs. The shield star is a polygon with a `setTint` colour from config (`GameScene.js` 1180 area, `CFG.shieldBonus.color`), the gift is a rectangle group with a scale pulse; moving them to sprites changes hit geometry in code that AF-0249 (an open bug, offset of about 14 px) is already about to touch. Doing art and the offset fix together mixes concerns, and doing art first bakes the bug into the new sprite. Pickups are rare and the silhouette change is small compared with the cost.
**Risks.** Conflicts with AF-0249 in the same function. Smoke shift if pickup bodies change (centre/offset). Pulse tween on a physics object (the current gift pulse is the same risk, noted by the candidate).
**Narrower or safer version.** Wait for AF-0249, then draw shield orb and gift crate only (2 frames), keeping the existing body and a child glow.
**What would change my mind.** AF-0249 merged first, and #554/#557 decided so no frame is speculative.

## 9. Wave ribbon, GAME OVER and phase chip
**Strongest argument against.** It is the candidate's own admission: "mostly text with a plate", and it proposes to fold into 4. The ribbon at y 60 with 64 px height covers the mobile HUD row (the candidate says move to y >= 76 or skip when `arenaH < 450`, which means the main mobile viewport gets nothing). The GAME OVER title replaces a text in a scene that also displays the score and a new panel (candidate 3), so it competes with 1 and 3 on the same screen. The banner is shown for under a second during play, the lowest dwell time of any element here.
**Risks.** Overlap with the boss bar (y 30-55); colour variants (warning banners use coloured text over a neutral ribbon, which fights a painted ribbon).
**Narrower or safer version.** Drop it. If the owner wants a game-over title, fold it into candidate 1's logo job as a second image.
**What would change my mind.** The owner asking for banner art specifically.

---

## Verdicts (one line each)
1. Logo plus backdrop: split it. Do the logo only; the backdrop risks the contrast fixes of AF-0215/0216/0220 and was parked by the owner.
2. HUD icons: conflicts with tinted heart flash and config colours; narrow to coin icon and white-base hearts or defer.
3. Panel frames: cheapest in jobs, widest in layout risk; try one frame in two places only.
4. Boss nameplate and emblems: ten-emblem strip is the likeliest job to fail and the banner repeats rejected AF-0246; do nameplate frame only.
5. Coins and gems: sizes are wrong (coin radius is 4, not 8) and gems add gameplay semantics; limit to big coin and gems, or drop.
6. Muzzle/spark/burst: reject again; precondition of AF-0248 unmet, no firing screenshot.
7. Slot frames: rarity borders can be drawn in code for free; drop the art.
8. Pickup sprites: wait for AF-0249, #554 and #557; ship 2 frames later.
9. Ribbon and titles: drop; fold game-over title into candidate 1 if wanted.

If the owner wants the best value per Codex job and review: 1 (logo only), 3 (one frame), 4 (plate only) in that order, and a hold on 5 to 9.
