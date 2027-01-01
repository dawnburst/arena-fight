# Autodev loop state

Machine-maintained by the orchestrator (`.claude/skills/autodev-cycle/SKILL.md`).
Read it first on every wake; it makes the loop restartable.

```yaml
nextId: 361
lastIdeation: 2026-12-31  # YYYY-MM-DD of the last triage batch
lastHealth: 2027-01-01T20:26:57Z  # ISO time of the last health run on main
lastGreenSha: fee225a  # last main commit whose health run passed
current: null               # { item, phase, attempt, branch } while an item is in flight
openOwnerPRs: []            # PR numbers waiting for the owner (at 20, only auto items are built)
ownerRequestedPRs: [566, 567, 554, 556, 557, 569]       # owner-requested PRs awaiting a device test (2026-12-21 AF-0193..0196); exempt from the openOwnerPRs cap
failures: {}                # item → failed attempts
autoMergedSinceLastRevert: 137
lastDigestWeek: 2026-W53  # YYYY-Www
flakyTests:                 # e2e specs that failed once then passed 3/3 (evidence for triage)
  - e2e/shieldStarHitbox.spec.js:49 "player inside the touch distance to the east collects it" (failed once in the full e2e run of the #556 replay on 2027-01-01, a Keys-mode change unrelated to pickups; the file then passed 36/36 with --workers 1 --repeat-each 3; on watch)
  - e2e/pauseMenuKeys.spec.js:66 "Space held through an Esc resume does not dash" (failed once in a serial full e2e run on 2026-12-24 during AF-0213, a touch-only change; captured error: page.waitForFunction TypeError, `window.__arena.state` null in pauseWithP — the run ended (player died) during setup, the pattern AF-0206 fixed in coinPause; the file then passed 15/15 with --workers 1 --repeat-each 3; on watch, reopen on a second captured failure; 2026-12-25 AF-0223: failed on the GPU, traced to runs started while the Intro still loaded, whose Space key or 9.2 s timer opened the menu over the run; fixed in e2e/fixtures.js #524, probably the cause of the first failure too; 2026-12-25 AF-0226: failed once more, waiting for the resume; an Esc was lost in one slow frame at the 30 fps cap; fixed by waiting for game steps, AF-0230 #530)
  - e2e/bossBarWidth.spec.js:56 "boss bar clears MENU, Combo and N left at 680x600 touch" (AF-0173 spec; failed once in a full e2e run on 2026-12-19 during AF-0183, unrelated change; passed on rerun)
  - e2e/pauseTweens.spec.js "wave banner alpha is frozen across a pause and fades after resume" (failed once in a full-suite --repeat-each 3 on 2026-12-19 with a captured error, 0.059 vs 0.05: resume and probe are two round-trips; fixed by AF-0176 — resolved)
  - e2e/projectileHitbox.spec.js "art facing left flipX true" (failed once in a full e2e run on 2026-12-19 during AF-0173, unrelated change; the file then passed 8/8; 2026-12-19 round 9: 120/120 with --repeat-each 10; on watch, reopen on a captured error/trace or >= 2 failures in 20; failed again once in a full e2e run on 2026-12-19 during AF-0183, passed on rerun — second recorded failure; recorded as AF-0189 on 2026-12-20; fixed by AF-0189 #482 — resolved)
  - e2e/harness.spec.js:52-53 "bot input drives a seeded run" (failed once 2026-12-01 in the AF-0002 implementer run; confirmed flaky 2026-12-02: --repeat-each 3 passed 3/3; failed again twice in a full-suite --repeat-each 20 on 2026-12-04, drainEvents() not empty at line 74; 2026-12-09 at main deca43e: not reproduced — 10/10 isolated --repeat-each 10, 170/170 full-suite --repeat-each 10)
```
