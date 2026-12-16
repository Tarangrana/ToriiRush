// Launcher models for the Armory. Every launcher is a cart plus a head that recoils along +z when
// it fires, with glowing eyes and a mouth glow, so LevelView animates them all the same way. The
// four dragons are recolours of the v1.0 model; the rest are built here. Heads face −z with the
// muzzle near z = −1.65, like the dragon's mouth.
import * as THREE from 'three';
import { at, box, cone, cyl, ico, merge, part, sphere } from './geometry';
import { buildLauncher, type LauncherParts } from './models';
import { COLORS } from './palette';

type Parts = THREE.BufferGeometry[];

/** Launch sound family (see GameAudio.setVoice). */
export type LaunchVoice = 'dragon' | 'drum' | 'splash' | 'rocket' | 'roar' | 'paper' | 'stone' | 'thunder' | 'flame';

export interface LauncherModel {
  build: () => LauncherParts;
  /** Puff at the muzzle on every shot. */
  muzzle: number;
  /** Sparks thrown from the muzzle now and then (none for plain smoke). */
  sparks?: number;
  voice: LaunchVoice;
}

const shade = (c: number, k: number) => new THREE.Color(c).multiplyScalar(k).getHex();

function cart(body: number, trim: number, top: number, wheel = 0x3a2a1a, hub = COLORS.gold): Parts {
  const parts: Parts = [
    part(box(1.9, 0.42, 1.5), body, at(0, 0.5, 0.1)),
    part(box(2.0, 0.08, 1.6), trim, at(0, 0.72, 0.1)),
    part(box(1.4, 0.3, 1.1), top, at(0, 0.88, 0.2)),
  ];
  for (const x of [-1.02, 1.02])
    for (const z of [-0.4, 0.6]) {
      parts.push(part(cyl(0.34, 0.34, 0.16, 12), wheel, at(x, 0.34, z, 0, 0, Math.PI / 2)));
      parts.push(part(cyl(0.1, 0.1, 0.2, 8), hub, at(x * 1.02, 0.34, z, 0, 0, Math.PI / 2)));
    }
  return parts;
}

interface Spec {
  cart: Parts;
  head: Parts;
  glow: number;
  eyes: [number, number, number][];
  eyeR?: number;
  mouth: [number, number, number];
  mouthR?: number;
}

function assemble(s: Spec): LauncherParts {
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const group = new THREE.Group();
  group.add(new THREE.Mesh(merge(s.cart), mat));
  const head = new THREE.Group();
  head.position.set(0, 1.25, 0.2);
  head.add(new THREE.Mesh(merge(s.head), mat));
  const eyes = new THREE.MeshBasicMaterial({ color: s.glow });
  const eyeGeo = new THREE.SphereGeometry(s.eyeR ?? 0.1, 8, 6);
  for (const p of s.eyes) {
    const e = new THREE.Mesh(eyeGeo, eyes);
    e.position.set(p[0], p[1], p[2]);
    head.add(e);
  }
  const mouthGlow = new THREE.Mesh(
    new THREE.CircleGeometry(s.mouthR ?? 0.28, 16),
    new THREE.MeshBasicMaterial({ color: s.glow, transparent: true, opacity: 0, depthWrite: false }),
  );
  mouthGlow.position.set(s.mouth[0], s.mouth[1], s.mouth[2]);
  mouthGlow.rotation.y = Math.PI;
  head.add(mouthGlow);
  group.add(head);
  return { group, head, eyes, mouthGlow };
}

/** A barrel lying along z (rotated so its axis points at the field). */
const alongZ = (x: number, y: number, z: number, tilt = 0) => at(x, y, z, Math.PI / 2 - tilt, 0, 0);

// ---------------------------------------------------------------------------

function taiko(): LauncherParts {
  const lacquer = 0x7f1d1d;
  const hide = 0xf5e6c8;
  const head: Parts = [
    // a great drum on its side: the shot bursts through its face
    part(cyl(0.6, 0.6, 1.1, 14), 0x9a3412, alongZ(0, 0.05, -0.75)),
    part(cyl(0.64, 0.64, 0.08, 14), INK_RIM, alongZ(0, 0.05, -1.28)),
    part(cyl(0.64, 0.64, 0.08, 14), INK_RIM, alongZ(0, 0.05, -0.22)),
    part(cyl(0.58, 0.58, 0.03, 14), hide, alongZ(0, 0.05, -1.32)),
    part(cyl(0.48, 0.52, 0.5, 12), lacquer, alongZ(0, 0, 0.2)),
  ];
  // brass tacks round the drumhead
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    head.push(part(sphere(0.04, 4, 3), COLORS.gold, at(Math.cos(a) * 0.6, 0.05 + Math.sin(a) * 0.6, -1.33)));
  }
  // painted tomoe swirl: three commas
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + 0.4;
    head.push(part(cone(0.07, 0.28, 5), 0x111111, at(Math.cos(a) * 0.16, 0.05 + Math.sin(a) * 0.16, -1.345, Math.PI / 2, 0, a + Math.PI * 0.9)));
  }
  // drum stand rails and the two sticks on top
  head.push(part(box(0.08, 0.5, 0.08), 0x3a2a1a, at(-0.45, -0.45, -0.75)), part(box(0.08, 0.5, 0.08), 0x3a2a1a, at(0.45, -0.45, -0.75)));
  head.push(part(cyl(0.035, 0.035, 0.9, 6), 0xd6b77a, at(-0.15, 0.72, -0.6, 0.2, 0, 0.9)));
  head.push(part(cyl(0.035, 0.035, 0.9, 6), 0xd6b77a, at(0.15, 0.72, -0.6, 0.2, 0, -0.9)));
  head.push(part(sphere(0.06, 5, 4), 0xd6b77a, at(-0.5, 0.92, -0.53)), part(sphere(0.06, 5, 4), 0xd6b77a, at(0.5, 0.92, -0.53)));
  return assemble({
    cart: cart(lacquer, COLORS.gold, 0x2b1a12),
    head,
    glow: 0xffd27a,
    eyes: [
      [-0.38, 0.5, -1.33],
      [0.38, 0.5, -1.33],
    ],
    eyeR: 0.06,
    mouth: [0, 0.05, -1.36],
    mouthR: 0.5,
  });
}
const INK_RIM = 0x1c1917;

function koi(): LauncherParts {
  const white = 0xfafafa;
  const orange = 0xf97316;
  const red = 0xdc2626;
  const head: Parts = [
    part(sphere(0.62, 12, 9), white, at(0, 0.05, -0.55, 0, 0, 0, 0.85, 0.8, 1.35)),
    // patches
    part(sphere(0.34, 8, 6), orange, at(0.22, 0.36, -0.75, 0, 0, 0, 1.2, 0.7, 1.3)),
    part(sphere(0.3, 8, 6), red, at(-0.3, 0.3, -0.15, 0, 0, 0, 1.1, 0.7, 1.2)),
    part(sphere(0.24, 8, 6), orange, at(-0.1, 0.42, 0.25, 0, 0, 0, 1, 0.6, 1.2)),
    // round open mouth, lips and barbels
    part(cyl(0.3, 0.36, 0.22, 14), orange, alongZ(0, -0.02, -1.38)),
    part(cyl(0.22, 0.22, 0.24, 12), 0x2b0b0b, alongZ(0, -0.02, -1.4)),
    part(box(0.03, 0.03, 0.5), orange, at(-0.3, -0.18, -1.45, 0.4, 0.5, 0)),
    part(box(0.03, 0.03, 0.5), orange, at(0.3, -0.18, -1.45, 0.4, -0.5, 0)),
    // dorsal fin, side fins, tail
    part(cone(0.32, 0.7, 4), red, at(0, 0.7, -0.2, -0.9, 0, 0, 0.25, 1, 1)),
    part(box(0.5, 0.04, 0.3), white, at(-0.6, -0.2, -0.75, 0, 0.4, -0.5)),
    part(box(0.5, 0.04, 0.3), white, at(0.6, -0.2, -0.75, 0, -0.4, 0.5)),
    part(cone(0.35, 0.7, 4), orange, at(-0.25, 0.25, 0.85, 1.2, 0, 0.55, 0.3, 1, 1)),
    part(cone(0.35, 0.7, 4), orange, at(0.25, 0.25, 0.85, 1.2, 0, -0.55, 0.3, 1, 1)),
  ];
  // a few scales along the back
  for (let i = 0; i < 4; i++) head.push(part(sphere(0.08, 5, 3), 0xfde68a, at(0, 0.55 - i * 0.02, -0.9 + i * 0.3, 0, 0, 0, 1, 0.4, 1)));
  return assemble({
    cart: cart(0x1e3a5f, 0x7dd3fc, 0x0f2440, 0x0f2440, 0xe0f2fe),
    head,
    glow: 0xfff2a8,
    eyes: [
      [-0.42, 0.2, -1.05],
      [0.42, 0.2, -1.05],
    ],
    eyeR: 0.09,
    mouth: [0, -0.02, -1.53],
    mouthR: 0.24,
  });
}

function bamboo(): LauncherParts {
  const green = 0x65a30d;
  const node = 0x3f6212;
  const head: Parts = [];
  const tubes: [number, number][] = [[0, 0]];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    tubes.push([Math.cos(a) * 0.36, Math.sin(a) * 0.36]);
  }
  for (const [x, y] of tubes) {
    head.push(part(cyl(0.17, 0.17, 1.7, 8), green, alongZ(x, y, -0.55)));
    head.push(part(cyl(0.185, 0.185, 0.05, 8), node, alongZ(x, y, -0.95)));
    head.push(part(cyl(0.185, 0.185, 0.05, 8), node, alongZ(x, y, -0.2)));
    head.push(part(cyl(0.12, 0.12, 0.02, 8), 0x1a2e05, alongZ(x, y, -1.41)));
    // rocket nose poking out of the outer tubes
    if (x !== 0 || y !== 0) head.push(part(cone(0.1, 0.22, 6), 0xdc2626, at(x, y, -1.5, -Math.PI / 2, 0, 0)));
  }
  // rope bindings
  head.push(part(cyl(0.6, 0.6, 0.1, 12), 0xa16207, alongZ(0, 0, -1.15)));
  head.push(part(cyl(0.6, 0.6, 0.1, 12), 0xa16207, alongZ(0, 0, 0.05)));
  // paper streamers
  head.push(part(box(0.08, 0.4, 0.02), 0xfef3c7, at(-0.55, -0.15, -1.15, 0, 0, 0.2)));
  head.push(part(box(0.08, 0.4, 0.02), 0xfef3c7, at(0.55, -0.15, -1.15, 0, 0, -0.2)));
  return assemble({
    cart: cart(0xc8a165, 0xa16207, 0x8b6b3f, 0x5b4636, 0xd6c08a),
    head,
    glow: 0xffb347,
    eyes: [
      [-0.36, 0.62, -0.3],
      [0.36, 0.62, -0.3],
    ],
    eyeR: 0.07,
    mouth: [0, 0, -1.43],
    mouthR: 0.15,
  });
}

function komainu(): LauncherParts {
  const stone = 0x9ca3af;
  const dark = 0x6b7280;
  const head: Parts = [
    part(cyl(0.44, 0.52, 1.2, 10), stone, alongZ(0, 0, 0.1, 0.12)),
    part(cyl(0.5, 0.5, 0.16, 10), 0xb91c1c, alongZ(0, 0, -0.35, 0.12)),
    part(box(1.0, 0.78, 0.8), stone, at(0, 0.18, -0.8)),
    part(box(0.74, 0.36, 0.5), stone, at(0, 0.0, -1.35)),
    part(box(0.7, 0.14, 0.55), dark, at(0, -0.32, -1.28, 0.2, 0, 0)),
    part(box(0.6, 0.18, 0.05), 0x7f1d1d, at(0, -0.17, -1.58)),
    // fangs
    part(cone(0.05, 0.16, 4), 0xffffff, at(-0.2, -0.12, -1.58, Math.PI, 0, 0)),
    part(cone(0.05, 0.16, 4), 0xffffff, at(0.2, -0.12, -1.58, Math.PI, 0, 0)),
    part(cone(0.05, 0.16, 4), 0xffffff, at(-0.2, -0.3, -1.52)),
    part(cone(0.05, 0.16, 4), 0xffffff, at(0.2, -0.3, -1.52)),
    // nose, brows, single horn, ears
    part(sphere(0.12, 6, 4), dark, at(0, 0.18, -1.6)),
    part(ico(0.16, 0), dark, at(-0.28, 0.55, -1.12)),
    part(ico(0.16, 0), dark, at(0.28, 0.55, -1.12)),
    part(cone(0.08, 0.42, 6), dark, at(0, 0.72, -0.9, -0.4, 0, 0)),
    part(box(0.22, 0.3, 0.08), dark, at(-0.58, 0.4, -0.75, 0, 0.3, 0.5)),
    part(box(0.22, 0.3, 0.08), dark, at(0.58, 0.4, -0.75, 0, -0.3, -0.5)),
    // gold bell under the chin
    part(sphere(0.14, 8, 6), COLORS.gold, at(0, -0.45, -0.55)),
  ];
  // curly mane all round the head
  for (let i = 0; i < 9; i++) {
    const a = -1.6 + (i / 8) * 3.2;
    head.push(part(ico(0.2, 0), dark, at(Math.sin(a) * 0.62, 0.15 + Math.cos(a) * 0.5, -0.4)));
  }
  return assemble({
    cart: cart(0x57534e, 0xb91c1c, 0x44403c, 0x292524, COLORS.gold),
    head,
    glow: 0xfde047,
    eyes: [
      [-0.28, 0.36, -1.21],
      [0.28, 0.36, -1.21],
    ],
    eyeR: 0.1,
    mouth: [0, -0.2, -1.6],
    mouthR: 0.24,
  });
}

function lantern(): LauncherParts {
  const red = 0xdc2626;
  const head: Parts = [
    // a big paper lantern turned to face the field
    part(sphere(0.66, 12, 10), red, at(0, 0.1, -0.7, Math.PI / 2, 0, 0, 1, 1.35, 1)),
    part(cyl(0.38, 0.38, 0.14, 12), 0x111111, alongZ(0, 0.1, -1.55)),
    part(cyl(0.38, 0.38, 0.14, 12), 0x111111, alongZ(0, 0.1, 0.15)),
    part(cyl(0.3, 0.42, 0.4, 10), 0x111111, alongZ(0, 0.05, 0.45)),
    // painted tongue of the lantern spirit
    part(box(0.2, 0.04, 0.4), 0xf472b6, at(0, -0.38, -1.3, -0.35, 0, 0)),
    // tassel
    part(cyl(0.02, 0.02, 0.3, 4), COLORS.gold, at(0, -0.55, -0.7)),
    part(cone(0.08, 0.25, 6), COLORS.gold, at(0, -0.78, -0.7, Math.PI, 0, 0)),
  ];
  // bamboo ribs
  for (let i = -3; i <= 3; i++) {
    const z = -0.7 + i * 0.22;
    const r = Math.sqrt(Math.max(0.01, 1 - (i * 0.22 / 0.89) ** 2)) * 0.665;
    head.push(part(cyl(r, r, 0.03, 12), 0x7f1d1d, alongZ(0, 0.1, z)));
  }
  return assemble({
    cart: cart(0x3f3f46, 0xdc2626, 0x27272a, 0x18181b, COLORS.gold),
    head,
    glow: 0xfff1b8,
    eyes: [
      [-0.3, 0.35, -1.35],
      [0.3, 0.35, -1.35],
    ],
    eyeR: 0.12,
    mouth: [0, 0.1, -1.63],
    mouthR: 0.3,
  });
}

function tortoise(): LauncherParts {
  const shell = 0x1f3d2b;
  const plate = 0x2f5d3f;
  const skin = 0x3f4f3a;
  const c = cart(0x292524, 0x0f766e, 0x1c1917, 0x111111, 0x5eead4);
  // the shell sits on the cart; the head is the barrel
  c.push(part(sphere(1.0, 12, 6), shell, at(0, 0.95, 0.35, 0, 0, 0, 1.0, 0.55, 0.95)));
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2;
    c.push(part(cyl(0.22, 0.26, 0.08, 6), plate, at(Math.cos(a) * 0.55, 1.33, 0.35 + Math.sin(a) * 0.5, Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.4)));
  }
  c.push(part(cyl(0.26, 0.3, 0.1, 6), plate, at(0, 1.5, 0.35)));
  // the snake of the Black Tortoise, coiled round the shell
  c.push(part(new THREE.TorusGeometry(1.0, 0.08, 5, 20), 0x4c1d95, at(0, 0.92, 0.35, Math.PI / 2, 0, 0, 1, 0.95, 1)));
  c.push(part(cone(0.12, 0.3, 5), 0x4c1d95, at(0.95, 1.05, 0.95, 0.6, 0, -0.6)));
  const head: Parts = [
    part(cyl(0.3, 0.36, 1.1, 10), skin, alongZ(0, -0.1, -0.35, 0.1)),
    part(sphere(0.42, 10, 8), skin, at(0, 0.0, -1.1, 0, 0, 0, 1, 0.85, 1.25)),
    part(box(0.5, 0.06, 0.4), shade(skin, 0.6), at(0, -0.15, -1.38)),
    part(cone(0.18, 0.2, 4), 0xa3a3a3, at(0, 0.0, -1.6, -Math.PI / 2, Math.PI / 4, 0)),
    part(box(0.12, 0.06, 0.2), shade(skin, 0.7), at(-0.22, 0.3, -1.2, 0, 0, 0.3)),
    part(box(0.12, 0.06, 0.2), shade(skin, 0.7), at(0.22, 0.3, -1.2, 0, 0, -0.3)),
  ];
  return assemble({
    cart: c,
    head,
    glow: 0x5eead4,
    eyes: [
      [-0.26, 0.18, -1.36],
      [0.26, 0.18, -1.36],
    ],
    eyeR: 0.07,
    mouth: [0, -0.1, -1.6],
    mouthR: 0.2,
  });
}

function thunder(): LauncherParts {
  const violet = 0x6d28d9;
  const head: Parts = [
    part(cyl(0.38, 0.46, 1.5, 12), 0x1e3a8a, alongZ(0, 0, -0.55)),
    part(cyl(0.44, 0.44, 0.12, 12), COLORS.gold, alongZ(0, 0, -1.3)),
    // the thunder god's ring of drums
    part(new THREE.TorusGeometry(0.95, 0.06, 5, 24), COLORS.gold, at(0, 0.1, -0.35)),
  ];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    const x = Math.cos(a) * 0.95;
    const y = 0.1 + Math.sin(a) * 0.95;
    head.push(part(cyl(0.17, 0.17, 0.16, 10), violet, alongZ(x, y, -0.35)));
    head.push(part(cyl(0.15, 0.15, 0.02, 10), 0xf5e6c8, alongZ(x, y, -0.44)));
  }
  // two zig-zag bolts rising behind
  for (const sx of [-1, 1]) {
    head.push(part(box(0.08, 0.36, 0.06), 0xfde047, at(sx * 0.32, 0.6, 0.25, 0, 0, sx * 0.5)));
    head.push(part(box(0.08, 0.36, 0.06), 0xfde047, at(sx * 0.38, 0.9, 0.25, 0, 0, -sx * 0.5)));
  }
  return assemble({
    cart: cart(0x1e1b4b, COLORS.gold, 0x312e81, 0x0f0d2e, 0xfde047),
    head,
    glow: 0x93c5fd,
    eyes: [
      [-0.95, 0.1, -0.45],
      [0.95, 0.1, -0.45],
      [0, 1.05, -0.45],
    ],
    eyeR: 0.08,
    mouth: [0, 0, -1.37],
    mouthR: 0.34,
  });
}

function phoenix(): LauncherParts {
  const red = 0xdc2626;
  const orange = 0xf97316;
  const gold = 0xfacc15;
  const head: Parts = [
    part(cyl(0.36, 0.48, 1.2, 10), red, alongZ(0, 0, 0.05, 0.15)),
    part(sphere(0.5, 10, 8), orange, at(0, 0.15, -0.85, 0, 0, 0, 0.95, 0.9, 1.1)),
    // open beak
    part(cone(0.22, 0.6, 6), gold, at(0, 0.12, -1.45, -Math.PI / 2 - 0.12, 0, 0)),
    part(cone(0.16, 0.42, 6), shade(gold, 0.8), at(0, -0.1, -1.35, -Math.PI / 2 + 0.25, 0, 0)),
    part(box(0.18, 0.22, 0.12), red, at(0, -0.3, -1.0)),
  ];
  // feather collar round the neck
  for (let i = 0; i < 8; i++) {
    const a = -1.4 + (i / 7) * 2.8;
    head.push(part(cone(0.14, 0.6, 4), i % 2 ? gold : orange, at(Math.sin(a) * 0.45, 0.1 + Math.cos(a) * 0.35, -0.35, 1.4, 0, -a * 0.7)));
  }
  // crest
  for (let i = 0; i < 5; i++) {
    const a = -0.6 + (i / 4) * 1.2;
    head.push(part(cone(0.07, 0.7, 4), i === 2 ? gold : red, at(Math.sin(a) * 0.25, 0.75, -0.75 + Math.abs(a) * 0.2, 0.5, 0, -a)));
  }
  const c = cart(0x7c2d12, gold, 0x431407, 0x431407, gold);
  // folded wings along the cart and a fan of tail plumes behind
  c.push(part(box(0.2, 0.5, 1.6), orange, at(-1.0, 1.05, 0.2, 0, 0, 0.3)));
  c.push(part(box(0.2, 0.5, 1.6), orange, at(1.0, 1.05, 0.2, 0, 0, -0.3)));
  for (let i = 0; i < 5; i++) {
    const a = -0.7 + (i / 4) * 1.4;
    c.push(part(cone(0.16, 1.5, 4), i % 2 ? gold : red, at(Math.sin(a) * 0.6, 1.3, 1.25, -1.0, 0, -a, 0.5, 1, 1)));
  }
  return assemble({
    cart: c,
    head,
    glow: 0xfff7ae,
    eyes: [
      [-0.3, 0.32, -1.18],
      [0.3, 0.32, -1.18],
    ],
    eyeR: 0.07,
    mouth: [0, 0.0, -1.62],
    mouthR: 0.22,
  });
}

const dragon = (colors: [number, number, number]) => () => buildLauncher(colors);

export const LAUNCHER_MODELS: Record<string, LauncherModel> = {
  jade: { build: dragon([0x2f9e78, 0xe8c15a, 0xfff2a8]), muzzle: 0xffffff, voice: 'dragon' },
  crimson: { build: dragon([0xc0392b, 0xf4d03f, 0xfff5c0]), muzzle: 0xffe4d6, sparks: 0xf97316, voice: 'dragon' },
  taiko: { build: taiko, muzzle: 0xfde68a, voice: 'drum' },
  koi: { build: koi, muzzle: 0xbae6fd, sparks: 0x7dd3fc, voice: 'splash' },
  gold: { build: dragon([0xd4a017, 0x7a2e10, 0xffffff]), muzzle: 0xfff7d6, sparks: 0xfacc15, voice: 'dragon' },
  bamboo: { build: bamboo, muzzle: 0xd6d3d1, sparks: 0xffb347, voice: 'rocket' },
  shadow: { build: dragon([0x2b2d42, 0x8d99ae, 0x7df9ff]), muzzle: 0x94a3b8, sparks: 0x7df9ff, voice: 'dragon' },
  komainu: { build: komainu, muzzle: 0xe7e5e4, voice: 'roar' },
  lantern: { build: lantern, muzzle: 0xfff1b8, sparks: 0xfbbf24, voice: 'paper' },
  tortoise: { build: tortoise, muzzle: 0x99f6e4, voice: 'stone' },
  thunder: { build: thunder, muzzle: 0xdbeafe, sparks: 0x93c5fd, voice: 'thunder' },
  phoenix: { build: phoenix, muzzle: 0xfed7aa, sparks: 0xf97316, voice: 'flame' },
};

export function launcherModel(id: string): LauncherModel {
  return LAUNCHER_MODELS[id] ?? LAUNCHER_MODELS.jade;
}
