# Autonomous Development of Arena Fight — Design & Implementation Plan

> Status: **Approved design, not yet implemented.**
> Owner: dawnburst. Implementer: Claude Code (orchestrator + sub-agents).
> This document is the single source of truth for how Arena Fight is developed
> autonomously: the agent roles, the play harness, the usage gate, the backlog,
> the merge rules, the safety rails, and the step-by-step work to build all of it.

---

## Table of contents

1. [Goal](#1-goal)
2. [Decision record](#2-decision-record)
3. [Architecture overview](#3-architecture-overview)
4. [Game vision & judging rubric](#4-game-vision--judging-rubric)
5. [Play harness](#5-play-harness)
6. [Usage gate](#6-usage-gate)
7. [Backlog](#7-backlog)
8. [Ideation pipeline](#8-ideation-pipeline)
9. [Implementation pipeline](#9-implementation-pipeline)
10. [Orchestrator loop](#10-orchestrator-loop)
11. [Safety rails](#11-safety-rails)
12. [Notifications & weekly digest](#12-notifications--weekly-digest)
13. [Cost model](#13-cost-model)
14. [Implementation plan (all stages)](#14-implementation-plan-all-stages)
15. [Risks & mitigations](#15-risks--mitigations)
16. [Known platform limits](#16-known-platform-limits)
17. [Appendices](#17-appendices)

---

## 1. Goal

Let Claude develop Arena Fight **without the owner in the loop for routine work**:
play the game, observe it, find bugs, propose improvements, filter them
adversarially, implement the approved ones, test, commit, open PRs and merge
(within agreed limits) — while never consuming more than half of the owner's
weekly Claude subscription usage.

Non-goals:

- Rewriting the game into a headless simulation (Option 3). The loop uses the
  real game in headless Chromium (Option 1). Pure-logic extraction may happen
  later, item by item, only if the backlog justifies it.
- Generating new art autonomously is allowed through art jobs (§9.1, D23):
  images come from the owner's Codex session, samples first. The loop has no
  audio generation tools.

---

## 2. Decision record

Decisions taken with the owner (grilling session, 2026-11-30).

| # | Topic | Decision |
|---|---|---|
| D1 | Merge authority | **Hybrid.** Claude auto-merges bug fixes, UI/UX fixes, backlog/doc-only changes and small balance tweaks (only existing `src/config.js` numbers, each within ±20 %; trust step 1, owner approved 2026-12-03) and `feel` items that don't change mechanics (effects, sound, flashes, animation timing; no change to damage, HP, speed, spawns, scoring, economy, rules or the save; trust step 2, owner approved 2026-12-28) when all gates pass. Other gameplay, balance and new-feature PRs wait for the owner. Auto-merge scope widens only with owner approval (trust ladder, §14 Stage 2). |
| D2 | Owner-gated areas | Only **save schema / migrations** (`src/save.js` `CURRENT_VERSION`, `MIGRATIONS`, default shape) and **dependencies** (`package.json` / lockfile add/upgrade/remove). Everything else is autonomous. *(added by the owner 2026-12-16)* The save format is frozen at version 6: fields may only be added as optional, with a default; removing, renaming or re-typing a field, a `CURRENT_VERSION` bump or a new migration needs the owner's explicit approval. `test/saveCompat.test.js` enforces it. |
| D3 | Observation | Build the **Playwright play harness first** (Stage 0). Every backlog candidate must cite harness evidence (report metric, screenshot, seeded replay, or failing test). |
| D4 | Vision | **Fast arcade chaos as the core, accessibility as a must-have.** |
| D5 | Backlog format | `backlog/BACKLOG.md` index + `backlog/items/<ID>.md` per item. Rejected items are kept with reasons. |
| D6 | Who writes code | Orchestrator plans/decides/reviews/commits/PRs/merges; a **fresh implementer sub-agent** writes each change in its own git worktree. |
| D7 | Cadence | Ideation → adversary → judge as a **weekly batch** (≤ 10 candidates, or earlier if no approved item can be built. at most once a day unless the owner forces one. *(owner, 2026-12-16)* **Non-stop window until 2026-12-17 05:00 local:** in that window a dry backlog has no daily cap; the loop triages again right away and keeps working until the usage gate closes at 50 % weekly Claude usage (§6). From 05:00 the daily cap applies again. Art items that wait for Codex usage (D23) or for the owner's sample answer do not count as buildable, and the loop works on other items meanwhile). Implementation **WIP = 1**. |
| D8 | Stop rules | Pause + notify on: item fails gates twice; merged PR turns nightly suite red (auto-revert first); item touches an owner-gated area; `backlog/PAUSE` exists. |
| D9 | Bug proof | A bug needs a **reproduction** (seeded replay or failing test) before approval; the fix PR must turn it green. |
| D10 | Reporting | Push notification per merge / pause / owner-review request + **weekly digest**. |
| D11 | Usage gate | Proceed only if **weekly used ≤ 50 %** and **5-hour used ≤ 80 %**; cache older than 10 min = unknown = wait; when over weekly, schedule **one** wakeup at the weekly reset (+5 min) instead of polling. |
| D12 | Gate granularity | Check **before each phase** (ideation batch, judging, each item's implementation, merge). If crossed mid-item, **finish the item**, then pause. |
| D13 | Runtime | One long-lived Claude Code session on the owner's **Mac**, kept awake (`caffeinate`). No cloud routines (they cannot read the usage cache). |
| D14 | Models | **Orchestrator Opus, Judge Opus; Ideator, Adversary, Implementer, Reviewer Sonnet.** Re-tune after week 1 from measured usage. |
| D15 | Judge rule | Score 1–5 on Impact, Evidence, Vision fit, Risk (inverse), Cost (inverse). Approve only if **total ≥ 18/25, Evidence ≥ 4**, and the judge writes an explicit **rebuttal** of the adversary's strongest argument. |
| D16 | Item size | **No line cap.** Still one commit per logical unit. |
| D17 | Merge gates | `npm run check`, build, unit tests, e2e, harness smoke on fixed seeds, before/after screenshots in the PR, **fresh-context reviewer sub-agent**. |
| D18 | Rollout | **Straight to autonomous** after Stage 0 (no dry-run / supervised stage). |
| D19 | Permissions | **Scoped allowlist** in `.claude/settings.json`; no `--dangerously-skip-permissions`. |
| D20 | GitHub | **Protect `main`**: PR-only, required check `build-and-test` (from `.github/workflows/pr-build.yml`), no force pushes. |
| D21 | Owner-review queue | *(default, accepted unless the owner changes it)* *(changed by the owner 2026-12-15; raised from 10 to 20 by the owner 2026-12-27)* An owner-merge PR does **not** block the loop; up to **20** may be open at once. At 20, the loop keeps implementing and merging `auto`-class items and skips `owner`-class items until one owner PR is merged/closed. |
| D22 | Git auth | `git push` over HTTPS authenticates through the `gh` keyring login (`gh auth setup-git`, configured by the owner 2026-11-30). No tokens stored. |
| D23 | Art jobs | *(added by the owner 2026-12-16)* Images are generated by the owner's Codex session **"Arena Fight Codex"** (ChatGPT plan), driven by the loop (§9.1). Every art item starts with **1-3 sample images**; the owner approves them through the harness session before the full set is made. No new image job starts while the Codex weekly usage is **≥ 50 %**, until the reset or an owner override recorded in the item. A fix to existing art with approved samples is `auto` class; new content (enemies, skins, bosses, UI or store art) is `owner` class. |

Commit conventions (from `~/.claude/CLAUDE.md` and project `CLAUDE.md`):
conventional-commit subject, imperative, ≤ 72 chars; body explains *why*;
one logical unit per commit; branch per task (`feat/`, `fix/`, `docs/`,
`chore/`, `ci/`, `test/`); trailers in this order:

```
Co-Authored-By: Claude <model> <noreply@anthropic.com>
Signed-off-by: dawnburst <24387904+dawnburst@users.noreply.github.com>
```

(`git commit -s` with repo identity `dawnburst` produces the sign-off line.)

---

## 3. Architecture overview

```
                        ┌───────────── Orchestrator (main session, Opus) ─────────────┐
 wake ─────────────────▶│ PAUSE? → usage gate → health → ideation due? → next item    │
 (ScheduleWakeup /      │ → merge / queue → backlog + notify → schedule next wake      │
  CronCreate at reset)  └──┬──────────┬───────────┬────────────┬────────────┬─────────┘
                           ▼          ▼           ▼            ▼            ▼
                       Ideator    Adversary     Judge      Implementer   Reviewer
                       (Sonnet)   (Sonnet)      (Opus)     (Sonnet,      (Sonnet)
                                                           worktree)
                           │          │           │            │            │
                           └──────────┴─────┬─────┘            └─────┬──────┘
                                            ▼                        ▼
                                   backlog/ (git)            PR on GitHub
                                            ▲                        │
                                            └──── status / PR link ──┘
          Evidence for everyone: play harness (`npm run play`) → play-reports/
```

### 3.1 Roles

| Role | Model | Runs as | Reads | Writes | Must NOT |
|---|---|---|---|---|---|
| **Orchestrator** | Opus | Main `/loop` session | Everything | backlog, `STATE.md`, commits, PRs, merges, notifications | Write feature code itself (delegates); merge owner-class PRs; touch owner-gated areas without approval |
| **Ideator** | Sonnet | `.claude/agents/ideator.md` | `docs/autodev/VISION.md`, `backlog/BACKLOG.md` (all statuses), latest harness report + screenshots, source (read-only) | Candidate list (returned, not committed) | Propose duplicates of any existing item (any status); propose without evidence |
| **Adversary** | Sonnet | `.claude/agents/adversary.md` | One batch of candidates + their evidence, VISION, source, harness | Per-candidate "case against" | Be polite or neutral; it must argue the strongest case against |
| **Judge** | Opus | `.claude/agents/judge.md` | Candidate + evidence + adversary case + VISION + rubric. **Not** the ideator's reasoning transcript | Verdict, scores, rebuttal, merge class, priority, acceptance criteria | Approve without a written rebuttal; approve with Evidence < 4 |
| **Implementer** | Sonnet | `.claude/agents/implementer.md`, `isolation: worktree` | One approved item file, repo | Code + tests in its worktree, a change summary | Commit, push, open PRs, edit backlog, touch gated areas |
| **Reviewer** | Sonnet | `.claude/agents/reviewer.md` | Diff, the item's acceptance criteria, repo rules (`CLAUDE.md`, `AGENTS.md`), harness results | Findings list (blocking / non-blocking) | Edit code |

Why these boundaries:

- The **judge never sees the ideator's reasoning**, only evidence and the
  adversary's case, so it can't be talked into an idea by eloquence.
- The **adversary uses a different model** than the judge, reducing shared blind spots.
- The **implementer works in a worktree** and returns; the orchestrator's context
  stays small across many items.
- The **reviewer is fresh-context**, so it reviews the diff, not the implementer's intent.

### 3.2 Repository layout added by this design

```
.claude/
  settings.json                  # scoped permission allowlist (D19)
  agents/
    ideator.md  adversary.md  judge.md  implementer.md  reviewer.md
  skills/
    autodev-cycle/SKILL.md       # the orchestrator's loop procedure (§10)
docs/autodev/
  DESIGN.md                      # this file
  VISION.md                      # pillars + rubric (§4), owner-approved
backlog/
  BACKLOG.md                     # index, one line per item
  TEMPLATE.md                    # item template (Appendix A)
  STATE.md                       # loop state (§10.2)
  items/<ID>.md                  # one file per item
  digests/<YYYY>-W<WW>.md        # weekly digests
  PAUSE                          # kill switch (absent normally)
scripts/
  autodev/usage-gate.mjs         # §6
  play/                          # §5: runner, bots, report, baselines
    run.mjs  bots/*.mjs  report.mjs  baselines/*.json
play-reports/                    # git-ignored harness output
art-work/<ID>/<job>/             # git-ignored art jobs: job.md, out/*.png, DONE.txt (§9.1)
```

User-level (outside the repo, on the Mac): `~/.claude/statusline.sh`,
`~/.claude/usage-cache.json`, `statusLine` entry in `~/.claude/settings.json`.

---

## 4. Game vision & judging rubric

Full text lives in `docs/autodev/VISION.md` (Stage 0.5, owner-approved). Summary:

**Core:** fast retro arcade chaos with roguelite progression.
**Must-have:** accessibility.

| Pillar | Means | Examples the judge favours |
|---|---|---|
| **Chaos** | Juicy, fast, escalating | Hit feedback, combo/coin juice, enemy variety, wave pacing, boss spectacle, stable 60 fps under load |
| **Fairness** | Every death is readable and avoidable | Telegraphs, projectile readability (esp. on the hell-arena background), no off-screen cheap shots, consistent hitboxes |
| **Accessible** | Easy to start, good on touch | Difficulty option, touch-control polish, onboarding/tooltips, clear menus, no text overlap at 800×600 and mobile widths |
| **Retro readability** | Clean at a glance | HUD clarity, colour contrast, consistent retro style |

**Always rejected:** slow pacing, unreadable screens, grindy progression,
changes that break existing saves, changes whose only justification is taste
with no evidence.

### 4.1 Rubric (each 1–5)

| Criterion | 1 | 3 | 5 |
|---|---|---|---|
| **Impact** | Barely noticeable | Noticeable for many players in some situations | Clearly improves fun/UX for most players or fixes a visible bug |
| **Evidence** | Opinion only | Plausible from code + one screenshot/metric | Reproduced (seeded replay / failing test) or strong multi-run metrics |
| **Vision fit** | Against a pillar | Neutral | Directly advances a pillar |
| **Risk** (inverse) | Touches many systems / likely regressions | Moderate, testable | Isolated, fully covered by tests |
| **Cost** (inverse) | Multi-day, many files | ~1 cycle | Small, quick |

Approve iff `sum ≥ 18` **and** `Evidence ≥ 4` **and** a written rebuttal of the
adversary's strongest argument. Otherwise `rejected` (with reason) or
`needs-owner` (gated area / vision question the rubric can't settle).

The judge also assigns:

- **Merge class**: `auto` (bug fix, UI/UX fix, text/layout, docs/backlog-only) or
  `owner` (gameplay mechanics, balance/tuning, new feature, removal of a feature).
  When unsure → `owner`.
- **Priority**: `P1` (bug affecting play), `P2` (high-impact improvement), `P3` (polish).
- **Acceptance criteria**: concrete, testable statements the reviewer checks.

---

## 5. Play harness

Option 1: the real production build in headless Chromium via Playwright,
observed and driven through a test-only hook. Builds on the existing
`e2e/` suite, `playwright.config.js` and `src/testHooks.js`.

### 5.1 Activation and security

- Everything is gated on `?e2e=1` (existing `isE2EEnabled()`); without the flag
  nothing is installed and `Math.random` is untouched.
- The hook ships in the production bundle (e2e runs against `vite preview`).
  Control actions (add coins, jump wave) are therefore reachable by a player who
  types `?e2e=1`. This is accepted: single-player, local-save game; no
  server, no leaderboard. The harness always uses a **fresh browser context**
  (empty `localStorage`), so it never touches a real player's save.
- No new `localStorage` keys (project rule).

### 5.2 Hook API (`window.__arena`, extends `src/testHooks.js`)

Read-only observation (existing fields kept):

```js
__arena.ready                 // true
__arena.activeSceneKeys       // ['GameScene', ...]
__arena.save                  // deep-cloned Save.get()
__arena.state                 // null unless GameScene active, else:
{
  t, wave, score, gameOver, paused, bossWave,
  combo, coinsThisRun,
  player: { x, y, hp, maxHp, dashReady, invulnerable, shield: { active, hits, msLeft },
            weapon, buffs: [...], tempMod },
  enemies:   [{ id, type, x, y, hp, vx, vy }],        // capped list (nearest N=64)
  enemyProjectiles: [{ x, y, vx, vy, r }],            // capped
  bullets:   { count },
  pickups:   [{ kind: 'gift'|'shield'|'coin'|'bigCoin', x, y }],
  boss:      null | { variant, tier, phase, hp, maxHp, shield, shieldUp, x, y, weakPoints: [{x,y}] },
  arena:     { w, h },
  fps,
  events:    [...]                                    // drained ring buffer: kills, damage taken {source}, pickups, wave start/clear, boss phase, deaths
}
__arena.errors                // console errors / page errors captured in-page (ring buffer)
```

Control (still behind the flag):

```js
__arena.control.startRun({ loadout, startWave })   // writes loadout via Save, starts GameScene
__arena.control.jumpToWave(n)                       // reuses GameScene.jumpToWave
__arena.control.addCoins(n)                         // reuses GameScene.addCheatCoins
__arena.control.input({ moveX, moveY, aimX, aimY, fire, dash, switchWeapon })
                                                    // optional direct input injection for fast bots;
                                                    // real keyboard/mouse via Playwright stays the default
```

Staging a still picture (AF-0225): `control.holdSpawns()`,
`spawnFoe(type, x, y, { windup, hurt })`, `foes({ clear })` (staged enemies and
their tints) and `freeze(on)` (pauses GameScene, which is still drawn).
`e2e/canvasTint.spec.js` uses them to read tinted pixels from a
`renderer=canvas` game (`src/canvasTint.js`). `control.castBossPower(name)`
makes the live boss use any power now (`e2e/rendererScenes.spec.js`).

Renderer (AF-0225): the game boots `Phaser.CANVAS` when a WebGL context with
`failIfMajorPerformanceCaveat` is refused (no real GPU), else `Phaser.AUTO`
(`src/rendererChoice.js`). The probe context is released at once.

- `?renderer=canvas` / `webgl` / `headless` force one and skip the probe. Any
  other value, such as `auto`, keeps the game's choice even in a forced run.
- `E2E_RENDERER=webgl` (or `canvas`) adds the parameter to `E2E_QUERY` and the
  harness spec for a whole run. Specs that need one renderer use `BASE_QUERY`.
  `e2e/rendererScenes.spec.js` (all scenes, all boss powers) runs on Canvas, or on
  the forced renderer.
- `e2e/fixtures.js` reads Phaser's boot banner on every page of every test and
  fails the test if a game did not get the renderer asked for (by default:
  WebGL with the GPU launch flags, else Canvas; not asserted outside Linux).
  `E2E_EXPECT_RENDERER` states it separately, so a CI job that loses
  `E2E_RENDERER` fails instead of passing on Canvas.
- `render.powerPreference` is not set: its effect shows on machines with two GPUs,
  which we could not measure.
- `.github/workflows/e2e-daily.yml` has two jobs with `AF_NO_GPU=1`, one per
  renderer, and a final job that opens or comments on the `e2e-failure` issue
  unless both passed, and closes it only when both did. Manual starts touch no
  issue.

Determinism and speed (query params, only honoured with `e2e=1`):

- `?seed=<int>`: installs a seeded PRNG (mulberry32) as `Math.random` **before**
  Phaser boots, and seeds `Phaser.Math.RND`. Same seed + same inputs ⇒ same run
  (modulo frame-timing; bots act on game time, not wall time).
- **Speed** comes from Playwright's fake clock, not a game parameter: the
  harness calls `page.clock.install()` before loading and then `runFor(ms)`,
  which runs timers and animation frames as fast as the CPU allows while
  game time stays consistent. Bots run **inside the page** on a 50 ms
  `setInterval` (driven by the same fake clock), avoiding a Node↔browser
  round-trip per decision.
- `?renderer=headless`: boots Phaser HEADLESS (logic + physics, no drawing)
  for stats-only runs. Measured on the owner's Mac: ~2.4× real time headless,
  ~1.5× rendered, per worker; parallel workers multiply throughput. Screenshot
  runs use the normal renderer.
- `?quality=low|high|auto` (AF-0226, honoured with or without `e2e=1`): wins
  over the saved setting. With `?fps=` set, Auto never measures frame times, so
  the quality of an e2e, crawl or smoke page depends only on its renderer:
  Canvas is Low, WebGL is High. Uncapped pages (bot sessions) do measure; Low
  draws the same random numbers as High, so it cannot change a seeded run.
  `__arena.quality()` reports `{ low, override }`, and `control.killFoes()`
  returns the live kill shards after killing the staged enemies.
- `?fps=30` (AF-0224): caps the game loop through Phaser's `fps.limit`, to save
  CPU where the real loop renders. Off without the parameter; `main.js` then
  builds the same config as before. Phaser 3.90 steps only when the added
  animation-frame time reaches `1000 / limit` and carries no remainder over, so
  a limit of 30 waits for a third frame (about 22 steps/s at 60 Hz, 20.8 under
  the fake clock's 16 ms frames). `getE2EFpsConfig` therefore passes 10% headroom
  (limit 33): 30 steps/s at 60 Hz, 31.25 under the fake clock. Game time is not
  slowed; arcade physics keeps its own 60 Hz step.
  - Capped: the e2e specs (`E2E_QUERY`), the UI crawl (§5.5, also inside
    `play:smoke`) and `scripts/probe/player-hitbox-shot.mjs`.
  - Uncapped: bot sessions and the §5.7/§5.8 checks (nothing is drawn, so the
    cap saves nothing, and it shifts the seeded results of the bot sessions and
    the pause check), `e2e/harness.spec.js`, which covers those sessions, and
    any performance measurement.
- Same seed ⇒ near-identical runs (score within ~1.5 %; asset-load timing is
  the remaining jitter), so baselines use tolerances.

Implementation notes:

- `GameScene` exposes a cheap `snapshotForTests()` used only by the hook; no
  per-frame cost when the hook is absent.
- Event ring buffer: `GameScene` pushes small objects at existing call sites
  (`onEnemyKilled`, `damagePlayer` with source, `pickupGift`, `startNextWave`,
  `bossTryPhaseChange`, `endGame`) only when `this.testEvents` is set by the hook.

### 5.3 Runner: `npm run play`

`scripts/play/run.mjs` (Node, uses `@playwright/test`'s `chromium` API directly,
not the test runner):

```
npm run play -- --bot fighter --seeds 1..10 --loadouts pistol,spread+stride --speed 4 \
                --viewport desktop,mobile --max-wave 30 --out play-reports/<ts>
```

- Builds once (`npm run build`) unless `--no-build`, serves with `vite preview`.
- Runs sessions in parallel (configurable workers).
- Viewports: `desktop` 800×600, `mobile` 844×390 landscape with touch emulation.
- GPU (AF-0223): on Linux with `/dev/dri/renderD128`, every Chromium launch (this
  runner, the §5.7/§5.8 checks, the probe and `playwright.config.js`) adds
  `--use-angle=gl-egl --ignore-gpu-blocklist` through
  `scripts/lib/browserLaunch.mjs`, so WebGL is not rendered in software. macOS and
  machines without the node (CI) launch as before. `AF_NO_GPU`, set to any
  non-empty value, forces the default launch; use it to compare a failure.

### 5.4 Bots (`scripts/play/bots/`)

| Bot | Purpose | Behaviour |
|---|---|---|
| `fighter` | Gameplay metrics, bugs under load | Every tick: aim at nearest threat (boss weak point if present), move to maximise distance from enemies/projectiles while staying away from walls, dash when a projectile/contact is imminent, path to pickups when safe, hold fire. |
| `boss-tester` | Boss balance/bugs | `startRun({startWave: 10k})` for chosen tiers, fighter behaviour, records phase timings, damage taken per power. |
| `menu-crawler` | UI/UX, text overlap, dead buttons | Visits every scene and every button/tab (keyboard + click/tap paths), screenshots each state at both viewports, records console errors and scene transitions. |
| `idle` | Baseline difficulty | Stands still firing at nearest; used to detect difficulty-curve changes. |

Bots act on **game time** reported by the hook, so `--speed` doesn't change decisions.

### 5.5 Report

`play-reports/<timestamp>/` (git-ignored):

- `report.json` — per session: seed, bot, loadout, viewport, waveReached,
  score, coins (run total, `coinsThisRun`; includes the bot's coin-seeking routing),
  durationMs, death `{cause, enemyType|power, wave}`, damageTakenBySource,
  timePerWave[], pickups, bossPhaseTimes, fps `{p5, p50}`,
  errors[], stuckWave (no progress > 60 s game time; progress = a kill, a wave change, or
  boss hp down / phase change / weak-point count down / shieldUp change, never
  hits, damage, pickups or coins), stuckBoss `{hp, phase, shieldUp}` when stuck,
  anomalies[], damageTimeline[] (the 50 most recent hits `{atMs, source, amount, hp,
  wave, px, py, bossX, bossY, bossState}`; `bossState` is charge/windup/intro/phaseChange/drift (`intro` = the boss entrance, AF-0294);
  summary.md derives boss-hit gap stats from it, per boss wave: gaps never span sessions or waves).
  Boss phase numbers (`bossPhases`, `stuckBoss.phase`, `boss-phase<N>` shot names) are
  0-indexed: the HUD shows N + 1, so `boss-phase1` is "PHASE 2/3" (AF-0029).
- `summary.md` — aggregates, **diff vs baseline**, anomaly list first
  (errors, stuck waves, fps p5 < 45, death-cause spikes, overlaps flagged by the crawler).
  The Gameplay table leaves `endReason: error` sessions out of wave, score and minutes
  stats (they still count in Runs, shown as `10 (1 error)`; an all-error group shows `—`);
  `stuck` sessions still count (AF-0181).
- `shots/` — screenshots at: each menu state, wave-start frames (waves 1/5/10, or
  `--start-wave N` with N > 1: N, N+4, N+9; AF-0039), each boss
  phase, every death, every anomaly. The death shot is taken at the moment of
  death: rendered runs freeze the frame loop on `gameOver` (AF-0032), so it shows
  the arena rather than the game-over menu. Downscaled thumbnails for routine review;
  full-size only for anomalies. If `--shots` is set but no screenshot is taken
  (e.g. a survived, boss-free late window shorter than the shot waves), `summary.md`
  and the console print `WARNING: --shots set but 0 screenshots taken`.

Overlap detection (crawler): reads Phaser text objects' bounds from the hook
and flags intersecting text or text outside the canvas — cheap, no vision tokens.
It also reads `addTouchButton` zones (metadata marker only) and flags text
(`underButton`) with at least 10% of its box inside a button rect in the same
scene. Button labels (its own and other buttons') are excluded and depth is
ignored, so text deliberately drawn above a button is still flagged. Other
interactive objects are not checked.

Art checks (crawler + rendered sessions), also without vision tokens:
- `missingTexture`: a visible object drawing Phaser's `__MISSING` placeholder
  (what a player sees as a plain rectangle), checked at every crawl state and
  every second of a rendered session.
- `missingFrame` / `fallbackFrame`: for each skin, every direction × pose of the
  player body is checked up front; a missing skin frame silently falls back to
  the default body, so it is reported separately.
- Asset failures: requests on the preview origin with HTTP ≥ 400, failed
  requests, or an image answered with HTML (`vite preview`'s fallback).

The desktop crawl also renders `shots/sprites.png`: every skin walking in the 8
directions plus a "north idle" cell and a "dash north (end)" cell (taken once the
dash is over, opaque, with no floating text in any cell), for the ideator to
inspect (wrong facing, clipped art).

### 5.6 Baselines and smoke gate

- `scripts/play/baselines/smoke.json`: expected ranges for a fixed suite
  (fighter, seeds 1–3, pistol, desktop, speed 4, max wave 8, gameMs ±30 %;
  crawler desktop+mobile).
- `npm run play:smoke` passes iff: zero console errors; no stuck waves; crawler
  finds no new overlaps/dead buttons; metrics within tolerance (default
  `waveReached ±2`, `gameMs ±30 %`); each session's `endReason` must equal the
  baseline's (a baseline without one is not checked), and when the baseline
  `endReason` is `maxWave` the `waveReached` must match exactly (no ±2).
- Intentional gameplay changes update the baseline **in the same PR**, in its own
  commit (`test(play): update smoke baseline for <ID>`), with the reason.

### 5.7 Pause check

`node scripts/play/pauseCheck.mjs [--seeds 21-24] [--port 4312] [--no-build]`
(AF-0070). Plays the fighter bot under the fake clock until a gift buff and a
shield are active, taps the real P key, lets 10 s pass, resumes, and fails if
the remaining time moved by more than 300 ms (or the gift does not expire after
its remaining time). Run it when touching pause, the cheat prompt or the
shield/gift deadlines. It is not part of `play:smoke` (the bot never pauses).

### 5.8 Gift HP check

`node scripts/play/giftHpCheck.mjs [--seed 31] [--port 4313] [--no-build]`
(AF-0084). Under the fake clock, with enemies cleared every step, grants a 30 s
gift mod through the real activate path (test control `grantGiftMod`) and lets
it expire in the update loop. Fails unless a gift Glass Cannon gives back the
heart its max-HP penalty clamped away (3/3 -> 2/2 -> 3/3; 4/4 -> 3/3 -> 4/4;
2/3 stays 2/3; hit during the gift ends 2/3), a Phoenix revive clears the debt
(ends 1/3), a Steel Plate gift is unchanged, back-to-back grants and pause
mid-gift restore correctly, and a new run starts with no debt. Run it when
touching gift mods, `computeRuntime` max HP, or the Phoenix revive. Not part of
`play:smoke`.

### 5.9 No-GPU performance check

`npm run perf:nogpu [-- --compare] [--port 4314] [--no-build]`
(`scripts/play/noGpuCheck.mjs`, AF-0227). Run it on demand and in the loop's daily
health run on `main`, with nothing else heavy running. About a minute.

It proves that on this machine, without a GPU, the game still picks Canvas,
runs, and keeps up. It forces software rendering itself (the launch `AF_NO_GPU=1`
gives) and exits non-zero, naming the condition and the value, unless:

| Condition | A failure means |
|---|---|
| The renderer the game chose by itself is Canvas (no `renderer=` parameter) | The probe in `src/rendererChoice.js` accepted software WebGL, or this machine's default headless Chromium has hardware WebGL, so the run proves nothing about machines without a GPU. |
| The standard desktop crawl (§5.5) and the measured wave have no page errors, console errors or failed assets; the crawl also has no missing art, and its pause screen opens and closes | Something breaks on the Canvas path. Text layout notes are printed but not judged (`play:smoke` does that). |
| The measured window is a running, unpaused, non-boss wave with a live player and at least 8 enemies in every sample | The number would not describe gameplay. Fix the scene or the check. |
| At least 30 game steps per second on average over 20 s | The game is too slow without a GPU. Rerun once on an idle machine before acting. |

The scene is wave 5 from seed 11. The player moves and shoots, its HP is
restored ten times a second, and swarmers are added to top the field up to 10
enemies, which keeps the wave from ending. There is no `fps=`
parameter; headless Chromium draws at most 60 frames a second. fps is counted
from `__arena.steps` (steps drawn), not Phaser's smoothed fps. p95 frame time
and the CPU-seconds of all browser processes are printed too, but not judged.
The limits are `LIMITS` in `scripts/play/lib/noGpu.mjs`.

`--compare` adds rows that never change the exit code: the GPU (Linux with a
render node), and `?quality=high|low` in builds that have the quality setting. A
row that cannot be measured says so.
When both show 60 fps, the CPU-seconds are the number to compare.

Numbers from one machine are not comparable with another's: compare only runs
made on the same idle machine. Reports go to `play-reports/nogpu-<ts>/`.

---

## 6. Usage gate

### 6.1 Data source (only documented way)

Claude Code pipes JSON to the status-line command; for Pro/Max/Ultra it includes:

```
rate_limits.five_hour.used_percentage   (0–100)
rate_limits.five_hour.resets_at         (unix seconds)
rate_limits.seven_day.used_percentage
rate_limits.seven_day.resets_at
```

A window may be absent (e.g. after its reset passed) — treated as **0 % used**.
`rate_limits` appears only after the session's first API response. There is no
CLI/hook/API alternative (see `/usage`, which is interactive only).

### 6.2 Components

`~/.claude/statusline.sh` (user-level; reads stdin JSON with `jq`):

1. Writes `{ "capturedAt": <now>, "rate_limits": {...} }` atomically to
   `~/.claude/usage-cache.json` (temp file + `mv`).
2. Prints a short status line, e.g. `wk 31% · 5h 12% · resets Thu 09:00`.

`~/.claude/settings.json`:

```json
{ "statusLine": { "type": "command", "command": "~/.claude/statusline.sh", "refreshInterval": 60 } }
```

(Preserve any existing user settings; merge, don't overwrite.)

`scripts/autodev/usage-gate.mjs` (in repo):

```
exit 0  → proceed            stdout: {"ok":true,"weekly":31,"fiveHour":12}
exit 2  → wait               stdout: {"ok":false,"reason":"weekly","waitUntil":<unix>}
exit 3  → unknown/stale      stdout: {"ok":false,"reason":"stale"}
```

Algorithm:

```
cache = read ~/.claude/usage-cache.json   (missing → exit 3)
if now - capturedAt > 600 s → exit 3
weekly = seven_day?.used_percentage ?? 0
five   = five_hour?.used_percentage ?? 0
if weekly > 50 → exit 2 (waitUntil = seven_day.resets_at + 300)
if five   > 80 → exit 2 (waitUntil = five_hour.resets_at + 300)
exit 0
```

Thresholds are constants at the top of the script (`WEEKLY_MAX_USED=50`,
`FIVE_HOUR_MAX_USED=80`, `STALE_SEC=600`).

**High-water merge (AF-0168).** Several Claude Code sessions overwrite the same
cache, and a stale session can report a lower reading (or omit `five_hour`)
with a fresh `capturedAt`. Before `evaluate()`, the pure
`mergeHighWater(cache, state, now)` combines the cache with a remembered state
`{ seven_day, five_hour }` of `{ used_percentage, resets_at }`, per window:

- same `resets_at` → the higher reading wins;
- later `resets_at` → the cache replaces the state (a new window, even if lower);
- earlier `resets_at` than an unexpired state → the state is kept (a higher raw
  reading still counts, under the state's later `resets_at`);
- cache window absent → the state is used while its `resets_at` is in the future;
- state `resets_at` ≤ now → dropped, so §6.1's absent-window-is-0 rule applies
  after the merge.

The merge only makes the gate stricter. The state lives in the git-ignored
`.autodev/usage-high-water.json` of the checkout that runs the gate (override:
`AUTODEV_USAGE_STATE`); deleting it resets the memory, e.g. after a plan change
lowers the percentage mid-window.

The effective reading is never below the raw one, so the gate can only get
stricter. The state lives at `.autodev/usage-high-water.json` in the repo root
(git-ignored; override with `AUTODEV_USAGE_STATE`), is written atomically (temp
file + rename) and only from a fresh cache. A missing, corrupt or unwritable
state file falls back to the plain gate; there is no new exit path. Nothing is
written under `~/.claude`.

### 6.3 How the orchestrator uses it

- On each wake, the orchestrator's first message triggers a status-line refresh;
  it then runs the gate. On `exit 3` it does one cheap step (e.g. `git status`)
  and re-runs once; still stale → `ScheduleWakeup` 10 min.
- `exit 2, reason=weekly` → `CronCreate` one-shot at `waitUntil`, push
  notification "Paused: weekly usage 5x% — resuming <date>", end turn. No polling.
- `exit 2, reason=fiveHour` → chained `ScheduleWakeup` (max 1 h each) until `waitUntil`.
- Gate runs before each phase (D12). Mid-item crossing: finish the item, then gate.
- The digest records gate readings per phase to measure real cost (§13).

---

## 7. Backlog

### 7.1 Files

- `backlog/BACKLOG.md` — index table, newest first, **every** item regardless of status:

  ```
  | ID | Type | Title | Status | Score | Class | Pri | PR |
  |----|------|-------|--------|-------|-------|-----|----|
  | AF-0007 | bug | Boss bullets invisible on hell floor | done | 21 | auto | P1 | #142 |
  ```
- `backlog/items/AF-NNNN.md` — full item (template: Appendix A).
- `backlog/DECISIONS.md` — owner decisions, verbatim and append-only (`OD-NNN`).
  Binding for triage and implementation. Added 2027-01-01 (AF-0361).
- `backlog/OPEN-QUESTIONS.md` — questions for the owner (`OQ-NNN`), each asked
  once. Item Histories and digests cite these IDs instead of repeating the
  question.
- IDs: `AF-` + zero-padded sequence; next ID stored in `STATE.md`.

### 7.2 Item types

`bug`, `ux` (usability/readability/touch/onboarding), `feel` (game feel/juice),
`balance`, `feature`, `perf`, `tech` (refactor that unblocks other items, e.g.
splitting `GameScene.js`).

### 7.3 Status machine

```
proposed ──judge──▶ approved ──▶ in-progress ──▶ in-review ──▶ done
    │                  │               │              │           │
    ├──▶ rejected      ├──▶ needs-owner│              │           └──▶ reverted
    └──▶ needs-owner   │               └──▶ blocked (2 failed attempts)
                       └──▶ superseded (by another item)
```

- `needs-owner`: owner sets it to `approved` or `rejected` by editing the file
  (or telling Claude). The orchestrator never moves it on its own.
- `in-review`: PR open, waiting for CI and/or owner merge (owner class).

### 7.4 Dedupe

Before proposing, the ideator must list the closest existing items (any status)
for each candidate. The judge rejects with reason `duplicate of AF-XXXX` if the
substance matches, or `superseded` links are added. Rejected items stay forever;
a rejected idea can only come back with **new evidence**, and the item must link
the earlier rejection.

---

## 8. Ideation pipeline

Weekly, or when no `approved` item can be built (at most once a day, except in a non-stop window, D7). The owner can
also force one at any time by waking the loop with "run the autodev-cycle skill
triage"; scheduled wakes never force. Gate before each step.

1. **Collect evidence** (orchestrator): run the harness —
   - `fighter`: seeds 1–10 × loadouts {pistol, a mid-tier build, a late build}, desktop, speed 4, max wave 40.
   - `boss-tester`: 3 boss tiers sampled round-robin each week (all 10 over ~4 weeks).
   - `menu-crawler`: desktop + mobile.
   - Plus: open GitHub issues (`gh issue list`), the latest nightly results.
2. **Ideator** (Sonnet): inputs listed in §3.1. Output: ≤ 10 candidates in the
   item template (sections Summary, Type, Evidence, Proposal, Expected effect,
   Closest existing items). Required: every candidate cites at least one
   evidence artifact path or metric.
3. **Reproduce bugs** (orchestrator, or a Sonnet helper): for each `bug`
   candidate, produce a seeded replay command or a failing Vitest/Playwright
   test on a scratch branch. Not reproducible ⇒ immediate `rejected` ("could not
   reproduce", with what was tried).
4. **Adversary** (Sonnet): one call per batch. For each candidate, the strongest
   case against:
   - bug → intended behaviour / impossible in real play / repro is an artefact of the harness / already handled;
   - improvement → hurts a pillar / regressions / not worth the cost / player won't notice / conflicts with another item.
   It may run the harness or read code to back its argument.
5. **Judge** (Opus): one call per candidate (keeps reasoning focused) or per
   batch if small. Output: scores, rebuttal (or acceptance of the adversary's
   point), verdict, class, priority, acceptance criteria.
6. **Record** (orchestrator): write item files + index rows (approved, rejected,
   needs-owner all recorded), branch `chore/backlog-<YYYY>-w<WW>`, commit
   (`chore(backlog): add week <WW> triage results`), PR, auto-merge after CI.
   Notify owner if any `needs-owner` items were created.

---

## 9. Implementation pipeline

Pick order: `P1` bugs → `P1` others → `P2` → `P3`; FIFO within a priority.
Skip items blocked by gated areas or by an open owner-review PR they depend on.

1. **Gate** (usage). Mark item `in-progress` in `STATE.md` (not committed yet).
2. **Implementer** (Sonnet, worktree, branch `fix/AF-NNNN-<slug>` or
   `feat/AF-NNNN-<slug>`):
   - Bugs: write the failing test first (from the repro), then fix (TDD).
   - Improvements: add/adjust tests covering the acceptance criteria where testable.
   - Follow repo rules: config-driven tuning in `src/config.js`, assets via
     `assetPath`, no new `localStorage` keys, update `pr-build.yml` `src` filter
     if new source paths need it.
   - Run: `npm run check`, `npm run build`, `npm run test:run`,
     `npm run play:smoke`; for UI items, before/after screenshots via the crawler.
   - Return: summary of changes, test results, screenshot paths, anything unresolved.
3. **Reviewer** (Sonnet, fresh context): reviews the worktree diff against the
   item's acceptance criteria and repo rules; returns blocking / non-blocking
   findings. Blocking findings go back to the implementer (attempt 2).
   After 2 failed attempts → item `blocked`, notify, move on.
4. **Orchestrator finalize**:
   - Reviews the diff itself (it is accountable).
   - Docs: if the change is "major" per `CLAUDE.md` (scene flow, save, store,
     enemies/weapons/power-ups, assets, commands), update `CODEBASE.md`,
     `README.md` (via the `update-readme` skill), `CLAUDE.md`, `AGENTS.md`.
   - Commits per logical unit (e.g. `test:` repro, `fix:` change, `test(play):`
     baseline, `docs:`), each with the trailers in §2.
   - `npm run test:e2e` once on the final tree.
   - Push, open PR with the `pr` template (Appendix C): item link, evidence,
     before/after screenshots, metric deltas, test results, reviewer summary.
5. **Merge**:
   - `auto` class: wait for `build-and-test` green → `gh pr merge --rebase`
     (keeps the logical commits) → delete branch.
   - `owner` class: label `needs-owner`, notify, item stays `in-review`; the loop
     continues with the next item (D21: at 20 open owner PRs only `auto`-class
     items are picked).
6. **Record**: item → `done` (or `in-review`), PR link in index, update
   `STATE.md`; backlog bookkeeping commit goes into the next backlog PR or a
   small `chore(backlog): ...` commit on the feature branch before merge
   (preferred: on the feature branch, so status and code land together).

Owner-gated areas (D2) — detection is mechanical: if the diff touches
`package.json`, `package-lock.json`, or changes `CURRENT_VERSION` / `MIGRATIONS`
/ the default save shape in `src/save.js`, the PR is forced to `owner` class
and the item is marked `needs-owner` before implementation where predictable.

### 9.1 Art jobs (D23)

An art item is a normal backlog item that creates or replaces image files. It
names every file, its size and format, and where it appears in the game. The
orchestrator runs the job; the implementer post-processes and wires the files.
One art job at a time.

1. **Codex gate.** `npm run -s autodev:codex-gate` before each job. At or
   above 50 % weekly (the command prints `{"ok":true,"weekly":N,"resetsAtIso":...}`;
   exit 0 below, 2 at or above, 3 when Codex cannot be read; it asks
   `codex app-server` for `account/rateLimits/read` and picks the 10080-minute
   window): start no job, note it in the item, tell the harness
   session, work on other items. Resume after the reset or on an owner
   override recorded in the item's History.
2. **Job file.** Write `art-work/<ID>/<job>/job.md` in the **main checkout**
   (Codex works there; `art-work/` is git-ignored). `<job>` is `sample-1`,
   `sample-2`, … then `full`. The file holds: the style rules, absolute paths
   of reference images (existing frames of the same character, one correct
   example), each output file as an absolute path under
   `art-work/<ID>/<job>/out/` with its pixel size, and the closing contract:
   write only under that folder; finish by writing `DONE.txt` with one line
   per file (path, size, alpha yes/no), or the reason if a file could not be
   made. Start from `scripts/art/job-template.md`. Each output is one line
   `- out: <absolute path> <W>x<H>`; `art:check` reads exactly those lines.
3. **Send and wait.** `npm run art:job -- art-work/<ID>/<job>` queues one
   message to the Codex session (`codex queue --thread "Arena Fight Codex"
   --resume`) that points at `job.md`, then waits for `DONE.txt` with a time
   limit (default 15 min, `--timeout <minutes>`; a relative job dir resolves
   against the main checkout; an older `DONE.txt` is deleted first). Exit 0 =
   `DONE.txt` printed, 2 = timeout, 3 = session not found / queue failed. On a timeout or a `DONE.txt` that reports a
   failure: resend once, then stop the item and report.
4. **Check.** `npm run art:check -- art-work/<ID>/<job>`: every listed file
   exists at the exact size, RGBA, with a transparent background and hard
   pixel edges (all four corners alpha 0; partly transparent pixels, alpha
   1-249, at most 12 % of the image, `--max-partial <percent>` to change; the
   Codex test image had ~2 %, accepted skin frames 6-11 %, blurry rejects
   15-39 %). The 12 % limit is for new art jobs (owner decision 2026-12-30,
   AF-0119); shipped frames are not re-checked against it (79 of 384 are
   over), and `art:check` on them is information only. No standing
   `--max-partial` flag is passed. One `FAIL` line per problem, exit 1 on any.
   Look at each image yourself. A failed check is a new sample job with the
   reason added to `job.md`.
5. **Samples first.** The first job asks for 1-3 images that represent the
   set. Message the harness session: the image paths, the current art beside
   them when it is a fix, where they appear in the game, and how many images
   the full set needs. The harness session shows the owner and returns
   "approved" or the changes. Record the answer in the item's History. While
   waiting, work on other items.
6. **Full set.** After approval, run the `full` job with the same rules and
   the approved samples as references. Generate one side and mirror it where
   the item says frames are mirrors. **Walk frames reuse the approved idle
   body** (AF-0262): `job.md` tells Codex to start each walk frame from a copy
   of the approved idle frame of that direction, keep the upper body (head to
   belt, and any tabard or tail at idle length) pixel-identical, and draw only
   the legs, with opposite legs forward in walk1 and walk2. **Steps must be
   visible at game scale** (OD-024; the player is drawn at about 0.78): in
   each walk frame the raised foot is clearly above the planted one, whose
   foot stays on the idle feet row, and the raised side swaps between walk1
   and walk2. The raised leg stays attached at full width (never a stub) and
   the hips stay solid. For short legs under a solid body, Codex tends to cut
   the leg to a stub; `scripts/art/build-walk.mjs` instead builds a walk
   frame from idle's own pixels, lifting idle's lower leg and drawing it over
   the hips as a leg swinging toward the camera (AF-0260). Left to draw whole
   frames, Codex drifted in colour saturation, body thickness and edge
   hardness from frame to frame, so the character flickered on every step
   (walk1, idle, walk2, idle). Other poses use the idle frame as the strict
   reference for palette, build and shading. Mirror the west frames again
   after any change to the east frames.
7. **Post-process** (implementer, in its worktree): copy from `art-work/` to
   the item's target paths with exact names and sizes, aligned with the frames
   they replace. Use tools on the machine (`sips`); an image-processing
   dependency needs the owner (D2).
8. **Verify.** `npm run play -- --crawl-only` with 0 asset failures and 0
   layout issues, and the sprite sheet shows the new art; `git diff --stat`
   lists only the intended files; `npm run build` and `npm run play:smoke`
   pass with the baseline unchanged.
9. **Frame consistency** (skin and character frames). Before the PR, measure
   every frame against the idle frame of its direction with
   `npm run art:frames -- <dir> <accentHueMin>
   <accentHueMax> <dir1,dir2,...> --md <out.md>`. For each frame it reports the
   accent colour (plume, tabard and so on) with its saturation and distance
   from idle, head width, torso and leg thickness, body area and edge contrast.
   Walk frames should be within about 2 px of idle, with the accent colour
   distance close to 0. Also run `npm run art:walk -- <dir>
   <dirs>`, a port of the AF-0352 `legDiff` (lowest 40 % of the union box,
   alpha > 32, xor / union). It prints walk1/walk2, walk1/idle and idle/walk2
   and each frame's foot rows. Targets: walk1/walk2 **>= 0.20, or a foot
   lift >= 6 px on both steps**, and each walk/idle **>= 0.10**. They are
   calibrated on shipped art (the default north is 0.136, Knight north 0.182;
   the wide, short-legged Panda reached 0.20 with 7 px steps). The numbers
   flag a frame for a look at game scale (about 0.78); they do not replace
   that look. Pose-dependent widths (dash, hit, death) are marked
   "(pose)" and judged by eye. Also make an animated walk1, idle, walk2, idle
   strip per direction (`scripts/art/walk-strip.sh`) and a contact sheet
   (`scripts/art/contact-sheet.sh`). Send the sheet, the table and the strips
   to the harness session before the merge. `scripts/art/palette-snap.mjs` maps a frame to
   the idle palette, but it only reduces colour drift and cannot fix the
   build. The tools live in `scripts/art/` (AF-0373: node only, PNG decode and encode
   in `png.mjs`; the strip and sheet scripts need ffmpeg and are for viewing).
   The other editing tools (`fill-holes`, `fix-slit`, `lift-leg`, `shift-leg`,
   `keep-panel`) run as `node scripts/art/<tool>.mjs`, usage in each header.
   `art:walk` flags a direction for a look at game scale; a flag is not a
   failure and the command exits 0 unless a file is missing or unreadable.
10. **PR.** Before/after sprite sheet and the frame-consistency table in the
   body, and the owner's sample approval quoted. Merge class per D23.
11. **Codex unavailable** (no session named "Arena Fight Codex", a refusal, or
    no image output): stop and report through the harness session. Starting a
    separate Codex run (`codex exec`) or any paid API needs the owner.

---

## 10. Orchestrator loop

Implemented as the `autodev-cycle` skill and started with `/loop` (self-paced).

### 10.1 Cycle

```
on wake:
  if exists backlog/PAUSE:            notify("paused by owner"); stop loop
  git fetch; ensure on main, clean; pull
  gate()                               # §6.3 — may schedule wake & end turn
  if now - STATE.lastHealth > 24h:
      run unit + e2e + play:smoke on main  # judged by exit status, never via a pipe (zsh)
      failing e2e spec passes 3/3 on rerun → flaky: STATE.flakyTests += spec; not red
      if red:
          no autodev PR since last green → create backlog/PAUSE; notify; stop
          culprit = last merged autodev PR (bisect between last green and HEAD if unclear)
          open + merge revert PR; item → reverted; notify; create backlog/PAUSE; stop
      STATE.lastHealth = now
  sync owner-review PRs: merged → item done; closed → item rejected (reason: owner closed)
  if ideation due (≥ 7 days since last, or no buildable approved item and none today):
      run §8 (gate before each step); end turn → ScheduleWakeup(60s) to continue
  item = next approved item (§9) unless open owner-review PRs ≥ 3
  if item:
      run §9 (gate before implementation and before merge); notify
      ScheduleWakeup(60s)              # continue promptly while budget allows
  else:
      CronCreate one-shot at next ideation date; end turn
  if week boundary passed: write digest (§12)
```

### 10.2 `backlog/STATE.md`

```yaml
nextId: 8
lastIdeation: 2026-12-07
lastHealth: 2026-12-08T06:00:00Z
lastGreenSha: abc1234
current: { item: AF-0007, phase: implement, attempt: 1, branch: fix/AF-0007-boss-bullets }
openOwnerPRs: [141]
failures: { AF-0005: 2 }
autoMergedSinceLastRevert: 4
```

The loop is restartable: after a crash or reboot, starting the session again
reads `STATE.md` and resumes (`current` with a branch → resume or discard per
its state).

### 10.3 Starting the loop

```bash
cd ~/repo/arena-fight
caffeinate -dis claude --model opus
# then in Claude Code:
/loop run the autodev-cycle skill
```

---

## 11. Safety rails

| Rail | Mechanism |
|---|---|
| Kill switch | `backlog/PAUSE` file (any content). Checked first on every wake. Owner deletes it to resume. |
| Fail twice | Per-item attempt counter in `STATE.md`; 2 failures → `blocked` + notify. |
| Regression | Nightly health run; auto-revert PR of the culprit; `PAUSE` created; notify. |
| Gated areas | Mechanical diff check (§9) → owner class / `needs-owner`. |
| Main protection | GitHub branch protection: PR required, `build-and-test` required, no force push, no deletion. Claude can't merge red PRs even by mistake. |
| Permissions | Project allowlist (Appendix D). Unknown commands prompt → loop blocks visibly instead of doing something unexpected. No `--dangerously-skip-permissions`. |
| Usage | §6 gate; at most ~50 % of weekly usage. |
| Scope creep | One item per PR; implementer may not fix unrelated things — it reports them, and they become ideation input next week. |
| Secrets | No tokens in repo or `localStorage`; `gh` uses the keyring login. Never commit `.claude/settings.local.json`. |
| Test hook | Flag-gated, fresh browser contexts, no new storage keys (§5.1). |
| Trust ladder | Auto-merge scope widens only by owner decision (§14 Stage 2). |

---

## 12. Notifications & weekly digest

Push notifications (`PushNotification`) for:

- PR merged (auto) — title, PR link, one-line effect.
- Owner review requested — PR link, why it's owner class.
- Paused — reason (usage gate with resume time, kill switch, regression/revert, blocked item, owner queue full).
- `needs-owner` items created in triage.

Weekly digest `backlog/digests/<YYYY>-W<WW>.md` (committed in the backlog PR):

- Shipped (with PR links and metric deltas), in review, blocked, reverted.
- Triage: proposed / approved / rejected (with one-line reasons) / needs-owner.
- Harness trends vs baseline (wave reached, deaths by cause, fps, errors).
- Usage: gate readings at each phase; estimated cost per phase type.
- Proposals for the owner (e.g. trust-ladder step, model re-tune).

---

## 13. Cost model

Rough estimates (to be replaced by measured values after week 1):

| Phase | Tokens (est.) | Frequency |
|---|---|---|
| Harness runs | ~0 (background processes) | weekly + per PR smoke |
| Ideation (report read + ideator) | 60–150k | weekly |
| Bug repro | 20–60k per bug | weekly |
| Adversary (batch) | 40–100k | weekly |
| Judge (Opus) | 10–25k per candidate | weekly |
| Implementation (implementer + reviewer + orchestrator finalize) | 50–200k per item | per item |
| Health run + bookkeeping | 5–15k | daily |
| Idle wake | 2–5k | avoided via CronCreate |

Biggest lever: `src/scenes/GameScene.js` (~5,300 lines, ~70k tokens to read in
full). Agents must grep/read targeted ranges. A `tech` item to split it into
system modules (boss, enemies, pickups, HUD, pause, tutorial) is expected to be
proposed early and is likely high-value.

---

## 14. Implementation plan (all stages)

Every step: own branch, small logical commits with trailers, PR. **All of Stage 0
is owner-merged** (it builds the machinery itself). Docs-maintenance rule from
`CLAUDE.md` applies to each step.

### Stage 0 — Foundation

#### 0.1 Usage gate
- **Branch:** `feat/autodev-usage-gate`
- **Work:**
  1. Write `~/.claude/statusline.sh` (user-level, not committed) per §6.2; merge
     `statusLine` into `~/.claude/settings.json` without dropping existing keys.
  2. Add `scripts/autodev/usage-gate.mjs` with constants and exit codes per §6.2.
  3. Unit tests `test/usageGate.test.js` (fresh / stale / missing / weekly over /
     five-hour over / absent windows) — the script exports a pure `evaluate(cache, now)`.
  4. `npm run autodev:gate` script in `package.json` (scripts only; no deps).
- **Commits:** `feat(autodev): add usage gate script`, `test(autodev): cover usage gate decisions`, `chore: add autodev:gate npm script`.
- **Done when:** gate returns correct decisions on the owner's real cache file;
  status line shows weekly/5h usage.

#### 0.2 Permissions & branch protection
- **Branch:** `chore/autodev-permissions`
- **Work:**
  1. `.claude/settings.json` allowlist (Appendix D). Confirm `.claude/settings.local.json` stays git-ignored.
  2. Branch protection on `main` via `gh api -X PUT repos/dawnburst/arena-fight/branches/main/protection`
     (required check `build-and-test`, strict, PR reviews not required (solo
     owner), no force push / deletion). Applied **after** owner confirmation in the PR.
- **Commits:** `chore(claude): add scoped permission allowlist for autodev`.
- **Done when:** a test PR cannot be merged while `build-and-test` is pending/red.

#### 0.3 Harness A — test hook, seed, speed, control
- **Branch:** `feat/play-harness-hook`
- **Work:**
  1. Seeded PRNG module `src/testing/seededRandom.js` (mulberry32) + install-before-boot in `main.js` when `e2e=1&seed=N`.
  2. Headless renderer option (`?renderer=headless`) + fake-clock driven runs (no in-game speed parameter).
  3. `GameScene.snapshotForTests()` + opt-in event ring buffer at the call sites in §5.2.
  4. Extend `src/testHooks.js`: `state` shape, `errors`, `control.*`.
  5. Unit tests: hook inert without flag; PRNG determinism; snapshot shape.
  6. E2E: same seed → same wave/score after N seconds of scripted input (tolerance).
  7. Update `.github/workflows/pr-build.yml` `src` filter if new paths require it; update `CODEBASE.md` §3 test-hook docs.
- **Commits:** `feat(test): add seeded random for e2e runs`, `feat(test): add e2e time-scale control`, `feat(test): expose gameplay snapshot and events to e2e hook`, `feat(test): add e2e control actions`, `test: cover e2e hook gating and determinism`, `docs: document extended e2e hook`.
- **Done when:** all tests green; production behaviour unchanged without the flag (verified by e2e smoke).

#### 0.4 Harness B — runner, bots, report, smoke
- **Branch:** `feat/play-harness-runner`
- **Work:**
  1. `scripts/play/run.mjs` CLI (§5.3), build/preview lifecycle, parallel workers, viewports.
  2. Bots: `fighter`, `boss-tester`, `menu-crawler`, `idle` (§5.4).
  3. `scripts/play/report.mjs`: `report.json`, `summary.md`, screenshots, overlap detection (§5.5).
  4. Baseline capture command + `baselines/smoke.json`; `npm run play`, `npm run play:smoke`.
  5. `play-reports/` in `.gitignore`.
  6. Docs: `CODEBASE.md` (§3 How to run), `README.md` dev section, `CLAUDE.md`/`AGENTS.md` commands.
- **Commits:** one per component (runner, each bot, report, baseline/smoke, ignore, docs).
- **Done when:** `npm run play:smoke` passes on `main` 3 times in a row with
  stable metrics; a deliberately injected bug (local only) is caught by it.

#### 0.5 Vision & rubric
- **Branch:** `docs/autodev-vision`
- **Work:** `docs/autodev/VISION.md` from §4 with concrete examples per pillar
  drawn from a first harness report (screenshots referenced).
- **Done when:** owner approves the PR (owner explicitly reviews content).

#### 0.6 Pipeline scaffolding
- **Branch:** `feat/autodev-pipeline`
- **Work:**
  1. `backlog/` with `BACKLOG.md` (empty table), `TEMPLATE.md` (Appendix A), `STATE.md` (initial), `digests/.gitkeep`, `items/.gitkeep`.
  2. `.claude/agents/*.md` for the five sub-agents (Appendix B) with `model:`, tools, inputs, output formats.
  3. `.claude/skills/autodev-cycle/SKILL.md` implementing §10 step by step, including exact gate/notify/merge commands.
  4. PR body template for autodev PRs (Appendix C) inside the skill.
  5. Docs: `CLAUDE.md` + `AGENTS.md` "Autonomous development" section (loop rules, gated areas, backlog conventions, model choices); `CODEBASE.md` pointer; refresh stale `CODEBASE.md` sections §1–§13 to match current code.
- **Commits:** backlog scaffold; each agent definition (or one commit for all five if trivially related — prefer one per agent); skill; docs (agent files); docs (CODEBASE refresh).
- **Done when:** a manual invocation of each sub-agent on a toy input returns the documented format.

#### 0.7 Launch
- **Work (no PR unless fixes are needed):**
  1. Start the dedicated session (§10.3). Run the first cycle **attended**: first harness report, first triage batch, first item implemented.
  2. Fix any friction found (each fix its own small PR).
  3. Hand over: loop continues unattended.
- **Done when:** one full cycle completes end-to-end (triage PR merged, one item
  PR opened and merged/queued per its class, notifications received, gate observed).

### Stage 1 — Autonomous operation (from launch)

Runs per §10. Owner responsibilities:

- Review/merge owner-class PRs (keep ≤ 10 open so owner-class work doesn't stall).
- Resolve `needs-owner` items.
- Read the weekly digest; steer via `VISION.md` edits or by rejecting items.
- `touch backlog/PAUSE` to stop at any time.

Week-1 checkpoint (in the first digest):

- Measured usage per phase vs §13 estimates; propose model re-tune (D14).
- Implementer retry rate; if > 25 % of items need attempt 2, propose Opus for gameplay items.
- False-positive rate of triage (owner-closed PRs, reverts).

### Stage 2 — Trust ladder (owner-controlled)

Every **10 auto-merged PRs with zero reverts**, the digest proposes **one** step:

1. Auto-merge small balance tweaks (config-only, ±20 %). **Accepted 2026-12-03.**
2. Auto-merge `feel` items that don't change mechanics. **Accepted 2026-12-28.**
3. Auto-merge new features behind a settings toggle default-off.
4. Haiku for routine report triage; raise ideation frequency if budget allows.

Owner accepts by editing D1/D14 in this file (or telling Claude, who edits it in a docs PR).
Any revert resets the counter.

### Stage 3 — Optional extensions (only via backlog items)

- `tech`: split `GameScene.js` into system modules (reduces per-task tokens).
- `tech`: extract pure rules (waves, economy, combo, damage) into tested modules (partial Option 3) if balance work needs high-volume simulation.
- CI: run `play:smoke` in `pr-build.yml` (Playwright browsers in CI) so the gate is enforced server-side.

---

## 15. Risks & mitigations

| Risk | Mitigation |
|---|---|
| Straight-to-autonomous with broad scope makes the first week riskiest | Owner merges all gameplay PRs; reviewer + protected `main` + auto-revert + PAUSE; owner watches first 3–5 PRs |
| Same-model blind spots in triage | Different models (adversary Sonnet vs judge Opus); judge sees evidence, not ideator reasoning; repro required for bugs |
| Sonnet implementer quality on gameplay code | Opus orchestrator review + reviewer; retry-rate trigger to switch to Opus |
| Bot doesn't play like a human → misleading balance metrics | Treat bot metrics as **relative** (vs baseline), never absolute; balance items are owner class |
| Flaky harness (timing) | Game-time-based bots, seeds, tolerances; 3-run stability requirement before baseline acceptance |
| Usage cache stale while idle | Refresh-on-wake, staleness check, fail-closed (wait) |
| "Fun" drift | VISION + rubric; owner steering via digest; owner class for mechanics |
| Large PRs (no cap) | One commit per logical unit; reviewer; owner class for anything non-trivial |
| Session/Mac stops | `STATE.md` makes the loop resumable; notification on unexpected long silence is not available — owner checks digest cadence |
| Ideas repeat | Index of all items incl. rejected; dedupe step; rejected needs new evidence |

---

## 16. Known platform limits

- Usage numbers are only available through the status-line JSON (Pro/Max/Ultra);
  no CLI/hook/API. Cloud routines can't see the local cache → loop is local-only.
- `ScheduleWakeup` max 1 h per call; `CronCreate` 1-min granularity, recurring
  jobs expire after 30 days, ≤ 50 per session; local schedules need the session
  open. Built-in auto-wait at usage limit only triggers for resets < 24 h.
- Whether smaller models consume less of the weekly pool is undocumented —
  measured in week 1.
- Sub-agent `model:` precedence: Agent-call `model` param > definition `model:` >
  `CLAUDE_CODE_SUBAGENT_MODEL` > parent.

---

## 17. Appendices

### Appendix A — Backlog item template (`backlog/TEMPLATE.md`)

```markdown
# AF-NNNN — <title>

| Field | Value |
|---|---|
| Type | bug / ux / feel / balance / feature / perf / tech |
| Status | proposed |
| Priority | P1 / P2 / P3 |
| Merge class | auto / owner |
| Created | YYYY-MM-DD (triage week WW) |
| PR | — |

## Summary
One paragraph: what and why.

## Evidence
- Harness: `play-reports/<ts>/summary.md` §… (metric: …)
- Screenshot(s): `play-reports/<ts>/shots/…png` (described in words)
- Repro (bugs): `npm run play -- --bot … --seed …` or test `test/…`/`e2e/…`

## Proposal
What to change, where (files/functions), config values.

## Expected effect
Measurable outcome (metric/threshold) and player-facing effect.

## Closest existing items
AF-XXXX (status) — how this differs.

## Adversary case
Strongest arguments against.

## Judge verdict
| Impact | Evidence | Vision | Risk | Cost | Total |
|---|---|---|---|---|---|
| | | | | | /25 |

Rebuttal: …
Verdict: approved / rejected (reason) / needs-owner (question for owner)

## Acceptance criteria
- [ ] …
- [ ] Smoke harness passes; baseline updated only if intended (reason: …)

## History
- YYYY-MM-DD proposed → approved (triage WW)
```

### Appendix B — Sub-agent definition skeletons

```markdown
---
name: ideator
description: Proposes evidence-backed bugs and improvements for Arena Fight from harness reports.
model: sonnet
tools: Read, Grep, Glob, Bash
---
You propose candidates for the Arena Fight backlog. Inputs: docs/autodev/VISION.md,
backlog/BACKLOG.md (ALL statuses), the harness report path given to you.
Rules: ≤10 candidates; each cites evidence (report metric, screenshot path, repro);
list the closest existing items; never re-propose an existing item without new
evidence. Output: candidates in backlog/TEMPLATE.md sections Summary..Closest items.
Read source with grep/ranges; never read GameScene.js in full.
```

```markdown
---
name: adversary
description: Argues the strongest case against each backlog candidate.
model: sonnet
tools: Read, Grep, Glob, Bash
---
For every candidate, argue that it should NOT be done: for bugs, that it's not a
bug / not reachable in real play / a harness artefact / already handled; for
improvements, that it hurts a VISION pillar, risks regressions, costs more than
it returns, or players won't notice. Back claims with code refs or harness runs.
Output per candidate: strongest argument first, then others, each with evidence.
```

```markdown
---
name: judge
description: Scores backlog candidates against the Arena Fight rubric and issues verdicts.
model: opus
tools: Read, Grep, Glob
---
Inputs: candidate (Summary, Evidence, Proposal, Expected effect, Closest items),
the adversary case, docs/autodev/VISION.md. Score 1–5: Impact, Evidence, Vision
fit, Risk(inv), Cost(inv). Approve only if total ≥18, Evidence ≥4, and you write
a rebuttal of the adversary's strongest argument. Gated areas (save schema,
dependencies) → needs-owner. Assign merge class (auto: bug/UI/UX/text/docs;
owner: mechanics/balance/feature/removal; unsure → owner), priority, and
testable acceptance criteria. Output the "Judge verdict" + "Acceptance criteria" sections.
```

```markdown
---
name: implementer
description: Implements one approved Arena Fight backlog item in an isolated worktree.
model: sonnet
isolation: worktree
tools: Read, Edit, Write, Grep, Glob, Bash
---
Implement exactly the item given. Bugs: failing test first, then fix. Follow
CLAUDE.md rules (config-driven tuning, assetPath, no new localStorage keys,
pr-build filter). Run npm run check, build, test:run, play:smoke; capture
before/after screenshots for UI items. Do NOT commit, push, edit backlog/, or
touch package.json/lockfile or the save schema. Report: changes per file, test
results, screenshot paths, unrelated issues noticed (not fixed).
```

```markdown
---
name: reviewer
description: Fresh-context review of an autodev diff against acceptance criteria and repo rules.
model: sonnet
tools: Read, Grep, Glob, Bash
---
Review the diff (git diff main...HEAD in the given worktree) against the item's
acceptance criteria, CLAUDE.md/AGENTS.md rules, and correctness. Output findings
as BLOCKING / NON-BLOCKING with file:line and a concrete reason. No edits.
```

### Appendix C — Autodev PR body template

```markdown
## AF-NNNN — <title>
**Type:** … · **Class:** auto|owner · **Priority:** …
Backlog: backlog/items/AF-NNNN.md

### Why
<summary + evidence links>

### What changed
- …

### Verification
- [x] npm run check / build / test:run / test:e2e
- [x] play:smoke (metric deltas: …)
- [x] Reviewer: no blocking findings
- Before/after: <screenshots>

🤖 Generated with [Claude Code](https://claude.com/claude-code)
```

### Appendix D — Permission allowlist sketch (`.claude/settings.json`)

```json
{
  "permissions": {
    "allow": [
      "Bash(npm run *)", "Bash(npm ci)", "Bash(npx playwright *)", "Bash(node scripts/*)",
      "Bash(git status*)", "Bash(git diff*)", "Bash(git log*)", "Bash(git switch*)",
      "Bash(git add*)", "Bash(git commit*)", "Bash(git push -u origin *)", "Bash(git push origin *)",
      "Bash(git fetch*)", "Bash(git pull*)", "Bash(git worktree*)", "Bash(git revert*)",
      "Bash(gh pr *)", "Bash(gh run *)", "Bash(gh issue list*)",
      "Edit(./**)", "Write(./**)"
    ],
    "deny": [
      "Bash(git push --force*)", "Bash(git push -f*)", "Bash(git reset --hard*)",
      "Bash(gh repo delete*)", "Bash(rm -rf *)"
    ]
  }
}
```

(Exact syntax verified against the current Claude Code settings docs during step 0.2.)
