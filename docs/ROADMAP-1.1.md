# Torii Rush 1.1 "Armory": roadmap

Asked for: levels a bit harder; more heroes (ninja designs) and more launchers (cannon designs)
to choose from; unlocked with coins, with the maths checked so everything is actually
affordable; a proper 3D presentation; polish; rebuild.

Same rules as 1.0: game rules stay in `src/sim` and are deterministic; every system gets tests;
every content change gets a bot playtest; type check, tests and a browser run stay green after
each phase. Progress goes into [DEVLOG.md](DEVLOG.md).

**Image generation (Gemini / Nano Banana):** not used. Everything in the game is a 3D model
built in code, and a picture can't become a model. Shop thumbnails are rendered from the real
models inside the game, so they always match the look. (There's also no Gemini key in this
environment.)

---

## Phase K: Economy model ("can I afford it?")

The question: with the coins a real player earns, when can they afford each item, and do
upgrades and cosmetics fight over the same coins in a fair way?

- `scripts/economy.ts`: plays levels 1–80 with the bot at casual skill (0.7) using the upgrades
  the simulated player actually owns, and records the coins each level pays: level reward ×
  the lucky lantern's average, kill coins, Fortune, first-time stars. Side income is modelled
  separately (a daily win every 3 levels, a duel every 2 levels) and reported both with and
  without it.
- Two spending strategies, simulated side by side:
  - **Upgrades only:** always buy the cheapest upgrade.
  - **Collector:** keep upgrades on the typical schedule, spend the rest on the next item on a
    wish list (cheapest first).
- Output: coins earned by level, the level each item becomes affordable, and the level all
  upgrades are maxed.
- Pacing targets (checked by `tests/economy.test.ts` with a fitted income formula, so price
  changes that break pacing fail the build):
  - First new hero affordable by level 4.
  - A new item about every 3 levels up to level 30, for the collector.
  - Every common and rare item by level 35; every epic by level 55; legendaries by about 75.
  - Upgrades all maxed around levels 60–70 for the upgrades-only player.
  - `typicalUpgradesAt(n)` (used to balance levels) must match what the simulation buys.

## Phase L: Harder levels

Today the bot wins every level with typical upgrades, even at 60% skill. Targets for 1.1:

| Player | Target |
|---|---|
| Skilled, typical upgrades | still wins every level |
| Casual (60%), typical upgrades | wins most levels, loses some (around 1 in 4 from level 10 on) |
| Skilled, no upgrades | starts losing around level 8–12, so upgrades matter sooner |
| Stars | par tightened from target × 1.3 to target × 1.2 |

Levers: a global difficulty block in `sim/config.ts` (enemy trickle rate, wave sizes, rival fire
rate, elite share) instead of editing 20 levels by hand; then fortress HP re-scaled with the bot
so levels keep their target length. Same for the generator, duels and Pilgrimage trials.

## Phase M: Heroes

A hero is the look of your whole clan: every ninja launched, and the Grandmaster (a giant
version). Heroes are **cosmetic only**: no stats, so balance, ghosts and the daily stay fair.
Your sash colour (the old headband) still tints each hero's accent.

| Hero | Look | Rarity | Unlock |
|---|---|---|---|
| Shadow Ninja | navy, headband, sword | starter | free |
| Kunoichi | plum outfit, high ponytail, sash | common | coins |
| Ronin | straw kasa hat, grey kimono | common | coins |
| Warrior Monk | white hood, saffron robe, staff | common | coins |
| Frog Ninja | round green frog in a headband | rare | coins |
| Snow Ninja | white and ice blue, fur collar | rare | coins |
| Panda Brawler | black and white, belly, wrapped fists | rare | coins |
| Karakuri | wooden clockwork puppet, brass gears | epic | coins |
| Lantern Spirit | paper-lantern body, one big eye | epic | Win a Pilgrimage |
| Ghost Ninja | pale blue, wispy tail, no legs | epic | Earn 45 stars |
| Shogun | indigo armour, gold crescent helmet | legendary | Win Rival Duel rank 8 |
| Celestial | gold armour, glowing halo | legendary | coins |

Rules: no hero may read as an enemy (no red bodies); each stays within ~1.5× the default ninja's
triangle count (600 of them on screen); every hero gets running limbs.

## Phase N: Launchers

The launcher is the cannon. Each one is its own model with its own muzzle effect and launch
sound. The four dragons stay (cheap recolours).

| Launcher | Look | Muzzle | Rarity |
|---|---|---|---|
| Jade / Crimson / Gold / Shadow dragon | the dragon head | sparks | starter / common / rare / rare |
| Taiko Cannon | a huge drum on its side, rope ties | boom ring | common |
| Koi Cannon | orange and white koi, fins | bubbles | common |
| Bamboo Rocket Cart | a bundle of bamboo tubes | sparks | rare |
| Komainu | stone guardian lion-dog, curly mane | dust | rare |
| Lantern Cannon | big paper lantern on a cart | embers | epic |
| Black Tortoise | shell cart, serpent barrel | mist | epic (milestone: beat level 30) |
| Thunder Ring | barrel ringed with small drums | lightning | legendary |
| Phoenix | gold and vermilion bird, wings | feathers | legendary |

## Phase O: The Armory (3D showroom)

The Style sheet becomes the **Armory**:
- The top of the screen is a live 3D stage: a wooden dais under a torii with a blossom tree,
  slowly turning, with your launcher and your hero (running on the spot) on it. Drag to spin.
- Tabs: Heroes, Launchers, Sashes. Cards show a thumbnail rendered from the real model; locked
  ones show a dark silhouette with the price or the milestone and its progress (e.g. 31/45 ★).
- Tap any card to try it on in the showroom, even locked. Buy shows the price, or how many coins
  you still need. Rarity colours: stone, teal, purple, gold.
- The menu button shows a dot when something new is affordable or a milestone was just earned.

## Phase P: Polish

- First unlock of any item: a reveal moment in the Armory (spotlight, confetti, name banner).
- Results screen nudges: "New in the Armory: you can afford the Koi Cannon".
- Each launcher's own launch timbre; each hero's own fall puff colour.
- Save migration: old launcher and headband ids keep working; owned items stay owned.

## Phase Q: Quality and release

- Tests: catalogue integrity (unique ids, every model builds, triangle budgets, rarity price
  bands), economy pacing, purchases and milestones, save migration.
- e2e: open the Armory, preview, buy, equip, start a level, confirm the equipped models.
- Re-run the playtest and economy reports, update GDD, README, PLAN, DEVLOG.
- Rebuild, browser-test the page build, republish, new source zip.

---

Order: K → L → M → N → O → P → Q. Prices are set in K, then re-checked after L (harder levels
change kill income) and once more in Q with the final catalogue.

---

## Status: done (1.1.0)

All phases K–Q are built. What was aimed for, and what came out:

| Target | Result |
|---|---|
| First item affordable by level 4 | Yes: Lime sash at level 4, Crimson Dragon at 7 |
| A new item about every 3 levels up to level 30 | Yes: 12 items by level 30 for the collector |
| Every common and rare by level 35 | **Revised:** commons by 27, rares by 53. With the harder levels the income is lower; squeezing all rares into 35 made them as cheap as commons |
| Every epic by level 55 | 56–61 (Karakuri, Lantern Cannon); the other two epics are milestones |
| Legendaries by about 75 | Thunder Ring 67, Celestial 73, Phoenix 76 |
| Upgrades maxed around 60–70 | 61 (upgrades only), 72 (collector) |
| Skilled + typical upgrades wins every level | Yes, levels 1–50 and duel ranks 1–16, 3 seeds each |
| Casual + typical upgrades loses about 1 in 4 from level 10 | **Not reached:** it loses about 1 run in 50 (levels 17, 30, 45). Pushing harder made the skilled bot lose or stall too. The game is harder in other ways (below) |
| Skilled with no upgrades starts losing at 8–12 | Level 15 (it was 13 in 1.0, with upgrades far cheaper) |
| Par tightened to target × 1.2 | Yes |

How "harder" turned out, in practice:
- Upgrades cost twice as much and Fortune gives half, so at any level you own fewer upgrades
  (level 20: about 4 of each instead of 7), and every level was re-balanced for that weaker loadout.
- Enemy pressure: up to 1.35× faster trickle, more brutes and bigger waves on campaign levels;
  1.2× on generated levels; 1.05×–1.35× in duels; 1.2× daily; 1.15× Pilgrimage.
- The time star is 8% tighter.
- Guard rails so harder never means stuck: the last stand's slow-down ends after 12 s, and spawns
  ease off when your ninjas haven't hit the fortress for 15 s.
