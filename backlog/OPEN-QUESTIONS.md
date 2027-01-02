# Open questions for the owner

Each question is listed once and asked once. Before asking the owner, search
`DECISIONS.md` and this file by topic, with synonyms.

- **waiting**: we need something first (see Next step). Do not ask yet.
- **ready**: can be asked. The harness session asks it, one at a time.
- **asked**: the owner has it. Do not ask again; a reminder is one line in a
  status message.
- **parked**: old or minor. Raise it only when work on that subject starts or
  the owner asks for the list.

When the owner answers, add the decision to `DECISIONS.md` and move the row to
Answered with its OD number. IDs are never reused. The loop adds `waiting` and
`ready` rows, including one for every `needs-owner` verdict; the harness session
sets `asked` and records answers.

## Open

| ID | Since | Item | Question | Status | Next step |
|---|---|---|---|---|---|
| OQ-001 | 2027-01-01 | AF-0239 | Healing heart defaults: 50 % of waves have one; "3 enemies or less" counts every enemy left in the wave, so most boss fights give none; nothing is saved up at full health. Keep or change? | asked | With the local test copy |
| OQ-002 | 2027-01-01 | AF-0361 | After a week with these two files: stop here, or add the facts file, the event wake-up or the current-state page? | waiting | Review 2027-01-08, with a recommendation |
| OQ-004 | 2026-12-09 | AF-0042 | After wave 100: endless play with the last boss repeating, or a victory ending? | parked | — |
| OQ-005 | 2026-12-09 | AF-0063, AF-0065 | In the tutorial, should pause open the normal pause menu instead of leaving, and keep the current panel? | parked | — |
| OQ-006 | 2026-12-09 | AF-0067 | May a weapon swap shorten a slow weapon's cooldown, as it does now? | parked | — |
| OQ-007 | 2026-12-09 | AF-0076 | Should touch mode also accept a keyboard and mouse? | parked | — |
| OQ-008 | 2026-12-09 | AF-0080 | Should a combo survive the break between waves? | parked | — |
| OQ-009 | 2026-12-09 | AF-0050, AF-0057 | Should the Store reset keep one backup of the old save? | parked | — |
| OQ-010 | 2026-12-16 | AF-0094 | Load the arena backgrounds that are not selected later, to start the first run sooner? | parked | — |
| OQ-011 | 2026-12-19 | AF-0165 | Should coin mods also raise the boss coin? | parked | — |
| OQ-012 | 2026-12-04 | AF-0024 | Are poison puddles fair at waves 50 and up? | parked | Needs a measurement first |
| OQ-013 | 2026-12-15 | AF-0099 | Scale the desktop game to the window size? | parked | — |
| OQ-014 | 2027-01-01 | AF-0369 | Explosive barrels defaults: they hurt enemies only (never the player), bosses take limited damage, count and blast from the demo. Keep or change? | waiting | Ask with the needs-owner PR and its test copy |
| OQ-015 | 2027-01-01 | AF-0370 | Super power defaults: about 25 kills to fill, bar empties at the end of the run, limited damage to bosses. Keep or change? | waiting | Ask with the needs-owner PR and its test copy |
| OQ-016 | 2027-01-01 | AF-0371 | Practice room: its look and place in the Store; weapons only, or mods too? | waiting | Ask with the needs-owner PR and its test copy |
| OQ-017 | 2027-01-02 | AF-0374 | Sandworm defaults: first met in wave 31, at most 2 at once, 0.9 s warning, 1 damage, 3 hits to kill, bosses do not summon it. Keep or change? | waiting | Ask with the needs-owner PR and its test copy |

## Answered

| ID | Question | Answer |
|---|---|---|
| OQ-003 | Sniper alone and Boomerang alone never beat the wave-10 boss in bot runs. Change them? | OD-039 "boomerang keep" (2027-01-02): no Boomerang change; re-measured after #699, the Sniper needs none either |
