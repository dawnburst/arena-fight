# Autodev loop state

Machine-maintained by the orchestrator (`.claude/skills/autodev-cycle/SKILL.md`).
Read it first on every wake; it makes the loop restartable.

```yaml
nextId: 107
lastIdeation: 2026-12-09  # YYYY-MM-DD of the last triage batch
lastHealth: 2026-12-09T06:26:00Z  # ISO time of the last health run on main
lastGreenSha: e4f3864a058dd3f2dd951fe9eef93012987fa7dc  # last main commit whose health run passed
current: null               # { item, phase, attempt, branch } while an item is in flight
openOwnerPRs: [100, 182, 217]            # PR numbers waiting for the owner (max 3)
failures: {}                # item → failed attempts
autoMergedSinceLastRevert: 39
lastDigestWeek: 2026-W50  # YYYY-Www
flakyTests:                 # e2e specs that failed once then passed 3/3 (evidence for triage)
  - e2e/harness.spec.js:52-53 "bot input drives a seeded run" (failed once 2026-12-01 in the AF-0002 implementer run; confirmed flaky 2026-12-02: --repeat-each 3 passed 3/3; failed again twice in a full-suite --repeat-each 20 on 2026-12-04, drainEvents() not empty at line 74; 2026-12-09 at main deca43e: not reproduced — 10/10 isolated --repeat-each 10, 170/170 full-suite --repeat-each 10)
```
