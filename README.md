# Torii Rush

An original 3D crowd-launcher game. Slide your launcher along its rail, hold to fire a stream of
ninjas, steer them through torii gates that multiply them, and storm the oni fortress before its
imps break through your line.

Runs in any modern browser on phone or desktop, installs as an app (PWA), and packages as an
Android APK with Capacitor. Everything is made in code: models, textures, music and sound.

## Play

```bash
npm install
```

```bash
npm run dev
```

Open the printed address. On a phone on the same Wi-Fi, use the "Network" address.

- **Touch:** hold anywhere to launch, drag left/right to aim.
- **Mouse:** hold the button and drag.
- **Keyboard:** ← → or A D to move, hold Space to launch, Esc to pause.

## What's in the game

**Modes**

- **Campaign:** 20 handmade levels, then endless generated levels (every level number always
  produces the same level). Each early level introduces one idea. The **Journey** map (tap the
  level chip) shows chapters of ten with your stars; replay any beaten level. Up to 3 stars per
  level: win, lose no hearts, beat par.
- **Pilgrimage:** a roguelite run across a branching map of battles, elite fights, shrines,
  shops and mysteries, ending in a boss. Pick up blessings that bend the rules (every ninja
  launches with fire, fallen ninjas rise again, +1 ninja at every gate...). Hearts carry over.
- **Rival Duel:** a ladder of one-on-one battles against rival clans whose AI launcher fires
  back. 10 hearts, mirrored gates, two shrines to fight over.
- **Daily challenge:** one level a day, the same for everyone, with a fixed loadout. Copy your
  result to share it.

**On the road**

- **Gates:** ×N multiplies every ninja that passes; +N hands out N ninjas in total, then fades;
  cursed −N swallows N ninjas, then breaks. Gates can slide.
- **Elemental seals:** fire (splash), ice (freeze and shatter), wind (faster, leaps walls and
  blades), thunder (chain lightning). They stack: fire + wind is a firestorm, ice + thunder a
  frost chain.
- **Shrines:** stand ninjas in the circle to capture it: war drum (rapid fire), lantern (a
  heart back), sage (instant Grandmaster), mirror (twin shots). The enemy can take them too.
- **Ink brush:** draw a path on the road and your ninjas follow it.
- **Hazards:** spinning blades, sliding saws, stone walls.

**Enemies**

- Oni imps trickle and swarm out of the fortress; armoured brutes take many hits and cost 2
  hearts. Later: kitsune runners (fast), shield oni (four hits), tengu archers (shoot from range)
  and tanuki bombers (explode when they fall). Fortresses make a **last stand** at 25% HP.
- **Rival clans:** some fortresses have their own AI-driven cannon on the wall that fires back,
  sends a warlord when its meter fills, and uses the red-banded gates too.
- **Bosses** every 5th level fight back: the Oni Giant slams lanes, the Storm Dragon sweeps
  fire across the road, the Castle Lord shuffles your gates and raises walls.

**Everything else**

- **Grandmaster:** every launch charges the meter; when full, a giant ninja launches. It splits
  into ninjas at gates and hits fortresses for double.
- **Multi-stage levels:** knock down a fortress and the launcher rolls on to the next one.
- **Ghosts:** your fastest win on a level is replayed as a ghost you race against.
- **Progression:** coins, a "lucky lantern" bonus multiplier and five upgrades in the Dojo.
- **Armory (1.1):** a 3D showroom where you turn, test-fire and buy looks. 12 heroes (Kunoichi,
  Ronin, Warrior Monk, Frog Ninja, Panda Brawler, Karakuri, Ghost Ninja, Shogun, Celestial...),
  12 launchers (four dragons, Taiko and Koi Cannons, Bamboo Rockets, Komainu, Lantern Cannon,
  Black Tortoise, Thunder Ring, Phoenix), each with its own launch sound, and 8 sash colours.
  Most cost coins; four are earned by milestones. Prices come from a measured income model, so a
  player who spends some of each reward on looks owns the whole Armory around level 76.
- **Seven places:** spring blossom, summer, autumn maple, dusk, night, winter and bamboo forest.
  On High quality, a woodblock-print look with ink outlines and paper grain.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and build to `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Unit tests, level validation and bot playtests (Vitest) |
| `npm run playtest -- 1 40 3` | Balance report: the bot plays levels 1–40, 3 seeds each |
| `npm run playtest -- 1 16 3 --duels` | Balance report for Rival Duel ranks 1–16 |
| `npm run bench` | Times the simulation step on the most crowded levels |
| `npm run economy` | Income model: what a typical player earns, and when each Armory item is affordable |
| `npm run e2e -- http://127.0.0.1:5173/ screenshots` | Browser test of the whole UI flow (needs Playwright) |
| `npm run shots -- http://127.0.0.1:5173/ screenshots 5:12 10:15` | Screenshot levels with the autopilot playing |
| `npm run icons` | Regenerate web and Android icons from the SVG |
| `npm run android:sync` | Build and copy into the Android project |
| `npm run android:open` | Open the Android project in Android Studio |

The browser scripts need Playwright: `npm i -D playwright`, then `npx playwright install chromium`.

Developer URL switches: `?level=12` plays level 12 directly without touching your save,
`?duel=5` plays Rival Duel rank 5, and `&bot=1` lets the autopilot play either.

## Android app

Needs Node 24+, JDK 21 and the Android SDK (Android Studio installs it).

```bash
npm run android:sync
```

```bash
npm run android:open
```

Then press Run in Android Studio. Or let GitHub build it: the **Android APK** workflow
(Actions tab → Run workflow, or push a tag like `v0.1.0`) uploads `app-debug.apk` to the run.

## Publishing on GitHub Pages

Push to `main`, then in the repository go to Settings → Pages → Source and pick
**GitHub Actions**. The **Deploy to GitHub Pages** workflow publishes `dist/` on every push.

## How it's built

```
src/
  sim/      the rules: units, gates, elements, shrines, bosses, ink, combat, rival AI (pure TypeScript, deterministic)
  levels/   level data, endless generator, Rival Duel generator, validation, lane analysis
  render/   Three.js scene, procedural models, instanced crowds, effects, camera
  audio/    Web Audio synth: sound effects and a taiko/koto music loop
  game/     game loop, input, save data, economy, Armory catalogue, Pilgrimage runs, blessings, replays and ghosts
  ui/       menus, HUD, Journey map, results, Dojo, Armory, Settings, Pilgrimage screens
tests/      Vitest suites
scripts/    playtest bot, browser test, screenshots, icon generation
docs/       PLAN.md (first plan), ROADMAP-1.0.md and ROADMAP-1.1.md (version plans), DEVLOG.md (build log), GDD.md (design)
```

The simulation runs at a fixed 60 Hz and knows nothing about drawing, so the same code runs in
the browser, in the unit tests, and in the headless balance bot. Level difficulty was tuned by
letting the bot play every level many times and adjusting fortress HP until levels hit their
target length.

Because the simulation is deterministic and quantizes its own inputs, a list of per-step inputs
replays a level exactly: that is how ghosts work.

See [docs/GDD.md](docs/GDD.md) for the full rules and numbers, [docs/ROADMAP-1.0.md](docs/ROADMAP-1.0.md)
and [docs/ROADMAP-1.1.md](docs/ROADMAP-1.1.md) for how each version was planned and
[docs/DEVLOG.md](docs/DEVLOG.md) for what happened along the way.
