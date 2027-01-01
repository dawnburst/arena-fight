# AF-0240: In-run gun upgrades (design)

Status: **approved by the owner on 2027-01-01 ("guns yes")** with the answers in section 11. It differs from the first proposal in one place: an extra early card at wave 5. Design only: no game code, config, tests or save change.
Item: `backlog/items/AF-0240.md` (candidates 18 and 19, inspiration run 8).

## 1. Goal and pillars

Goal: let the player level the gun inside a run, so every run ends with a different gun. The owner's words: every choice changes how the gun fires, parts stack freely, and the build is visible on the gun. Arena Fight gets its own version, with original names and no borrowed art.

| VISION pillar | What it means here |
|---|---|
| Chaos | A build makes the screen busier and the player stronger, in bounded steps. "Every run a little more powerful" gets an in-run half, next to the Store's between-run half. |
| Fairness | Upgrades never hide enemy telegraphs. Every effect has a size cap and a colour that is not an enemy colour (section 4). |
| Accessible | The pick is 3 cards, keys 1-3 or one tap, short text, a safe pause. Nothing is placed where a thumb has to run. |
| Retro readability | The build shows as pips on the weapon icon. The inspiration game's known flaw is a crowd where nothing reads, so an effect cap and the FX budget (candidate 20) are part of this design. |

## 2. What exists today

| Piece | Where | Use for this design |
|---|---|---|
| Weapon defs with `fire.bulletMods` (`piercing`, `hitscan`, `aoeRadius`, `boomerang`, `homingSecondShot`, `sizeMult`, `speedMult`, `lifetimeMsOverride`, `damage`) | `src/catalog.js` lines 16-111 | The per-weapon flags a build layers on, not replaces. |
| `buildRuntimeStats(modIds)` and `computeRuntime()`: multipliers folded from loadout mods plus one temporary gift | `src/catalog.js` ~245, `GameScene.js` ~870 | Pattern for a run-local layer. The build is a separate small object, not mod ids. |
| `fireBullet`: reads `weaponDef.fire.bulletMods` per shot, stamps `bullet.bulletMods` | `GameScene.js` ~1955 | Where the build is copied onto each bullet. |
| `fireLaser`: hitscan loop with `pointToSegmentDistance`, no bullet object | ~1869 | Hitscan needs its own hook per modifier. |
| `onBulletHitEnemy`: `piercing` bullets survive; boss re-hits throttled by `CFG.boss.pierceHitCooldownMs`; `aoeRadius` splash | ~4063 | Hook for pierce counters and arcs. |
| `damageEnemy` (shield-front rule, boss delegate) and `onEnemyKilled` | ~4121, ~4205 | Single choke points for "on hit" and "on kill". |
| Gift: `grantRandomMod`, `activateTempMod`; deadlines shifted by `endFreeze` | ~5936-5990 | Proves a run-local, unsaved stat layer works. The build is permanent for the run, so it needs no timer. |
| Pause: `togglePause` stops physics, `time.paused`, tweens; `beginFreeze`/`endFreeze` | ~5269-5330 | The overlay reuses this machinery. |
| Loadout strip: weapon and mod icon slots, `updateLoadoutIconHighlight` | ~1330-1380 | Where pips go. |
| Boss kill: `killBoss` then `onEnemyKilled('boss')`; `isBossWave`, `maybeStartNextWave` | ~3389, ~4205, ~4040 | The offer trigger. |
| Touch-safe pickup placement (AF-0079): `rollPickupSpot` | ~5657 | Crate path only. |
| `this.weapons[0..1]`, `switchWeapon` | ~284, ~1931 | Dual-weapon rule. |

## 3. Rules

1. **Run-local only.** The build lives on the scene (`this.gunBuild`), created in `create()`, gone with the scene. Nothing goes to `Save`, no new localStorage key, no Store change, no coin cost. `CURRENT_VERSION = 6` stays frozen.
2. **Stacking.** The build is a third layer. Weapon `bulletMods` define the base shot; Store and gift mods change speed, lifetime and rate through `this.runtime`; the build adds behaviours. The build never changes `runtime` stats (no fire-rate or speed cards), so it cannot compound with Quick Draw, Glass Cannon or Eagle Eye. Effects are additive counts or counters, not chances.
3. **Cap per run.** At most 5 picks (the wave 5 card, then one per boss from wave 10) and at most 3 stacks of one modifier. Per-effect caps are in section 4.
4. **The build belongs to the gun, not the weapon.** A swap (`C`) keeps the whole build. A modifier that does nothing on the held weapon does nothing there (table in section 4); the card says so before the pick, and a card that would do nothing on every equipped weapon is not offered.
5. **Phoenix.** The revive does not touch the build. Death ends the run and the build with it.
6. **Restart, quit, game over.** `restartRun`/`leaveRun` start a new scene, so the build resets. NEW GAME and CONTINUE both start with an empty build (CONTINUE resumes at `checkpointWave + 1` without the picks; see question 6).
7. **Demo and tutorial** (`this.demo`, `this.tutorial`) never offer cards.
8. **Stats.** `runStats.shotsFired`/`shotsHit` keep counting one per shot; effect hits add no shots.

## 4. Modifiers

Seven, original names. Weapon classes: P projectile (Pistol, Rapid, Twin Pulse, Beam), S spread/shotgun, B burst, H hitscan (Sniper), M boomerang, X plasma splash.

| Name | In play | Code hook | P / S / B | H (Sniper) | M | X |
|---|---|---|---|---|---|---|
| Skewer (+1 pierce, max 3) | A shot goes through N more enemies | `bullet.pierceLeft` set in `fireBullet`; `onBulletHitEnemy` destroys the bullet at 0 | works | none (already pierces all) | none | none (the blast is its identity) |
| Fork | Once, 40% into flight, a shot splits into two at +/-18 degrees | `bullet.forkAt` checked in the bullet update; needs `fireBullet` split into a `spawnPlayerBullet(angle)` helper | works; shotgun and spread fork the centre pellet only | one extra short line at the far end | none | none |
| Rebound | A shot bounces off the arena edge once | edge test in `despawnExpiredBullets` reflects velocity, sets `bounced` | works | one reflected segment after the first line | none (it already returns) | the blast fires at the wall |
| Cinder | A kill leaves a small patch for 1.5 s that deals 1 damage per 0.5 s | `onEnemyKilled` pushes a patch; ticked in update | works | works (kill-driven) | works | works |
| Pop | A kill causes a 36 px blast for 1 damage; a Pop kill never causes another (depth 1) | `onEnemyKilled` plus a `fromPop` flag | works | works | works | works (blast is smaller than the Plasma splash) |
| Arc | A hit sends a 1-damage arc to the nearest other enemy within 90 px, once per shot | after `damageEnemy` in `onBulletHitEnemy` and the `fireLaser` loop | works | once per laser | works, throttled like pierce | works |
| Echo | Every 4th shot fires twice, the second 90 ms later (stacks: every 3rd, every 2nd) | counter in `fireWeaponShot`/`handleFire` | works; Beam excluded (rate already high) | two lasers | works | works |

| Name | Balance risk | Readability note |
|---|---|---|
| Skewer | Strong with Rapid in a corridor; swarmers line up. Cap 3. Boss re-hit throttle already exists. | No visual change except pips: safest first slice. |
| Fork | Spread plus Fork multiplies bullets. Centre pellet only for multi-pellet weapons. | Forked bullets copy the base bullet look (same outline), so the crowd stays one shape. |
| Rebound | Edge play can hit enemies spawning at the border; mild. | One clear angle change; no trails. |
| Cinder | Lasting damage areas trivialise tanks. No patches on boss waves. | The biggest risk: patches can read as enemy hazards. Use a cool teal, never the hazard colours in `src/config.js`; 1.5 s life, at most 6 live. |
| Pop | A chain through a dense wave can clear it. Depth 1 and 36 px bound it. | One 120 ms ring, drawn through the FX budget. |
| Arc | Cheap and always finds a target in a crowd. 1 damage only. | An 80 ms thin line; cap 3 arcs per frame. |
| Echo | Burst plus Echo is up to 6 shots. Counter based, so deterministic. | Only bullets, no new object type. |

Global caps (one config block `CFG.gunBuild`, added in the slice): `maxPicks: 5`, `maxStacks: 3`, `maxLiveFx: 24` for patches, arcs and rings together. Over the cap an effect still deals damage and skips its drawing.

## 5. Offer paths compared

| | (a) 3 cards after each boss kill | (b) every N waves | (c) supply crate you run to |
|---|---|---|---|
| Pros | Uses an existing high point (boss spectacle, checkpoint). No placement problem. At most 5 offers a run. Never fires in the smoke window. | Predictable; an early offer (wave 5) means more runs see one. | A marked spot is exciting and gives agency. Reuses gift code. |
| Cons | First offer at wave 10. If few players reach wave 10, most never see it. We have no player data on this; the bot reports can estimate it. | Extra pause beats in normal waves. N=5 fires inside smoke (waves 1-8) and forces a baseline update. | Placement and thumb safety (AF-0079); needs its own marker, timer and despawn rule; a missed crate on touch feels unfair; running to a spot in a crowd breaks Fairness. |
| Cost | S-M | S | M-L |

Decision (owner, 2027-01-01): **(a) after each boss kill, plus one early card at wave 5** (a single use of (b)).
- The proposal had been (a) only. The early card was added because Pistol bots mostly die around the wave 10 boss, so many runs would never see a card.
- The wave 5 card uses the same overlay and rules as a boss card, and counts toward the 5-pick cap.
- It falls inside the smoke window, so it moves the smoke baseline once (section 8).
- The crate (c) stays a later item that reuses the same overlay, so the overlay is the shared piece.

## 6. The choice UI

- **Wave 5 trigger.** When wave 5 is cleared (the same condition `maybeStartNextWave` uses: no pending spawns and no live enemies), set `cardOfferPending` and open the same overlay before wave 6 starts. It opens only once per run, and only when the run actually played wave 5. A run that starts past wave 5 (CONTINUE from a checkpoint) gets no wave 5 card.
- **Boss trigger.** On the boss kill (`killBoss`/`onEnemyKilled('boss')`) set `cardOfferPending`. Open the overlay after the death animation and slow-mo, once `enemies.countActive(true) === 0` (summons gone), before `startNextWave`. `maybeStartNextWave` returns early while the offer is pending or open, as it does for `bossSpawning`. Never open on `gameOver`, `leaving`, demo or tutorial. (Uncertain: exactly how summoned minions are cleared on boss death; the slice must check it.)
- **Layout.** Dim layer, title "PICK A PART", three cards in a row. At 800x600 about 220 x 200 each; at 844x390 about 240 x 150, laid out from `this.scale.width/height`, not `CFG.arena`. Card: a primitive icon (Graphics, no new art), the name, one line of at most 20 characters ("PIERCE +1 ENEMY"), stack pips, and a number badge 1-3. Names at most 9 characters.
- **Input.** Keys 1, 2, 3; left/right plus Enter or Space; click or tap a card (hit area is the whole card, at least 48 px high on touch). A pick is final; there is no skip. If fewer than 3 cards are valid, show what exists (at least 1).
- **Canvas-safe.** Rectangles, Graphics and Text only; no `setTint`, no preFX, no tinted `Text` (CLAUDE.md, Tints on Canvas). Depth 1390, below the pause menu (1400), above the HUD.
- **Pausing.** `openCardPick()` repeats the `togglePause` sequence: `beginFreeze()`, `physics.pause()`, `time.paused = true`, `tweens.pauseAll()`, `touch.setPaused(true)`. Closing reverses it and calls `endFreeze()`, so gift, shield and combo deadlines shift by the paused span (AF-0070, AF-0080), then consumes the pending dash edge as `togglePause` does (AF-0170). The overlay uses no tweens (alpha is set directly), so `tweens.pauseAll()` cannot freeze its own animation. P/Esc and `onTouchInterrupt` are ignored while it is open, since the game is already paused. If the page is hidden while it is open, nothing extra is needed.
- **Seeded stream.** Card choice uses no `Math.random`: the valid cards are taken in a fixed order, rotated by boss tier. The seeded stream is not shifted, and a run is reproducible from seed plus picks.

## 7. Visibility of the build

- **Pips on the weapon icon.** The loadout slot (`makeSlot`) gets up to 5 small squares along its bottom edge, one per pick. Each modifier has its own colour and its own pip shape (square, diamond, triangle, and so on), so colour is never the only cue (VISION). Both weapon slots show the same pips, the inactive one dimmed, because the build is shared. Above the 3-stack cap the pip shows a number.
- **Held weapon marker (optional, later).** A small primitive notch on the barrel (`setBarrelTexture` position) in the colour of the last pick. No new sprite in the first slice. Real art, if wanted, goes through `npm run art:job` after the primitive version is judged in a screenshot.

## 8. Balance and testing plan

- **Smoke.**
  - `scripts/play/smoke.mjs` runs the fighter bot: seeds 1-3, pistol, desktop, `maxWave: 8`.
  - The wave 5 card fires inside that window, so the first slice changes the smoke runs. The owner accepted **one baseline update for this feature** (`npm run play:smoke -- --update-baseline`).
  - It must ship with before/after bot data in the PR: waves reached, deaths by cause and gameMs, same seeds.
  - The bot card rule below keeps the smoke runs deterministic.
  - Crawl screenshots start a run at wave 10 but do not kill the boss, so the overlay does not appear there; the slice adds its own crawl state.
- **Unit tests.** A pure `src/gunBuild.js` (stack caps, valid-card filter, rotation, pip data, no Phaser import) tested under `test/`.
- **E2E.**
  - Start at `startWave: 10` with the test hooks, kill the boss, assert the overlay and `paused`, pick with key 1, assert resume and the pip.
  - Also clear wave 5 from a wave 5 start and assert the card opens before wave 6 and only once.
  - Run on Canvas and forced WebGL.
- **Bot comparison.** Before and after, same seeds: `npm run play -- --bot fighter --seeds 1-5 --max-wave 25` with the default pistol and with Spread and Sniper loadouts. Compare waves reached, deaths by cause and gameMs in `summary.md`. Accept if the median wave reached rises by no more than the smoke tolerance (2 waves) for the first slice. A larger rise means the modifier is too strong.
- **Bot card rule.** This is needed in the first slice, because the wave 5 card fires during smoke runs. Deterministic: always take card 1; the card order is the fixed rotation, so runs are reproducible. The harness needs one hook (for example `control.pickCard(index)`; the file in `scripts/play` is the slice's choice). If the bot has not picked after 2 s of wall time, the harness picks card 1, so a bot cannot hang.
- **Performance.** `npm run perf:nogpu` and the harness FX peak stay green under the `maxLiveFx` cap.

## 9. First slice

**Skewer (pierce +1)**, offered after wave 5 is cleared and after each boss kill, on the overlay built for 3 cards. With one modifier, three cards would be identical, so the first slice shows a **single card** ("TAKE IT") through the same overlay. The 3-card row, key 1-3 mapping and layout are built and tested in the slice but only light up when slice 1 of section 10 adds a second modifier. This keeps the judge's "pierce +1 with a pip" and still delivers the pause, input and pip systems.

Acceptance criteria:
1. After wave 5 is cleared (once per run, before wave 6 starts) and after the boss kill on waves 10, 20, ..., and on no other wave, the game pauses and shows the card. Key 1, Enter, a click and a tap all take it. A run started past wave 5 (CONTINUE) gets no wave 5 card, and CONTINUE starts with an empty gun.
2. Pause is safe: after the pick, gift, shield and combo deadlines have shifted by the paused span, enemies and bullets resume where they were, and no wave starts during the card.
3. Each pick adds 1 pierce for projectile, spread, burst and Rapid shots (a test bullet passes through N+1 swarmers); no effect on Sniper, Boomerang or Plasma; max 3 stacks and 5 picks.
4. A pip shows on the weapon icons, with no text overlap at 800x600 and 844x390 (crawl).
5. No change to `Save`, no new localStorage key; `test/saveCompat.test.js` unchanged and green.
6. `npm run check`, `build`, `test:run` and `test:e2e -- --workers 1` pass, including the Canvas and forced WebGL e2e runs. `play:smoke` passes after **one intended baseline update**, because the wave 5 card is inside the smoke window (owner-accepted). The PR shows before/after bot data for the same seeds.
7. Restart, quit and death clear the build (unit test).
8. Config values live in `CFG.gunBuild`; new source paths are added to the `src` filter in `.github/workflows/pr-build.yml`; `CODEBASE.md` and `CLAUDE.md` are updated.

## 10. Later slices (each its own item, in order)

1. Echo, the second modifier (deterministic, no new visuals), so the real 3-card choice ships.
2. Fork and Rebound (projectile paths; refactor `fireBullet` into `spawnPlayerBullet`).
3. Pop and Arc, after the FX budget helper (candidate 20) exists.
4. Cinder, last because of its readability risk.
5. Barrel marker on the held weapon.
6. Supply crate (path c) as another trigger for the same overlay, with AF-0079 placement.

(The wave 5 offer that was step 6 is now part of the first slice, by the owner's decision.)

## 11. Owner decisions (2027-01-01, "guns yes")

| # | Question (from AF-0240) | Decision |
|---|---|---|
| 1 | Approve levelling the gun in a run, run-local only, no Store or save change? | **Yes.** |
| 2 | Offer path: boss cards, every N waves, or crate? | **After every boss, plus one early card at wave 5**, because Pistol bots mostly die around the wave 10 boss. Crate last. |
| 3 | First modifier and the cap per run? | **Skewer** first. At most **5 picks** per run and **3 stacks** of one modifier. |
| 4 | Is a smoke baseline update acceptable? | **Yes, once for this feature**, because the wave 5 card falls inside the smoke window. Include before/after bot data. |
| 5 | Should any modifier be unlocked or bought in the Store? | **No:** free, not in the Store. |
| 6 | Should CONTINUE restore the build? | **No:** CONTINUE starts with an empty gun. |

Each slice is its own needs-owner PR: the owner tests each one before it is merged.

## 12. Out of scope

- Any save, Store, price or achievement change; any new dependency.
- Character stat cards (health, speed), weapon swaps from the offer, rerolls, rarity tiers.
- New art, sounds or music; the first slice uses primitives and existing SFX.
- Changing wave counts, enemy stats or boss behaviour.
- Copying names, art or exact effects from NIMRODS: GunCraft Survivor. Only the idea (a visible, stackable gun build) is used.
