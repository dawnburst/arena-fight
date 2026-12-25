INSPIRATION TRIAGE run 1 (2026-12-26): 21 candidates, ordered by fun per cost. No IDs. Read-only; no browser started.

# What is already there (verify, already there; do not rebuild)
- White hit flash of 80 ms (grey for a blocked shielded hit) and a deepening damage tint on multi-HP enemies: `flashEnemyHit` / `applyDamageTint`, GameScene ~4115. Enemy-hit and enemy-death SFX exist (`enemyHit` 0.3, `enemyDeath` 0.4).
- Kill-burst shards: `spawnKillBurst` ~4247, tinted per type and scaled by combo up to the cap. Low quality caps them at 3 (`CFG.quality.low.shardsPerKill`).
- Screen shake exists in only these places: player hit, the boss slam (0.008), the boss shield shatter, the boss phase change, and the boss death (0.01).
- Boss death has 3 rings (0 on Low), a 1 s slow-mo (`triggerSlowMo`, `CFG.bulletTime`) and a flash. There is also a boss hit spark (`bossHitFx`).
- Combo SFX (`comboUp`, `comboBreak`), the wave banner, a coin magnet with gravity, `showFloatingText` (weapon swap, "GIFT!", "BOSS DOWN"), the gift and shield pickups, and a boss music and hell-arena swap.
- Checkpoints and CONTINUE, high scores, WASD + mouse, crisp pixels. Intro tap, then the menu, then NEW GAME or CONTINUE, then play.
- The tutorial (`src/tutorial.js`) is a scripted panel flow: freeze, read, do. It is not an in-play prompt.

# What is missing (seen in the shots and code)
- Plain circles for bullets (`fireBullet` ~1923). No muzzle flash. No impact spark on normal enemies (the only hit spark is the boss one).
- No hit-stop. No knockback. No shake on normal kills, bombers or big kills. No damage or kill numbers.
- No healing, no airdrops, no weapon pickups, no in-run build.
- Coins are tiny yellow circles (`crawl_desktop__game-hud.png`, `w5-start.png`, bottom). They are hard to see at combo x15.
- Bots hit boss weak points on 0.0 to 0.3% of shots (`summary.md`, "Boss weak-point hits": 1/835 for spread, 0/825 for rapid). Even the aimed hits are 0.3% and 0%. The weakness is not learnable at a glance (see `crawl_desktop__game-boss.png`: two small yellow dots on a blue ring).
- Death causes are mostly contact: swarmer 10 of 12 deaths, and boss contact on 5 runs. That fits readability and pain feedback.

# Candidates

All of these are UI class (auto) unless marked owner. A new effect must be shed on Low, be drawn from primitives (no tint-dependent Canvas path) and stay deterministic for `play:smoke`. That means no Math.random in the gameplay stream: use a separate FX random or the already-rolled values, as `spawnKillBurst` does.

## 1. Muzzle flash and a brighter bullet look (feel, P2, auto, S, no art)
- Evidence: `fireBullet` GameScene 1923-1990 spawns only a circle with a 1 px outline, and `shootUntil` only switches the pose. There is no muzzle effect in the code.
- Proposal: a pooled 2-frame flash (a small additive-looking circle plus a short line, 60 ms) at the barrel point, coloured by weapon (`CFG.muzzle` {ms, size, colorByWeapon}). Shotgun, spread and beam get a larger flash. Low draws only the small circle, or nothing for rapid fire.
- Expected effect: firing reads as firing in a screenshot. Measure with a before/after shot and `npm run perf:nogpu`, which must stay inside its budget.
- Risks: noise at rapid fire (cap one flash per 80 ms). Pause must freeze it (tween pattern as in `bossHitFx`).
- Closest: none.

## 2. Impact sparks on every enemy hit (feel, P2, auto, S, no art)
- Evidence: `damageEnemy` ~4086 calls only the 80 ms flash and `playSfx('enemyHit')`. `bossHitFx` is boss-only.
- Proposal: 2 to 3 tiny pixel sparks, drawn from the shard pool (`getKillShard`) with a short life (120 ms) and an arc away from the bullet direction (the `sourceX/Y` it already has). Low gets 0 or 1.
- Expected effect: every hit pops. Share of hits with a visible response goes from flash-only to flash plus spark.
- Risks: pool cap 140 shared with kill shards. Give sparks their own small pool, or a lower priority.
- Closest: AF-0162 (a hit spark drawn on the player, a different bug).

## 3. Hit-stop on big kills (feel, P2, auto, S, no art)
- Evidence: slow-mo exists only for the boss kill (`triggerSlowMo` 4698). Normal kills have no time response.
- Proposal: `hitStop(ms)`: 40 to 60 ms of physics and clock freeze (reuse the slow-mo time-scale mechanism with the `cancelSlowMo` guards) on kills of tank, boss weak point, shielded break and a bomber blast. Never in the tutorial, on pause, on game over, or when the slow-mo owns time. Skip it while the kill rate is high (more than 6 kills in 500 ms) so a crowd never stutters.
- Expected effect: heavy kills feel heavy. Smoke baseline does not change if the freeze is wall-clock-only, so test that `play:smoke` stays green.
- Risks: it changes the effective timing of seeded bot runs (`time.timeScale` is the clock for AI cooldowns). Prefer a render-only freeze, or accept a baseline update with the judge's view. Touch players and motion comfort: pair it with candidate 5.
- Closest: AF-0027 (rejected, a full-screen flash, a different thing).

## 4. Tiered death bursts per enemy type (feel, P2, auto, S, no art)
- Evidence: all non-boss kills use the same square shards. Only the colour differs (`CFG.kill.shardColors`). The rest of the response is the SFX `enemyDeath`.
- Proposal: add a per-type recipe to `CFG.kill` (a tank gets a 6-shard heavy burst plus a short ring; a firecaster gets embers; a splitter gets a pulse where its children appear; a bomber gets a flash; a swarmer stays small and cheap). All low-cost primitives on top of the existing shard code. Low keeps only the shards.
- Expected effect: a player can tell what died from the burst alone, so crowds are more readable, not less.
- Risks: crowd clutter. Keep the added effects to 120 ms and low alpha.
- Closest: none.

## 5. Hit-feel settings: "Reduce effects" (a11y, P3, owner for the Settings row)
- Evidence: shake is a hard-coded call at about 9 sites. AF-0129 was rejected as taste with no evidence, but the VISION always-reject note said to reopen it on "an owner decision on a general reduce-effects setting". This inspiration run adds more shake and flash, so the case is new.
- Proposal: one `Save.settings` optional field `reduceEffects` (default false; an optional field with a default is allowed under the frozen-save rule). It scales shake to 0, hit-stop to 0 and the boss flash to a dim version. One `fx()` helper replaces the direct `cameras.main.shake` calls. Add a row in `SettingsScene`.
- Expected effect: candidates 3, 6 and 7 can ship without a comfort regression.
- Risks: new settings row. Owner approval.
- Closest: AF-0129 (rejected, reopen with the owner decision), AF-0027.

## 6. Small shake and recoil on weapon fire and heavy kills (feel, P3, auto, S)
- Evidence: shake exists only on damage and boss events. Heavy weapons (shotgun, sniper, plasma, rapid) have no recoil.
- Proposal: tiny camera shake (3 to 4 ms of amplitude 0.001 to 0.002) per shotgun or sniper shot and on a bomber blast, plus a 1 px sprite recoil. All behind `reduceEffects` (5) and off on Low and Canvas-Low.
- Expected effect: weapon identity. Risks: motion comfort, so depend on 5.
- Closest: AF-0129.

## 7. Pain pose and knockback tick (feel, P2, auto, M)
- Evidence: hit feedback is a colour flash only. Onslaught-style feedback is a flash plus a pose. `damageEnemy` never changes position.
- Proposal: on a non-lethal hit, a one-frame squash of the enemy sprite (scale 1.15 by 0.9, 70 ms) and a 4 to 6 px nudge away from the shot, applied to the sprite and not the physics body, so hitboxes and balance stay the same. Skip the nudge for tanks and the boss.
- Expected effect: hits read as physical. No balance change by design. If the nudge moves the body, it is owner class.
- Risks: it must not move the body. Check Canvas with no tint (it is a scale tween, so it works).
- Closest: AF-0106 (rejected: Canvas drops tints, so scale and position cues are the Canvas-safe way).

## 8. Boss red pain overlay and a clearer boss hit (feel, P2, auto, S, no art)
- Evidence: the boss gets only `bossHitFx` (an additive circle) and a flash. `crawl_desktop__game-boss.png` shows no readable pain.
- Proposal: a 90 ms red additive rectangle or ellipse over the boss body on each hit, made from primitives so it works on Canvas (not `setTint`). A phase change adds a 3-flicker. Weak-point hits get a different, brighter yellow ring.
- Expected effect: the player sees which hits count (supports 9). Closest: AF-0027 (rejected, whole-screen flash; this is local).

## 9. Learnable boss weakness telegraph (ux, P2, auto if visual only)
- Evidence: the weak-point hit rate in the boss reports is about 0%, even for aimed shots. Weak points are tiny yellow dots on the shield ring (`game-boss.png`). Onslaught's lesson is that a boss has a unique, learnable weakness.
- Proposal, first slice: make the weak points larger and pulsing, with a short "WEAK POINT x2.5" floating hint the first time a boss with shield appears (once per save session, not stored). Add a weak-point hit marker: "x2" text and a spark. A second slice, owner class: a per-variant weakness hint in the Monsters screen.
- Expected effect: the weak-point hit share on shielded bosses goes above 0.3%. Measure with `npm run play -- --bot fighter --start-wave 10 --boss-aim` (the existing `aimWeak` test input) before and after.
- Risks: any change to the hit radius is balance (owner class), so only the visible size and the hint ship here.
- Closest: AF-0162 (the Sniper never hits weak points), AF-0124.

## 10. Coin pickups read and sound better (feel, P3, auto, S)
- Evidence: coins are 1 px-outlined yellow circles that disappear into the flower-covered grass (`w5-start.png`, clusters at the lower left and bottom). The AF-0218 fix was for the HUD counter only. The magnet exists (`CFG.coin.magnetRadius` 180) but has no sound or trail.
- Proposal: a 2-frame sparkle on the coin (a small white tick every 600 ms), a quick glint on pickup, and a pickup pitch that rises with the chain (reuse `coin` at `playSfx` volumeMult, or add a rate arg to `playSfx`). Low drops the sparkle.
- Expected effect: coins stay easy to see and a stream of coins sounds satisfying. No economy change.
- Closest: AF-0218, AF-0053 (a coin sound bug).

## 11. Combo milestones (feel, P2, auto, S)
- Evidence: the combo is only the text "Combo: x15" top right (`w5-start.png`) and `comboUp` SFX on every step, which is probably a wall of identical sounds at x15.
- Proposal: at x5, x10, x20 and x30 a pop (the HUD combo text scales 1.4 by 1 in 200 ms, a floating "x10" at the player, and a distinct sound pitch step). Mute `comboUp` between milestones above x8, or rate-limit it to every 100 ms. Combo breaks get a short red tick on the text.
- Expected effect: combos have rhythm and the crowd stays quiet. Closest: none (AF-0080 is the pause bug).

## 12. Floating damage and kill numbers (feel, P3, auto, S)
- Evidence: `showFloatingText` (4552) exists, but it is used only for pickups. There is no number on kills or boss hits.
- Proposal: an optional, pooled, small (12 px) number for score on elite kills, and damage numbers on boss hits only (x2.5 weak-point hits show larger and yellow). No numbers on swarmers (crowd readability). Max 8 live. Not on Low.
- Expected effect: the weak-point feedback in 9 and boss progress read faster. Risks: text clutter. A Settings toggle is probably not needed if numbers are boss-only.
- Closest: none.

## 13. First-time on-field prompts (teach by doing) (ux, P3, auto, M)
- Evidence: `src/tutorial.js` is a frozen panel script that is optional (menu "T"). AF-0127 and AF-0063 were rejected as taste. New evidence is the brief: players ignore tutorials, and the dash is easy to miss (the "dash ready [space]" text is the only prompt).
- Proposal: if `Save` shows the player has never dashed (an optional counter field with a default), show the existing bottom "dash ready" line pulsing and say "SPACE to dash" when a swarmer is within 90 px for 2 s, until the first dash. Same for the weapon swap key. Touch variants as in AF-0060.
- Expected effect: first-run dash rate. Measure with `runStats` (dash count per run) in the harness. Closest: AF-0127 (rejected), AF-0060, AF-0143.
- Risks: a save field. It is optional and with a default, so it is allowed. If not wanted, keep it in memory per session.

## 14. Wave and miniboss intro stings (feel, P3, auto, S)
- Evidence: `showWaveBanner` is the same white text for every wave (`w5-start.png`). Boss waves have the music swap and the bar, but no pre-spawn warning beat.
- Proposal: the wave banner gets a quick scale-in and a short line-underscore. Every 5th wave gets a "ELITE" or "HORDE" sub-line when the wave size jumps. Boss waves get a 600 ms "WARNING" red flash strip plus a low rumble (use `bossSpawn`). Banner text must stay readable at 800x600 and on touch.
- Expected effect: wave rhythm. Risks: no balance change as long as spawns do not wait. Closest: none.

## 15. Death-frame and player-hit juice (feel, P3, auto, S)
- Evidence: the player hit is a shake and a tint only; deaths are mostly swarmer contact (10 of 12 sessions). A fatal hit has no distinct beat.
- Proposal: a brief red vignette (4 edge rectangles, 150 ms) on any damage. A 250 ms freeze and a white-to-red flash on the final hit before the game-over screen. Both are shed on `reduceEffects` and Low.
- Expected effect: the player understands why they died. Closest: AF-0126 (the death cause text).

## 16. Arrow-key fire, 8 directions (ux, P2, owner, M)
- Evidence: the mouse aims. The brief says arrow-key firing was added to Onslaught back because mouse and trackpad aiming frustrated players. Our arrows currently move (see the tutorial text "WASD or arrow keys to move").
- Proposal: an optional Settings "Controls: Mouse / Keys" (an optional `Save.settings.keyAim` field). With Keys, the arrows aim and fire in 8 directions while WASD moves, and mouse aim stays active unless Keys is chosen. Touch is unchanged.
- Expected effect: it opens laptop and keyboard-only play. Risks: input conflicts (`input/` and `GameScene` key handlers around 5495), the tutorial text, and e2e tests that press arrows. It adds a system, so owner class.
- Closest: AF-0107 (WASD in menus).

## 17. Rare healing pickup (balance, P2, owner, S)
- Evidence: we have 3 hearts and no healing. Deaths come from swarmer contact (10 of 12). Gifts and shield pickups exist as spawn patterns (`CFG.gift`, `CFG.shieldBonus`).
- Proposal: a "ration" pickup that restores 1 heart, with a long delay (every 90 to 150 s while below max HP), a 6 s lifetime and the same spawn code (`spawnGift`, `edgePadding`, the touch-safe placement from AF-0079). Clear read: a heart-shaped sprite from the existing `hp-heart` texture, so no new art.
- Expected effect: it lengthens runs for average players. This is a balance change: the smoke baseline will move. Closest: none.

## 18. Supply crate pickup, first slice of the airdrop (design, P2, owner, M)
- Evidence: the brief. NIMRODS runs to airdrops, and Onslaught has weapon pickups. We have only gift (a mod) and shield pickups that appear by timer.
- Proposal: a crate that drops at a marked spot (a pulsing marker 1.5 s before it lands) every few waves and gives a choice of weapon swap or a short power-up. First slice: one crate type, the reward from the existing `modGrant` pool, using the gift code. A design doc first (`backlog/items`), the slice second.
- Risks: balance, a new system, UI for the choice (see 19). Closest: none.

## 19. In-run gun upgrade: a DESIGN item with a small first slice (design, P1, owner, L, split)
- Evidence: the NIMRODS hook (level the gun, not the character). We have only loadout mods bought in the Store and one run-start loadout. No in-run build exists.
- Proposal: do not build all at once. Step 1 (this item): a design doc listing 6 modifiers (split shot, ricochet, pierce, fire trail, explode on kill, chain), the choice UI (3 cards, pause, keys 1-3 and tap), when it is offered (every 5 waves, or a milestone chosen with the owner) and the cap per run. Step 2: ship ONE modifier, "pierce +1", chosen from a fixed 3-card screen after a boss, with the weapon icon showing a small pip. Step 3 and later: each modifier is its own item. It must not touch the Store economy or the save (run-local state only).
- Expected effect: run variety and a reason for the "one more run". Measure with the smoke baseline for the changed runs only. Closest: none.

## 20. Crowd readability guard (feel, P2, auto, S)
- Evidence: the brief lists "readability in a crowd" as the NIMRODS complaint. Each candidate above adds decoration. The harness never checks that effects stay under a budget.
- Proposal: a single cap `CFG.fx.maxLive` for non-shard decoration (sparks, flashes, numbers), checked in one `fxBudget()` helper that every new effect uses. Add a harness anomaly line "FX count" at peak, and a unit test of the helper. Do this before or with candidates 1 to 4.
- Expected effect: new effects cannot cause a slow frame or hide enemies (a peak count in the report, and `perf:nogpu` stays green). Closest: AF-0226 (Low quality), AF-0227 (no-GPU perf).

## 21. Sprite and boss art check for the new effects (art, P3, auto, S)
- Evidence: the brief says new effect sprites come from the owner's Codex session, with samples first. Candidates 1 to 4 are all primitive-based on purpose.
- Proposal: only if the judge wants a stronger muzzle or spark: one sample sheet of 4 pixel muzzle-flash frames and 4 spark frames (16x16) from `npm run art:job`, with a primitive fallback already in place. Do not queue before the primitive versions are judged in a screenshot.
- Closest: none.

# Suggested merge order
1. 20 (budget helper), 1, 2, 4 and 8 (cheap, visible in every screenshot).
2. 11, 10 and 12 (combo, coins, numbers).
3. 5 with 6 and 3 (shake and hit-stop only behind reduce effects).
4. 9 and 7 (boss readability and pain pose).
5. Owner items: 17, 16, 18, then 19 (the design first).

Key files: /Users/shaharzror/repo/arena-fight/src/scenes/GameScene.js (damageEnemy ~4086, flashEnemyHit ~4115, spawnKillBurst ~4247, fireBullet ~1923, bossHitFx ~3324, triggerSlowMo ~4698, showFloatingText ~4552, showWaveBanner ~3977), /Users/shaharzror/repo/arena-fight/src/config.js (kill ~625, bulletTime ~618, quality ~31, gift ~693), /Users/shaharzror/repo/arena-fight/src/quality.js, /Users/shaharzror/repo/arena-fight/src/audio.js (SFX table), /Users/shaharzror/repo/arena-fight/src/tutorial.js. Evidence images: /Users/shaharzror/repo/arena-fight/play-reports/triage-2026-12-25-inspire/crawl/shots/crawl_desktop__game-boss.png, crawl_desktop__game-hud.png and /Users/shaharzror/repo/arena-fight/play-reports/triage-2026-12-25-inspire/shots/shots/fighter_pistol_desktop_w1_s1__w5-start.png and __w10-boss-phase1.png.

Caveats: I did not view sprites.png or the death shot, and the tap count from page load to first shot is read from the code only (Intro tap, menu choice, game: about 2 to 3 inputs), so I did not propose a cut there. I did not run the bot, so the 0% weak-point rate is the report's figure, and bots may not aim at weak points on purpose.