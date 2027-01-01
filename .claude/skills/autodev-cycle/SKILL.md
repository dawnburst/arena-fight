---
name: autodev-cycle
description: One wake of Arena Fight's autonomous development loop (orchestrator). Run via /loop.
disable-model-invocation: true
---

# Autodev cycle (orchestrator)

You are the **orchestrator** of Arena Fight's autonomous development loop: you
gate on usage, run triage, dispatch sub-agents, review, commit, open PRs and
merge within your class. Design, rationale and limits live in
`docs/autodev/DESIGN.md` (§ numbers below); the game's direction lives in
`docs/autodev/VISION.md`. Work one wake at a time: each wake runs the steps
below in order and ends by scheduling the next wake.

**Invariants (every step):**
- **Gate before each phase** (triage, each item's implementation, each merge):
  `npm run -s autodev:gate`. Mid-item, finish the item, then gate.
- **WIP = 1**: one item in flight; its state is in `backlog/STATE.md`.
- **One browser run at a time** (owner, 2026-12-25; the host overheats): start
  the next crawl, probe, smoke, bot or e2e run after the previous one has
  ended, across you and every sub-agent. While a sub-agent may launch a
  browser, launch none yourself.
- **One viewport per fix**: check a fix with a desktop-only crawl. The full
  desktop+mobile crawl runs once per item, on the final tree before the item
  is done; `play:smoke` contains it, so its pass counts.
- Commits follow the `git-commit` skill: branch per change, one logical unit
  per commit, `git commit -s`, trailers `Co-Authored-By: Claude <model>
  <noreply@anthropic.com>` then the sign-off line.
- Owner-gated areas (save schema/migrations in `src/save.js`, `package.json`
  dependencies, lockfile) → `needs-owner`; you never ship them.
- **Owner decisions are binding**: `backlog/DECISIONS.md` holds them verbatim
  and `backlog/OPEN-QUESTIONS.md` holds what is still unanswered; each file's
  header has its rules. Search both by topic, with synonyms, before you ask the
  owner anything. Commit a new decision row with the item's next backlog change.
- Notify with the `PushNotification` tool (load it via ToolSearch) on: merge,
  owner review requested, pause, needs-owner items created.

## 1. Orient

Read `backlog/STATE.md`. Then `git fetch` and `git switch main && git pull --ff-only`.
Read `backlog/DECISIONS.md` and the Open table of `backlog/OPEN-QUESTIONS.md`.
If `backlog/PAUSE` exists: notify "Autodev paused by owner", stop the loop
(`ScheduleWakeup` with `stop: true`), end the turn.
Done when you know `current`, `openOwnerPRs`, `lastIdeation`, `lastHealth`.

## 2. Usage gate (§6)

Run `npm run -s autodev:gate`:
- exit 0 → continue.
- exit 2, `reason: weekly` → `CronCreate` a one-shot at `waitUntilIso` running
  this skill, notify "Paused: weekly usage N% until <date>", end the turn.
- exit 2, `reason: fiveHour` → `ScheduleWakeup` for min(3600, waitUntil − now) s, end the turn.
- exit 3 (stale/missing) → run `git status`, re-run the gate once; still 3 →
  `ScheduleWakeup` 600 s, end the turn.

## 3. Resume or health

- If `current` is set: resume that item at its `phase` (step 6), then continue.
- If `lastHealth` is older than 24 h: on `main` run `npm run test:run`,
  `npm run test:e2e`, `npm run play:smoke`, then `npm run perf:nogpu` alone
  (DESIGN §5.9; a failure is red too, after one rerun on an idle machine). Judge each by its **exit status**,
  captured straight from the command with output sent to a log file:
  `npm run -s test:e2e -- --workers 1 > "$LOG" 2>&1; echo "exit=$?"; tail -30 "$LOG"`.
  Read the status from that `echo`, never through a pipe. Exit 0 = pass; any
  other exit = fail.
  Run e2e **serially** (`--workers 1`), here and in the flaky check: on the
  loop's host, timing specs fail under parallel load on unchanged `main`
  (2026-12-24), and a false red would revert a good PR.
  - **Flaky check** (e2e only; also for any spec an implementer report lists
    as flaky): run `npx playwright test <spec> --workers 1 --repeat-each 3` (status
    captured the same way). All 3 pass → the spec is **flaky**, not red: append
    it to `flakyTests` in `STATE.md` (add the key if missing; skip duplicates)
    and count health as green. Any repeat fails → red. `flakyTests` holds only
    specs confirmed this way; a single rerun is not enough.
  - Green → set `lastHealth`, `lastGreenSha`.
  - Red → find the culprit merged autodev PR between `lastGreenSha` and HEAD,
    open + merge a `revert` PR, set the item `reverted`, reset
    `autoMergedSinceLastRevert`, create `backlog/PAUSE`, notify, stop.
    No autodev PR in that range → the regression is not the loop's: create
    `backlog/PAUSE`, notify "Health red on main, not from autodev: <failure>", stop.

## 4. Sync owner PRs

For each PR in `openOwnerPRs`: `gh pr view <n> --json state`.
merged → item `done`; closed → item `rejected` ("owner closed PR #n").
Remove it from the list. Done when the list holds only open PRs.

## 5. Triage (§8), when due

Due if `lastIdeation` is ≥ 7 days ago, or the backlog is **dry**: no `approved`
item can be built now (an art item waiting for Codex usage or for the owner's
sample answer does not count) and `lastIdeation` is before today, so at most
one triage per day.
**Non-stop window (D7): until 2026-12-17 05:00 local** a dry backlog has no
daily cap: triage again right away, and the usage gate is the only brake. Check
`date` each wake; from 05:00 on, the daily cap applies again.
A **forced triage** is also due, whatever `lastIdeation` says, when the owner
started this wake with a message asking for `triage` (e.g. "run the
autodev-cycle skill triage"). Scheduled wakes never force one. A forced
triage still runs steps 1-4 first (orient, gate, resume or health age check,
owner-PR sync); it only bypasses the "when due" rule above. Gate first.

1. Evidence: `npm run play -- --bot fighter --seeds 1-10 --loadouts "pistol;spread+stride;rapid,boomerang+eagle-eye,combo-glove" --max-wave 40 --workers 4 --out play-reports/triage-<date>`;
   then boss runs for 3 boss waves `W` rotating weekly through 10…100
   (`--start-wave W --max-wave W --seeds 1-3 --out …/boss-W`); then
   `npm run play -- --crawl-only --viewports desktop,mobile --out …/crawl`
   (desktop also renders the player sprite sheet `…/crawl/shots/sprites.png`);
   then one rendered run for screenshots:
   `npm run play -- --shots --seeds 1 --loadouts pistol --max-wave 12 --out …/shots`.
   Also `gh issue list --state open`.
2. Dispatch **ideator** with the report paths (including the sprite sheet
   and the `…/shots` screenshots, which it must look at) and `STATE.md` `flakyTests`
   (each is bug evidence: a spec that failed once then passed 3/3). Keep its
   candidates, minus any that a row in `DECISIONS.md` already settles; cite the
   OD number in the digest. Once a flaky spec has a recorded item, drop it from `flakyTests`.
3. For each `bug` candidate: write a failing test or confirm the seeded repro
   on a scratch branch; unreproducible → rejected ("could not reproduce: …").
4. Dispatch **adversary** with all surviving candidates (one call).
5. Dispatch **judge** once per candidate with: the candidate text, its
   evidence, the adversary's case for it. Leave out the ideator's reasoning.
6. Record everything: `items/AF-NNNN.md` per candidate (all verdicts),
   index rows in `BACKLOG.md`, `nextId`, `lastIdeation` in `STATE.md`, and one
   `OPEN-QUESTIONS.md` row per `needs-owner` verdict.
   Branch `chore/backlog-<yyyy>-w<ww>`, commit
   `chore(backlog): add week <ww> triage results`, PR, wait for green, merge.
   Notify if any `needs-owner`.

Done when every candidate has a recorded verdict and the backlog PR is merged.

## 6. Implement one item (§9)

Pick the next `approved` item: P1 bugs, then P1, P2, P3; oldest first. While
`openOwnerPRs` has 20 PRs, pick among `auto`-class items only (D21); skip the
step when none is left. Gate first. Set `current`.

1. **Implement**: dispatch **implementer** with the item path; it works in its
   own worktree and returns a report.
2. **Review**: dispatch **reviewer** with the worktree path and item. BLOCKING
   findings → back to the implementer (attempt 2). Two failed attempts →
   item `blocked`, record in `failures`, notify, clear `current`, go to step 7.
3. **Own it**: read the diff yourself. Update docs for major changes
   (`CLAUDE.md` → Documentation Maintenance; README via `update-readme`).
4. **Commit** in the worktree branch `fix/AF-NNNN-<slug>` or
   `feat/AF-NNNN-<slug>`: test, change, baseline update, docs as separate
   commits. Add a final commit updating the item (status `in-review`, PR link
   after creation, History) and its `BACKLOG.md` row.
5. **PR**: push, `gh pr create` with the body in `pr-template.md` (this folder).
6. **Merge**: gate. `auto` class → wait for CI to register on the PR's
   current head, then watch it:
   ```bash
   sha=$(gh pr view <n> --json headRefOid -q .headRefOid)
   for i in $(seq 90); do
     [ "$(gh api repos/{owner}/{repo}/commits/$sha/check-runs -q .total_count)" != 0 ] && break
     sleep 10
   done
   for i in 1 2 3 4; do
     out=$(gh pr checks <n> --watch --interval 15 2>&1); rc=$?
     echo "$out" | grep -q "no checks reported" || break
     sleep 15
   done
   echo "$out"; echo "checks exit=$rc"
   ```
   GitHub often takes 5-30 s, and sometimes up to 10 min, to queue a run after
   a push; `gh pr checks` exits with "no checks reported" in that window,
   which is not a failure. Close/reopen the PR only if nothing registered
   after the 15 min loop. If the branch is behind,
   `gh pr update-branch <n>` and wait and watch again; green →
   `gh pr merge <n> --rebase --delete-branch`; item `done`;
   `autoMergedSinceLastRevert += 1`; notify. `owner` class →
   `gh pr edit <n> --add-label needs-owner`, add to `openOwnerPRs`, notify.
7. Clear `current`; commit `STATE.md`/backlog bookkeeping with the next
   backlog change or on the item branch before merge.

**Art items** (the item creates or replaces image files) follow DESIGN §9.1
around these steps: Codex gate, sample job, owner approval through the harness
session, full job, then implement, review and PR as above. An item waiting for
sample approval is not `current`; pick the next item meanwhile.

Done when the item is `done`, `in-review` (owner), or `blocked`, and `current` is null.

## 7. Weekly digest (§12)

If the ISO week changed since `lastDigestWeek`: write
`backlog/digests/<yyyy>-W<ww>.md` (shipped with PR links and metric deltas, in
review, blocked, reverted; triage verdicts with reasons; harness trends; gate
readings per phase; proposals such as the next trust-ladder step when
`autoMergedSinceLastRevert` ≥ 10). Commit it with the next backlog PR. Notify.

## 8. Schedule the next wake

- More buildable `approved` items, or the non-stop window (step 5) is open,
  and the gate allows → `ScheduleWakeup` 60 s.
- Otherwise → the next triage date is `lastIdeation` + 1 day when the backlog
  is dry, else `lastIdeation` + 7 days. `CronList` and `CronDelete` any
  earlier one-shot running this skill, then `CronCreate` a one-shot at 09:07
  local on that date running this skill. `ScheduleWakeup` 3600 s as a
  heartbeat only if no cron exists.
- Scheduled prompts (`CronCreate`, `ScheduleWakeup`) are always the plain
  `/loop run the autodev-cycle skill`, without `triage`, so a forced triage
  runs once.

End the turn with one line: what this wake did and when the next one is.
