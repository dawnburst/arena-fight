Adversary triage, 21 inspiration candidates (read-only; I started no browser and ran no bot).

Facts I checked:
- GameScene has 9 `shake(` call sites.
- `triggerSlowMo` (GameScene.js:4692-4732) scales BOTH `time.timeScale` and `physics.world.timeScale`, and the clock drives AI cooldowns and spawn timers.
- AF-0129 was rejected as "taste with no evidence". Its own note says to reopen it on "an owner decision on a general reduce-effects setting (flash, shake, slow-mo) bundled with AF-0027".
- AF-0127 was rejected because the tutorial button is already visible, and its own reopen condition allows only an in-button "NEW" badge with no save key.
- AF-0106 was rejected as "unmeasured audience". So scale and position cues are Canvas-safe, but the audience that needs them is still unmeasured.
- `comboUp` plays on every combo step (GameScene.js:4208-4211).

**Merges and dependencies**
- Merge 1+2+4 into one "hit/kill FX pass", gated by 20. Merge 8+9+12 into one "boss readability" item. Merge 5+6+3+15 into one "motion FX" item that includes the setting. Merge 10+11 into one "pickup/combo audio-visual" item. Fold 21 into 1/2, and fold 18 into 19 (an airdrop is just one offer path for in-run upgrades).
- Dependencies:
  - 20 comes first, and every new effect calls it.
  - 5 comes before 3, 6 and 15. 5 should also cover the existing flashes, shake and slow-mo to be coherent.
  - 12 follows 9.
  - 13 depends on an owner onboarding decision.
- Owner class (the candidates say "auto" for 3, 5, 6 and 7):
  - Must be owner: 5 (Settings row plus save field, and it reopens AF-0129 and AF-0027), 16, 17, 18, 19. Also the second slice of 9 (a Monsters screen change), and 13 if it uses a save field.
  - Contested: 3 is owner-risky because it touches the clock. 7 is owner-risky if it moves the body.

---

**1. Muzzle flash**
- Strongest argument against: Rapid fire already makes the screen busy, and a flash at the barrel adds draw calls on every shot. The only measured pain is Canvas/no-GPU frame time, and the candidate's own metric (`perf:nogpu` stays in budget) can only show that it does no harm. It cannot show that it helps.
- Support:
  - A "2-frame additive-looking circle" on Canvas has no real additive blend. The candidate's own AF-0106 caveat says Canvas drops tints, so on the Canvas path the flash is a plain white blob.
  - The "one flash per 80 ms" cap makes rapid fire (the highest-fire-rate weapon) look inconsistent with its bullets.
  - It overlaps the bullet-look change in the same title, which is a second, separate item hidden in one.
- What would change my mind: a `perf:nogpu` run with the effect on, and a crowd shot at combo x15 where the flash does not hide the player sprite.

**2. Impact sparks on every hit**
- Strongest argument against: This is the highest-volume effect proposed (every bullet times every enemy), and it shares the 140-shard pool with kill bursts. Starving the kill shards to draw sparks makes the kill, which is the better-rewarded moment, look worse in exactly the crowds where it matters.
- Support:
  - Swarmers die in one hit, so a spark there is redundant with the kill burst.
  - Low is already capped at 3 shards per kill (`CFG.quality.low.shardsPerKill`), and the candidate does not say what happens to hits on Low ("0 or 1" is undecided).
  - Determinism: arc angles need an FX-only RNG. 17 `Math.random` uses already exist in GameScene, so one leaking into the gameplay stream would shift the seeded smoke runs.
- What would change my mind: a separate small pool, spark count capped at 1 per hit above N live enemies, and a smoke run with an identical baseline.

**3. Hit-stop on big kills**
- Strongest argument against: This is the one candidate that can move seeded results. The only available mechanism freezes `time.timeScale` and `physics.world.timeScale`, which drive AI cooldowns and spawn timers (GameScene.js:4704-4705). So it changes gameplay timing, not just feel, and the candidate's "auto" class is wrong.
- Support:
  - It collides with the existing slow-mo guards (`cancelSlowMo`, tutorial, pause, game over). Each guard is a place where timeScale can get stuck at 0, and the code already has defensive resets at lines 4731-4732, which shows that failure has happened.
  - In a crowd, a freeze on a tank kill while swarmers touch the player is a damage-taking stall. The candidate's "skip it above 6 kills in 500 ms" rule is untested.
  - A "render-only freeze" is not available in Phaser's Arcade loop without freezing the update, so the safe version does not exist as described.
- What would change my mind: a play:smoke run that is bit-identical, a design where only visuals pause (a wall-clock timer, not timeScale), and a hard test that time returns to 1.

**4. Tiered death bursts**
- Strongest argument against: Per-type recipes are five different effects with five times the test surface, while the claimed benefit ("readable from the burst alone") is unmeasured. The ideator's own evidence (10 of 12 deaths from swarmers) says the player is dying to the cheapest enemy, which this item deliberately leaves as the smallest burst.
- Support:
  - It overlaps candidate 2 (shared shard code) and should be one item.
  - The splitter "pulse" and bomber "flash" duplicate existing telegraphs.
  - Ring effects cannot use tints on Canvas, so it needs a primitive-only check on Canvas, which the item does not budget.
- What would change my mind: a player report (or crowd screenshot) in which enemy types are confused on death, and one recipe (tank only) shipped as a pilot.

**5. Reduce effects setting**
- Strongest argument against: It is a precondition that is proposed as a feature. It adds a Settings row, a save field and an `fx()` helper replacing 9 call sites, and its value is zero unless 3, 6 and 7 ship. Shipping the setting first, with only existing effects behind it, is exactly what AF-0129 rejected.
- Support:
  - AF-0129's reopen condition includes bundling with AF-0027 (flash) and slow-mo. The candidate covers shake, hit-stop and "a dim boss flash" but not the existing slow-mo, so it is a partial reopen.
  - A save field is allowed only as an optional field with a default, and it is owner-gated.
  - It touches the Settings layout, which must be checked for overlap at 800x600.
- What would change my mind: the owner approves the setting and the effect items that it gates; it then ships in the same PR as the first effect, not alone.

**6. Weapon-fire shake and recoil**
- Strongest argument against: Continuous shake during sustained fire is the textbook motion-comfort complaint, and it is also what hurts aiming precision. Shake changes the camera against a mouse-aimed shooter, so the cursor and the world disagree.
- Support:
  - Shotgun and sniper have low fire rates, but rapid and spread fire constantly. A "per-shot" rule needs per-weapon tuning that the proposal does not give.
  - It depends on 5 and is off on Low and Canvas, so most of the audience sees nothing.
  - The existing design says shake is "used sparingly" (VISION, cited by AF-0129).
- What would change my mind: aim-error stats for the seeded bot with and without shake, and the owner accepting recoil on the two slowest weapons only.

**7. Pain pose and knockback tick**
- Strongest argument against: Scale tweens and position nudges on sprites that physics also moves can desync the visible sprite and the hitbox. The player then aims at the sprite and hits nothing, or the reverse, which is a fairness bug introduced for a cosmetic.
- Support:
  - It runs per hit, per enemy, so it competes with candidate 2 for the same frame budget.
  - "Skip for tanks and the boss" removes the enemies that most need weight.
  - Sprites that get their position set each frame (dash telegraphs, windups) can overwrite or fight the tween.
  - Cost is M with no evidence of a pain-readability problem.
- What would change my mind: a test that the body and sprite stay within 1 px after the tween, and the smoke baseline unchanged.

**8. Boss red pain overlay**
- Strongest argument against: A boss already has `bossHitFx`, a hit flash, shield visuals and weak points in a small area. Another overlay on the same sprite makes the weak-point hit (the only hit that matters) harder to distinguish from any other.
- Support:
  - It overlaps 9 and 12, all of which mark "which hit counted".
  - AF-0027 (rejected) shows that flashing the boss region on phases is sensitive.
  - Three flickers on a phase change are a photosensitivity risk and need 5.
- What would change my mind: merge into 9 as one design, with a screenshot proving that the weak-point cue still stands out.

**9. Boss weakness telegraph**
- Strongest argument against: The evidence is a bot artefact. The 0-0.3% weak-point rate comes from bots that do not aim at weak points on purpose (the ideator's own caveat). So the "problem" may say nothing about human players, and the measuring tool (`--boss-aim`) would be tested against the same bot.
- Support:
  - The text hint is a tutorial in disguise, the kind that AF-0127 and AF-0063 rejected as ignored/taste.
  - "Enlarge the visible dots but not the radius" creates a mismatch between what is drawn and what hits.
  - Per-session "once, not stored" means the hint shows again every visit.
  - AF-0162 and AF-0124 already track the weak-point and sniper issue, so this duplicates them.
- What would change my mind: any human session or player report of not knowing about weak points, or an `aimWeak` bot run showing the size change moves the hit share.

**10. Coin readability and sound**
- Strongest argument against: Coins are the most numerous pickup, and a sparkle every 600 ms per coin multiplies at a cluster, which is the case that hurts Canvas frame time. The readability evidence is one screenshot of coins on flowers.
- Support:
  - A pitch that rises with chain length has a hidden cap and reset rule, and a long chain becomes a high-pitched whine.
  - It overlaps the combo sound change in 11, since both retune the audio of the kill loop.
  - The coin magnet already pulls coins to the player, which solves visibility at pickup time.
- What would change my mind: one more shot where coins are lost, a Low rule (no sparkle), and a capped pitch curve.

**11. Combo milestones**
- Strongest argument against: Only the rate-limiting half is clearly good, and it is a bug fix (a wall of `comboUp`). The visual half (pop, text, floating "x10") competes with the top-right HUD and the player area.
- Support:
  - The claim "probably a wall of identical sounds" is the candidate's own speculation, with no measurement of the combo values reached.
  - Milestone numbers (x5/10/20/30) are meaningless if `CFG.combo.maxMultiplier` is lower, which I did not verify.
  - A muted `comboUp` changes audio feedback that players may use as a cue.
- What would change my mind: a count of `comboUp` plays per minute in a run, and the combo distribution from the harness.

**12. Floating numbers**
- Strongest argument against: This is the most direct crowd-clutter candidate. It sits on text, which is the NIMRODS "small text" complaint, and fonts on Canvas and at 800x600 are the harness's overlap checks.
- Support:
  - It exists only to support 9, so it should ship with 9 or not at all.
  - "Boss only" and "Not on Low" leave a narrow audience.
  - Pooling, 8 live, text objects and Canvas text redraws all cost more than shards.
- What would change my mind: 9 is accepted and the weak-point "x2" marker alone is shown to be insufficient.

**13. On-field first-time prompts**
- Strongest argument against: This is AF-0127/AF-0063 again under a new name: an onboarding decision that is explicitly pending with the owner. The new evidence is the brief's claim about a different game ("tutorials largely ignored" in Onslaught). We have no evidence that our players miss the dash.
- Support:
  - It needs a save field and per-run tracking of "never dashed", and touch variants (AF-0060).
  - A prompt on top of a swarmer encounter can cover the threat it describes.
  - The trigger (swarmer within 90 px for 2 s) will change with seeds and may be bot-visible.
- What would change my mind: a first-run dash-rate measurement showing that few dash, and an owner onboarding decision.

**14. Wave and miniboss stings**
- Strongest argument against: Boss waves already have the music swap, hell-arena crossfade and the boss bar, so a "WARNING" strip adds a fourth signal at the same moment. A red flash strip is also AF-0027 territory.
- Support:
  - "ELITE/HORDE" sub-lines imply a wave-size rule that does not exist, so it adds content the game does not produce.
  - Banners must stay readable on 844x390 touch, which has no room (see AF-0127).
  - The `bossSpawn` rumble is reused, so the sound is not new.
- What would change my mind: a clear gap in the boss entrance (no warning beat in a recording) and a design that ships without the flash.

**15. Death-frame and player-hit juice**
- Strongest argument against: A 250 ms freeze before game over delays the result screen and adds a frozen frame when the player is already frustrated. A red vignette over the edges on every hit sits on top of the threats that are coming in from the edge.
- Support:
  - It stacks with the existing player-hit shake and tint, and with 5.
  - The justification (the player understands why they died) is not served by a vignette. That is AF-0126's death-cause text.
  - A freeze at death needs the same timeScale guards as 3.
- What would change my mind: ship the red tick only, without the freeze, and show it in a crowd shot.

**16. Arrow-key 8-way fire**
- Strongest argument against: Arrows are currently bound to movement, so any "Keys" mode splits the keyboard in two (WASD move, arrows aim). That conflicts with the tutorial text, e2e tests that press arrows, and existing players who move with arrows.
- Support:
  - Evidence is a sentence about another game; we have no aim complaint from our players.
  - Touch already has a separate path and is unchanged, so the gain is only keyboard-only players.
  - New input mode means new e2e, and left-handed swap and rebinding are the follow-up complaints that the same source lists.
- Owner class. What would change my mind: a player report of mouse aim trouble.

**17. Rare healing pickup**
- Strongest argument against: It changes difficulty for every player, so the smoke baseline will move, and the justification (10 of 12 bot deaths from swarmer contact) describes a bot that does not dodge, not a player who needs healing.
- Support:
  - It would be one more spawn pattern with touch-safe placement (AF-0079) and a 6 s lifetime that players on touch may miss.
  - It conflicts with the 3-hearts-and-shield identity of the current game, a pillar question for VISION.
  - It would need an HP-restore rule that checks max HP and the shield interaction.
- Owner class. What would change my mind: run-length data from human players showing early deaths, and the owner choosing the difficulty direction.

**18. Supply crate**
- Strongest argument against: It is an in-run reward system whose reward UI (choice) is the same one 19 would build, so shipping it first locks in the design before 19's design doc exists. It also pulls the player into the crowd to pick it up, which is a difficulty change.
- Support:
  - Reuses `modGrant`, so crate rewards could undercut Store-bought mods and the economy.
  - It needs a pulse marker, a landing and a choice UI, hence M with at least two sub-systems.
  - Touch players cannot safely run to a crate (AF-0079).
- Owner class. What would change my mind: fold into 19 as one design and the owner picks the offer path.

**19. In-run gun upgrade design**
- Strongest argument against: This is the genre's real hook, but it is a new system: balance for 6 modifiers times 10 weapons times the Store loadout mods. "Step 1 is a doc" is cheap, but step 2 ("pierce +1") is a balance change that moves the baseline, and the item is labelled P1/L while having no evidence from our own players.
- Support:
  - It conflicts with the existing loadout and Store economy (pillar: progression), and the candidate says it must not touch either, which is difficult when both define the gun.
  - It needs a pause-and-choose UI, which is a new scene or overlay, with touch and Canvas checks.
  - Run-local state must stay out of the save, which constrains the "visible on the gun" idea.
- Owner class. What would change my mind: the owner confirms the direction and approves a design doc only, with no code until then.

**20. Crowd readability guard**
- Strongest argument against: It is the least harmful candidate but still premature: a budget helper for effects that do not exist yet. Building the cap before 1-4 means picking `CFG.fx.maxLive` without data. A harness "FX count" anomaly line is a new reporting surface.
- Support:
  - Each effect should own its own cap (the shard pool already does), and a global helper can starve important effects such as the boss death.
  - It must ship with the first effect to be tested, so it is not a standalone item.
- What would change my mind: ship it inside the first effect PR with a unit test, rather than as a separate item.

**21. Art check for the effects**
- Strongest argument against: It is conditional on a judgement that has not happened ("only if the judge wants a stronger muzzle"). It is not a candidate, it is a note.
- Support:
  - Art jobs use the owner's Codex session and quota, and the item itself says not to queue yet.
  - It adds a new art asset path and loading, which also needs the `src/assetPath.js` and CI filter updates.
- What would change my mind: the primitive effects are shipped and judged weak. Until then, drop it.

**Cross-cutting**
- Several candidates cite P2/P3 priority and "auto" class while sharing risk: smoke determinism (any gameplay-stream `Math.random`, or timeScale changes), and the Canvas-path claim (primitives only). Require every effect PR to show an unchanged `play:smoke`, a `perf:nogpu` run, and a crowd screenshot.
- The only piece of evidence that is not a code-reading is the weak-point hit rate, and it comes from bots that were not trying to hit weak points. Treat 9, 8, 12 and 17 as lacking evidence of player impact.

Key files: /Users/shaharzror/repo/arena-fight/src/scenes/GameScene.js (4692-4732 slow-mo, 4204-4211 combo), /Users/shaharzror/repo/arena-fight/backlog/items/AF-0129.md, AF-0127.md, AF-0106.md, /Users/shaharzror/repo/arena-fight/src/quality.js.