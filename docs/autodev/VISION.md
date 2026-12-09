# Arena Fight — Game Vision & Judging Rubric

> Owner-approved reference for every autonomous decision (docs/autodev/DESIGN.md §4).
> The **judge** scores backlog candidates against this file; the **ideator** and
> **adversary** argue in its terms. Change it only through an owner-approved PR.

## One line

**Fast retro arcade chaos with roguelite progression: easy to pick up on any
device, every death fair and readable, every run a little more powerful.**

## Who it's for

- Short-session players (a run is minutes, not an hour) on **desktop and phones**.
- Arcade/twin-stick fans who chase combos, scores and the next boss.
- Not for: players who want slow, tactical, punishing play. That is a different game.

## Pillars

### 1. Chaos (core)
Juicy, fast, escalating. The screen should feel alive and the player powerful.

- Hits and kills give feedback you can feel (flash, burst, sound, shake used sparingly).
- Combos and coins reward aggression; waves come quickly and keep building.
- Bosses are spectacles with distinct moves, phases and art.
- Performance holds under load: chaos must never mean stutter.

### 2. Fairness
Every death is readable and avoidable.

- Threats are telegraphed: wind-ups, shadows, warning rings.
- Projectiles and hazards are readable on every background, including the boss "hell arena".
- No unavoidable damage: no off-screen hits, no spawning on top of the player, hitboxes match the art.
- When you die, you should know why.

### 3. Accessible (must-have)
Easy to start, great on touch, clear at a glance.

- First run works without reading anything; the tutorial is optional and short.
- Touch controls are first-class: no keyboard-only hints on touch, no tiny targets,
  nothing hidden under the thumbs or the notch.
- Menus are navigable by keyboard, mouse **and** touch.
- Difficulty can be made gentler without breaking the core loop (a future difficulty option fits here).
- Text never overlaps or leaves the screen at 800×600 or on mobile widths.

### 4. Retro readability
The retro pixel style stays coherent and legible.

- HUD shows only what matters, in consistent places.
- Contrast and font sizes stay readable; colour is never the only signal.
- New art and UI match the existing pixel style.

## Always reject

- Slower pacing for its own sake, long unskippable sequences.
- Unreadable or cluttered screens; text overlap.
- Grindy progression (prices or rewards that make the next purchase feel distant for no gain).
- Anything that breaks existing saves or loses player progress.
- Changes justified only by taste, with no evidence.

## Rubric (each 1–5)

| Criterion | 1 | 3 | 5 |
|---|---|---|---|
| **Impact** | Barely noticeable | Noticeable for many players in some situations | Clearly improves fun/UX for most players, or fixes a visible bug |
| **Evidence** | Opinion only | Plausible from code + one screenshot/metric | Reproduced (seeded replay / failing test) or strong multi-run metrics |
| **Vision fit** | Works against a pillar | Neutral | Directly advances a pillar |
| **Risk** (inverse) | Touches many systems, likely regressions | Moderate, testable | Isolated, fully covered by tests |
| **Cost** (inverse) | Multi-day, many files | About one cycle | Small and quick |

**Approve** only if total ≥ **18/25**, Evidence ≥ **4**, and the judge writes a
rebuttal of the adversary's strongest argument. Otherwise **reject** with a
reason, or mark **needs-owner** (save schema / dependencies, or a vision
question this file does not settle).

**Merge class:** `auto` for bug fixes, UI/UX fixes, text/layout, docs/backlog,
and small balance tweaks (only existing `src/config.js` numbers, each within
±20%; DESIGN.md D1). `owner` for mechanics, other balance/tuning (including
`src/catalog.js` stats), new features and removals. Unsure → `owner`.

## Calibration examples (from the first harness runs, 2026-11-30)

These show how the rubric applies. They are examples, not approved items.

| Observation (evidence) | Likely type | How the rubric reads it |
|---|---|---|
| Mobile HUD: `Combo: x1` overlaps the touch pause button (`||`). UI crawl overlap on HUD, pause and boss states; screenshot `crawl_mobile__game-hud.png`. | ux / bug | Impact 4, Evidence 5, Vision 5 (Accessible), Risk 4, Cost 5 → **23**, `auto` |
| Mobile HUD shows the keyboard hint `dash ready [space]` on touch devices (same screenshot). | ux | Impact 3, Evidence 5, Vision 5, Risk 5, Cost 5 → **23**, `auto` |
| Fighter bot clears waves 1–8 taking **zero damage** in ~100 s game time across 3 seeds. Early waves may lack pressure (Chaos) **or** the bot may simply be strong. | balance | Evidence 3 until a second bot or human signal agrees → reject or gather more evidence; balance is `owner` class anyway |
| An idle player at the wave-10 boss loses all 3 HP within ~5 s of the boss appearing. Normal for an idle player; not a fairness bug unless a moving bot also takes unavoidable hits. | balance / fairness | Adversary wins ("idle is not real play") unless backed by fighter-bot death causes |
