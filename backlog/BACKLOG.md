# Backlog

Index of every autodev item, **all statuses**, newest first. One row per item;
the full record is `items/<ID>.md`. Rejected items stay here forever so they are
never re-proposed without new evidence.

Statuses: `proposed` → `approved` | `rejected` | `needs-owner` → `in-progress` →
`in-review` → `done` | `reverted` (also `blocked`, `superseded`).
Rules: `docs/autodev/DESIGN.md` §7.

| ID | Type | Title | Status | Score | Class | Pri | PR |
|----|------|-------|--------|-------|-------|-----|----|
| AF-0379 | feature | U5. Enemies come in through the gates (after U1 is approved) | approved | — | owner | P3 | — |
| AF-0378 | feature | U4. Light through the waves: day to night over the nine waves before each boss | approved | — | auto | P2 | — |
| AF-0377 | art | U3. Drawn pickups: gift crate and shield orb as two-frame pictures | approved | — | auto | P2 | — |
| AF-0376 | feature | U2. Results and pause screens: row icons, count-up numbers, drawn titles, pause stats | approved | — | auto | P2 | — |
| AF-0375 | art | U1. Arena walls and gates (stone wall around the floor, closed gates, our banners) | approved | — | owner | P2 | — |
| AF-0374 | feature | Sandworm: new enemy that tunnels, warns, bursts out and surfaces | approved | — | owner | P1 | — |
| AF-0373 | tech | Move the art frame-consistency tools into scripts/art | done | — | auto | P3 | — |
| AF-0372 | tech | Touch aim specs boot without the forced renderer (daily WebGL job) | done | — | auto | P1 | #703 |
| AF-0371 | feature | Practice room: try any weapon before buying it (from the Store) | approved | — | owner | P2 | — |
| AF-0370 | feature | Super power: kill-charged lightning storm (key Q and a touch button) | approved | — | owner | P2 | — |
| AF-0369 | feature | Explosive barrels with chain reactions | approved | — | owner | P2 | — |
| AF-0368 | feel | Kill messages for fast kills (DOUBLE to LEGENDARY) | done | — | auto | P2 | #716 |
| AF-0367 | feel | Shells and step dust | approved | — | auto | P2 | #715 (shells) |
| AF-0366 | feel | Colour splats on the floor per enemy type | done | — | auto | P2 | #714 |
| AF-0365 | feel | Light flashes: soft additive glow on shots and explosions | done | — | auto | P2 | #713 |
| AF-0364 | feel | Pixel explosions (bomber, Plasma, boss death, later barrels) | done | — | auto | P2 | #712 |
| AF-0363 | tech | Daily e2e WebGL job fails: reduceEffects hit-stop tests boot without the forced renderer | done | — | auto | P1 | #700 |
| AF-0362 | tech | shieldStarHitbox pickup spec fails intermittently | in-review | — | auto | P2 | — |
| AF-0361 | tech | Shared memory for the loop (PARTIALLY COMPLETE: stage 1 of 2, more work needed) | in-progress | — | owner | P2 | #698 |
| AF-0360 | feature | Gun upgrades slice 7: supply crate as another card trigger | approved | — | owner | P2 | — |
| AF-0359 | feature | Gun upgrades slice 6: barrel marker on the held weapon | approved | — | owner | P2 | — |
| AF-0358 | feature | Gun upgrades slice 5: Cinder | approved | — | owner | P2 | — |
| AF-0357 | feature | Gun upgrades slice 4: Pop and Arc (after the FX budget helper) | approved | — | owner | P2 | — |
| AF-0356 | feature | Gun upgrades slice 3: Fork and Rebound | approved | — | owner | P2 | — |
| AF-0355 | feature | Gun upgrades slice 2: Echo, and the real 3-card choice | approved | — | owner | P2 | — |
| AF-0354 | feature | Gun upgrades slice 1: Skewer card after wave 5 and after each boss | approved | — | owner | P2 | — |
| AF-0353 | tech | One game clock that stops during a pause (replaces the per-deadline pause shifts) | approved | — | owner | P2 | — |
| AF-0352 | feel | Walk animation shows no visible steps (walk1 and walk2 put the same leg forward) | approved | — | owner | P2 | — |
| AF-0351 | bug | Six skins face right when walking left (west frames copy east) | done | — | auto | P2 | #702 |
| AF-0350 | bug | Fire stays on after a mouse button is released while the window is unfocused | rejected | 16 | — | — | — |
| AF-0349 | ux | Blank page until the JS bundle arrives; a 404 on the main JS is blank forever | rejected | 18 | — | — | — |
| AF-0348 | bug | A thrown exception in a game step stops the loop for good | rejected | 13 | — | — | — |
| AF-0347 | bug | A stalled download leaves LOADING at a fixed percentage forever | rejected | 16 | — | — | — |
| AF-0346 | ux | Burst's text hides that fire-rate mods only speed its cooldown | done | 21 | auto | P3 | #686 |
| AF-0345 | bug | Game-over "Time" counts time spent paused | done | 19 | auto | P3 | #693 |
| AF-0344 | bug | Boss-kill slow-mo drains floor-coin life at full speed | rejected | 15 | — | — | — |
| AF-0343 | ux | Gift mod ends with no warning or message | rejected | 17 | — | — | — |
| AF-0342 | ux | Shield ring shows neither hits left nor imminent expiry | rejected | 14 | — | — | — |
| AF-0341 | ux | Boss-contact blink (400 ms) is shorter than its i-frames (700 ms) | rejected | 17 | — | — | — |
| AF-0340 | ux | Damage tint barely shows on high-HP brown enemies | rejected | 17 | — | — | — |
| AF-0339 | ux | Enemy hit flash is a no-op (white multiply tint) | done | 20 | owner | P2 | #695 |
| AF-0338 | ux | Firecaster and Bomber windup flashes barely change the sprite | done | 19 | auto | P3 | #673 |
| AF-0337 | ux | Plasma bullet has no outline (2:1 on grass) | rejected | 17 | — | — | — |
| AF-0336 | ux | Sniper aim line vanishes on the grass backgrounds under deuteranopia | done | 21 | auto | P3 | #671 |
| AF-0335 | docs | CODEBASE.md says deploy runs on push to main; it is manual | done | 21 | auto | P3 | #668 |
| AF-0334 | docs | README says `+` / `-` adjust volume; they adjust only music | done | 20 | auto | P3 | #668 |
| AF-0333 | bug | Overlord homing missile body is a 7 px circle on a 48x20 rocket | rejected | 15 | — | — | — |
| AF-0332 | bug | Sniper laser registers hits 6-12 px beyond the enemy art | rejected | 15 | — | — | — |
| AF-0331 | bug | Touch right thumb fires in the default/last direction without moving | rejected | 16 | — | — | — |
| AF-0330 | ux | Touch move stick snaps to full speed past the deadzone | rejected | 15 | — | — | — |
| AF-0329 | bug | Warden idle_s frame is ~45% smaller than its other frames | done | 21 | auto | P3 | #663 |
| AF-0328 | art | Ninja skin walk and dash frames are 4 px shorter than idle | rejected | 13 | — | — | — |
| AF-0327 | ux | Main menu ENTER badge stays on the play row while Enter activates the selected row | rejected | 15 | — | — | — |
| AF-0326 | tech | Crawl the missing UI states and stop modals counting covered text as overlap | rejected | 13 | — | — | — |
| AF-0325 | ux | The Healer demo has nothing to heal | rejected | 15 | — | — | — |
| AF-0324 | ux | Contact enemies park on top of the Monsters-demo player | rejected | 13 | — | — | — |
| AF-0323 | ux | Monsters demo caption is drawn under the coin counter | done | 23 | auto | P3 | #690 |
| AF-0322 | bug | Simultaneous writes from two tabs can lose a run or coins | rejected | 13 | — | — | — |
| AF-0321 | bug | A failed enemy sprite-sheet download soft-locks the wave | done | 19 | auto | P3 | #654 |
| AF-0320 | ux | Some Settings rows play no confirm sound while sibling rows do | rejected | 17 | — | — | — |
| AF-0319 | ux | Splash kills stack one death sound per enemy in the same frame | rejected | 15 | — | — | — |
| AF-0318 | ux | Seven of ten weapons make no fire sound | approved | 19 | owner | P2 | — |
| AF-0317 | bug | Kill shards for boss missiles and clones use the default (swarmer) red | rejected | 16 | — | — | — |
| AF-0316 | tech | Damage-timeline boss pacing ignores boss missile and clone hits | rejected | 17 | — | — | — |
| AF-0315 | bug | Shot-down boss missiles and clones count as enemy kills | rejected | 16 | — | — | — |
| AF-0314 | bug | Death by a boss missile or clone shows "run ended" instead of "Killed by" | done | 22 | auto | P3 | #650 |
| AF-0313 | ux | Eagle Eye "lifetime +25%" never applies to Boomerang | rejected | 17 | — | — | — |
| AF-0312 | ux | Texts say weak-point hits break the boss shield; they bypass it | done | 22 | auto | P3 | #648, #710 |
| AF-0311 | ux | Tutorial calls the gift "green"; the pickup is pink | done | 22 | auto | P3 | #648 |
| AF-0310 | bug | Intro auto-advance skips fullscreen and the landscape lock on touch | rejected | 14 | — | — | — |
| AF-0309 | bug | Settings crashes on a non-string `settings.touchControls` | rejected | 15 | — | — | — |
| AF-0308 | ux | Store rows are ~19 CSS px tall; a slightly low tap opens the next item's buy prompt | rejected | 15 | — | — | — |
| AF-0307 | ux | Settings rows, tabs and the in-run MENU are 20-26 CSS px tall on phones | rejected | 14 | — | — | — |
| AF-0306 | ux | Loadout ◀/▶ cyclers are 24-25 CSS px on phones | done | 21 | auto | P3 | #709 |
| AF-0305 | ux | Desktop mouse-only players have no BACK button in Store, Settings, Achievements, Monsters | rejected | 16 | — | — | — |
| AF-0304 | ux | Loadout ignores the mouse on desktop | done | 20 | auto | P3 | #642 |
| AF-0303 | bug | Settings background cards only respond around their top-left corner | done | 23 | auto | P2 | #641 |
| AF-0302 | ux | Healer heal signal is a faint green flash | rejected | 15 | — | — | — |
| AF-0301 | ux | Hostile projectiles are yellow/orange discs like coins | rejected | 13 | — | — | — |
| AF-0300 | tech | Remove two unread CFG keys and the local `plan_docs` pointers in CODEBASE.md | rejected | 17 | — | — | — |
| AF-0299 | tech | Delete two orphaned public assets (magnet-boots icon, stale Warden render) | done | 19 | owner | P3 | #638 |
| AF-0298 | bug | Gift and shield pickups can be left outside the arena after the canvas narrows | rejected | — | — | — | — |
| AF-0297 | bug | Normal enemies can spawn ~48 px from a player standing at a wall | rejected | — | — | — | — |
| AF-0296 | ux | Bomber windup shows no blast-radius telegraph | rejected | 16 | — | — | — |
| AF-0295 | tech | Harness: record the run's coins in the bot result | done | 20 | auto | P3 | #634 |
| AF-0294 | tech | Harness: label the boss entrance `intro`, not `phaseChange`, in the damage timeline | done | 19 | auto | P3 | #708 |
| AF-0293 | balance | Wave-20 boss plateau: about 3 runs of grind before a kit that passes it | rejected | 15 | — | — | — |
| AF-0292 | balance | Price inversions: sniper and boomerang cost more than cheaper weapons that go further | rejected | 15 | — | — | — |
| AF-0291 | perf | Hide the base arena background while the boss overlay is fully opaque | done | 20 | auto | P3 | #631 |
| AF-0290 | ux | HUD never shows whether a Phoenix charge is armed or spent | rejected | 16 | — | — | — |
| AF-0289 | tech | Harness: expose Hexweaver beam geometry and make the fighter bot dodge it | rejected | 14 | — | — | — |
| AF-0288 | bug | macOS: Cmd plus a game key leaves movement stuck (lost keyup) | done | 18 | auto | P3 | #711 |
| AF-0287 | bug | Settings EFFECTS row ignores ?reduceEffects= while the QUALITY row shows URL: | rejected | 17 | — | — | — |
| AF-0286 | bug | Save.setLoadout drops unknown nested loadout fields on write-back | done | 21 | auto | P3 | #624 |
| AF-0285 | tech | Infinite fireball and big-coin pulse tweens are never stopped when the object is destroyed | done | 19 | auto | P3 | #688 |
| AF-0284 | bug | Plasma explosion ring is drawn larger than the area it damages | rejected | 17 | — | — | — |
| AF-0283 | bug | Two boss powers cast on the same frame overwrite boss.actionEvent; a phase change cancels only the second | rejected | 15 | — | — | — |
| AF-0282 | bug | Gravity well pulls from anywhere, but its ring shows 150 px | rejected | 16 | — | — | — |
| AF-0281 | bug | Late audio unlock binds the music scheduler to the shut-down IntroScene | done | 19 | auto | P3 | #692 |
| AF-0280 | bug | Music falls silent after a focused pause longer than the time left in the track | done | 17 | — | — | #620 |
| AF-0279 | bug | Hidden desktop tab drains shield, gift-buff and combo deadlines | approved | 17 | owner | P2 | — |
| AF-0278 | bug | Monsters cards: wrong first-appearance wave for five enemies; "four weak points" for two bosses | done | 19 | auto | P3 | #617 |
| AF-0277 | bug | Quitting to the menu after a death shows the previous death plate | done | 20 | auto | P3 | #615 |
| AF-0276 | ux | Main menu cursor resets to the first item after a resize or a submenu return | rejected | 16 | — | — | — |
| AF-0275 | bug | Badge reveal replays on every return to the game-over screen (game-over data already survives submenus) | done | 18 | auto | P3 | #691 |
| AF-0274 | ux | One-run "NEW: <ENEMY>" tag the first time a type appears | rejected | 13 | — | — | — |
| AF-0273 | feel | Persistent last-heart warning (pip pulse, edge tint) | rejected | 19 | — | — | — |
| AF-0272 | ux | Touch DASH button dims while the dash is cooling down | done | 21 | auto | P2 | #610 |
| AF-0271 | feel | Combo text fades in the last 800 ms before the combo resets | done | 20 | auto | P3 | #611 |
| AF-0270 | ux | Fatal-hit cue is skipped on Low quality | rejected | 15 | — | — | — |
| AF-0269 | bug | Pickup bodies pulse: shield star, gift box, big boss coin | rejected | 13 | — | — | — |
| AF-0268 | bug | Enemy and boss shots pulse their damage hitbox (scale tween on the physics object) | rejected | 14 | — | — | — |
| AF-0267 | bug | Boss entrance: contact hitbox is 1.5x while the boss fades in | done | 20 | auto | P1 | #689 |
| AF-0266 | balance | Boss hurts the player during the phase-change pause (shove and i-frames) | rejected | 12 | — | — | — |
| AF-0265 | ux | Boss charge telegraph is a 3 px line over a ~160 px danger lane | rejected | 18 | — | — | — |
| AF-0264 | ux | Settings: EFFECTS and QUALITY in the title band; the hint crowds the last row | rejected | 14 | — | — | — |
| AF-0263 | ux | Game over: say what the run's coins can buy | rejected | 13 | — | — | — |
| AF-0262 | art | Knight skin: the 18 up-facing frames show the front (visor, tabard) | done | 18 | auto | P3 | #717 |
| AF-0261 | tech | Harness sprite sheet: stable dash cell and a north-idle cell per skin | done | 19 | auto | P3 | #605 |
| AF-0260 | art | Panda skin: redraw the 18 back views in the original soft style | done | — | auto | P2 | #719 |
| AF-0259 | art | Wave ribbon, GAME OVER title and boss phase chip | rejected | 15 | — | — | — |
| AF-0258 | art | Pickup sprites (shield orb, gift crate, healing heart, supply crate) | rejected | 16 | — | — | — |
| AF-0257 | art | Weapon slot frames with rarity border and upgrade pips | rejected | 15 | — | — | — |
| AF-0256 | art | Codex muzzle flash, spark and burst sprites (re-proposal) | rejected | 13 | — | — | — |
| AF-0255 | art | Codex coin and treasure gem sprites | rejected | 14 | — | — | — |
| AF-0254 | art | Painted main menu backdrop | rejected | 15 | — | — | — |
| AF-0253 | art | Nine-slice panel frame for the main menu panels | done | 19 | auto | P3 | #600 |
| AF-0252 | art | Boss plate and per-boss emblems on the boss banner and bar | done | 18 | auto | P2 | #599 |
| AF-0251 | art | HUD icons: white-base hearts and shield, gold coin icon | done | 20 | auto | P2 | #592 |
| AF-0250 | art | Pixel "ARENA FIGHT" logo (menu, game over, intro) | done | 20 | auto | P2 | #589 |
| AF-0249 | bug | Shield star pickup is drawn about 14 px up-left of its hitbox | done | 22 | auto | P2 | #687 |
| AF-0248 | art | Codex art for muzzle flash and spark sprites | rejected | 13 | — | — | — |
| AF-0247 | tech | Global crowd readability FX budget helper | rejected | 21 | — | — | — |
| AF-0246 | feel | Wave and miniboss intro stings | rejected | 16 | — | — | — |
| AF-0245 | ux | First-time on-field prompts (teach by doing) | rejected | 15 | — | — | — |
| AF-0244 | feel | Floating score numbers on elite kills and damage numbers on all boss hits | rejected | 14 | — | — | — |
| AF-0243 | ux | Bigger boss weak-point dots, first-boss hint and a boss-aim metric | rejected | 15 | — | — | — |
| AF-0242 | feel | Enemy pain pose and knockback tick | rejected | 15 | — | — | — |
| AF-0241 | feel | Weapon-fire camera shake and recoil | rejected | 13 | — | — | — |
| AF-0240 | design | In-run gun upgrades (design first; the supply crate is one offer path) | done | 15 | owner | P2 | #557 |
| AF-0239 | balance | Rare healing pickup | in-review | 16 | owner | P3 | #554 |
| AF-0238 | ux | Arrow-key fire in 8 directions as an optional control mode | done | 15 | owner | P3 | #696 |
| AF-0237 | feel | Hit-stop on big kills behind a Reduce effects setting | done | 16 | owner | P3 | #594 |
| AF-0236 | feel | Player-hit edge tick and a fatal-hit beat inside the existing death pause | done | 21 | auto | P3 | #553 |
| AF-0235 | feel | Boss hit confirmation: local pain flash and an x2.5 weak-point marker | done | 20 | auto | P3 | #552 |
| AF-0234 | feel | Combo milestones and coin-chain audio | done | 21 | auto | P2 | #551 |
| AF-0233 | feel | Hit and kill FX pass: muzzle flash, impact sparks, heavy-death ring | done | 20 | auto | P2 | #550 |
| AF-0232 | bug | Fullscreen does not work in iPhone browsers | done | — | owner | P2 | #546 |
| AF-0231 | bug | Canvas tint e2e fails when the warning flash freezes on orange | done | — | auto | P3 | #539 |
| AF-0230 | bug | E2E key presses get lost in a slow frame | done | — | auto | P2 | #530 |
| AF-0229 | bug | Font scale spec races with the resize | done | — | auto | P2 | #529 |
| AF-0228 | bug | Test hook `refillPlayerHp` sets HP to undefined | done | 19 | auto | P3 | #602 |
| AF-0227 | tech | No-GPU performance check | done | — | owner | P1 | #532 |
| AF-0226 | ux | Low-quality mode with an Auto / High / Low setting | done | — | owner | P1 | #543 |
| AF-0225 | tech | Canvas renderer without a real GPU, and forced WebGL in CI | done | — | auto | P1 | #527, #528 |
| AF-0224 | tech | Lighter browser tests: 30 fps test mode | done | — | auto | P1 | #526 |
| AF-0223 | tech | Headless Chromium uses the VM's GPU when there is one | done | — | auto | P1 | #524 |
| AF-0222 | ux | Icons on the menu and pause buttons | rejected | 14 | — | — | — |
| AF-0221 | ux | Loadout: silhouettes in empty slots | rejected | 16 | — | — | — |
| AF-0220 | ux | Store and Loadout: show the player's arena behind a strong dim | done | 19 | auto | P3 | #538 |
| AF-0219 | ux | Touch buttons: stronger DASH / SW / pause contrast (after #493) | done | 20 | auto | P3 | #573 |
| AF-0218 | ux | HUD: the coin count blends into grass and flowers | done | 21 | auto | P3 | #523 |
| AF-0217 | ux | Store and Achievements tabs: larger touch targets and a clear active state | done | 21 | auto | P3 | #522 |
| AF-0216 | ux | Achievements: locked badges and their labels are too dark to read | done | 20 | auto | P3 | #537 |
| AF-0215 | ux | Game over and BEST block: larger touch text on a dark plate | done | 20 | auto | P3 | #536 |
| AF-0214 | ux | Menu and pause buttons: pixel-art frames (generated images) | done | 18 | owner | P3 | #534 |
| AF-0213 | bug | Touch: rotating to portrait or leaving the app mid-run drains run timers and resumes live | done | 21 | auto | P2 | #518 |
| AF-0212 | bug | Touch tutorial: the DASH tap that closes the DASH panel also dashes and completes the step | done | 21 | auto | P3 | #517 |
| AF-0211 | bug | Ctrl/Cmd/Alt + W/S/arrows/Enter/Space act as pause-menu keys | done | 18 | auto | P3 | #514 |
| AF-0210 | feel | Game-over badge reveal replays after a resize or a submenu return | rejected | 17 | — | — | — |
| AF-0209 | bug | Game-over Kills by type can overlap the achievement headline | rejected | 17 | — | — | — |
| AF-0208 | ux | Loadout START silently continues from the checkpoint | rejected | 17 | — | — | — |
| AF-0207 | ux | A fresh tap, click or Space at death can skip the game-over screen | rejected | 18 | — | — | — |
| AF-0206 | tech | e2e coinPause asserts game-time coin life in wall-clock ms and lets the player die | done | 20 | auto | P3 | #511 |
| AF-0205 | ux | Arsenal achievement popup shows 0 / 1 instead of weapons owned | done | 19 | auto | P3 | #510 |
| AF-0204 | bug | Ctrl/Cmd/Alt + letter shortcuts fire menu actions | done | 19 | auto | P3 | #509 |
| AF-0203 | bug | Holding Enter on the main menu's LOADOUT skips Loadout and starts a run | done | 22 | auto | P3 | #508 |
| AF-0202 | feel | Enemy walk animations keep playing while the game is paused | rejected | 15 | — | — | — |
| AF-0201 | ux | Settings SFX slider gives no audio preview and its ends are hard to hit | rejected | 15 | — | — | — |
| AF-0200 | ux | Monsters and Settings are pinned left on wide touch canvases | rejected | 17 | — | — | — |
| AF-0199 | bug | Monsters screen shows every boss's health as 1 HP | done | 22 | auto | P3 | #505 |
| AF-0198 | bug | Held Enter on the Monsters BOSSES tile skips into the first boss detail | done | 19 | auto | P3 | #504 |
| AF-0197 | bug | First title tap/Enter is swallowed when fullscreen is on | done | 22 | auto | P2 | #503 |
| AF-0196 | feel | Touch mode: light aim assist toward a nearby enemy | done | — | owner | P1 | #701 |
| AF-0195 | ux | Touch mode: show an aim crosshair where the player is aiming | done | — | owner | P1 | #701 |
| AF-0194 | ux | Touch controls: floating twin sticks, left half moves and right half aims | done | — | owner | P1 | #545 |
| AF-0193 | bug | Mobile browser (not fullscreen): the canvas does not fit the visible screen | done | — | owner | P1 | #544 |
| AF-0192 | ux | Mobile Store rows are ~20 CSS px tall and tier headers crowd the row above | rejected | 14 | — | — | — |
| AF-0191 | bug | Player can stand half off-canvas at the arena edges | done | 20 | auto | P3 | #485 |
| AF-0190 | balance | Boss contact: 400 ms i-frames let one overlap take two hearts | done | 18 | owner | P3 | #565 |
| AF-0189 | tech | e2e projectileHitbox: facing test asserts on natural swarmers mid-flip | done | 19 | auto | P3 | #482 |
| AF-0188 | tech | e2e coinPause: remaining-life test asserts wall-clock time | rejected | 15 | — | — | — |
| AF-0187 | bug | iOS Safari: 100vh and viewport-fit=cover without safe-area insets | rejected | — | — | — | — |
| AF-0186 | balance | Epic Beam beats Legendary Plasma at the wave-20 boss | rejected | 13 | — | — | — |
| AF-0185 | balance | A boss kill scores the same as a swarmer kill | done | 20 | owner | P3 | #564 |
| AF-0184 | bug | Missing background texture fills the screen with Phaser's placeholder; resolveBackground accepts prototype keys | rejected | 16 | — | — | — |
| AF-0183 | ux | Settings: the backdrop does not follow the chosen background | done | 20 | auto | P3 | #477 |
| AF-0182 | tech | Harness: reject an unknown bot, an unknown viewport and an empty seed list | done | 19 | auto | P3 | #476 |
| AF-0181 | tech | Harness: report wave stats count error sessions | done | 19 | auto | P3 | #475 |
| AF-0180 | tech | Harness: Ctrl-C or a timeout kill orphans the preview server | rejected | 15 | — | — | — |
| AF-0179 | tech | Harness: a session never started spins forever (no wall-clock cap) | rejected | 18 | — | — | — |
| AF-0178 | bug | Smoke gate never compares endReason, so an early death passes | done | 22 | auto | P2 | #474 |
| AF-0177 | tech | Deduplicate damagePlayer and onPlayerHitEnemy | rejected | 13 | — | — | — |
| AF-0176 | tech | Flaky e2e: pauseTweens resumes and probes in two round-trips | done | 19 | auto | P3 | #472 |
| AF-0175 | bug | Holding F in game toggles fullscreen on every key repeat | done | 21 | auto | P3 | #471 |
| AF-0174 | ux | Boss body and shield hits, and the shield shatter, make no sound | done | 20 | auto | P2 | #468 |
| AF-0173 | bug | Boss bar is a fixed 560 px and covers Combo and MENU on narrow touch canvases | done | 21 | auto | P3 | #469 |
| AF-0172 | bug | Touch MENU can pause the game during the death delay; RESTART and QUIT then do nothing | done | 21 | auto | P1 | #466 |
| AF-0171 | bug | RESTART RUN drops startWave and restarts a tutorial as a normal run | rejected | — | — | — | — |
| AF-0170 | bug | Pause menu: the Space that resumes also dashes, and a held Enter repeats pause actions | done | 21 | auto | P2 | #467 |
| AF-0169 | tech | Status line: write one usage cache per session so the gate can take the maximum | rejected | — | — | — | — |
| AF-0168 | bug | Usage gate: keep the highest reading per window so a stale session cannot lower it | done | 19 | auto | P2 | #461 |
| AF-0167 | ux | Phoenix text omits the 1 HP revive and the 5-hit shield cap | done | 19 | auto | P3 | #463 |
| AF-0166 | ux | Eggs can spawn under the touch controls | rejected | 18 | — | — | — |
| AF-0165 | bug | Pocket Wallet and Lucky Charm texts imply they boost the boss coin; they do not | done | 20 | auto | P3 | #463 |
| AF-0164 | bug | Fire cadence rounds up to the frame step: Quick Draw does nothing for Beam and Rapid at 60 Hz | done | 19 | owner | P2 | #562 |
| AF-0163 | bug | A gifted Steel Plate adds only an empty heart | done | 20 | owner | P3 | #563 |
| AF-0162 | bug | Sniper laser never hits boss weak points (and its hit spark draws on the player) | done | 15 | owner | P2 | #699 |
| AF-0161 | bug | Plasma splash skips the enemy right after one it kills | done | 19 | auto | P3 | #462 |
| AF-0160 | ux | Mobile: the right-thumb controls cover the right edge of the arena | rejected | 12 | — | — | — |
| AF-0159 | bug | The touch-controls setting half-applies before the reload its label asks for | done | 20 | auto | P3 | #458 |
| AF-0158 | bug | Monsters keeps your place across a resize and a demo, and a held Back steps one level | done | 19 | auto | P3 | #457 |
| AF-0157 | bug | Pausing lets dash, i-frame, boss-telegraph and enemy-fire deadlines run out | superseded | 13 | — | — | — |
| AF-0156 | bug | Pausing longer than the coin lifetime deletes the floor coins | done | 20 | auto | P3 | #456 |
| AF-0155 | bug | Music goes silent after a same-scene restart during a track crossfade | done | 19 | auto | P3 | #454 |
| AF-0154 | bug | Held keys in Settings, Achievements and Store repeat actions (no key-repeat guard) | done | 21 | auto | P3 | #453 |
| AF-0153 | bug | Achievements loses its tab, cursor and open popup on a mobile resize | done | 21 | auto | P3 | #451 |
| AF-0152 | bug | "Wallet saved" on the game-over screen is stale after a Store purchase or reset | done | 20 | auto | P3 | #450 |
| AF-0151 | bug | Holding A or S at death skips the game-over screen (main menu ignores key repeat) | done | 22 | auto | P2 | #449 |
| AF-0150 | bug | Settings FULLSCREEN toggle can save the opposite of what it does | done | 18 | auto | P3 | #447 |
| AF-0149 | ux | Dasher tint 0x2e7d32 renders near-black (Monsters card unreadable) | rejected | 17 | — | — | — |
| AF-0148 | bug | Panda skin: repair the fur holes in the 30 front and side frames | done | — | auto | P2 | #598 |
| AF-0147 | bug | Panda skin shows its face when moving up: back-view frames | done | — | auto | P2 | #439 |
| AF-0146 | bug | Pausing during an active boss gravity well or dot cancels it | rejected | 16 | auto | P2 | — |
| AF-0145 | bug | Boss charge overshoots the arena: boss off-screen ~5 s, unhittable, slam misses | done | 18 | owner | P3 | #561 |
| AF-0144 | ux | Monsters grid: ArrowUp/ArrowDown move one card sideways instead of a row | done | 20 | auto | P3 | #431 |
| AF-0143 | bug | Tutorial: pressing Space to dismiss the DASH panel also dashes and completes the step | done | 21 | auto | P3 | #430 |
| AF-0142 | bug | A healer's heal clears the target's damage tint | done | 21 | auto | P3 | #428 |
| AF-0141 | bug | Pause and the cheat prompt expire the player's own cooldowns and i-frames | superseded | 16 | auto | P2 | — |
| AF-0140 | bug | Dashing right after a hit shortens the post-hit invulnerability (400 → 230 ms) | done | 21 | auto | P3 | #426 |
| AF-0139 | balance | Piercing Boomerang hits a non-boss enemy every physics step (one throw kills a Tank) | done | 17 | owner | P3 | #571 |
| AF-0138 | bug | Boss projectiles outlive the boss and can still hurt the player or reset the combo | done | 20 | auto | P3 | #424 |
| AF-0137 | bug | Quitting or restarting from the pause menu unlocks achievements with no feedback | rejected | 16 | auto | P3 | — |
| AF-0136 | bug | Store and Loadout lose the active tab and cursor on a mobile resize (URL bar show/hide) | done | 20 | auto | P3 | #419 |
| AF-0135 | bug | Pause freezes the clock and physics but not tweens (wave/boss banners fade while paused) | done | 21 | auto | P3 | #418 |
| AF-0134 | tech | Legendary gate "25" is hardcoded in StoreScene | rejected | 17 | auto | P3 | — |
| AF-0133 | ux | Coin goal is invisible outside the Store | rejected | 14 | auto | P3 | — |
| AF-0132 | ux | No "new best" feedback on the game-over screen | rejected | 16 | auto | P3 | — |
| AF-0131 | ux | Buying a weapon or equipment in the Store equips nothing and never points to LOADOUT | rejected | 19 | auto | P3 | — |
| AF-0130 | tech | Harness frame-time metric | rejected | 15 | auto | P3 | — |
| AF-0129 | ux | Screen-shake comfort toggle | rejected | 13 | owner | P3 | — |
| AF-0128 | balance | A gentler difficulty option (VISION: "a future difficulty option fits here") | blocked | 13 | owner | P3 | — |
| AF-0127 | ux | First-run players get no pointer to the tutorial | rejected | 17 | auto | P3 | — |
| AF-0126 | ux | Game-over screen never says what killed you | done | 20 | auto | P3 | #415 |
| AF-0125 | tech | Dead config key, misleading CODEBASE wording and "unused" exports | rejected | 15 | auto | P3 | — |
| AF-0124 | balance | Should the wave-90/100 bosses summon healers, summoners and eggs? (summon pool excludes them) | done | 13 | auto | P3 | — |
| AF-0123 | tech | CODEBASE.md says new enemies join boss summons via appearFromWave; the pool is a fixed list | done | 20 | auto | P3 | #413 |
| AF-0122 | tech | No test covers src/skins.js; a missing skin frame silently falls back to the default body | done | 19 | auto | P3 | #412 |
| AF-0121 | tech | Harness: expose boss effects in the snapshot so the fighter bot can dodge beams and dots | rejected | 15 | auto | P2 | — |
| AF-0120 | bug | Ninja north-hit frame drawn ~11 px off-centre (player-hitbox probe worst frame) | rejected | 12 | auto | P3 | — |
| AF-0119 | tech | art:check soft-edge limit: 12 % for new art (was 5 %) | done | 18 | auto | P3 | #597 |
| AF-0118 | tech | PNG decoder used by art:check has no tests for filters 1-4 | done | 19 | auto | P3 | #407 |
| AF-0117 | tech | codex-gate has no child.stdin error handler (possible EPIPE stack trace) | rejected | 16 | auto | P3 | — |
| AF-0116 | ux | Pause menu keyboard navigation ignores Z (the AZERTY up key) | done | 19 | auto | P3 | #406 |
| AF-0115 | bug | Achievements tabs under the touch BACK button on a ~600-wide touch canvas | rejected | — | auto | P3 | — |
| AF-0114 | bug | First art job: back-view frames for the skins that face the camera when moving up | done | — | auto | P1 | #408 |
| AF-0113 | tech | Art-job tooling: send a job to Codex, wait, check the images, read Codex usage | done | — | auto | P1 | #400 |
| AF-0112 | balance | Player hit rectangle sits low on the character (covers legs, misses the head) | done | — | owner | P2 | #384 |
| AF-0111 | tech | Crawler overlap check ignores touch buttons (reports 0 issues with text under BACK) | done | 20 | auto | P3 | #371 |
| AF-0110 | ux | Mobile Store and Monsters text renders at ~7-9 CSS px (desktop 11-14 px fonts) | done | 19 | auto | P3 | #370 |
| AF-0109 | ux | HUD "N left" wave counter has no outline and fades into the meadow | done | 21 | auto | P3 | #369 |
| AF-0108 | bug | Mobile Achievements: the "N / 24 (pct%)" line is hidden under the touch BACK button | done | 22 | auto | P3 | #368 |
| AF-0107 | ux | Loadout: W/A/S/D move and cycle like the arrow keys | done | — | auto | P1 | #336 |
| AF-0106 | bug | Without WebGL the Canvas renderer drops every tint cue (windup flashes, hit flash, dasher colour) | rejected | 15 | — | — | — |
| AF-0105 | ux | Boss charge telegraph line is below 3:1 contrast on the hell arena | rejected | 19 | — | — | — |
| AF-0104 | balance | Lucky Charm (legendary, 15,000) earns less than Pocket Wallet (common, 900) | done | 19 | owner | P3 | #366 |
| AF-0103 | bug | Bullets, enemy shots and coins hit 4-11 px up-left of where they're drawn (stray `setOffset(-r, -r)`) | done | 22 | owner | P2 | #380 |
| AF-0102 | balance | Enemy hitboxes sit off-centre from the art: shots pass through the upper-right of every normal enemy | done | 20 | owner | P2 | #380 |
| AF-0101 | bug | Achievement numbers follow the browser locale; in Arabic locales the progress line reads backwards | done | 21 | auto | P3 | #365 |
| AF-0100 | ux | Right-click during a run fires and lets the browser context menu open | rejected | 16 | — | — | — |
| AF-0099 | bug | Desktop window smaller than 800x600 cuts off the HUD (top) or left edge, unreachable by scrolling | done | 21 | auto | P1 | #335 |
| AF-0098 | ux | Blocked or full browser storage: progress silently not kept, yet game over says "Wallet saved" | rejected | 17 | — | — | — |
| AF-0097 | ux | On AZERTY keyboards the WASD-position keys (Z Q) don't move the player up or left | done | 18 | auto | P3 | #358 |
| AF-0096 | bug | A second game tab silently erases progress saved in another tab | done | 19 | owner | P2 | #343 |
| AF-0095 | perf | Defer boss music out of the title-screen preload | rejected | 15 | — | — | — |
| AF-0094 | perf | First run waits for all ten bosses' art (14.7 MB) before wave 1 can start | done | 18 | owner | P2 | #341 |
| AF-0093 | ux | No loading feedback after the title tap or PLAY on a first visit | done | 21 | auto | P2 | #340 |
| AF-0092 | ux | README and CODEBASE state wrong facts (fullscreen default, which bosses summon) and stale notes | done | 20 | auto | P3 | #357 |
| AF-0091 | bug | Pause-menu RESTART RUN throws away the run's stats and achievements | done | 21 | auto | P2 | #339 |
| AF-0090 | ux | Monsters bestiary cards describe attacks and counters that do not exist | done | 21 | auto | P3 | #356 |
| AF-0089 | bug | Twin Pulse homing shot stops homing at low frame rates | done | 21 | auto | P3 | #355 |
| AF-0088 | ux | Eagle Eye text promises +25% lifetime that Shotgun, Beam and Sniper never get | done | 20 | auto | P3 | #354 |
| AF-0087 | ux | Boomerang Store text promises a click recall that touch does not have | rejected | 17 | — | — | — |
| AF-0086 | bug | The Boomerang can vanish mid-air before it returns | done | 19 | owner | P3 | #363 |
| AF-0085 | bug | Plasma splash vs the shielded enemy depends on world direction | done | 18 | owner | P3 | #361 |
| AF-0084 | bug | A 30 s gift Glass Cannon permanently costs a heart | done | 21 | owner | P3 | #359 |
| AF-0083 | bug | Teleporter blink can land on the player near walls and corners | done | 21 | auto | P2 | #338 |
| AF-0082 | bug | Sniper shots never count toward accuracy or Sharpshooter | done | 17 | owner | P3 | #395 |
| AF-0081 | ux | Boss nova telegraph starts at a fifth of the real danger radius | done | 20 | auto | P3 | #353 |
| AF-0080 | bug | Pausing breaks a live combo | done | 21 | auto | P3 | #352 |
| AF-0079 | bug | Touch mode can spawn the gift and shield pickups under the thumb controls | done | 20 | auto | P3 | #350 |
| AF-0078 | ux | Show the Splitter split and the Bomber death blast in the Monsters demo | rejected | 16 | — | — | — |
| AF-0077 | bug | Monsters demo: the Bomber never respawns after self-detonating | done | 22 | auto | P3 | #349 |
| AF-0076 | ux | Keyboard movement in touch mode on a tablet with a keyboard | rejected | 17 | — | — | — |
| AF-0075 | ux | Menu-only display fix for stats behind the checkpoint | rejected | 17 | — | — | — |
| AF-0074 | bug | GameScene-only flush-once of the run record on page hide | rejected | 14 | — | — | — |
| AF-0073 | bug | An unclean exit mid-run loses the run's stats and achievements | done | 18 | owner | P2 | #548 |
| AF-0072 | bug | Pause SETTINGS opened by keyboard lands on "‹ BACK" | done | 20 | auto | P3 | #348 |
| AF-0071 | bug | Pause-time correction for enemy, boss, projectile and run-time deadlines | superseded | — | — | — | — |
| AF-0070 | bug | Pausing drains the shield and gift buffs | done | 22 | auto | P2 | #337 |
| AF-0069 | ux | Text is soft on high-DPI screens | rejected | 14 | — | — | — |
| AF-0068 | ux | Monsters detail view: Enter/Space can't open the demo | done | 21 | auto | P3 | #347 |
| AF-0067 | balance | Weapon swap overwrites the remaining fire cooldown (swap-cancel) | rejected | 16 | — | — | — |
| AF-0066 | ux | SFX volume has no keyboard control; volume keys are never shown | done | 19 | owner | P3 | #374 |
| AF-0065 | ux | Touch MENU tap during a tutorial panel also dismisses the panel | rejected | 16 | — | — | — |
| AF-0064 | bug | Loadout edits are lost on BACK (and on a mobile rotation) | done | 22 | auto | P2 | #214 |
| AF-0063 | ux | Tutorial gives no hint that Esc / P / the touch "||" button leaves it | rejected | 17 | — | — | — |
| AF-0062 | bug | Buying the last weapon does not unlock Arsenal until a later run ends | done | 20 | auto | P3 | #210 |
| AF-0061 | ux | Game-over "You'll continue from Wave N" line is cramped | rejected | 17 | — | — | — |
| AF-0060 | ux | Tutorial DASH step has no touch instruction | done | 22 | auto | P3 | #206 |
| AF-0059 | bug | Hexweaver gravity well can spawn on top of a player near an arena edge | done | 20 | auto | P3 | #200 |
| AF-0058 | bug | Store reset prompt lets mouse clicks through (hidden purchases) | done | 22 | auto | P3 | #197 |
| AF-0057 | ux | Store reset prompt says "wipe wallet + items" but erases the whole save | done | 22 | auto | P3 | #194 |
| AF-0056 | ux | First visit shows a blank canvas with no loading indicator | done | 21 | auto | P3 | #189 |
| AF-0055 | bug | A failed music download freezes boot (blank screen forever) | done | 20 | auto | P2 | #188 |
| AF-0054 | ux | No SFX throttle or voice limit; the master output clips | rejected | 15 | — | — | — |
| AF-0053 | bug | Every coin pickup plays its sound twice | done | 21 | auto | P2 | #185 |
| AF-0052 | ux | Player is hard to see on the dark hell-arena floor (boss waves) | done | 18 | owner | P3 | #373 |
| AF-0051 | bug | Save primitives are not type-checked (wallet, volumes, checkpoint) | rejected | 14 | — | — | — |
| AF-0050 | bug | Never destroy a save the game cannot read (corrupt or newer-version saves) | done | 20 | owner | P2 | #547 |
| AF-0049 | ux | Auto-open the pause menu when the window loses focus or the tab is hidden | rejected | 15 | — | — | — |
| AF-0048 | bug | Touch canvas keeps the previous viewport's FIT size after a window resize | done | 23 | auto | P2 | #176 |
| AF-0047 | bug | Pocket Wallet gives no extra coins at combo x1 and x2 | done | 21 | auto | P2 | #172 |
| AF-0046 | ux | Store and tutorial texts misdescribe behaviour (Quick Draw, Lucky Charm, Beam, Plasma, combo tutorial) | done | 21 | auto | P3 | #173 |
| AF-0045 | ux | Mobile: the SW (switch weapon) touch button shows with a one-weapon loadout | done | 20 | auto | P3 | #169 |
| AF-0044 | tech | Harness: the fighter bot never switches weapons, so slot-2 weapons are never exercised | rejected | 16 | — | — | — |
| AF-0043 | bug | Quick Draw and Glass Cannon do nothing for Burst | done | 21 | auto | P2 | #168 |
| AF-0042 | bug | No victory feedback on killing The Annihilator; "FINAL BOSS" shown again from wave 110 | rejected | 14 | — | — | — |
| AF-0041 | ux | Normal-wave player bullets are low-contrast dark-grey dots on the grass | rejected | 17 | — | — | — |
| AF-0040 | ux | Mobile HUD: HP hearts and secondary text render at ~8-10 CSS px on phones | done | 18 | auto | P3 | #162 |
| AF-0039 | tech | Harness: `--shots` takes zero screenshots on late-wave runs, silently | done | 21 | auto | P3 | #159 |
| AF-0038 | tech | Harness: the play summary doesn't flag runs cut off by the max-time cap | rejected | 18 | — | — | — |
| AF-0037 | tech | e2e harness.spec.js boot()/startRun() time out on fake-clock steps, not real time | done | 19 | auto | P3 | #150 |
| AF-0036 | tech | Fighter hunt should not steer into stationary eggs | rejected | 13 | — | — | — |
| AF-0035 | tech | Harness: log hunt state and nearest-enemy context on each damage event | rejected | 18 | — | — | — |
| AF-0034 | tech | Flaky e2e "starts a run, spawns enemies, and scores" (reopens AF-0008) | done | 18 | auto | P3 | #148 |
| AF-0033 | bug | Poison puddle damage circle sits 34 px up-left of the drawn puddle | done | 23 | auto | P2 | #146 |
| AF-0032 | tech | Most harness death screenshots capture the game-over menu, not the death | done | 19 | auto | P3 | #144 |
| AF-0031 | bug | Range-holding enemies can sit outside the arena, unhittable, and stall the wave | done | 18 | auto | P2 | #141 |
| AF-0030 | tech | Fighter bot hunts the last enemies instead of sticking on non-boss waves | done | 18 | auto | P2 | #138 |
| AF-0029 | tech | Harness: boss phase numbers are 0-indexed while the HUD is 1-indexed | rejected | 17 | — | — | — |
| AF-0028 | tech | Harness: a stuck run at a non-boss wave records nothing about why | rejected | 18 | — | — | — |
| AF-0027 | ux | Boss phase-change flash blanks the whole screen | rejected | 17 | — | — | — |
| AF-0026 | ux | Boss-bar name and phase label are unoutlined text on lava | done | 21 | auto | P3 | #133 |
| AF-0025 | ux | Boss warning banner is unstyled red text over lava | done | 22 | auto | P3 | #131 |
| AF-0024 | ux | Poison puddles are barely visible on the arena floor | done | 21 | auto | P2 | #129 |
| AF-0023 | balance | Waves 1-9 are swarmer-only and a stationary player takes 0 damage there | rejected | 16 | — | — | — |
| AF-0022 | tech | Harness: boss hit timing gaps must reset per boss wave | done | 20 | auto | P3 | #126 |
| AF-0021 | tech | Harness: per-hit damage timeline with boss state | done | 20 | auto | P3 | #124 |
| AF-0020 | ux | Game-over badge row runs under the menu buttons at 8+ unlocks | done | 21 | auto | P3 | #120 |
| AF-0019 | tech | Harness: measure the boss weak-point hit rate | done | — | auto | P2 | #118 |
| AF-0018 | bug | HUD texts and bars sit at depth 0, so the boss and other gameplay objects draw over them | done | 21 | auto | P3 | #114 |
| AF-0017 | ux | Store, Loadout and Achievements footers show keyboard-only hints on touch | done | 23 | auto | P3 | #112 |
| AF-0016 | balance | Boss weak points are nearly unhittable (bullet tested only at first body overlap) | done | 15 | owner | P2 | #699 |
| AF-0015 | tech | Fighter bot leads orbiting weak points | rejected | 15 | — | — | — |
| AF-0014 | tech | Harness stuck detector ignores boss shield-pool drain | done | 21 | auto | P2 | #109 |
| AF-0013 | bug | Delayed boss nova burst still damages the player after the boss is dead | done | 21 | auto | P3 | #107 |
| AF-0012 | bug | HUD heart-pip flash tween crashes when the pip row is rebuilt mid-tween | done | 22 | auto | P2 | #105 |
| AF-0011 | ux | Settings footer shows keyboard shortcuts on touch | done | 23 | auto | P3 | #102 |
| AF-0010 | ux | Touch pause overlay: keyboard-only hint, and taps leak into the resumed game | done | 21 | auto | P3 | #101 |
| AF-0009 | bug | Non-default skins draw their north-facing frames from the front | done | 19 | owner | P2 | #398 |
| AF-0008 | tech | Flaky e2e "starts a run, spawns enemies, and scores" | superseded | 13 | — | — | — |
| AF-0007 | balance | Pistol-loadout bot dies at the first boss in 10/10 runs; adds spawn at the boss body | rejected | 17 | — | — | — |
| AF-0006 | balance | Juggernaut (wave 20) is a hard wall: 0 of 20 non-pistol runs got past it | rejected | 18 | — | — | — |
| AF-0005 | tech | Crawler "game-paused" screenshots show no pause overlay | done | 19 | auto | P3 | #97 |
| AF-0004 | tech | Harness: "stuck" anomaly is a false positive during long boss fights | done | 19 | auto | P2 | #92 |
| AF-0003 | bug | Hexweaver beamSweep (wave 30) is untelegraphed and can drain all HP in under a second | rejected | 16 | — | — | — |
| AF-0002 | ux | Keyboard-only hints shown on touch devices | done | 22 | auto | P2 | #91 |
| AF-0001 | bug | Mobile HUD: Wave/Combo labels collide with the top-right touch pause button | done | 23 | auto | P2 | #90 |
