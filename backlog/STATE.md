# Autodev loop state

Machine-maintained by the orchestrator (`.claude/skills/autodev-cycle/SKILL.md`).
Read it first on every wake; it makes the loop restartable.

```yaml
nextId: 1
lastIdeation: null          # YYYY-MM-DD of the last triage batch
lastHealth: null            # ISO time of the last health run on main
lastGreenSha: null          # last main commit whose health run passed
current: null               # { item, phase, attempt, branch } while an item is in flight
openOwnerPRs: []            # PR numbers waiting for the owner (max 3)
failures: {}                # item → failed attempts
autoMergedSinceLastRevert: 0
lastDigestWeek: null        # YYYY-Www
```
