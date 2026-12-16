# Dev log

Newest entries at the bottom. Each entry: what changed, what was learned, decisions made.

## v0.1: first playable

- Built the sim headless first, then graphics. 58 tests.
- Balance bot showed the first numbers were far too easy; fortress HP is now sized from a
  damage-per-second model fitted to bot runs.
- `+N` gates became a stash (fixed total) instead of "+N per ninja", so "+30 vs ×2" is a real
  choice.

## v0.2: enemy variety and rivals

- Kitsune runners, shield oni, tengu archers, tanuki bombers.
- Rival clans: an AI launcher on the fortress wall; gates on those stages work both ways.
- Lesson: in duels the rival's troops never reached a gate, because ninjas are faster and the
  player fires first. Fix: rival troops charge faster (1.8×, 2× in duels) and the rival opens
  fire immediately. The duel front line now sits mid-field.

## v1.0 plan

- Feedback: "every level feels the same". Diagnosis: one decision per level, rules never
  change, nothing to react to, no climax, crowd growth not visible.
- Plan written in [ROADMAP-1.0.md](ROADMAP-1.0.md): quick wins, elemental torii, shrines,
  bosses, ink brush, blessings and Pilgrimage, daily challenge and ghosts, art pass, journey
  map, retune.

## v1.0 build log

**A. Quick wins.** Crowd counter (and a red one over the rival horde), "+N" gate pops (summed
over 0.4 s), 3 stars per level (par = 1.3 × the balance target time), first-time star coins,
camera pulls back as the crowd grows, slow motion when a fortress falls, last stand at 25% HP.
Sliding gates now integrate their own phase so a last stand can speed them up smoothly; both
AIs predict gate positions through one shared helper (`sim/predict.ts`).
Lesson: the last-stand wave was first sized from the level number, which flooded tiny test
fortresses. It is now sized from the fortress's HP and skipped below 100 HP.

**B. Elemental torii.** Seal gates stamp an element bitmask on ninjas; clones inherit it.
Fire splashes, ice freezes (frozen enemies shatter without trading), wind runs faster and
leaps obstacles, thunder chains. Elemental ninjas hit fortresses for +1. Icons are drawn on
canvas (no fonts needed); orbs over heads show each ninja's element mix.

**C. Shrines.** Capture meter pushed by units standing in it; four kinds with player and rival
versions. Blessing modifiers (`Mods`) went into the sim at the same time, since they touch the
same launch code.

**D. Bosses.** Oni Giant (lane slams aimed at your launcher; a hit costs a heart and stuns you),
Storm Dragon (fire sweeps, runner summons), Castle Lord (gate shuffles, rising walls). Phase 2
at 50% HP. The autopilot dodges slams. Level 5 got harder than the no-upgrade bot can handle:
retune in phase I.

**E. Ink brush.** Ink meter (refills 10/s), strokes cost 6 ink per unit of length and are cut
short when ink runs out; ninjas that touch a stroke follow it to its end. Strokes are queued
and applied at the start of a sim step so replays stay exact.

**F. Pilgrimage.** Pure run logic in `game/pilgrimage.ts` (map, nodes, shop, mysteries, rewards)
with 12 tests; blessings fold into sim `Mods`; screens in `ui/pilgrimageUi.ts`. Hearts carry
over, retreating ends the run. First browser pass paid 454 coins for one battle, which made
the shop trivial: run coins are now a quarter of kill coins.

**G. Replays, ghosts, daily.** Recorder stores per-step input (Int16 x, firing bits, strokes):
about 10 KB per minute. First replay test diverged: the recorder rounded the launcher position,
but the live world didn't. Fix: the sim itself quantizes inputs (x to 1/1000, stroke points to
1/100), so live play and replays see identical numbers. Replays are now exact, including the
rival AI, shrines, strokes, bosses and blessings. Ghost = your fastest win, replayed in a
second invisible world; HUD race bars compare fortress damage. Daily = fixed level, seed and
loadout per local date.

**H. Art pass.** Running limbs in the vertex shader (per-vertex swing weights from `part()`,
per-instance stride phase): still one draw call per unit kind. Ink splats where units fall.
Woodblock post-process on High quality: depth-edge ink outlines, paper grain, vignette. Rolling
world via three.js's shared `project_vertex` chunk (plus the sprite shader), with the HUD
projection and brush raycast bent the same way. Winter and bamboo themes, rivers under red
bridges (frozen in winter). Banners sit on a sumi brush stroke.

**I. Journey and retune.** Journey map (chapters of ten, stars per level, replay any beaten
level). Claiming a win now sets `level = max(level, played + 1)`, so a replay never moves
progress; replays pay half. Seals and shrines woven into the handmade levels (fire 4, ice 6,
drum 7, wind 9, mirror 11, brush tip 12, thunder 13, bamboo 14, sage 15, firestorm 16, winter
18...) with first-time tips for each.

Retune findings:
- The Oni Giant was unbeatable: each slam crushed 50–120 ninjas because the stream runs
  straight up the slammed lane, and phase 2's double slams every 3.2 s kept the crowd under 60.
  Now ninjas in a marked lane veer sideways (only the edges escape), a slam on the launcher
  stuns for 1.6 s instead of costing a heart, and phase 2 slams every 4.2 s. A test compares
  kills with and without the scatter.
- Handmade HP rescaled with the bot's suggestions: levels 1–20 land within ~1 s of their target
  time (bosses a little longer).
- The generator underestimated damage by about 2× (seals, shrines). Its model now multiplies by
  1.5, +15% per seal, +10% for a shrine, with the cap applied after; rival stages lost their
  20% HP discount; giant stages get 15% less. Levels 21–50 now land near target.
- Duel HP ignored the layout: a ×2 arena took 117 s, a ×12 one 28 s. HP now scales with the
  best lane, and layouts are re-rolled when the best lane is under ×4 or, at low ranks, too
  strong. The first re-roll gave rank 1 a clean ×2×2×2 lane and the rival's first volley
  arrived eight times bigger and won in 8 s, hence the cap.
- Known: duel rank 11 is a symmetric centre-lane meat grinder; the bot wins it slowly because
  it doesn't switch lanes. Left as is.

**J. QA and release.** 128 unit tests; e2e grew to 22 checks (Journey, replay keeps progress,
brush, daily, Pilgrimage run and retreat); `npm run bench`: 0.1–0.3 ms per sim step on average
and under 2 ms at worst with ~600 units. Docs updated, artifact republished, source zip rebuilt.


## v1.1 "Armory"

Asked for: harder levels, more heroes and launchers to choose from, unlocked with coins, with
the maths checked so everything is actually affordable, and a 3D presentation. Plan in
[ROADMAP-1.1.md](ROADMAP-1.1.md). Image generation (Gemini / Nano Banana) was not used: the game's
art is 3D models built in code, so thumbnails are rendered from those models in the game itself.

**K. Economy.** `scripts/economy.ts measure` plays levels 1–80 and records kill coins per level
(run in four parallel parts, then `merge`); `src/game/incomeData.ts` holds the result. The model:
`(level reward + kills) × Fortune × 2.5 + 20 per new star`. First finding: 1.0 was far too
generous. A whole coin per oni meant late levels paid thousands, and everything was bought by
level 27. Kill bounties dropped to a quarter coin per oni, upgrade base costs doubled, Fortune
went from +10% to +5%, duels and the daily pay more to compensate. `simulateEconomy` runs an
upgrades-only player and a "collector" (30% of each reward to cosmetics), and the tests check
pacing: first item by level 4, no gap over 6 levels between unlocks, everything by 80.

**L. Harder levels.** A `DIFFICULTY` block and `pressureFor(level)` in `sim/config.ts` scale the
trickle, brute cadence, waves and rushes. The first pass multiplied 1.03 per level with no cap,
stacked on the generator's own tier ramp: levels 33, 36 and 45 stalled for 300 s and the rival's
troops snowballed through the two-way gates. Fixes: campaign pressure caps at 1.35, generated
levels sit at 1.2, the rival fire rate isn't scaled, the last stand's slow-down ends after 12 s,
and spawns ease off 8% a second once the fortress has gone 15 s without a hit. Rules tests pin
`pressure: 1` so their exact counts don't move. Handmade HP re-fitted with the bot, generator
`dpsScale` 1.5 → 0.92 (the weaker loadout deals less), par × 1.3 → × 1.2. Duels re-tuned (HP,
rival rate and skill) and layouts with a ×9 centre corridor re-rolled; rank 11's stalemate is
gone (23 s). Ghost storage key bumped: 1.0 ghosts wouldn't replay the same.

**M. Heroes.** `render/heroes.ts`: 12 part-builders sharing legs, arms, eyes, headband and sword
helpers; each uses the swing attribute so it runs, and its Grandmaster is the same model ×2.7
with a scarf. Tests hold each within 1.5× the starter's triangles (the frog was 1.76× until its
spheres were simplified), feet on the ground (the monk's staff poked through it), sash colour
present.

**N. Launchers.** `render/launchers.ts`: a shared cart, then taiko, koi, bamboo, komainu,
lantern, tortoise, thunder ring and phoenix; the dragons reuse the 1.0 model. Each has a muzzle
colour, optional sparks and a voice: nine synthesized launch timbres in `audio.ts`.

**O. Armory.** `render/showroom.ts` is a second scene (dais, torii, blossom trees, lanterns,
petals) the renderer draws instead of the level while the Armory is open. The camera distance
is fitted to the free part of the screen (above the sheet on phones, left of it in landscape),
so the model never hides behind the cards. Thumbnails: each item rendered into a corner of the
main canvas and copied out in the same task, then the frame is repainted. `game/armory.ts` holds
the rules (state of each item, buy/claim/equip, milestones, save repair); `ui/armoryView.ts`
the screen. Locked thumbnails first used an invert filter and came out as grey squares; now
greyscale and darkened.

**P. Polish.** Unlock moment (confetti on the dais, banner, chime, buzz), results nudge toward
the cheapest unowned item, a menu dot for news, launch puffs in each launcher's colour, hero
puffs in each hero's colour. Saves from 1.0 load with the new defaults; unknown ids are dropped
and equipped items must be owned.

**Q. Release.** 177 unit tests, 26-step browser flow (Armory: thumbnails, buy, poor, locked goal,
drag, close). Final playtest: levels 1–50 and duels 1–16 won by the skilled bot with typical
upgrades, 3 seeds each. Docs updated, artifact republished, source zip rebuilt.

## v1.1.1: on your phone

The code is on GitHub now. This release is about playing it on a phone and keeping it up to date.

- **Updates for the installed web app.** The old service worker served everything from cache
  and refreshed it in the background, so a new version only appeared on the second launch and
  old files piled up. Now `dist/sw.js` is written at build time from `src/pwa/sw-template.js`:
  it precaches every file of the build under a cache named after a hash of their contents, drops
  older caches, and waits. `src/pwa/pwa.ts` checks for a new version when the app comes back to
  the foreground (and every 30 minutes), and offers "A new version is ready · Restart" on the
  main menu, never mid-level. A docs-only push gives a byte-identical `sw.js`, so nobody is
  asked to update for nothing. Tested in Chromium: install, offline launch, new build, prompt,
  Restart, old cache gone. The version is shown in Settings.
- **The Android app skips the service worker** (and removes one left behind): its files are in
  the APK, and a cache would serve stale files after an APK update.
- **APK releases.** The Android workflow now signs every build with one fixed debug key
  (`android/app/torii-debug.keystore`, deliberately public) and a version code of run number +
  100, so each APK installs over the last and keeps the save, and publishes it as a GitHub
  Release with a stable `releases/latest/download/torii-rush.apk` link. Not tested here: this
  environment has no Android SDK.
- **Docs.** Short README with screenshots (`npm run readme-shots` retakes them), a phone guide
  in `docs/INSTALL.md`, and the developer details moved to `docs/DEVELOPMENT.md`.
