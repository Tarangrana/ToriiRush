// Hero models: how your whole clan looks. Each hero is a list of painted parts about 0.75 units
// tall, facing −z, origin at the feet. The same parts, scaled up with a scarf and gold trim, make
// that hero's Grandmaster. `accent` is the sash colour the player picked in the Armory.
// Budget: 600 of these can be on screen, so each stays near the Shadow Ninja's triangle count.
import * as THREE from 'three';
import { at, box, cone, cyl, ico, merge, part, scaleWithSwing, sphere, type Limb } from './geometry';
import { COLORS } from './palette';

type Parts = THREE.BufferGeometry[];

const GOLD = 0xfbbf24;
const INK = 0x111111;
const SKIN = COLORS.skin;
const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

const L_LEG: Limb = [0.8, 0.22];
const R_LEG: Limb = [-0.8, 0.22];

function legs(c: number, w = 0.09, sep = 0.07, h = 0.2): Parts {
  return [part(box(w, h, 0.1), c, at(-sep, h / 2, 0), L_LEG), part(box(w, h, 0.1), c, at(sep, h / 2, 0), R_LEG)];
}

/** Two arms hanging from the shoulders at `sy`, swinging against the legs. */
function arms(c: number, sy = 0.36, spread = 0.17, len = 0.22, thick = 0.07): Parts {
  return [
    part(box(thick, len, 0.08), c, at(-spread, sy, -0.02, 0.3, 0, 0.28), [-0.7, sy + len / 2]),
    part(box(thick, len, 0.08), c, at(spread, sy, -0.02, 0.3, 0, -0.28), [0.7, sy + len / 2]),
  ];
}

function eyes(y: number, z: number, gap = 0.05, c = INK, size = 0.04): Parts {
  return [part(box(size, size, 0.02), c, at(-gap, y, z)), part(box(size, size, 0.02), c, at(gap, y, z))];
}

/** Headband ring plus two tails blowing back. */
function headband(c: number, y: number, r: number): Parts {
  return [
    part(cyl(r, r, 0.065, 10), c, at(0, y, 0)),
    part(box(0.05, 0.035, 0.24), c, at(-0.05, y - 0.01, r + 0.06, 0.45, 0.15, 0)),
    part(box(0.05, 0.035, 0.2), c, at(0.05, y - 0.03, r + 0.04, 0.65, -0.1, 0)),
  ];
}

function sword(y = 0.46): Parts {
  return [part(box(0.035, 0.42, 0.035), 0x3a3a44, at(0.07, y, 0.15, 0, 0, 0.65)), part(box(0.09, 0.02, 0.09), COLORS.gold, at(0.135, y + 0.1, 0.15, 0, 0, 0.65))];
}

// ---------------------------------------------------------------------------

function shadow(accent: number, gm: boolean): Parts {
  const body = gm ? COLORS.grandmasterBody : COLORS.ninjaBody;
  return [
    ...legs(shade(body, 0.62)),
    part(cyl(0.12, 0.16, 0.3, 8), body, at(0, 0.34, 0)),
    part(cyl(0.165, 0.165, 0.05, 8), COLORS.ninjaDark, at(0, 0.24, 0)),
    ...arms(body),
    part(sphere(0.17, 10, 8), body, at(0, 0.62, 0)),
    part(box(0.22, 0.075, 0.08), SKIN, at(0, 0.63, -0.125)),
    ...eyes(0.635, -0.168),
    ...headband(accent, 0.71, 0.178),
    ...sword(),
  ];
}

function kunoichi(accent: number): Parts {
  const silk = 0x6b2d5c;
  const hair = 0x1c1022;
  return [
    ...legs(0x3d1834, 0.08, 0.065),
    // fitted top and a short flared skirt
    part(cyl(0.11, 0.14, 0.24, 8), silk, at(0, 0.37, 0)),
    part(cyl(0.13, 0.2, 0.14, 8), shade(silk, 0.8), at(0, 0.24, 0)),
    part(cyl(0.145, 0.145, 0.05, 8), accent, at(0, 0.3, 0)),
    part(box(0.12, 0.08, 0.05), accent, at(0, 0.31, 0.15)),
    ...arms(silk, 0.37, 0.15, 0.21, 0.06),
    part(sphere(0.16, 10, 8), silk, at(0, 0.62, 0)),
    part(box(0.21, 0.07, 0.08), SKIN, at(0, 0.63, -0.118)),
    ...eyes(0.635, -0.16),
    // high ponytail with a ribbon
    part(sphere(0.08, 6, 5), hair, at(0, 0.8, 0.06)),
    part(box(0.06, 0.26, 0.06), hair, at(0, 0.67, 0.2, -0.5, 0, 0)),
    part(box(0.12, 0.04, 0.05), accent, at(0, 0.79, 0.1)),
    // twin daggers on the hips
    part(box(0.025, 0.18, 0.025), 0x3a3a44, at(-0.15, 0.26, 0.04, 0, 0, 0.3)),
    part(box(0.025, 0.18, 0.025), 0x3a3a44, at(0.15, 0.26, 0.04, 0, 0, -0.3)),
  ];
}

function ronin(accent: number): Parts {
  const kimono = 0x4b5563;
  const hakama = 0x2d3340;
  return [
    ...legs(hakama, 0.12, 0.075),
    part(cyl(0.13, 0.17, 0.3, 8), kimono, at(0, 0.35, 0)),
    part(box(0.05, 0.28, 0.03), shade(kimono, 1.3), at(0, 0.38, -0.155, 0, 0, 0.35)),
    part(cyl(0.175, 0.175, 0.06, 8), accent, at(0, 0.24, 0)),
    ...arms(kimono, 0.35, 0.18, 0.22, 0.09),
    part(sphere(0.15, 8, 6), SKIN, at(0, 0.6, 0)),
    ...eyes(0.6, -0.145, 0.05, INK, 0.035),
    part(box(0.1, 0.02, 0.02), 0x5b4636, at(0, 0.56, -0.15)),
    // straw kasa hat
    part(cone(0.34, 0.16, 10), 0xd6b77a, at(0, 0.76, 0)),
    part(cyl(0.16, 0.16, 0.03, 10), shade(0xd6b77a, 0.75), at(0, 0.69, 0)),
    // katana at the hip
    part(box(0.035, 0.035, 0.5), 0x1f1f24, at(-0.17, 0.27, 0.02, 0.2, 0.15, 0)),
    part(box(0.08, 0.02, 0.02), COLORS.gold, at(-0.17, 0.29, -0.14)),
  ];
}

function monk(accent: number): Parts {
  const robe = 0xe08a1e;
  const hood = 0xf3f0e8;
  return [
    ...legs(0x5b3a1e, 0.08, 0.065, 0.14),
    // long saffron robe and a white hood
    part(cyl(0.12, 0.19, 0.4, 8), robe, at(0, 0.32, 0)),
    part(box(0.08, 0.36, 0.03), accent, at(-0.05, 0.36, -0.15, 0, 0, -0.5)),
    ...arms(robe, 0.37, 0.17, 0.22, 0.09),
    part(sphere(0.18, 8, 6), hood, at(0, 0.62, 0.01)),
    part(cone(0.2, 0.2, 8), hood, at(0, 0.5, 0.02, Math.PI, 0, 0)),
    part(box(0.15, 0.1, 0.06), SKIN, at(0, 0.62, -0.15)),
    ...eyes(0.63, -0.185, 0.04, INK, 0.035),
    // staff with a gold ring on top
    part(cyl(0.02, 0.02, 0.95, 5), 0x6b4a2b, at(0.22, 0.48, -0.06)),
    part(cyl(0.06, 0.06, 0.02, 8), COLORS.gold, at(0.22, 0.96, -0.06, Math.PI / 2, 0, 0)),
  ];
}

function frog(accent: number): Parts {
  const green = 0x4caf50;
  const belly = 0xc8e6a0;
  return [
    part(box(0.12, 0.12, 0.16), shade(green, 0.75), at(-0.1, 0.06, -0.02), [0.8, 0.12]),
    part(box(0.12, 0.12, 0.16), shade(green, 0.75), at(0.1, 0.06, -0.02), [-0.8, 0.12]),
    part(sphere(0.24, 8, 6), green, at(0, 0.34, 0, 0, 0, 0, 1, 0.85, 0.95)),
    part(sphere(0.18, 6, 5), belly, at(0, 0.3, -0.1, 0, 0, 0, 1, 0.9, 0.7)),
    ...arms(green, 0.33, 0.24, 0.18, 0.07),
    // big eyes on top
    part(sphere(0.085, 6, 4), green, at(-0.1, 0.55, -0.05)),
    part(sphere(0.085, 6, 4), green, at(0.1, 0.55, -0.05)),
    part(sphere(0.06, 5, 4), 0xffffff, at(-0.1, 0.57, -0.1)),
    part(sphere(0.06, 5, 4), 0xffffff, at(0.1, 0.57, -0.1)),
    part(sphere(0.03, 4, 3), INK, at(-0.1, 0.575, -0.15)),
    part(sphere(0.03, 4, 3), INK, at(0.1, 0.575, -0.15)),
    part(box(0.18, 0.02, 0.02), shade(green, 0.5), at(0, 0.38, -0.22)),
    ...headband(accent, 0.47, 0.2),
  ];
}

function snow(accent: number): Parts {
  const suit = 0xdbe7f3;
  return [
    ...legs(0x9fb3cc),
    part(cyl(0.12, 0.16, 0.3, 8), suit, at(0, 0.34, 0)),
    part(cyl(0.165, 0.165, 0.05, 8), 0x9fb3cc, at(0, 0.24, 0)),
    ...arms(suit),
    // fur collar
    part(ico(0.15, 0), 0xffffff, at(0, 0.49, 0, 0, 0, 0, 1.3, 0.45, 1.3)),
    part(sphere(0.17, 10, 8), suit, at(0, 0.63, 0)),
    part(box(0.22, 0.075, 0.08), SKIN, at(0, 0.64, -0.125)),
    ...eyes(0.645, -0.168, 0.05, 0x1d4ed8),
    ...headband(accent, 0.72, 0.178),
    part(box(0.035, 0.42, 0.035), 0x9cc9e8, at(0.07, 0.46, 0.15, 0, 0, 0.65)),
  ];
}

function panda(accent: number): Parts {
  const white = 0xf5f5f5;
  const black = 0x1a1a1a;
  return [
    ...legs(black, 0.11, 0.08),
    part(ico(0.2, 1), white, at(0, 0.36, 0, 0, 0, 0, 1, 1.05, 0.9)),
    part(cyl(0.2, 0.2, 0.05, 8), accent, at(0, 0.26, 0)),
    ...arms(black, 0.38, 0.21, 0.2, 0.09),
    part(box(0.1, 0.07, 0.1), 0xf8fafc, at(-0.25, 0.26, -0.08)),
    part(box(0.1, 0.07, 0.1), 0xf8fafc, at(0.25, 0.26, -0.08)),
    part(sphere(0.16, 10, 8), white, at(0, 0.64, 0)),
    part(sphere(0.06, 6, 4), black, at(-0.12, 0.78, 0)),
    part(sphere(0.06, 6, 4), black, at(0.12, 0.78, 0)),
    part(sphere(0.045, 6, 4), black, at(-0.06, 0.65, -0.13, 0, 0, 0, 1, 1.3, 0.6)),
    part(sphere(0.045, 6, 4), black, at(0.06, 0.65, -0.13, 0, 0, 0, 1, 1.3, 0.6)),
    part(box(0.04, 0.03, 0.03), black, at(0, 0.6, -0.16)),
  ];
}

function karakuri(accent: number): Parts {
  const wood = 0xc08a52;
  const brass = 0xd4a83a;
  return [
    part(cyl(0.035, 0.03, 0.2, 6), shade(wood, 0.8), at(-0.07, 0.1, 0), L_LEG),
    part(cyl(0.035, 0.03, 0.2, 6), shade(wood, 0.8), at(0.07, 0.1, 0), R_LEG),
    part(sphere(0.045, 6, 4), brass, at(-0.07, 0.21, 0)),
    part(sphere(0.045, 6, 4), brass, at(0.07, 0.21, 0)),
    part(box(0.26, 0.28, 0.17), wood, at(0, 0.36, 0)),
    part(box(0.2, 0.2, 0.02), accent, at(0, 0.37, -0.09)),
    part(sphere(0.045, 6, 4), brass, at(-0.16, 0.47, 0)),
    part(sphere(0.045, 6, 4), brass, at(0.16, 0.47, 0)),
    part(cyl(0.03, 0.03, 0.22, 6), wood, at(-0.18, 0.36, -0.02, 0.3, 0, 0.2), [-0.7, 0.47]),
    part(cyl(0.03, 0.03, 0.22, 6), wood, at(0.18, 0.36, -0.02, 0.3, 0, -0.2), [0.7, 0.47]),
    // painted face mask and a topknot
    part(sphere(0.15, 8, 6), wood, at(0, 0.63, 0)),
    part(box(0.2, 0.2, 0.04), 0xf5efe6, at(0, 0.63, -0.13)),
    ...eyes(0.66, -0.155, 0.05, INK, 0.035),
    part(box(0.05, 0.015, 0.01), 0x7c2d12, at(0, 0.59, -0.155)),
    part(sphere(0.05, 6, 4), INK, at(0, 0.79, 0.03)),
    // brass winding gear on the back
    part(cyl(0.11, 0.11, 0.03, 8), brass, at(0, 0.39, 0.1, Math.PI / 2, 0, 0)),
    part(box(0.03, 0.03, 0.12), brass, at(0, 0.39, 0.18)),
  ];
}

function lanternSpirit(accent: number): Parts {
  const paper = 0xfff1d6;
  const rib = 0x8a5a30;
  const parts: Parts = [
    part(box(0.07, 0.12, 0.08), 0x3a2a1a, at(-0.07, 0.06, 0), [0.8, 0.12]),
    part(box(0.07, 0.12, 0.08), 0x3a2a1a, at(0.07, 0.06, 0), [-0.8, 0.12]),
    part(cyl(0.2, 0.2, 0.46, 10), paper, at(0, 0.4, 0, 0, 0, 0, 1, 1, 1)),
    part(cyl(0.12, 0.14, 0.05, 10), INK, at(0, 0.65, 0)),
    part(cyl(0.14, 0.12, 0.05, 10), INK, at(0, 0.15, 0)),
    part(cyl(0.205, 0.205, 0.03, 10), accent, at(0, 0.42, 0)),
    // one big eye and a long tongue
    part(sphere(0.085, 8, 6), 0xffffff, at(0, 0.5, -0.17, 0, 0, 0, 1, 1, 0.5)),
    part(sphere(0.04, 6, 4), INK, at(0, 0.5, -0.21)),
    part(box(0.14, 0.02, 0.03), 0x5b2a16, at(0, 0.32, -0.2)),
    part(box(0.07, 0.03, 0.16), 0xf472b6, at(0, 0.3, -0.25, -0.6, 0, 0)),
    part(cyl(0.015, 0.015, 0.1, 4), INK, at(0, 0.72, 0)),
  ];
  for (const y of [0.25, 0.56]) parts.push(part(cyl(0.205, 0.205, 0.02, 10), rib, at(0, y, 0)));
  return parts;
}

function ghost(accent: number): Parts {
  const pale = 0xdbeafe;
  return [
    // no legs: a body that fades into a curling tail
    part(cyl(0.15, 0.05, 0.36, 8), pale, at(0, 0.36, 0)),
    part(cone(0.06, 0.2, 5), shade(pale, 0.9), at(0, 0.18, 0.08, -1.1, 0, 0)),
    part(cyl(0.155, 0.155, 0.04, 8), accent, at(0, 0.44, 0)),
    // arms held out in front
    part(box(0.06, 0.06, 0.2), pale, at(-0.11, 0.45, -0.12), [-0.15, 0.6]),
    part(box(0.06, 0.06, 0.2), pale, at(0.11, 0.45, -0.12), [0.15, 0.6]),
    part(sphere(0.15, 10, 8), 0xeef4ff, at(0, 0.64, 0)),
    part(box(0.045, 0.06, 0.02), 0x1e293b, at(-0.05, 0.64, -0.145)),
    part(box(0.045, 0.06, 0.02), 0x1e293b, at(0.05, 0.64, -0.145)),
    // white triangle headcloth
    part(cone(0.06, 0.08, 3), 0xffffff, at(0, 0.75, -0.13, -0.3, 0, Math.PI)),
    part(cone(0.05, 0.3, 5), 0xc7d2fe, at(0, 0.55, 0.16, -1.25, 0, 0)),
  ];
}

function shogun(accent: number): Parts {
  const lacquer = 0x2b3a67;
  const plate = 0x1e2a4d;
  return [
    ...legs(plate, 0.1, 0.075),
    part(cyl(0.14, 0.17, 0.3, 8), lacquer, at(0, 0.35, 0)),
    part(cyl(0.18, 0.2, 0.08, 8), plate, at(0, 0.24, 0)),
    part(box(0.3, 0.03, 0.2), GOLD, at(0, 0.42, -0.02)),
    // shoulder plates
    part(box(0.12, 0.14, 0.16), plate, at(-0.21, 0.44, 0, 0, 0, 0.35)),
    part(box(0.12, 0.14, 0.16), plate, at(0.21, 0.44, 0, 0, 0, -0.35)),
    ...arms(lacquer, 0.34, 0.2, 0.2, 0.08),
    part(box(0.06, 0.06, 0.06), accent, at(0, 0.3, 0.17)),
    // helmet, face mask and golden crescent
    part(sphere(0.17, 10, 8), plate, at(0, 0.63, 0)),
    part(box(0.2, 0.1, 0.08), 0x3a3a44, at(0, 0.58, -0.12)),
    ...eyes(0.66, -0.165, 0.05, 0xfde68a, 0.035),
    part(box(0.36, 0.04, 0.24), lacquer, at(0, 0.72, 0.02, 0.15, 0, 0)),
    part(box(0.03, 0.2, 0.02), GOLD, at(-0.07, 0.84, -0.13, 0, 0, 0.45)),
    part(box(0.03, 0.2, 0.02), GOLD, at(0.07, 0.84, -0.13, 0, 0, -0.45)),
    ...sword(0.44),
  ];
}

function celestial(accent: number): Parts {
  const gold = 0xe8b923;
  const cloth = 0xfff8e1;
  return [
    ...legs(shade(gold, 0.75)),
    part(cyl(0.12, 0.17, 0.3, 8), gold, at(0, 0.34, 0)),
    part(cyl(0.12, 0.2, 0.12, 8), cloth, at(0, 0.24, 0)),
    part(box(0.26, 0.32, 0.02), accent, at(0, 0.38, 0.17, 0.15, 0, 0)),
    ...arms(gold, 0.36, 0.17, 0.22, 0.08),
    part(sphere(0.16, 10, 8), cloth, at(0, 0.62, 0)),
    part(box(0.21, 0.07, 0.08), SKIN, at(0, 0.63, -0.12)),
    ...eyes(0.635, -0.163, 0.05, 0x7c3aed),
    part(box(0.24, 0.05, 0.22), gold, at(0, 0.74, 0)),
    // halo
    part(new THREE.TorusGeometry(0.17, 0.025, 4, 14), 0xfff3b0, at(0, 0.74, 0.14)),
  ];
}

interface HeroModel {
  parts: (accent: number, gm: boolean) => Parts;
  /** Height of the neck, for the Grandmaster's scarf. */
  neck: number;
  /** Colour of the puff when one falls. */
  puff: number;
}

export const HERO_MODELS: Record<string, HeroModel> = {
  shadow: { parts: shadow, neck: 0.5, puff: COLORS.ninjaBody },
  kunoichi: { parts: kunoichi, neck: 0.5, puff: 0x6b2d5c },
  ronin: { parts: ronin, neck: 0.49, puff: 0x4b5563 },
  monk: { parts: monk, neck: 0.5, puff: 0xe08a1e },
  frog: { parts: frog, neck: 0.46, puff: 0x4caf50 },
  snow: { parts: snow, neck: 0.5, puff: 0xdbe7f3 },
  panda: { parts: panda, neck: 0.5, puff: 0xf5f5f5 },
  karakuri: { parts: karakuri, neck: 0.51, puff: 0xc08a52 },
  lantern: { parts: lanternSpirit, neck: 0.62, puff: 0xfff1d6 },
  ghost: { parts: ghost, neck: 0.52, puff: 0xdbeafe },
  shogun: { parts: shogun, neck: 0.5, puff: 0x2b3a67 },
  celestial: { parts: celestial, neck: 0.5, puff: 0xe8b923 },
};

function model(id: string): HeroModel {
  return HERO_MODELS[id] ?? HERO_MODELS.shadow;
}

/** One unit of your clan. */
export function heroGeometry(id: string, accent: number): THREE.BufferGeometry {
  return merge(model(id).parts(accent, false));
}

/** The Grandmaster: the same hero, 2.7× the size, gold trim and a red scarf. */
export function heroGrandmasterGeometry(id: string, accent = GOLD): THREE.BufferGeometry {
  const m = model(id);
  const y = m.neck;
  return scaleWithSwing(
    merge([
      ...m.parts(accent, true),
      part(box(0.3, 0.06, 0.08), COLORS.scarf, at(0, y, -0.06)),
      part(box(0.12, 0.05, 0.42), COLORS.scarf, at(-0.06, y - 0.05, 0.22, 0.5, 0, 0.1)),
    ]),
    2.7,
  );
}

export function heroPuff(id: string): number {
  return model(id).puff;
}
