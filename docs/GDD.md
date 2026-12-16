# Torii Rush: game design document

The exact numbers live in `src/sim/config.ts` and `src/game/economy.ts`. This document explains
the rules and the reasons behind them; where the two disagree, the code wins and this doc gets
updated.

## 1. Pitch

Slide your jade dragon launcher along its rail and hold to fire a stream of ninjas up the road.
Steer them through glowing torii gates that multiply them (×2, ×3, +10), dodge cursed gates and
spinning blades, and flood the oni fortress before its imps break through your line.

- **Genre:** casual crowd-launcher / gate-multiplier.
- **Platform:** mobile web in portrait, installable; Android via Capacitor. Plays on desktop too.
- **Session:** levels last 30 to 90 seconds.

## 2. Core loop

```
Menu → Play level → (fire, multiply, defend) → Fortress destroyed → Coins → Upgrade → Next level
                                     ↘ Line broken → Retry
```

## 3. Controls

| Input              | Touch                       | Mouse                 | Keyboard              |
|--------------------|-----------------------------|-----------------------|-----------------------|
| Move launcher      | Drag left/right (relative)  | Drag                  | ← → or A D            |
| Fire               | Hold finger down            | Hold button           | Hold Space            |
| Pause              | Pause button                | Pause button          | Esc / P               |

Relative drag: the launcher moves by the finger's movement, not to the finger's position, so a
thumb never hides the action.

## 4. The field

- Road width 9 units (x from −4.5 to 4.5). Forward is +z.
- A level has 1 to 3 **stages**. Each stage is a stretch of road, about 30 to 40 units long,
  with the launcher at its start and a fortress at its end.
- Stages sit end to end. Destroying a stage's fortress rolls the launcher forward to the next.

## 5. Units

| Unit             | Team   | HP  | Speed | Radius | Notes                                         |
|------------------|--------|-----|-------|--------|-----------------------------------------------|
| Ninja            | Player | 1   | 6.5   | 0.22   | Fired by the launcher; multiplied by gates    |
| Grandmaster      | Player | 30  | 3.8   | 0.65   | Auto-fires when the meter fills               |
| Oni              | Enemy  | 1   | 2.8   | 0.24   | Trickles out of the fortress                  |
| Oni brute        | Enemy  | 12+ | 2.0   | 0.55   | Armoured; HP rises to 70 in later levels      |
| Kitsune runner   | Enemy  | 1   | 4.6   | 0.22   | Fox spirit; ignores the crowd and dashes for your line |
| Shield oni       | Enemy  | 4   | 2.1   | 0.32   | Blue oni behind a big shield; takes four ninjas |
| Tengu archer     | Enemy  | 2   | 2.4   | 0.26   | Stops at range and shoots an arrow every 1.4 s (range 9) |
| Tanuki bomber    | Enemy  | 1   | 2.5   | 0.28   | When killed, its bomb kills ninjas within 1.5; costs 2 hearts if it breaches |

Behaviour:

- **Player units** run forward. If an enemy is within 2.4 units they steer at it. Near the
  fortress they steer into its front face.
- **Enemies** walk toward the launcher and steer at nearby player units.
- **Combat** is contact-based: when a player unit touches an enemy, each loses HP equal to the
  other's remaining HP (clamped). A ninja and an oni trade 1:1. The Grandmaster plows through
  30 oni. A brute absorbs 12 ninjas.
- **Fortress hits:** a player unit that reaches the fortress deals its remaining HP as damage
  (the Grandmaster deals double) and is consumed.
- Units of the same team push apart gently so crowds spread out instead of stacking.

## 6. Gates (torii)

| Gate       | Seal colour | Effect on each player unit passing through                      |
|------------|-------------|------------------------------------------------------------------|
| ×N         | Cyan        | The unit continues and N−1 clones appear beside it, forever      |
| +N         | Green       | Holds a stash of N ninjas, handing 4 to each unit passing (20 to the Grandmaster); fades when empty |
| −N cursed  | Purple      | The unit is lost. The gate counts down; at 0 the curse breaks    |
| Seal       | Element colour | The unit takes the seal's element (fire, ice, wind, thunder); see §18 |

Why +N is a stash and not "+N per ninja": per-ninja it would just be a bigger multiplier, and
"+3 vs ×2" would be a trick question. As a stash, "+30 now vs ×2 forever" is a real choice.

Rules:

- Each unit can trigger each gate **once**. Clones inherit the "already used" marks of their
  parent, so a crowd can't loop on one gate.
- The **Grandmaster** counts as 5 ninjas at ×N gates: ×3 spawns 10 ninjas. At +N gates it takes
  up to 20 from the stash. It is not itself cloned; a cursed gate takes HP from it, one point per
  count, until either runs out.
- Gates may slide side to side (moving gates).
- Enemies ignore gates.
- A cap on live player units (quality-dependent, about 600) keeps phones fast. At the cap,
  gates stop cloning until units die off.

## 7. Obstacles

| Obstacle   | Behaviour                                                          |
|------------|--------------------------------------------------------------------|
| Spinner    | Rotating blade; any unit it touches is destroyed (brutes lose 3 HP) |
| Saw        | Slides side to side; destroys units it touches                     |
| Wall       | Solid block; units flow around it                                  |

## 8. Enemy director

Each stage defines:

- **Trickle:** every `interval` seconds, spawn `batch` oni at random points on the fortress front.
- **Waves:** at time `t` after the stage starts, spawn `count` oni or brutes at once.
- **Brute cadence:** optionally a brute every `bruteEvery` seconds.
- **Boss fortresses** spawn more, and fire a "rush" wave whenever they lose another 25% of HP.
- **Last stand:** an ordinary fortress (100 HP or more) that drops to 25% HP sounds a gong and
  empties its barracks: one wave of `10 + maxHp / 150` oni (at most 40), after which the trickle
  slows down. It turns the finish into a moment instead of a countdown. The slow-down lasts
  12 s; after that the barracks are back to full strength.
- **Pressure (1.1):** every level has a pressure factor that speeds up the trickle and brute
  cadence and enlarges waves and rushes. Campaign levels 1–3 are at 1.0, then it rises 3% a level
  up to 1.35× (level 15 onward). Generated levels (21+) sit at a flat 1.2×, because the generator
  already ramps its own enemy tiers. Duels run 1.05× plus 2% a rank; the daily is 1.2×, Pilgrimage
  1.15×. A level can override it (`LevelDef.pressure`); the rules tests pin it to 1. The rival's
  fire rate is not scaled: its troops already ride your gates.
- **No stalemates:** if your ninjas haven't hit the fortress for 15 s, enemy spawns (and the
  rival's fire rate) ease off by 8% for every further second, so a level always ends.

## 9. Win and lose

- **Win:** destroy the last stage's fortress.
- **Stars:** one for winning, one for losing no hearts, one for finishing under par
  (par = the level's target time × 1.2). Each star earned for the first time pays 20 coins.
- **Lose:** your line has 3 **hearts**. An oni reaching the line costs 1 heart, a brute costs 2.
- When a stage is cleared, every remaining enemy on that stage poofs and the launcher advances.

## 10. Grandmaster meter

- Every shot from the launcher adds 1 charge. The meter holds 40 (upgrades lower this).
- When full, the next shot is the Grandmaster instead of a ninja.

## 11. Levels

### Data format

```ts
interface LevelDef {
  id: number;
  name: string;
  theme: 'spring' | 'summer' | 'autumn' | 'dusk' | 'night' | 'winter' | 'bamboo';
  boss?: boolean;
  mode?: 'campaign' | 'duel' | 'pilgrimage' | 'daily';
  hearts?: number;                // default 3
  stages: StageDef[];
}
interface StageDef {
  length: number;                 // z distance from launcher to fortress front
  fortress: { hp: number; width: number; kind: 'gatehouse' | 'castle';
              boss?: 'giant' | 'dragon' | 'lord' };
  gates: GateDef[];
  obstacles: ObstacleDef[];
  shrines?: { x: number; z: number; kind: 'drum' | 'lantern' | 'sage' | 'mirror' }[];
  enemies: { interval: number; batch: number; startDelay: number;
             bruteEvery?: number; waves: WaveDef[]; mix?: EnemyMix };
  rival?: RivalDef;               // a rival clan launcher on the wall (§12)
}
interface GateDef { x: number; z: number; w: number; op: 'mul' | 'add' | 'sub' | 'elem'; v: number;
                    elem?: 'fire' | 'ice' | 'wind' | 'thunder';
                    move?: { range: number; speed: number; phase: number } }
```

### Progression

| Levels | What's new                                                                  |
|--------|------------------------------------------------------------------------------|
| 1      | One ×2 gate, slow trickle                                                    |
| 2–3    | Choice between two gates; chained gates                                      |
| 4      | Moving gate; **fire seal**                                                   |
| 5      | **Boss: Oni Giant** (lane slams)                                             |
| 6      | Cursed gates; **ice seal**; **kitsune runners**                              |
| 7      | Spinning blade; **war drum shrine**; **shield oni**                          |
| 8      | **First rival clan** (second stage)                                          |
| 9      | Walls that funnel the crowd; **wind seal** (leap the walls); **tanuki bombers** |
| 10     | **Boss: Storm Dragon** (fire sweeps) at night                                |
| 11     | Saw; **mirror shrine**; **tengu archers**                                     |
| 12     | Trick gates; tip for the **ink brush**                                       |
| 13     | **Thunder seal** between blade rows                                          |
| 14     | Bamboo forest; rival on stage 2                                              |
| 15     | Three stages; **sage shrine**; ice seal                                      |
| 16     | Fire seal first, wind seal last: **firestorm** combo                         |
| 17–19  | Drum shrine against a rival; winter bridge with a thunder seal; lantern shrine |
| 20     | **Boss: Castle Lord**, three-stage siege, rival clan on the final castle     |
| 21+    | Generated from a seed: seals, shrines, rivals and elites grow more common; every 5th level is a boss (giant, dragon, lord in turn) |

The **Journey** map (tap the level chip on the menu) shows the campaign in chapters of ten with
the stars won on each level. Any beaten level can be replayed for stars; a replayed level pays
half the level reward and never moves your progress.

The first time a level brings a new kind of foe, seal, shrine, boss or the brush, a banner
introduces it after the intro.

## 12. Rival clans and Rival Duels

**Rival clans** have their own launcher: an oni-mask cannon riding a rail on their fortress wall,
steered by an AI (`src/sim/rival.ts`). It fires oni (and, later, elites) at you, and sends a
**warlord** (a big brute) every time its own meter fills. On rival stages the gates carry red
bands: they work **both ways**, so the rival's troops are multiplied, handed stash ninjas, or
cursed exactly like yours. Rival troops charge faster than normal oni (1.8×, 2× in duels).

The rival AI plays the same game from the other end:
- scores every lane by the gates its oni will cross, predicting where sliding gates will be;
- avoids lanes full of your ninjas, so its troops survive the trip;
- swings over to defend when your ninjas (especially the Grandmaster) reach its wall;
- `skill` (0..1) sets its reaction time, aim error and how often it pauses.

**Rival Duel** (menu button) is a separate ladder: one symmetric arena, 10 hearts, a rival clan
that opens fire the moment you do. Gates are mirrored so both sides meet the same gates first.
Each rank's rival fires faster, aims better and sends tougher troops. Winning pays
`100 + 30 × rank` plus kills, with the lucky lantern; your rank goes up by one.

Duel balance (bot playtests, `npm run playtest -- 1 16 3 --duels`): with the upgrades a typical
player has by campaign level 2×rank, a skilled player wins every rank 1–16 (1.1); a casual one
wins some; with no upgrades only the first few ranks are winnable. Duel layouts whose centre
lane stacks to ×9 or more are re-rolled, because the rival rides that lane too.

## 13. Economy

- Coins: a quarter coin per oni, half per elite (runner, shield, archer, bomber), 1.25 per brute
  (rounded down at the end), plus a level reward of `30 + 10 × level` on a win. Late levels throw
  thousands of oni, so a whole coin each made everything affordable by level 27.
- Kill coins are kept even on a loss, so a stuck player can still buy upgrades.
- **Lucky lantern:** after a win a needle sweeps across ×2, ×3, ×5, ×3, ×2 slots; tap to stop it
  and multiply the reward (about ×2.5 for a casual tap). Or take ×1 and move on.
- Each star earned for the first time pays 20 coins; the first daily win each day pays 300.
- Coins buy upgrades (the Dojo) and Armory items (§24).

### Upgrades (the Dojo)

| Upgrade            | Effect per level                      | Max | Base cost |
|--------------------|----------------------------------------|-----|-----------|
| Rapid launch       | +0.6 shots per second (base 6)         | 10  | 160       |
| Twin shot          | +6% chance to launch two ninjas        | 10  | 200       |
| Grandmaster might  | +8 Grandmaster HP                      | 10  | 120       |
| Focus              | −3 charge needed for the Grandmaster   | 8   | 180       |
| Fortune            | +5% coins                              | 10  | 240       |

Cost of the next level: `base × 1.6^level`, rounded to 5. Maxing everything costs 143,320
coins. Base costs doubled and Fortune halved in 1.1, so upgrades arrive more slowly and the
levels stay harder for longer (§17).

### Cosmetics

See the Armory (§24).

## 14. Art direction

- Bright, chunky low-poly, flat shading, soft fog. Built from primitives in code.
- On High quality a woodblock-print pass adds ink outlines (from depth edges), paper grain and a
  vignette; the world curves away over the horizon; fallen units leave ink splats.
- Units run: limbs swing in the vertex shader (one draw call per unit kind, still).
- Seven places: spring blossom, summer, autumn maple, dusk, night, winter (frozen rivers) and a
  bamboo forest.
- Readability rules: player units dark navy with a bright headband; enemies saturated red;
  positive gate seals cyan, cursed seals purple; fortress HP shown big above it.
- Themes change sky, fog, ground, foliage and lantern glow.

## 15. Audio direction

Synthesized in Web Audio, nothing sampled: short airy launch sounds, gate chimes on a pentatonic
scale whose pitch rises with the multiplier, soft pops, wooden thuds on fortress hits, a deep gong
for the Grandmaster, a taiko-and-pluck background loop. Sounds are rate-limited so 300 pops a
second don't turn into noise.

## 16. Technical targets

- 60 fps on a mid-range phone with 600 units on screen.
- First load under 1 MB of JavaScript, gzip.
- Works offline once loaded.

## 17. Balancing method

1. A headless bot plays each level (`npm run playtest`). It aims for the best lane, predicting
   where moving gates will be, and swings over to defend when oni get close.
2. Each level is run with no upgrades and with the upgrades a typical player would own by then
   (`typicalUpgradesAt` in `src/game/economy.ts`), at full skill and at 60% skill.
3. Fortress HP of the handmade levels was scaled until a skilled, typically-upgraded player
   finishes in a target time: about 16 s for level 1, rising to about 70 s for level 20.
   "Typical upgrades" come from the income model (§24), so making upgrades dearer automatically
   makes every level's balance target a weaker player.
4. Generated levels size fortress HP from a damage-per-second model fitted to bot runs:
   `dps ≈ shotRate × (0.5 × bestLaneMultiplier + 6) × 0.92 × (1 + 0.15 per seal + 0.1 for a shrine)`,
   capped at 350; giant boss stages get 15% less. (The factor was 1.5 in 1.0; it fell when
   upgrades got dearer, because the same seconds now buy a smaller loadout.)
5. Duels size HP from the arena's best lane, and re-roll layouts whose lanes are too weak (slow,
   flat duels) or, at low ranks, too strong (the rival rides them too).
6. Results at the time of writing (1.1, 3 seeds per level): every campaign level from 1 to 50 is
   won by the skilled bot with typical upgrades, mostly near its target time (a few generated
   levels in the 40s run to 80–100 s). The casual bot with typical upgrades loses now and then
   (levels 17, 30 and 45 in one of three runs). A skilled player without upgrades starts losing
   at level 15. Duels 1–16 are all won by the skilled bot with the expected upgrades.
   In 1.0, without upgrades a skilled player only started losing around level 13 with far cheaper
   upgrades, and nothing in the casual runs was lost.
7. `tests/levels.test.ts` replays a sample of levels so balance regressions fail the tests.
8. `npm run bench` times the sim step on the most crowded levels: about 0.3 ms on average and
   under 2 ms at worst with 600 units, on a laptop CPU.

## 18. Elemental seals

A seal is a gate that doesn't change numbers: every ninja through it takes its element, and
clones inherit it. Elements stack, so two seals in a row make a combination.

| Element | Effect                                                                 |
|---------|------------------------------------------------------------------------|
| Fire    | Each hit splashes damage onto oni nearby                              |
| Ice     | Each hit freezes oni nearby; frozen oni shatter without trading a ninja |
| Wind    | Runs 25% faster and leaps over walls, blades and saws                 |
| Thunder | Each hit chains lightning to 3 more oni                               |
| Fire + Wind | **Firestorm:** a much bigger splash                               |
| Ice + Thunder | **Frost chain:** the lightning freezes what it hits             |

Elemental ninjas hit fortresses for +1. Enemies (including rival troops) ignore seals.

## 19. Shrines

A shrine is a circle on the road. Units standing in it push its capture meter toward their side;
once it's full, that side gets the shrine's power, and it can be taken back.

| Shrine  | For you                       | For the oni / rival                     |
|---------|-------------------------------|------------------------------------------|
| Drum    | Rapid fire for 8 s            | Rival fires faster (or more oni pour out) |
| Lantern | Win back a heart              | Fortress heals 10%                       |
| Sage    | Grandmaster ready at once     | A warlord (or a brute) marches out       |
| Mirror  | Next 30 shots fire twins      | Rival's next 30 shots fire twins         |

## 20. Bosses

Every 5th level ends in a boss that fights back on a timer. At half HP it enters phase 2: it
summons oni and attacks more often.

- **Oni Giant:** marks a lane (red) aimed at your launcher, then slams it 1.2 s later. Ninjas in
  the lane try to scatter sideways, but the core of the stream is crushed. If the launcher is
  still in the lane, it is stunned for 1.6 s. Phase 2 adds a second, later slam beside the first.
- **Storm Dragon:** breathes fire across a band of the road (orange warning, then a column of
  flame sweeps across), and between breaths summons kitsune runners.
- **Castle Lord:** shuffles the positions of your gates, and raises stone walls on the road.

## 21. Ink brush

Tap the brush (or press B) and draw on the road. Ninjas that touch a stroke follow it to its
end, so you can lead a stream around a blade or into a gate the launcher can't line up with.
Strokes cost ink (6 per unit of length); the ink meter holds 100 and refills at 10 per second.
At most 3 strokes at once; each fades after 6 s.

## 22. Pilgrimage (run mode)

A run is a map of 8 rows of nodes with branching paths, like a pilgrimage up a mountain:
battles, elite battles, shrines (rest or pray for a blessing), shops, mysteries, and a final
boss. Hearts carry over between battles (5 to start). Battles pay run coins (a quarter of kill
coins) to spend in shops. Retreating from a battle ends the run.

**Blessings** (14) change the rules for the rest of the run: Twin Seals (+1 ninja at every ×
gate), Swift Sandals, Volley, Stone Wall (+2 max hearts), Shrine Keeper, Badger Ward, Deep
Inkwell, Golden Path, Restless Spirits (fallen ninjas may rise), Ember/Frost/Gale/Storm Soul
(every ninja launches with that element) and Grand Focus. Rare blessings are offered less often.

End of run: `250 + 25 × runNumber` coins for a win, plus run coins (half if lost) and 15 per
battle won, all ×1.5 with Golden Path.

## 23. Daily challenge, ghosts and replays

- **Daily:** one generated level per local date, the same for everyone, with a fixed seed and a
  fixed loadout (the upgrades of a typical level-20 player), so only skill counts. The first win
  each day pays 300 coins; the result can be copied to share.
- **Replays:** the sim is deterministic, and it quantizes inputs itself (launcher position to
  1/1000, brush points to 1/100), so a recording of per-step inputs replays a level exactly.
- **Ghosts:** your fastest win on each level (up to 30 levels) is kept and raced: a second,
  invisible world replays it, and two bars in the HUD compare fortress damage. Ghosts recorded
  in 1.0 are dropped in 1.1 (new storage key), because the pressure changes mean they would no
  longer replay the same way.

## 24. The Armory and the economy (1.1)

The Armory (menu button) replaces 1.0's "Style" sheet. It is a 3D showroom: your pick stands on
a wooden dais under a torii, between blossom trees and stone lanterns, with petals falling.
Drag to turn it; tap to fire the launcher (each design has its own sound) or to spin the hero
squad. Below the stage, three tabs (Heroes, Launchers, Sashes) hold cards with thumbnails
rendered from the real in-game models, and a detail panel whose button says exactly where you
stand: **Equipped**, **Equip**, **Claim** (a milestone reached), **Buy ◎ N**, **Need N more**
(with a progress bar), or the milestone and your progress toward it (such as 31/45 stars).
Everything is cosmetic: no item changes the rules, so balance, ghosts and the daily stay fair.

- **12 heroes:** Shadow Ninja (starter), Kunoichi, Ronin, Warrior Monk, Frog Ninja, Snow Ninja,
  Panda Brawler, Karakuri, Lantern Spirit, Ghost Ninja, Shogun, Celestial. Each is its own model
  with running limbs, within 1.5× the starter's triangles, and its Grandmaster is the same hero
  scaled up with a scarf. The sash colour goes on each hero's band, belt or trim.
- **12 launchers:** Jade, Crimson, Gold and Shadow Dragons; Taiko Cannon, Koi Cannon, Bamboo
  Rockets, Komainu, Lantern Cannon, Black Tortoise, Thunder Ring and Phoenix. Each has its own
  muzzle colour, launch puff and launch sound.
- **8 sashes:** Cyan (starter), Lime, Violet, Gold, Persimmon, Sakura, Snow, Jade.
- **Milestone items** can't be bought: Lantern Spirit (win a Pilgrimage), Ghost Ninja (45 stars),
  Shogun (win duel rank 8), Black Tortoise (beat level 30). When one is reached a banner says
  so and the menu button shows a red dot until it is claimed.
- Results screens nudge toward the cheapest item you don't own: "is yours for N coins" or
  "in N more coins".

### Can a player afford it? (`npm run economy`)

The income model is measured, not guessed: bot runs record the kill coins of every level 1–80
(`scripts/economy.ts measure`, saved in `src/game/incomeData.ts`). A level then earns
`(level reward + kill coins) × Fortune × 2.5 (lantern) + 20 × new stars`. Campaign only: dailies,
duels and Pilgrimage are extra.

Two players are simulated. The **upgrades-only** player spends everything on the Dojo and maxes
it at level 61. The **collector** puts 30% of every reward into the Armory (cheapest item first)
and the rest into upgrades; they own every coin item by level 76 and max upgrades at 72.

| Rarity    | Price (coins)  | Collector gets it around | Saving only for it |
|-----------|----------------|--------------------------|--------------------|
| Common    | 250–1,100      | levels 4–27              | levels 1–4         |
| Rare      | 1,500–3,800    | levels 30–53             | levels 5–10        |
| Epic      | 5,000–6,500    | levels 56–61             | levels 11–13       |
| Legendary | 10,000–20,000  | levels 67–76             | levels 16–23       |

All coin items together cost 85,800. Tests (`tests/economy.test.ts`) keep prices inside each
rarity's band, make the first item affordable within four levels, keep the gap between one
unlock and the next to six levels at most, and check the whole Armory is affordable by level 80.

