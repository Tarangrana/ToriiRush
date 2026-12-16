# Torii Rush 1.0: roadmap

Goal: turn the prototype into a full game that plays differently every time. Version 0.2 had one
real decision per level (aim at the biggest number and hold). 1.0 adds decisions, reactions,
build variety, climaxes and replay value, then gives the whole thing a distinctive look.

Every feature below follows the same rules as the rest of the code:

- **Rules live in `src/sim`**, deterministic and testable headless. Nothing in the sim touches
  the DOM, Three.js or `Math.random`.
- **Every rule gets unit tests**; every content change gets a bot playtest.
- **The build stays green** after each phase: type check, tests, browser smoke test.

Progress and decisions are logged in [DEVLOG.md](DEVLOG.md).

**Status: all ten phases (A–J) are done.**

---

## Phase A: Quick wins (feel)

| Feature | Rules | Done when |
|---|---|---|
| Crowd counter | A number floats above the middle of your crowd, bumping when it grows | Visible in play, follows the crowd |
| Gate pops | "+N" floats up from a gate, summing clones over 0.4 s | Pops appear at gates |
| Stars | 1 star for winning, 1 for losing no hearts, 1 for finishing under par time. Par comes from the same target-time model the balance bot uses. Best stars per level are saved | Results show stars; menu shows total |
| Living camera | Pulls back up to 25% as the crowd grows; slow motion (0.3×, 0.8 s) when a fortress or boss falls | Visible in play |
| Last stand | When a fortress drops to 25% HP: its trickle doubles, it sends a final wave (10 + level/2), and sliding gates speed up 60%. Banner "Last stand!" | Unit test + visible |

## Phase B: Elemental torii (signature mechanic)

New gate op `elem` with one of four elements. Passing ninjas gain the element (elements stack
as a bitmask; clones inherit them). Effects trigger when an elemental ninja hits an enemy:

| Element | Effect |
|---|---|
| Fire | Splash: 1 damage to every enemy within 0.9 (1.5 with Wind: "firestorm") |
| Ice | Freezes enemies within 1.0 for 1.5 s (frozen units stand still and can't fight back for that time) |
| Wind | Ninja runs 25% faster and leaps over blades, saws and walls (ignores obstacles) |
| Thunder | Chains to up to 3 more enemies within 2.5 for 1 damage each (frozen too, with Ice: "frostbolt") |

- Elemental ninjas also hit fortresses and bosses for +1.
- Enemies ignore element gates. Two-way rival stages: rival troops pass through without effect.
- Label: an element icon drawn on the seal; panel tinted in the element's colour.
- Ninjas show their element with a small glowing orb above the head.
- Bot and rival AI value element gates (×1.4 each) when picking lanes.

## Phase C: Shrines (map control)

A shrine sits on the road (radius 1.3). Units standing in it push a capture meter: each player
unit adds, each enemy subtracts, 0.05 per unit per second. At +1 the player owns it and gets the
reward once; at −1 the enemy does. Kinds:

| Shrine | Reward |
|---|---|
| War drum | Fire rate ×1.6 for 8 s |
| Spirit lantern | +1 heart (up to max) |
| Sage stone | Grandmaster meter filled |
| Fox mirror | Next 30 launches are twins |

Enemy captures (rival stages and duels): the rival gets the same kind of boost. Shrines are placed
off the best gate lanes so taking them is a choice.

## Phase D: Bosses that fight back

Boss stages replace the fortress with a boss (same HP rules: units that reach it deal damage).
Each boss telegraphs attacks with a red marking on the road before striking. Phase 2 at 50% HP
attacks faster.

| Boss | Attacks |
|---|---|
| Oni Giant (Ōkami-no-Oni) | **Club slam**: a lane 2.6 wide is marked for 1.2 s, then every ninja in it dies; if your launcher is in it, you lose a heart and can't fire for 1 s |
| Storm Dragon | **Breath sweep**: a 2-wide band sweeps across the road over 2 s at mid-field, burning ninjas. **Summon**: drops a wave of runners |
| Castle Lord | **Shuffle**: spins all gates of the stage to new positions (1 s warning). **Wall**: raises a stone wall across part of the road for 5 s |

Bosses appear at the end of every 5th level and as Pilgrimage finales.

## Phase E: Ink brush

- Ink meter (0..100, +10/s). Brush button in the HUD.
- Tap the brush, then drag on the road: you paint a stroke (screen ray → road). While painting,
  the launcher keeps firing on its own.
- Ninjas that touch a stroke follow it from start to end, then carry on. Stroke lasts 6 s.
- Cost: 6 ink per unit of length; at most 3 strokes at once. Strokes are part of the sim input
  so replays and ghosts reproduce them exactly.

## Phase F: Blessings and Pilgrimage (run mode)

**Blessings** are run modifiers the sim understands (`Mods`):

| Blessing | Effect |
|---|---|
| Twin Seals | Every ×gate gives one extra ninja |
| Restless Spirits | Fallen ninjas have a 15% chance to rise again as a ghost ninja |
| Swift Sandals | Ninjas +20% speed |
| Ember / Frost / Gale / Storm Soul | Ninjas start with that element |
| Grand Focus | Grandmaster every 25 shots |
| Volley | +20% twin shot chance |
| Stone Wall | +2 max hearts |
| Shrine Keeper | Shrines capture twice as fast |
| Badger Ward | Tanuki blasts hurt nothing |
| Deep Inkwell | Ink refills twice as fast |
| Golden Path | +50% coins this run |

**Pilgrimage**: a map of 8 rows with branching paths. Node types: battle, elite (rival or elites,
better blessing), shrine (free blessing or heal), shop (spend run coins), mystery (random
event), boss (final row). Hearts carry over between battles (start with 5). After each fight,
pick 1 of 3 blessings. Finishing pays a large coin reward; losing pays part of it. Runs are
seeded and saved so you can resume.

## Phase G: Daily challenge and ghosts

- **Recorder**: every sim step's input (launcher target, firing, strokes) is recorded and
  compressed. With the seed and loadout, a recording replays exactly (the sim is deterministic).
- **Ghost**: when you replay a level you have beaten, your best run plays in a second,
  invisible world. Its launcher shows as a translucent outline, and a bar compares its progress
  with yours.
- **Daily challenge**: one generated level per calendar day, same for everyone, with a fixed
  loadout so it is fair. Best time and stars per day; a Copy button shares the result as text.
- Online leaderboards need a server and are out of scope for 1.0 (noted for later).

## Phase H: Look and feel (art pass 2)

| Item | Approach |
|---|---|
| Woodblock look | Post-process pass: depth-based ink outlines, paper grain, soft vignette (high quality only) |
| Ink splashes | Deaths leave flat ink splats on the road that fade, plus a few droplets |
| Running animation | Per-vertex limb weights swung in the vertex shader (one instanced mesh per kind still) |
| Rolling world | Gentle downward curve toward the horizon, via a shared shader chunk |
| New places | Winter and bamboo-forest themes; rivers with bridges across the road |
| Element and boss effects | Lightning arcs, frost crystals, flame bursts, telegraph markings |
| UI | Brush-stroke banners and buttons, star display, journey map |

## Phase I: Structure and content

- **Journey map** for the campaign: chapters of 10 levels, each with stars; replay any level.
- Campaign levels introduce one idea each: fire gate (4), ice (6), shrine (7), wind (9), boss
  (10), brush (12), thunder (13), elements combine (16)…
- Generator uses all mechanics with rising frequency.
- Duels gain shrines and elements.
- First-time tips for each mechanic.
- Retune all handmade levels and the generator with the bot.

## Phase J: Quality, docs, release

- Tests for every system; playtests; browser flows for Pilgrimage, Daily and the brush.
- Performance check of the sim step at maximum crowd.
- Update GDD, README, PLAN; republish the playable page; new source zip.

---

## Order and checkpoints

A → B → C → D → E → F → G → H → I → J. After each phase: type check, all tests, a browser
screenshot of the new feature, a DEVLOG entry.
