# Art job: <ID> <job name, e.g. sample-1>

Copy to `art-work/<ID>/<job>/job.md` in the MAIN checkout (git-ignored). Both
`npm run art:job` and `npm run art:check` read this file. Everything except the
`- out:` lines is free text for Codex.

## Style rules

- Retro pixel art, hard pixel edges, no anti-aliased glow or soft shadow.
- PNG, RGBA, fully transparent background (all four corners alpha 0).
- Keep partly transparent pixels (alpha 1-249) under 12 % of the image.

## References (open these first)

- /Users/shaharzror/repo/arena-fight/public/assets/<path to an existing frame>.png

## Outputs

One line per file, exactly this shape (`W` and `H` in pixels, absolute path,
one space before the size). `art:check` verifies each line.

- out: /Users/shaharzror/repo/arena-fight/art-work/<ID>/<job>/out/<name>.png 64x64

## Contract

- Write only inside `/Users/shaharzror/repo/arena-fight/art-work/<ID>/<job>/`.
  Leave game code, `public/`, the backlog and git untouched.
- Finish by writing `DONE.txt` in that folder: one line per file (absolute path,
  pixel size, alpha yes/no), or the reason a file could not be made.
