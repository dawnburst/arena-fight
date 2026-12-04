# Autodev loop state

Machine-maintained by the orchestrator (`.claude/skills/autodev-cycle/SKILL.md`).
Read it first on every wake; it makes the loop restartable.

```yaml
nextId: 37
lastIdeation: 2026-12-04  # YYYY-MM-DD of the last triage batch
lastHealth: 2026-12-03T21:40:00Z  # ISO time of the last health run on main
lastGreenSha: 0a8308db6f5ebfe6b746fe6dd1ea70fa7fb89301  # last main commit whose health run passed
current: null               # { item, phase, attempt, branch } while an item is in flight
openOwnerPRs: [100]            # PR numbers waiting for the owner (max 3)
failures: {}                # item → failed attempts
autoMergedSinceLastRevert: 22
lastDigestWeek: 2026-W49  # YYYY-Www
flakyTests:                 # e2e specs that failed once then passed 3/3 (evidence for triage)
  - e2e/harness.spec.js:52-53 "bot input drives a seeded run" (failed once 2026-12-01 in the AF-0002 implementer run; confirmed flaky 2026-12-02: --repeat-each 3 passed 3/3; failed again twice in a full-suite --repeat-each 20 on 2026-12-04, drainEvents() not empty at line 74)
  - e2e/harness.spec.js:79 "startRun can begin at a boss wave" (observed 2026-12-04: failed once in a full-suite --repeat-each 20 during AF-0034; passed in a single npm run test:e2e; not yet confirmed 3/3)
  - e2e/harness.spec.js:95 "jumpToWave works in e2e mode" (observed 2026-12-04: same run as :79; not yet confirmed 3/3)
```
