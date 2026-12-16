# Developing Torii Rush

## Run it locally

Needs Node 22 or newer.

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

Developer URL switches: `?level=12` plays level 12 directly without touching your save,
`?duel=5` plays Rival Duel rank 5, and `&bot=1` lets the autopilot play either.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Dev server with hot reload |
| `npm run build` | Type-check and build to `dist/` (including the offline service worker) |
| `npm run preview` | Serve the production build |
| `npm test` | Unit tests, level validation and bot playtests (Vitest) |
| `npm run playtest -- 1 40 3` | Balance report: the bot plays levels 1–40, 3 seeds each |
| `npm run playtest -- 1 16 3 --duels` | Balance report for Rival Duel ranks 1–16 |
| `npm run economy` | Income model: what a typical player earns, and when each Armory item is affordable |
| `npm run bench` | Times the simulation step on the most crowded levels |
| `npm run e2e -- http://127.0.0.1:5173/ screenshots` | Browser test of the whole UI flow |
| `npm run shots -- http://127.0.0.1:5173/ screenshots 5:12 10:15` | Screenshot levels with the autopilot playing |
| `npm run readme-shots -- http://localhost:4173/ docs/screenshots` | Retake the README screenshots (run `npm run build` and `npx vite preview --port 4173` first) |
| `npm run icons` | Regenerate web and Android icons from the SVG |
| `npm run android:sync` | Build and copy into the Android project |
| `npm run android:open` | Open the Android project in Android Studio |

The browser scripts need Playwright: `npm i -D playwright`, then `npx playwright install chromium`.

## Releasing an update

1. Change the game, run `npm test`, and raise `version` in `package.json` (1.1.1 → 1.1.2).
   The version shows at the bottom of Settings, so you can see which one a phone is running.
2. Commit and push to `main`.
3. GitHub Actions does the rest:
   - **CI** type-checks, tests and builds.
   - **Deploy to GitHub Pages** publishes the game. Installed copies on phones pick it up the
     next time they're opened and offer "A new version is ready · Restart".
   - For the Android APK, run **Android APK** from the Actions tab (or push a tag like
     `v1.1.2`). It publishes a new GitHub Release; see [INSTALL.md](INSTALL.md).

A push that doesn't change the game (only docs, say) rebuilds the site but produces a
byte-identical `sw.js`, so phones are not asked to update.

## How offline play and updates work

`src/pwa/sw-template.js` becomes `dist/sw.js` at build time (the `serviceWorker` plugin in
`vite.config.ts`): it lists every file of the build and names its cache after a hash of their
contents. The browser installs a new worker in the background whenever `sw.js` changes;
`src/pwa/pwa.ts` then shows the Restart prompt on the main menu (never mid-level). Saves live in
`localStorage`, which updates never touch. The Android app doesn't use the service worker: its
files are inside the APK.

## Android app (local build)

Needs Node 24+, JDK 21 and the Android SDK (Android Studio installs it).

```bash
npm run android:sync
```

```bash
npm run android:open
```

Then press Run in Android Studio. Builds are signed with `android/app/torii-debug.keystore`, a
debug key kept in the repo on purpose so every build can install over the last one. It is not a
secret; don't use it for a Play Store release.

## How it's built

```
src/
  sim/      the rules: units, gates, elements, shrines, bosses, ink, combat, rival AI (pure TypeScript, deterministic)
  levels/   level data, endless generator, Rival Duel generator, validation, lane analysis
  render/   Three.js scene, procedural models (heroes, launchers), instanced crowds, effects, Armory showroom
  audio/    Web Audio synth: sound effects, launcher voices and a taiko/koto music loop
  game/     game loop, input, save data, economy, Armory catalogue, Pilgrimage runs, blessings, replays and ghosts
  ui/       menus, HUD, Journey map, results, Dojo, Armory, Settings, Pilgrimage screens
  pwa/      offline cache and update prompt for the installed app
tests/      Vitest suites
scripts/    playtest bot, economy model, browser test, screenshots, icon generation
docs/       design (GDD.md), plans (PLAN.md, ROADMAP-1.0.md, ROADMAP-1.1.md), build log (DEVLOG.md)
```

The simulation runs at a fixed 60 Hz and knows nothing about drawing, so the same code runs in
the browser, in the unit tests, and in the headless balance bot. Level difficulty was tuned by
letting the bot play every level many times and adjusting fortress HP until levels hit their
target length. Because the simulation is deterministic and quantizes its own inputs, a list of
per-step inputs replays a level exactly: that is how ghosts work.
