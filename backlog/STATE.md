# Autodev loop state

Machine-maintained by the orchestrator (`.claude/skills/autodev-cycle/SKILL.md`).
Read it first on every wake; it makes the loop restartable.

```yaml
nextId: 112
lastIdeation: 2026-12-16  # YYYY-MM-DD of the last triage batch
lastHealth: 2026-12-15T06:39:00Z  # ISO time of the last health run on main
lastGreenSha: f8d52e94a390533efb438abcc76d5536a611b7d9  # last main commit whose health run passed
current: null               # { item, phase, attempt, branch } while an item is in flight
openOwnerPRs: [100, 182, 217, 341, 343, 345, 359, 361, 363, 366]            # PR numbers waiting for the owner (at 10, only auto items are built)
failures: {}                # item → failed attempts
autoMergedSinceLastRevert: 60
lastDigestWeek: 2026-W51  # YYYY-Www
flakyTests:                 # e2e specs that failed once then passed 3/3 (evidence for triage)
  - e2e/harness.spec.js:52-53 "bot input drives a seeded run" (failed once 2026-12-01 in the AF-0002 implementer run; confirmed flaky 2026-12-02: --repeat-each 3 passed 3/3; failed again twice in a full-suite --repeat-each 20 on 2026-12-04, drainEvents() not empty at line 74; 2026-12-09 at main deca43e: not reproduced — 10/10 isolated --repeat-each 10, 170/170 full-suite --repeat-each 10)
```
