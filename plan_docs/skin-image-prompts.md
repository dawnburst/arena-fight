# Skin sprite prompt guide

Source for regenerating character-skin art. `src/skins.js` and `CLAUDE.md` cite this file. The loop cannot generate images, so the owner supplies PNGs; this guide is the prompt and file spec (backlog item AF-0009).

## Frame spec

- A skin is 48 frames: 8 directions x 6 poses.
- Directions: `north`, `northeast`, `east`, `southeast`, `south`, `southwest`, `west`, `northwest`.
- Poses: `idle`, `walk1`, `walk2`, `dash`, `hit`, `death`.
- Path: `public/assets/player/skins/<id>/<dir>-<pose>.png` (default skin: `public/assets/player/body/<dir>-<pose>.png`).
- Format (measured on all existing skins and the default): PNG, 64 x 64 px, 8-bit RGBA, transparent background, one character centred with its feet near the bottom edge. Every skin folder holds exactly 48 files.
- Style: retro pixel-art look matching the default Recruit (dark outline, soft shading), full body, camera slightly above.
- The rifle is NOT drawn in the body frames. `GameScene` draws it as a separate `player-rifle` overlay that follows the aim angle, so do not paint a gun into the frames.
- Generate one skin at a time and keep the same palette, proportions and outline across all 48 frames.

## Back-view rule (north, northwest, northeast)

When the character moves up-screen the player sees the character from behind. For every `north-*`, `northwest-*` and `northeast-*` frame:

- No face, eyes, visor, goggles, beard, chest front, belt buckle or front emblem is visible.
- Show the back of the head (hair, hat, helmet shell, hood), the back and shoulders, and the back of the legs.
- Legs and arms still swing in `walk1`/`walk2`; `dash` leans away from the camera; `hit` flinches; `death` collapses.
- Reference: default `north-idle.png` and `skins/ninja/north-idle.png` show the back correctly.

Note for the owner: the default skin's `northwest-idle.png` and `northeast-idle.png` currently show a three-quarter front with the face (goggles) visible, so the default is not a reliable reference for the diagonals. Use the `north` frames as the reference and rotate them slightly for NW/NE (back of head, at most a sliver of cheek or helmet side, never the face).

## NW / NE mirror rule

- `northwest-<pose>.png` is the horizontal mirror of `northeast-<pose>.png`. Generate NE, flip horizontally to get NW (or the reverse), then touch up.
- The rifle is a runtime overlay, so the default skin's frames have no gun hand baked in (checked on `northwest-idle` and `northeast-idle`). Do not paint a weapon. Anchor arms and any asymmetric prop (satchel, sword, parrot) to the skin's own `north` frame, not the default skin's diagonals (which are front-facing, see above). Mirroring flips props, so a prop on the left in NE ends up on the right in NW; that is expected.

## Per-skin base prompts

Prepend to each: "64x64 pixel-art game sprite, transparent background, full body, retro arena shooter style, dark outline, slightly top-down view," then the direction and pose. For north-facing frames add: "seen from behind, no face or visor visible".

| id | Name | Base description (from `src/skins.js` and the shipped south-idle art) |
|---|---|---|
| default | Recruit | Fresh arena recruit: brown tactical vest and trousers, knee pads, dark hair, dark goggles, grit. |
| ninja | Ninja | Shadow-warrior: slate-grey wrapped outfit and mask, strikes silent and vanishes. |
| girl | Ranger | Sharpshooter of the green frontier: brown ponytail, green scarf and tunic, grey-green shoulder and leg armour. Back view shows the ponytail. |
| panda | Panda | Brawler with a soft look and a heavy paw: round black-and-white panda, green sash, gold-and-black armour with a gold belt medallion. Back view shows round ears and the black-and-white back. |
| robot | Mech | War-machine of chrome and circuits: silver plating, blue glowing visor and chest core. Back view shows the plain domed back of the helmet, a back plate and a power pack, with no glowing visor. |
| knight | Knight | Armoured warrior of the arena's old code: steel plate, blue plume, blue-and-gold tabard with a fleur-de-lis. Back view shows the back of the plate helmet, the plume and the plain back of the tabard. |
| pirate | Pirate | Buccaneer who plunders every wave: black tricorn hat, eye patch, red coat, black boots, beard. Back view shows the hat from behind, hair, and the coat back with no face. |
| astronaut | Astronaut | Cosmic warrior: white suit with orange stripes, gold-mirrored visor helmet. Back view shows the helmet shell and life-support backpack with no visor. |

## Exact replacement list

All paths are `public/assets/player/skins/<id>/<file>`. Every file below exists today (verified) and must be replaced with a back-view frame. 4 skins x 18 files = 72 files.

Required:

| id | Files (3 directions x 6 poses = 18) |
|---|---|
| robot (Mech) | `north-idle.png`, `north-walk1.png`, `north-walk2.png`, `north-dash.png`, `north-hit.png`, `north-death.png`, `northwest-idle.png`, `northwest-walk1.png`, `northwest-walk2.png`, `northwest-dash.png`, `northwest-hit.png`, `northwest-death.png`, `northeast-idle.png`, `northeast-walk1.png`, `northeast-walk2.png`, `northeast-dash.png`, `northeast-hit.png`, `northeast-death.png` |
| astronaut (Astronaut) | same 18 filenames |
| pirate (Pirate) | same 18 filenames |
| girl (Ranger) | same 18 filenames |

Suggested order: first `idle`, `walk1`, `walk2` for the three directions (36 files, the minimum that fixes normal play), then `dash`, `hit`, `death`.

Owner-check (ambiguous at 64 px, decide by eye in `sprites.png`; same 18 files each if replaced): `panda`, `knight`.

Do not touch: `south`, `southeast`, `southwest`, `east`, `west` frames, the `ninja` skin, or the default skin.

## Pre-merge checklist

- [ ] Run `npm run play -- --crawl-only`; open `crawl/shots/sprites.png` in the report folder and confirm the north, northwest and northeast columns show no face or visor for robot, astronaut, pirate and girl (and for panda/knight if replaced).
- [ ] Crawl reports no asset failures; each replaced PNG is 64 x 64 RGBA with a transparent background.
- [ ] `south`, `east`, `west` frames unchanged (`git diff --stat` lists only the intended north/northwest/northeast files).
- [ ] `npm run build` and `npm run play:smoke` pass with the baseline unchanged.
