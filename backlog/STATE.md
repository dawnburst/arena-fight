# Autodev loop state

Machine-maintained by the orchestrator (`.claude/skills/autodev-cycle/SKILL.md`).
Read it first on every wake; it makes the loop restartable.

```yaml
nextId: 211
lastIdeation: 2026-12-24  # YYYY-MM-DD of the last triage batch
lastHealth: 2026-12-23T18:36:00Z  # ISO time of the last health run on main
lastGreenSha: ed5ede9  # last main commit whose health run passed
current: null               # { item, phase, attempt, branch } while an item is in flight
openOwnerPRs: [398, 389, 421, 395, 434, 460, 464, 478, 483]            # PR numbers waiting for the owner (at 10, only auto items are built)
ownerRequestedPRs: [491, 493, 495, 496]       # owner-requested PRs awaiting a device test (2026-12-21 AF-0193..0196); exempt from the openOwnerPRs cap
failures: {}                # item → failed attempts
autoMergedSinceLastRevert: 104
lastDigestWeek: 2026-W52  # YYYY-Www
flakyTests:                 # e2e specs that failed once then passed 3/3 (evidence for triage)
  - e2e/bossBarWidth.spec.js:56 "boss bar clears MENU, Combo and N left at 680x600 touch" (AF-0173 spec; failed once in a full e2e run on 2026-12-19 during AF-0183, unrelated change; passed on rerun)
  - e2e/pauseTweens.spec.js "wave banner alpha is frozen across a pause and fades after resume" (failed once in a full-suite --repeat-each 3 on 2026-12-19 with a captured error, 0.059 vs 0.05: resume and probe are two round-trips; fixed by AF-0176 — resolved)
  - e2e/projectileHitbox.spec.js "art facing left flipX true" (failed once in a full e2e run on 2026-12-19 during AF-0173, unrelated change; the file then passed 8/8; 2026-12-19 round 9: 120/120 with --repeat-each 10; on watch, reopen on a captured error/trace or >= 2 failures in 20; failed again once in a full e2e run on 2026-12-19 during AF-0183, passed on rerun — second recorded failure; recorded as AF-0189 on 2026-12-20; fixed by AF-0189 #482 — resolved)
  - e2e/coinPause.spec.js "after a pause the coin despawns about its remaining life after resume" (AF-0156 spec; failed once in a full e2e run on 2026-12-19 during AF-0170, then passed 12/12 with --repeat-each 3; likely the 100 ms per-frame clamp stretching coin life under parallel load; 2026-12-19 round 9: 120/120 with --repeat-each 10 alongside projectileHitbox; on watch, reopen on a captured error/trace or >= 2 failures in 20; 2026-12-24 round 1 on the Linux host: 8 of 10 failed with --repeat-each 5 under load (coin lived 6.8-7.3 s vs < 4.5 s; 15.2 s vs < 15 s), and in full parallel e2e runs on main and branches; passed in a serial full run — reopen bar met, propose in round 2)
  - e2e/harness.spec.js:52-53 "bot input drives a seeded run" (failed once 2026-12-01 in the AF-0002 implementer run; confirmed flaky 2026-12-02: --repeat-each 3 passed 3/3; failed again twice in a full-suite --repeat-each 20 on 2026-12-04, drainEvents() not empty at line 74; 2026-12-09 at main deca43e: not reproduced — 10/10 isolated --repeat-each 10, 170/170 full-suite --repeat-each 10)
```
