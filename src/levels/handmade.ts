// The first 20 levels, designed by hand. Each one introduces or combines one idea.
// Field: x from −4.5 to 4.5. Gate/obstacle z is measured from the stage's launcher.
// Fortress HP was tuned with the headless playtest bot (npm run playtest).
import type { LevelDef } from '../sim/types';
import {
  add,
  boss,
  curse,
  enemies,
  gatehouse,
  mul,
  rival,
  saw,
  seal,
  slide,
  spinner,
  stage,
  wall,
  wave,
} from './builders';

export const HANDMADE: LevelDef[] = [
  {
    id: 1,
    name: 'First Light',
    theme: 'spring',
    stages: [
      stage({
        length: 30,
        fortress: gatehouse(200),
        gates: [mul(0, 13, 2, 3.6)],
        enemies: enemies({ interval: 2.8, batch: 1, startDelay: 3.5 }),
      }),
    ],
  },
  {
    id: 2,
    name: 'Two Paths',
    theme: 'spring',
    stages: [
      stage({
        length: 32,
        fortress: gatehouse(220),
        gates: [add(-2.2, 12, 15, 3.4), mul(2.2, 12, 2, 3.4)],
        enemies: enemies({ interval: 2.0, batch: 1 }),
      }),
    ],
  },
  {
    id: 3,
    name: 'Chain Reaction',
    theme: 'spring',
    stages: [
      stage({
        length: 34,
        fortress: gatehouse(700),
        gates: [mul(-2.2, 9, 2, 3.4), add(2.2, 9, 12, 3.4), mul(0, 19, 3, 3.2)],
        enemies: enemies({ interval: 1.6, batch: 1, waves: [wave(12, 9)] }),
      }),
    ],
  },
  {
    id: 4,
    name: 'Drifting Torii',
    theme: 'spring',
    stages: [
      stage({
        length: 34,
        fortress: gatehouse(870),
        gates: [mul(0, 11, 3, 2.6, slide(2.4, 1.2)), seal(0, 16, 'fire', 5), add(0, 21, 30, 4.4)],
        enemies: enemies({ interval: 1.3, batch: 1, waves: [wave(10, 9), wave(20, 12)] }),
      }),
    ],
  },
  {
    id: 5,
    name: 'Oni Keep',
    theme: 'dusk',
    boss: true,
    stages: [
      stage({
        length: 38,
        fortress: boss(360, 'giant'),
        gates: [mul(-2.3, 8, 2, 3.2), mul(2.3, 8, 2, 3.2), mul(0, 18, 3, 2.8, slide(2.2, 1.0)), add(0, 27, 40, 3.4)],
        enemies: enemies({ interval: 1.4, batch: 2, bruteEvery: 10, bruteHp: 14, rush: 10, waves: [wave(6, 9)] }),
      }),
    ],
  },
  {
    id: 6,
    name: 'Cursed Shrine',
    theme: 'summer',
    stages: [
      stage({
        length: 34,
        fortress: gatehouse(850),
        gates: [mul(-2.3, 10, 2, 3.4), mul(2.3, 10, 3, 3.4), seal(0, 15, 'ice', 3), add(-2.3, 20, 25, 3.4), curse(2.3, 20, 12, 3.4)],
        enemies: enemies({ interval: 1.2, batch: 2, waves: [wave(12, 15), wave(18, 6, 'runner')], mix: { oni: 4, runner: 1 } }),
      }),
    ],
  },
  {
    id: 7,
    name: 'Whirling Blade',
    theme: 'summer',
    stages: [
      stage({
        length: 36,
        fortress: gatehouse(240),
        gates: [mul(0, 16, 3, 3), add(-3.25, 16, 15, 2.3), add(3.25, 16, 15, 2.3), mul(0, 25, 2, 5)],
        obstacles: [spinner(0, 9, 1.6, 2.2)],
        shrines: [{ x: 3.4, z: 12.5, kind: 'drum' }],
        enemies: enemies({ interval: 1.2, batch: 2, bruteEvery: 12, bruteHp: 14, mix: { oni: 4, runner: 1, shield: 1 } }),
      }),
    ],
  },
  {
    id: 8,
    name: 'Rival Clan',
    theme: 'summer',
    stages: [
      stage({
        length: 30,
        fortress: gatehouse(310),
        gates: [mul(-2, 10, 2, 3.4), mul(2, 10, 2, 3.4), add(0, 19, 25, 3.6)],
        enemies: enemies({ interval: 1.3, batch: 2, mix: { oni: 4, runner: 1 } }),
      }),
      stage({
        length: 34,
        fortress: gatehouse(580, 5),
        gates: [mul(0, 11, 3, 2.6, slide(2.4, 1.4)), curse(0, 20, 12, 3), mul(-3.1, 20, 2, 2.6), mul(3.1, 20, 2, 2.6)],
        enemies: enemies({ interval: 2.2, batch: 1, startDelay: 2 }),
        rival: rival(2.6, 0.45, 30, 14),
      }),
    ],
  },
  {
    id: 9,
    name: 'Stone Garden',
    theme: 'summer',
    stages: [
      stage({
        length: 36,
        fortress: gatehouse(1570),
        gates: [seal(0, 5, 'wind', 5), mul(-3, 12, 2, 2.8), mul(3, 12, 2, 2.8), mul(0, 23, 3, 2.8)],
        obstacles: [wall(0, 8, 2.6, 1), wall(-3.3, 20, 2.4, 1), wall(3.3, 20, 2.4, 1)],
        enemies: enemies({ interval: 1.0, batch: 2, waves: [wave(8, 12), wave(18, 15), wave(12, 3, 'bomber')], mix: { oni: 4, runner: 1, shield: 1, bomber: 1 } }),
      }),
    ],
  },
  {
    id: 10,
    name: 'Night Siege',
    theme: 'night',
    boss: true,
    stages: [
      stage({
        length: 40,
        fortress: boss(1060, 'dragon'),
        gates: [mul(-2.3, 8, 2, 3.2), mul(2.3, 8, 2, 3.2), mul(0, 20, 3, 2.8, slide(2.3, 1.3)), add(0, 29, 60, 4.6)],
        obstacles: [spinner(0, 14, 1.8, 2.6)],
        enemies: enemies({ interval: 1.1, batch: 3, bruteEvery: 9, bruteHp: 18, rush: 14, mix: { oni: 5, runner: 1, shield: 1, bomber: 1 } }),
      }),
    ],
  },
  {
    id: 11,
    name: 'Maple Run',
    theme: 'autumn',
    stages: [
      stage({
        length: 36,
        fortress: gatehouse(1540),
        gates: [mul(-2.5, 8, 2, 3), add(2.5, 8, 30, 3), mul(0, 22, 3, 3.6)],
        obstacles: [saw(0, 15, 3, 1.6, 0.7)],
        shrines: [{ x: -3.4, z: 18, kind: 'mirror' }],
        enemies: enemies({ interval: 1.0, batch: 3, bruteEvery: 10, bruteHp: 18, waves: [wave(15, 18), wave(6, 2, 'archer'), wave(16, 2, 'archer')], mix: { oni: 4, runner: 1, shield: 1 } }),
      }),
    ],
  },
  {
    id: 12,
    name: 'Trickster Torii',
    theme: 'autumn',
    stages: [
      stage({
        length: 36,
        fortress: gatehouse(2040),
        gates: [
          mul(-3.05, 9, 2, 2.5),
          curse(0, 9, 15, 2.8),
          mul(3.05, 9, 2, 2.5),
          mul(0, 18, 4, 2.4, slide(2.6, 1.6)),
          add(-2.4, 26, 50, 3.6),
          curse(2.4, 26, 10, 3.6),
        ],
        enemies: enemies({ interval: 0.9, batch: 3, bruteEvery: 10, bruteHp: 18, mix: { oni: 4, runner: 1, shield: 1, bomber: 1, archer: 0.4 } }),
      }),
    ],
  },
  {
    id: 13,
    name: 'Blade Dance',
    theme: 'autumn',
    stages: [
      stage({
        length: 38,
        fortress: gatehouse(1270),
        gates: [mul(0, 14, 3, 3), seal(0, 18, 'thunder', 4), mul(0, 22, 2, 5.2), add(-3.3, 30, 25, 2.2), add(3.3, 30, 25, 2.2)],
        obstacles: [spinner(-2.3, 9, 1.4, 2.4), spinner(2.3, 9, 1.4, -2.4), spinner(0, 29, 1.5, 2)],
        enemies: enemies({ interval: 0.9, batch: 3, bruteEvery: 9, bruteHp: 20, waves: [wave(20, 21)], mix: { oni: 3, shield: 2, archer: 0.5 } }),
      }),
    ],
  },
  {
    id: 14,
    name: 'Ridge Pass',
    theme: 'bamboo',
    stages: [
      stage({
        length: 32,
        fortress: gatehouse(740),
        gates: [mul(0, 10, 3, 2.6, slide(2.5, 1.2)), mul(-2.4, 20, 2, 3.4), add(2.4, 20, 30, 3.4)],
        obstacles: [wall(0, 15, 1.8, 1.2)],
        enemies: enemies({ interval: 1.0, batch: 3, bruteEvery: 12, bruteHp: 20, mix: { oni: 4, runner: 1, bomber: 1 } }),
      }),
      stage({
        length: 36,
        fortress: gatehouse(1280, 5),
        gates: [mul(-2.3, 9, 2, 3.2), mul(2.3, 9, 2, 3.2), mul(0, 18, 3, 3), curse(0, 26, 20, 4)],
        obstacles: [saw(0, 13, 2.8, 1.8, 0.6)],
        enemies: enemies({ interval: 1.8, batch: 2, startDelay: 2, waves: [wave(10, 10)], mix: { oni: 3, shield: 1 } }),
        rival: rival(4, 0.55, 28, 18, { oni: 4, runner: 1 }),
      }),
    ],
  },
  {
    id: 15,
    name: 'Three Gates of Dusk',
    theme: 'dusk',
    stages: [
      stage({
        length: 28,
        fortress: gatehouse(360),
        gates: [mul(-2, 9, 2, 3.4), mul(2, 9, 3, 2.6, slide(1, 1.5)), add(0, 18, 30, 4)],
        enemies: enemies({ interval: 1.0, batch: 3, mix: { oni: 4, runner: 1 } }),
      }),
      stage({
        length: 32,
        fortress: gatehouse(710),
        gates: [mul(0, 9, 3, 3), curse(-3.2, 9, 10, 2.2), curse(3.2, 9, 10, 2.2), mul(0, 19, 2, 5)],
        obstacles: [spinner(0, 24, 1.6, 2.4)],
        shrines: [{ x: -3.4, z: 14, kind: 'sage' }],
        enemies: enemies({ interval: 0.9, batch: 3, bruteEvery: 11, bruteHp: 20, startDelay: 1.5, mix: { oni: 3, shield: 1, archer: 0.5 } }),
      }),
      stage({
        length: 34,
        fortress: gatehouse(1110),
        gates: [mul(-2.3, 9, 2, 3.2), mul(2.3, 9, 2, 3.2), seal(0, 13.5, 'ice', 3.4), mul(0, 18, 4, 2.4, slide(2.5, 1.5)), add(0, 26, 60, 3)],
        enemies: enemies({ interval: 0.85, batch: 4, bruteEvery: 8, bruteHp: 22, startDelay: 1.5, waves: [wave(12, 21)], mix: { oni: 3, runner: 1, shield: 1, bomber: 1 } }),
      }),
    ],
  },
  {
    id: 16,
    name: 'Lantern Alley',
    theme: 'night',
    stages: [
      stage({
        length: 38,
        fortress: gatehouse(3530),
        gates: [
          seal(0, 4.5, 'fire', 4),
          add(-3, 8, 15, 2.6),
          add(0, 8, 15, 2.6),
          add(3, 8, 15, 2.6),
          mul(-1.5, 17, 2, 2.8),
          mul(1.5, 17, 3, 2.2, slide(1.6, 2)),
          seal(0, 32, 'wind', 3),
          mul(0, 27, 2, 6),
        ],
        obstacles: [saw(0, 12.5, 3.4, 1.4, 0.6), saw(0, 22, 3.4, 1.9, 0.6, Math.PI)],
        enemies: enemies({ interval: 0.85, batch: 4, bruteEvery: 9, bruteHp: 22, waves: [wave(16, 24)], mix: { oni: 3, runner: 2, bomber: 1, archer: 0.5 } }),
      }),
    ],
  },
  {
    id: 17,
    name: 'Oni Flood',
    theme: 'night',
    stages: [
      stage({
        length: 36,
        fortress: gatehouse(6180, 5.4),
        gates: [mul(-2.3, 9, 3, 3.2), mul(2.3, 9, 2, 3.2), mul(0, 19, 4, 2.6, slide(2.2, 1.1)), add(0, 27, 80, 5)],
        shrines: [{ x: 3.4, z: 14, kind: 'drum' }],
        enemies: enemies({ interval: 1.4, batch: 2, waves: [wave(8, 14), wave(16, 18), wave(24, 2, 'brute')], mix: { oni: 4, runner: 1, shield: 1 } }),
        rival: rival(4.5, 0.6, 26, 22, { oni: 4, runner: 1, shield: 1 }),
      }),
    ],
  },
  {
    id: 18,
    name: 'Narrow Bridge',
    theme: 'winter',
    stages: [
      stage({
        length: 38,
        fortress: gatehouse(3660),
        gates: [seal(0, 5, 'thunder', 3), mul(0, 9, 2, 6), mul(0, 18, 5, 2), add(-3.55, 18, 40, 1.8), add(3.55, 18, 40, 1.8), mul(0, 28, 2, 4)],
        obstacles: [wall(-2.05, 18, 1.1, 1.4), wall(2.05, 18, 1.1, 1.4), spinner(0, 13.5, 1.3, 2.8)],
        enemies: enemies({ interval: 0.85, batch: 4, bruteEvery: 8, bruteHp: 24, waves: [wave(14, 21)], mix: { oni: 3, shield: 2, archer: 1 } }),
      }),
    ],
  },
  {
    id: 19,
    name: 'Crimson Maze',
    theme: 'dusk',
    stages: [
      stage({
        length: 34,
        fortress: gatehouse(1390),
        gates: [mul(-3, 9, 3, 2.6), curse(0, 9, 14, 3), mul(3, 9, 2, 2.6), seal(-3.2, 15, 'ice', 2.2), mul(0, 20, 3, 3)],
        obstacles: [wall(-1.6, 15, 2.2, 1), wall(2.6, 15, 3.2, 1), spinner(0, 25, 1.5, 2.6)],
        enemies: enemies({ interval: 0.9, batch: 4, bruteEvery: 10, bruteHp: 24, mix: { oni: 3, runner: 1, bomber: 1 } }),
      }),
      stage({
        length: 36,
        fortress: gatehouse(2260, 5),
        gates: [
          mul(0, 9, 4, 2.4, slide(2.6, 1.7)),
          curse(-2.4, 17, 25, 3.6),
          mul(2.4, 17, 2, 3.6),
          add(0, 26, 60, 3),
        ],
        obstacles: [saw(0, 22, 3.3, 2, 0.65)],
        shrines: [{ x: 3.4, z: 12.5, kind: 'lantern' }],
        enemies: enemies({ interval: 1.6, batch: 2, startDelay: 2 }),
        rival: rival(5, 0.65, 26, 24, { oni: 3, runner: 1, shield: 1, bomber: 1 }),
      }),
    ],
  },
  {
    id: 20,
    name: "Shogun's Gate",
    theme: 'night',
    boss: true,
    stages: [
      stage({
        length: 30,
        fortress: gatehouse(630),
        gates: [mul(-2.2, 9, 2, 3.4), mul(2.2, 9, 3, 2.6, slide(1, 1.4)), add(0, 19, 40, 4)],
        enemies: enemies({ interval: 1.0, batch: 4, bruteEvery: 11, bruteHp: 24, mix: { oni: 3, runner: 1 } }),
      }),
      stage({
        length: 34,
        fortress: gatehouse(1050),
        gates: [mul(0, 10, 3, 3), mul(-3.2, 10, 2, 2.2), mul(3.2, 10, 2, 2.2), curse(0, 21, 20, 3), mul(-3, 21, 2, 2.8), mul(3, 21, 2, 2.8), seal(0, 26, 'fire', 4)],
        obstacles: [spinner(0, 15.5, 1.6, 2.6)],
        enemies: enemies({ interval: 0.9, batch: 4, bruteEvery: 9, bruteHp: 26, startDelay: 1.5, mix: { oni: 3, shield: 1, bomber: 1, archer: 0.5 } }),
      }),
      stage({
        length: 40,
        fortress: boss(2770, 'lord'),
        gates: [mul(-2.3, 8, 2, 3.2), mul(2.3, 8, 2, 3.2), mul(0, 17, 4, 2.6, slide(2.4, 1.3)), add(0, 26, 80, 4.4), mul(0, 33, 2, 6)],
        obstacles: [saw(0, 12.5, 3.3, 1.7, 0.6), spinner(-2.6, 21.5, 1.2, 2.8), spinner(2.6, 21.5, 1.2, -2.8)],
        shrines: [{ x: 0, z: 29.5, kind: 'sage' }],
        enemies: enemies({ interval: 1.4, batch: 3, rush: 16, startDelay: 1.5 }),
        rival: rival(5.5, 0.7, 24, 30, { oni: 3, runner: 1, shield: 1, bomber: 1, archer: 0.5 }),
      }),
    ],
  },
];
