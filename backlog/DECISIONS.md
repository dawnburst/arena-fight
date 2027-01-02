# Owner decisions

Every decision the owner made that still guides work, in the owner's own words.
Read it before asking the owner anything and before proposing or judging an
item. The questions that have no answer yet are in `OPEN-QUESTIONS.md`.

- **Quote** is verbatim, typos included. **Meaning** is our reading; if they
  disagree, the quote wins.
- **Append only.** New rows go at the bottom with the next ID. To change a
  decision, add a new row that says "Replaces OD-NNN" in Meaning. The old row
  stays unchanged, so the newest row on a subject is the one in force.
- **Who writes:** the harness session writes the row when the owner answers, and
  the loop commits it with the item's next backlog change. The owner may edit
  this file directly.
- Record a row for a rule, a "no", a "not now", a choice between options, or an
  approval with conditions. A plain "merge" of a finished PR stays in the item's
  History.
- Started 2027-01-01 (AF-0361). Earlier decisions were collected from the owner's
  messages; the original loop design decisions are D1-D23 in
  `docs/autodev/DESIGN.md` §2. An older decision that is missing here still
  counts where it is recorded: add it when you find it.

| ID | Date | Scope | Quote | Meaning |
|---|---|---|---|---|
| OD-001 | 2026-11-30 | Standing rule | "The commit must be one commit per logical unit (not all the code in one commit) and it need to be as best practic commits." | Small signed-off commits with both trailers. Details: `git-commit` skill. |
| OD-002 | 2026-12-03 | Standing rule | "Approve to merge small balance changes." | Config-only balance numbers within ±20 % merge automatically (DESIGN D1, step 1). |
| OD-003 | 2026-12-12 | Fullscreen | "I want only on the mobile to begin the game in full screen. In the pc begin not in full screen." | Fullscreen defaults on for touch and off for desktop. |
| OD-004 | 2026-12-16 | Standing rule, saves | "Can I add a rule that the saves will be always backward compatibility without breaking changes?" | Answered "do both": the save format is frozen at version 6, only optional fields may be added (DESIGN D2). |
| OD-005 | 2026-12-16 | AF-0082 | "AF-0082: 1" | Sniper: one shot per laser, one hit if anything took damage. Sharpshooter becoming easy for Sniper users is accepted. |
| OD-006 | 2026-12-16 | Standing rule, sessions | "I want you always to develop and change code with the loop sesion and not by you. You only control the loop's harness." | The loop changes game code, tests and scripts. The harness session does rules, docs, approved merges, deploys and local test copies. |
| OD-007 | 2026-12-16 | Standing rule, art | "if the weekly codex usage is getting to 50% it will stop to generate images but the loop can handle and create other task that don't need to generate images." | Codex limit 50 % (DESIGN D23). |
| OD-008 | 2026-12-25 | Quality | "a steady 30 fps (phones in battery saver, 30 Hz displays) is fine and must NOT trigger it." | Automatic Low quality: Canvas renderer, or unstable / under about 24 fps for several seconds. Never at a steady 30 fps. |
| OD-009 | 2026-12-25 | Standing rule | "After merge also cleanup the leftovers." | After a merge: remove the worktree, branches and test copies of that work. |
| OD-010 | 2026-12-25 | AF-0232 | "if there is not way to run in apple's mobile phone on fullscreen I want in the setting not to show the option full screen on/off" | The Fullscreen row is hidden where the browser has no fullscreen. |
| OD-011 | 2026-12-25 | AF-0194 | "I want the twin sticks to be more transperant so they will not cover the screen and hide the game." | Touch controls stay see-through. Approved at the current alphas (#545). |
| OD-012 | 2026-12-25 | AF-0124 | "item 22 keep" | Late bosses do not summon healer, summoner or egg. This is deliberate. |
| OD-013 | 2026-12-25 | AF-0128 | "not now" | No Gentle difficulty mode. Do not propose it again unless the owner asks. |
| OD-014 | 2026-12-27 | Standing rule, queue | "I want increase the loop limitation to 20 instead of 10" | Up to 20 owner PRs may be open at once (DESIGN D21). |
| OD-015 | 2026-12-28 | Standing rule | "feel yes" | `feel` items that do not change mechanics merge automatically (DESIGN D1, step 2). |
| OD-016 | 2026-12-30 | AF-0254 | "5 no" | No painted menu backdrop. The arena background stays behind the menu. |
| OD-017 | 2026-12-30 | AF-0119 | "7 new only" | The 12 % soft-edge limit is for new art only. Shipped frames are accepted as they are. |
| OD-018 | 2026-12-30 | AF-0148 | "I want the image be like the current image but without the marks on the face" | Repair existing Panda art, do not restyle it. Confirmed with "6 repair all". |
| OD-019 | 2027-01-01 | Standing rule, cadence | "normal" | Continuous run ended. Hourly heartbeat, at most one triage a day when the backlog is dry, daily health run. |
| OD-020 | 2027-01-01 | Standing rule, testing | "browsers no" | No Firefox or Safari test runs. Ask again only with new evidence, such as a player report. |
| OD-021 | 2027-01-01 | AF-0169 | "usage no" | The usage-reading gap is not fixed. Use the higher of the gate and the live status line. Do not ask again. |
| OD-022 | 2027-01-01 | AF-0262 | "knight approve" | Knight back views in the sample-1b look, 18 frames, helmet size matched. |
| OD-023 | 2027-01-01 | AF-0351 | "left ok" | All characters face left when walking left. Auto class. |
| OD-024 | 2027-01-01 | AF-0352 | "I want the character will have move walking effect when he moves, so the player will see the steps while the character is walking." | Visible steps for every character. Owner tests before merge. New skin art puts opposite legs forward in walk1 and walk2. |
| OD-025 | 2027-01-01 | AF-0260 | "panda approve" | Panda back views in the sample-1b look, 18 frames. Contact sheet to the harness before merge. |
| OD-026 | 2027-01-01 | AF-0318 | "sound reuse" | Reuse `laser.wav` with a per-weapon pitch and volume. Owner hears it before merge. |
| OD-027 | 2027-01-01 | AF-0279 | "autopause yes" | Desktop pauses when the page is hidden, not on a plain focus loss. Owner tests before merge. |
| OD-028 | 2027-01-01 | AF-0353 | "pause clock yes" | One game clock for all timers that stops during a pause. Owner tests before merge. |
| OD-029 | 2027-01-01 | AF-0339 | "flash merge" | Enemy hit flash approved as built (#695). |
| OD-030 | 2027-01-01 | AF-0238 | "keys merge" | Optional arrow-key fire approved as built (#696), with the optional save field `keyAim`. |
| OD-031 | 2027-01-01 | AF-0016, AF-0162 | "boss merge" | Boss weak points approved as tuned in #569. Hold the merge if a kill time moves more than about 10 % from the table the owner saw. |
| OD-032 | 2027-01-01 | AF-0195, AF-0196 | "touch merge" | Touch crosshair and aim assist approved with the values in #566 and #567. |
| OD-033 | 2027-01-01 | AF-0239 | "In each wave there can be only one heart that appears so there will not be a situation that a play get 2 hearts when he wait a long time. The heart will be appear after 20 to 25 seconds but not in all levels and if there are only 3 enemies or less the heart will not be appear. But if the player didn't toke the heart it can be appear after 20 to 25 seconds again." | At most one heart taken per wave; 20-25 s; not every wave; none at 3 or fewer enemies left; a missed heart may come again. Owner tests before merge. Defaults the owner has not confirmed: OQ-001. |
| OD-034 | 2027-01-01 | AF-0240, AF-0354 to AF-0360 | "guns yes" | Run-only gun upgrades; cards after each boss and at wave 5; Skewer first; 5 per run, 3 of a kind; one smoke baseline update; not in the Store; CONTINUE starts empty. Owner tests every slice. |
| OD-035 | 2027-01-01 | AF-0361 | "memory small 1. Keep this item open and mentioned it partial complete and need to do more work. 2. Check for the next week if the change of the memory small worked well and suggest how to continue with this item after understanding if you recomment to continue." | This file and `OPEN-QUESTIONS.md` only. AF-0361 stays open as partial. Review on 2027-01-08 (OQ-002). |
| OD-036 | 2027-01-01 | Standing rule, daily checks | "Also In the next time I merge to the main I want you to check the Daily workflow." | After a merge to main by the owner or the harness session, the loop checks the next `e2e-daily` run, both jobs, and reports a red one the same day. |
| OD-037 | 2027-01-01 | Deploy, one time | "Deploy the game like you suggested after the daily fixed. Don't wait for me, do it, you got me approve." | The loop deploys once, without asking again, when its suggested conditions are met: daily fix, #566/#567 and AF-0351 merged, then a green daily run on both renderers and a green health run on the commit that is deployed. Later deploys need a new request. |
| OD-038 | 2027-01-01 | Hypersomnia ideas | "ideas yes, but without 5 and 9" | Build: pixel explosions, light flashes, colour splats, shells and step dust, kill messages, explosive barrels, super power, practice room. Not wanted: butterflies (5), Gun Party mode (9), and jump pads, which were not recommended. The effects merge automatically; the owner tests each feature before merge. They come after the changes that were already waiting. |
| OD-039 | 2027-01-02 | AF-0292, AF-0293, OQ-003 | "boomerang keep" | No price or damage change for the Boomerang now. Look again only if a player finds it weak, or with a bot that uses the recall. The Sniper needs no change after #699 (this part is our reading of the measurement, which the owner was told). |
| OD-040 | 2027-01-02 | AF-0374 | "I want the also the game will have sandworms enemies. Plan it and tell the loop to implement the plan" | New enemy Sandworm, built from the harness session's plan in the item. The owner approves the art samples and tests the PR before merge. The numbers are starting values, not owner decisions. |
| OD-041 | 2027-01-02 | U1 to U5 (AF-0375 to AF-0379) | "Inspire by the game Onslaught! Arena https://github.com/lostdecade/onslaught_arena With the UX and the UI and use codex to generate images to improve the game experience." | The split into five items, their order and their details are the harness session's plan, not owner decisions. The owner approves each art sample before it is used. |
| OD-042 | 2027-01-02 | AF-0374 | "The worm is good, but I want also The worm should leave a trail as it moves." | Sample-1 (mound A and up A) is approved as it is. New requirement: the worm leaves a trail while it moves. That the trail is harmless, and its details, are the harness session's reading, not owner decisions. |
| OD-043 | 2027-01-02 | AF-0375, AF-0379 | "Give instructions to the loop that if it creates gates that the monsters will pass from it should be around the arena not only on top." | Gates on all four sides of the arena: top, bottom, left and right. Monsters come in from all of them. The number per side is the harness session's choice, not an owner decision. |
