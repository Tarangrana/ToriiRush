# Torii Rush: development plan

This is the step-by-step plan for building **Torii Rush**, an original crowd-launcher game:
you slide a dragon launcher left and right, fire a stream of ninjas, run them through
torii gates that multiply them, and overwhelm the oni fortress at the end of the road.

It is a game *in the same genre* as crowd-shooter games like Mob Control, built from scratch.
Everything here (name, characters, art, audio, levels, numbers) is original. No assets, code or
level data come from any existing game. (The APK supplied for reference turned out to be the
Uptodown store installer, not the game itself, so nothing could have been taken from it anyway.)

The plan follows the order a small game studio would use: **find the fun first in a grey box,
then build content, then add art and juice, then polish and ship.** Every phase ends with
something you can run.

---

## Phase 0: Research and concept

**Goal:** know what makes the genre fun, and decide what makes ours different.

What makes crowd-launcher games work:

1. **One-finger control.** Drag to aim, hold to fire. Nothing else to learn.
2. **Big numbers feel good.** One unit becomes 2, then 6, then 30. The crowd visibly grows.
3. **Risk and reward in positioning.** The best gate moves, or sits behind a hazard.
4. **A constant counter-push.** Enemies stream toward you, so you can't just aim at the best gate
   forever. You have to defend too.
5. **A "super" moment.** A charge meter that releases a giant unit every so often.
6. **Short levels (30 to 90 s) and a steady sense of progress**: new level, new coins, new upgrade.

What makes **Torii Rush** its own game:

| Genre element      | Torii Rush version                                                      |
|--------------------|--------------------------------------------------------------------------|
| Crowd units        | Chibi ninjas of the Kage clan                                            |
| Cannon             | A jade **dragon launcher** on a wooden rail cart                         |
| Multiplier gates   | **Torii gates** with glowing seals (×2, ×3, +10…)                         |
| Bad gates          | **Cursed torii**: each ninja through it is lost, until the curse breaks  |
| Enemy units        | Oni imps, armoured oni brutes                                            |
| Enemy base         | Oni fortress gatehouse, a castle on boss levels                          |
| Super unit         | The **Grandmaster**, a giant ninja who splits into ninjas at gates       |
| Setting            | Stone road through gardens, five seasonal themes (spring to night)       |

## Phase 1: Game design document

**Goal:** write down every rule and number before coding, so the code has a spec.

Deliverable: [`GDD.md`](GDD.md), covering the core loop, controls, unit stats, gate rules,
enemy behaviour, win and lose conditions, the level data format, economy and upgrades,
art direction and audio direction.

## Phase 2: Tech choices and project setup

**Goal:** a project that builds, tests and runs on day one.

| Decision        | Choice                         | Why                                                         |
|-----------------|--------------------------------|-------------------------------------------------------------|
| Platform        | Web (HTML5), then Android      | Plays on any phone today; wraps as an Android app later     |
| Language        | TypeScript (strict)            | Catches mistakes in game rules early                        |
| 3D engine       | Three.js                       | Light, fast on phones, full control                         |
| Build tool      | Vite                           | Instant dev server, small production bundles                |
| Tests           | Vitest + Playwright            | Unit tests for the rules, browser tests for the real game   |
| Art             | Procedural low-poly in code    | No asset licensing, tiny download, easy to recolour         |
| Audio           | Web Audio synthesis in code    | Original sounds with no files and no licences               |
| Save data       | localStorage                   | Works offline, no server needed                             |
| Android app     | Capacitor                      | Wraps the web build into an APK                             |

Architecture rule: **the simulation knows nothing about rendering.** `src/sim` is pure
TypeScript with a fixed time step and a seeded random generator. That makes it deterministic,
testable in Node, and playable by a bot without a browser.

```
src/
  sim/       rules of the game (pure, deterministic, tested)
  levels/    level data, procedural generator, level lookup
  render/    Three.js scene, procedural models, instanced units, effects
  audio/     synthesized sound effects and music
  game/      glues sim + render + input + UI; save data and economy
  ui/        HTML/CSS menus and HUD
tests/       unit tests and the headless playtest
scripts/     balancing bot, screenshots, icon generation
```

## Phase 3: Grey-box prototype ("find the fun")

**Goal:** prove the core loop feels good with cubes and spheres.

1. Launcher slides on a rail; hold to fire units forward.
2. One ×2 gate in the middle of the road.
3. An enemy base with hit points at the far end.
4. Enemies trickle out of the base and walk toward you; units fight 1:1 on contact.
5. Win when the base hits 0; lose when enemies break through.

Exit check: a bot can win level 1 and lose when it stops firing.

## Phase 4: Core systems

1. **Gates:** multiply (×N), add (+N), cursed (−N), moving gates. A unit can use each gate once,
   and its clones inherit that, so no infinite loops.
2. **Obstacles:** spinning blades, sliding saws, solid walls that units flow around.
3. **Enemy director:** steady trickle, timed waves, armoured brutes, boss rushes.
4. **Grandmaster:** charge meter fills as you fire; the giant auto-launches when full.
5. **Multi-stage levels:** destroy a fortress, the launcher rolls forward to the next one.
6. **Performance guard:** a cap on live units so phones stay at 60 fps.

## Phase 5: Content and balance

1. **Data-driven levels.** Levels are plain data, not code, so they're easy to tweak.
2. **20 handmade levels** that each teach one idea (first gate, first moving gate, first cursed
   gate, first obstacle, first two-stage level, boss every 5th level).
3. **Endless levels from 21 on**, generated from a seed with a rising difficulty curve.
4. **Headless balance bot.** It plays every level thousands of times faster than real time.
   Target: early levels winnable with no upgrades, later ones need upgrades or skill.

## Phase 6: Art pass

1. Procedural models: ninja, oni, brute, Grandmaster, dragon launcher, torii gates, fortress,
   castle, cherry trees, lanterns, bamboo fences.
2. Instanced rendering: hundreds of units in a handful of draw calls.
3. Five environment themes: spring, summer, autumn, dusk, night.
4. Readability first: ninjas dark with cyan headbands, oni bright red, gate seals glow.

## Phase 7: Game feel ("juice")

Hit pops, particle bursts, screen shake on big hits, gate flashes, floating "+N" numbers,
fortress crumble, confetti on victory, launcher recoil, haptics on Android.

## Phase 8: Audio

Synthesized launch "fwip", gate chimes that rise in pitch with the multiplier, pops, a deep
gong for the Grandmaster, taiko-and-koto style background loop, win and lose stingers.

## Phase 9: UI, progression and economy

1. Main menu, HUD (level, stage dots, hearts, coins, Grandmaster meter), pause.
2. Results screen with a "lucky lantern" bonus multiplier.
3. Upgrade dojo: fire rate, twin shot, Grandmaster strength, Grandmaster charge, coin bonus.
4. Cosmetics: launcher skins and headband colours.
5. Settings: sound, music, haptics, quality, reset progress.
6. Save system with versioned data.

## Phase 10: Mobile polish and performance

Pixel-ratio caps, quality tiers, object pooling (no garbage-collector hitches), safe-area
insets, portrait layout, pause when the tab is hidden, installable PWA with offline play.

## Phase 11: Testing

1. Unit tests for every rule in `src/sim`.
2. Level validation for all handmade and many generated levels.
3. Headless playtest: the bot must win the early levels.
4. Browser smoke test in Playwright: game loads, no console errors, a level can be played,
   screenshots at phone size.

## Phase 12: Packaging and release

1. README with how to run, build and test.
2. GitHub Actions: deploy the web build to GitHub Pages, and build an Android APK with Capacitor.
3. Push to GitHub when you're ready.

---

## Status

| Phase | State |
|-------|-------|
| 0. Research and concept | Done. The supplied APK was the Uptodown installer, not the game; the design is original. |
| 1. Game design document | Done: [GDD.md](GDD.md) |
| 2. Tech setup | Done: Vite + TypeScript + Three.js + Vitest |
| 3. Grey-box prototype | Done: the sim was built and tested headless before any graphics |
| 4. Core systems | Done: gates (×, +, −, moving), blades, saws, walls, enemy director, brutes, Grandmaster, multi-stage, boss rushes, unit caps |
| 5. Content and balance | Done: 20 handmade levels, endless generator, balance bot, regression tests |
| 6. Art pass | Done: procedural low-poly models, instanced crowds, 5 themes |
| 7. Game feel | Done: particles, puffs, screen shake, recoil, banners, confetti, haptics |
| 8. Audio | Done: synthesized SFX and music |
| 9. UI and progression | Done: menu with live demo, HUD, results with lucky lantern, Dojo, Armory (was Style), Settings, save |
| 10. Mobile polish | Done: quality tiers with auto-downgrade, pooled particles, safe areas, pause on hide, PWA |
| 11. Testing | Done: 76 unit, level, rival and playtest tests; browser e2e flow including a duel; screenshots at 3 screen sizes |
| 12. Packaging | Done: Capacitor Android project, GitHub Actions for CI, Pages and APK releases. On GitHub. |
| 13. Enemy variety and rivals | Done: kitsune runners, shield oni, tengu archers, tanuki bombers; rival clans with an AI launcher and two-way gates; Rival Duel ladder; rebalanced with the bot |
| 14. Version 1.0 | Done, phases A–J of [ROADMAP-1.0.md](ROADMAP-1.0.md): elemental seals, shrines, bosses that fight back, ink brush, Pilgrimage run mode with blessings, ghosts and the daily challenge, woodblock art pass, Journey map, full retune. 128 tests, 22-step browser flow. Log in [DEVLOG.md](DEVLOG.md). |
| 15. Version 1.1 "Armory" | Done, phases K–Q of [ROADMAP-1.1.md](ROADMAP-1.1.md): measured income model and pricing, harder levels (enemy pressure, dearer upgrades, tighter par, anti-stall), 12 heroes, 12 launchers with their own sounds, 8 sashes, 3D Armory showroom with rendered thumbnails, milestones, results nudges. 177 tests, 26-step browser flow. |
| 16. On the phone (1.1.1) | Done: installed web app updates itself (Restart prompt), APK releases that install over each other, install guide in [INSTALL.md](INSTALL.md) |

### Ideas for later

- Real device profiling on a low-end Android phone.
- Achievements.
- Duels: a bot that switches lanes when the centre turns into a stalemate, and a sudden-death
  timer so very even duels end sooner.
- More boss kinds and handmade levels past 20.
