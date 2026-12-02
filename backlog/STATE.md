# Autodev loop state

Machine-maintained by the orchestrator (`.claude/skills/autodev-cycle/SKILL.md`).
Read it first on every wake; it makes the loop restartable.

```yaml
nextId: 14
lastIdeation: 2026-12-02  # YYYY-MM-DD of the last triage batch
lastHealth: 2026-12-01T18:49:00Z  # ISO time of the last health run on main
lastGreenSha: c791a366c9f060cb8c8344e30a18ded0665f8d54  # last main commit whose health run passed
current: null               # { item, phase, attempt, branch } while an item is in flight
openOwnerPRs: [100]            # PR numbers waiting for the owner (max 3)
failures: {}                # item → failed attempts
autoMergedSinceLastRevert: 7
lastDigestWeek: 2026-W49  # YYYY-Www
flakyTests:                 # e2e specs that failed once then passed 3/3 (evidence for triage)
  - e2e/harness.spec.js:52 "bot input drives a seeded run" (failed once 2026-12-01 in the AF-0002 implementer run; confirmed flaky 2026-12-02: --repeat-each 3 passed 3/3)
```
