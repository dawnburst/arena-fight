# Inspiration triage, 2026-12-25 (run 1 of the owner's 10-run inspiration loop)

Owner (verbatim, relayed by the harness session, 2026-12-25 23:32):
"I want you to get inspiration from the game nimrods-guncraft-survivor. Investigate the shooting effects, the way enemies are killed and the game user experience. After completely understanding the fun of this game, run the loop, be inspired by this game, and create more effects and fun like this game. Run the loop 10 times without stopping it; only if the usage of Claude Code is more than 25%, stop it. The Codex limit can be 75% because it resets tomorrow at 12:00."

Owner (verbatim, second source): "I also want you to get inspiration from the game 'Onslaught! Arena'. It has very good UX and it is very fun. Investigate it and tell the loop session."

Rules for using the sources: original look, our own art and names; never copy their art, names or UI. Their exact effects are not described publicly, so juice ideas are general genre practice. Keep crowds readable (a reviewer complaint about NIMRODS) and text readable. Low quality must shed new decoration; keep `perf:nogpu` and `play:smoke` green.

Merge classes for this run: visual and feel polish with no balance change (screen shake, hit-stop, hit flash, muzzle flash, impact sparks, death bursts, damage numbers, sounds) is UI class and merges itself when green. Anything that changes balance or progression, or adds a new system, is owner class: build it, open the PR, move on.

## Source 1: NIMRODS: GunCraft Survivor (Fiveamp, Early Access 2024)
From the harness brief (reviews, Steam page) and my own search (Steam page; Digital Trends demo impressions; GamingOnLinux; Game8):
- The hook is "build one ridiculous gun per run". XP levels up the gun, not the character: every level-up is a choice that changes how the gun fires (splitting shots that split again, ricochets, shots that leave fire, artillery calls, sawblades). Any part stacks with any other ("thousands of combinations"). Reviewer: "Rather than levelling up my character, I'm levelling up my gun."
- The build is visible: attachments show on the gun sprite.
- Gun parts come from airdrops you run to, through the crowd. Hordes melt; XP orbs; minibosses with a short intro; "the deeper you go, the bigger the boss"; an endless mode keeps scaling.
- Failure is softened: a gun from a lost run lives on, carried by a drone in the next run. Between runs a genetic upgrade system gives permanent power.
- It can be played as a twin-stick shooter (aim with the right stick).
- Complaints: readability in a crowd, small text.
Ideas named by the harness: (a) juice pass: short hit-stop on big kills, light screen shake scaled by weapon (off on Low quality, plus a reduced-motion setting if cheap), white hit flash with a small knockback, muzzle flash per weapon, impact sparks, punchy death bursts by enemy type, chain explosions, optional floating damage or kill numbers, coin magnet pull with a sound; (b) kill feel: overkill gibs or pixel shards, Bomber/Splitter chain reactions that read clearly, combo milestones with a pop and sound; (c) in-run gun upgrades: a choice of 3 gun modifiers every few waves (split, ricochet, pierce, burning ground, explode on kill), stacking and visible on the gun; owner class, a design item with a small first slice; (d) an airdrop/supply crate you run to for a reward choice; (e) miniboss intro banner and boss build-up.

## Source 2: Onslaught! Arena (Lost Decade Games, 2010)
From the harness brief (the developers' web.dev case study, a 2011 review, Google's listing; IndieDB pages were blocked). An HTML5, NES-style top-down medieval arena shooter (Smash TV / Gauntlet line), 50 waves, 5 bosses.
- Pick up and play: "easy to pop in and start having fun immediately". Short sessions, continue from the last beaten boss, high scores.
- Controls: WASD to move; arrow keys fire in the pressed direction(s), diagonals included; mouse aim fires 360°. Arrow-key firing was added back because mouse/trackpad aiming frustrated players. Complaints: no left-handed swap, no rebinding.
- Teaching: tutorials and how-to-play screens were "largely ignored"; players missed optional controls. Lesson: teach by doing, in play.
- Feedback: every hit flashes the enemy red with a short pain pose; bosses get a red overlay. Crisp doubled pixels, chiptune music, NES-like sounds.
- Pacing: few enemies early, later "fiendish combinations" of melee and magic attackers, with gaps to dodge through. Each boss has "unique behaviors, weaknesses and strategies". Constant movement is required.
- Pickups: weapon pickups, treasure for score, food that restores health.
Ideas named by the harness: (a) a rare healing food/heart drop (we have no healing; owner class, balance); (b) in-run weapon pickup crates (pairs with the airdrop idea); (c) treasure or score pickups that pop with a sound; (d) arrow keys firing in 8 directions alongside mouse aim, plus left-handed or rebindable keys if cheap; (e) pain feedback: a uniform hit flash plus a tiny pain squash on every enemy hit, a red overlay flash on the boss (must work on Canvas); (f) teach in play: on-field prompts the first time a control matters; (g) faster into play: count taps from page load to the first shot and cut them; (h) a distinct, learnable weakness per boss: check our ten variants.
Already in Arena Fight (verify, don't rebuild): boss checkpoints/continue, high scores, WASD + mouse, pixel crispness.
