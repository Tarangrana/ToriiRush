// Every model in the game, built from primitives. Models face −z (away from the camera) with
// their origin at ground level.
import * as THREE from 'three';
import { COLORS } from './palette';
import { at, box, cone, cyl, dodeca, ico, merge, part, scaleWithSwing, sphere } from './geometry';

export interface NinjaColors {
  body: number;
  band: number;
  scarf?: number;
}

export function ninjaGeometry(c: NinjaColors): THREE.BufferGeometry {
  const dark = new THREE.Color(c.body).multiplyScalar(0.62).getHex();
  const parts = [
    // legs
    part(box(0.09, 0.2, 0.1), dark, at(-0.07, 0.1, 0), [0.8, 0.22]),
    part(box(0.09, 0.2, 0.1), dark, at(0.07, 0.1, 0), [-0.8, 0.22]),
    // torso, belt, arms
    part(cyl(0.12, 0.16, 0.3, 8), c.body, at(0, 0.34, 0)),
    part(cyl(0.165, 0.165, 0.05, 8), COLORS.ninjaDark, at(0, 0.24, 0)),
    part(box(0.07, 0.22, 0.08), c.body, at(-0.17, 0.36, -0.02, 0.3, 0, 0.28), [-0.7, 0.48]),
    part(box(0.07, 0.22, 0.08), c.body, at(0.17, 0.36, -0.02, 0.3, 0, -0.28), [0.7, 0.48]),
    // head, face slit, eyes
    part(sphere(0.17, 10, 8), c.body, at(0, 0.62, 0)),
    part(box(0.22, 0.075, 0.08), COLORS.skin, at(0, 0.63, -0.125)),
    part(box(0.04, 0.04, 0.02), 0x111111, at(-0.05, 0.635, -0.168)),
    part(box(0.04, 0.04, 0.02), 0x111111, at(0.05, 0.635, -0.168)),
    // headband and its tails
    part(cyl(0.178, 0.178, 0.065, 10), c.band, at(0, 0.71, 0)),
    part(box(0.05, 0.035, 0.24), c.band, at(-0.05, 0.7, 0.24, 0.45, 0.15, 0)),
    part(box(0.05, 0.035, 0.2), c.band, at(0.05, 0.68, 0.22, 0.65, -0.1, 0)),
    // sword on the back
    part(box(0.035, 0.42, 0.035), 0x3a3a44, at(0.07, 0.46, 0.15, 0, 0, 0.65)),
    part(box(0.09, 0.02, 0.09), COLORS.gold, at(0.135, 0.56, 0.15, 0, 0, 0.65)),
  ];
  if (c.scarf !== undefined) {
    parts.push(part(box(0.3, 0.06, 0.08), c.scarf, at(0, 0.5, -0.03)));
    parts.push(part(box(0.12, 0.05, 0.42), c.scarf, at(-0.06, 0.45, 0.25, 0.5, 0, 0.1)));
  }
  return merge(parts);
}

export function grandmasterGeometry(band: number): THREE.BufferGeometry {
  return scaleWithSwing(ninjaGeometry({ body: COLORS.grandmasterBody, band, scarf: COLORS.scarf }), 2.7);
}

export function oniGeometry(): THREE.BufferGeometry {
  const body = part(ico(0.24, 1), COLORS.oni, at(0, 0.33, 0, 0, 0, 0, 1, 0.95, 0.9));
  return merge([
    part(cyl(0.06, 0.07, 0.16), COLORS.oniDark, at(-0.09, 0.08, 0), [0.9, 0.18]),
    part(cyl(0.06, 0.07, 0.16), COLORS.oniDark, at(0.09, 0.08, 0), [-0.9, 0.18]),
    body,
    part(cyl(0.2, 0.235, 0.11, 8), COLORS.loincloth, at(0, 0.17, 0)),
    part(sphere(0.07, 6, 4), COLORS.oniDark, at(-0.24, 0.3, -0.02), [-0.8, 0.4]),
    part(sphere(0.07, 6, 4), COLORS.oniDark, at(0.24, 0.3, -0.02), [0.8, 0.4]),
    part(sphere(0.058, 6, 5), 0xffffff, at(-0.08, 0.41, -0.19)),
    part(sphere(0.058, 6, 5), 0xffffff, at(0.08, 0.41, -0.19)),
    part(sphere(0.028, 5, 4), 0x111111, at(-0.08, 0.41, -0.24)),
    part(sphere(0.028, 5, 4), 0x111111, at(0.08, 0.41, -0.24)),
    part(box(0.13, 0.035, 0.03), 0x3a0d0d, at(0, 0.29, -0.215)),
    part(cone(0.018, 0.05, 4), 0xffffff, at(-0.04, 0.32, -0.225)),
    part(cone(0.018, 0.05, 4), 0xffffff, at(0.04, 0.32, -0.225)),
    part(cone(0.05, 0.17, 6), COLORS.horn, at(-0.11, 0.56, -0.02, 0, 0, 0.4)),
    part(cone(0.05, 0.17, 6), COLORS.horn, at(0.11, 0.56, -0.02, 0, 0, -0.4)),
  ]);
}

export function bruteGeometry(): THREE.BufferGeometry {
  const parts = [
    part(cyl(0.14, 0.15, 0.42), 0x6a040f, at(-0.23, 0.21, 0), [0.55, 0.45]),
    part(cyl(0.14, 0.15, 0.42), 0x6a040f, at(0.23, 0.21, 0), [-0.55, 0.45]),
    part(ico(0.5, 1), COLORS.brute, at(0, 0.78, 0, 0, 0, 0, 1.1, 1, 0.85)),
    part(cyl(0.48, 0.52, 0.2, 10), COLORS.loincloth, at(0, 0.45, 0)),
    part(box(0.4, 0.06, 0.06), 0x1a1a1a, at(0, 0.45, -0.5)),
    part(sphere(0.3, 8, 6), COLORS.bruteHead, at(0, 1.32, -0.05)),
    part(sphere(0.07, 6, 4), 0xffd60a, at(-0.11, 1.38, -0.31)),
    part(sphere(0.07, 6, 4), 0xffd60a, at(0.11, 1.38, -0.31)),
    part(box(0.26, 0.05, 0.05), 0x2b0707, at(0, 1.22, -0.33)),
    part(cone(0.09, 0.32, 6), COLORS.horn, at(-0.2, 1.62, -0.02, 0, 0, 0.45)),
    part(cone(0.09, 0.32, 6), COLORS.horn, at(0.2, 1.62, -0.02, 0, 0, -0.45)),
    part(box(0.36, 0.2, 0.42), COLORS.iron, at(-0.52, 1.08, 0, 0, 0, 0.3)),
    part(box(0.36, 0.2, 0.42), COLORS.iron, at(0.52, 1.08, 0, 0, 0, -0.3)),
    part(cyl(0.11, 0.11, 0.5), COLORS.brute, at(-0.6, 0.75, -0.05), [-0.4, 1.0]),
    part(cyl(0.11, 0.11, 0.5), COLORS.brute, at(0.6, 0.75, -0.05), [0.4, 1.0]),
    // kanabo club
    part(cyl(0.16, 0.07, 1.25, 8), 0x3b2a22, at(0.68, 1.05, -0.35, -0.55, 0, -0.15)),
  ];
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    parts.push(part(cone(0.04, 0.12, 4), COLORS.iron, at(0.68 + Math.cos(a) * 0.14, 1.45 + Math.sin(a) * 0.08, -0.6 + Math.sin(a) * 0.1, Math.sin(a), 0, Math.cos(a) * 1.4)));
  }
  return merge(parts);
}

/** Blob shadow under units. */
export function shadowGeometry(): THREE.BufferGeometry {
  const g = new THREE.CircleGeometry(1, 12);
  g.rotateX(-Math.PI / 2);
  return g;
}

// ---------------------------------------------------------------------------
// Launcher

export interface LauncherParts {
  group: THREE.Group;
  /** Recoils along +z when firing. */
  head: THREE.Group;
  eyes: THREE.MeshBasicMaterial;
  mouthGlow: THREE.Mesh<THREE.CircleGeometry, THREE.MeshBasicMaterial>;
}

export function buildLauncher(colors: [number, number, number]): LauncherParts {
  const [skin, accent, glow] = colors;
  const skinDark = new THREE.Color(skin).multiplyScalar(0.7).getHex();
  const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  const group = new THREE.Group();

  const cart = merge([
    part(box(1.9, 0.42, 1.5), COLORS.woodLight, at(0, 0.5, 0.1)),
    part(box(2.0, 0.08, 1.6), COLORS.gold, at(0, 0.72, 0.1)),
    part(box(1.4, 0.3, 1.1), 0x5d3a1a, at(0, 0.88, 0.2)),
    part(cyl(0.34, 0.34, 0.16, 12), 0x3a2a1a, at(-1.02, 0.34, -0.4, 0, 0, Math.PI / 2)),
    part(cyl(0.34, 0.34, 0.16, 12), 0x3a2a1a, at(1.02, 0.34, -0.4, 0, 0, Math.PI / 2)),
    part(cyl(0.34, 0.34, 0.16, 12), 0x3a2a1a, at(-1.02, 0.34, 0.6, 0, 0, Math.PI / 2)),
    part(cyl(0.34, 0.34, 0.16, 12), 0x3a2a1a, at(1.02, 0.34, 0.6, 0, 0, Math.PI / 2)),
    part(cyl(0.1, 0.1, 0.2, 8), COLORS.gold, at(-1.04, 0.34, -0.4, 0, 0, Math.PI / 2)),
    part(cyl(0.1, 0.1, 0.2, 8), COLORS.gold, at(1.04, 0.34, -0.4, 0, 0, Math.PI / 2)),
    part(cyl(0.1, 0.1, 0.2, 8), COLORS.gold, at(-1.04, 0.34, 0.6, 0, 0, Math.PI / 2)),
    part(cyl(0.1, 0.1, 0.2, 8), COLORS.gold, at(1.04, 0.34, 0.6, 0, 0, Math.PI / 2)),
  ]);
  group.add(new THREE.Mesh(cart, mat));

  const head = new THREE.Group();
  head.position.set(0, 1.25, 0.2);
  const headParts = [
    // neck / barrel
    part(cyl(0.42, 0.52, 1.3, 12), skin, at(0, 0, 0.1, Math.PI / 2 - 0.12, 0, 0)),
    part(cyl(0.45, 0.45, 0.12, 12), accent, at(0, 0, 0.55, Math.PI / 2 - 0.12, 0, 0)),
    part(cyl(0.45, 0.45, 0.12, 12), accent, at(0, 0.03, -0.25, Math.PI / 2 - 0.12, 0, 0)),
    // head block, snout, jaw
    part(box(0.95, 0.62, 0.8), skin, at(0, 0.12, -0.75)),
    part(box(0.72, 0.34, 0.6), skin, at(0, 0.02, -1.35)),
    part(box(0.68, 0.14, 0.62), skinDark, at(0, -0.3, -1.25, 0.12, 0, 0)),
    part(box(0.18, 0.1, 0.1), skinDark, at(-0.18, 0.2, -1.62)),
    part(box(0.18, 0.1, 0.1), skinDark, at(0.18, 0.2, -1.62)),
    // brows, horns, whiskers
    part(box(0.3, 0.1, 0.3), accent, at(-0.28, 0.48, -0.9, 0, 0, 0.25)),
    part(box(0.3, 0.1, 0.3), accent, at(0.28, 0.48, -0.9, 0, 0, -0.25)),
    part(cone(0.09, 0.7, 6), accent, at(-0.28, 0.65, -0.45, 1.05, 0, 0.25)),
    part(cone(0.09, 0.7, 6), accent, at(0.28, 0.65, -0.45, 1.05, 0, -0.25)),
    part(box(0.04, 0.04, 0.7), accent, at(-0.42, -0.05, -1.4, 0, 0.6, 0.2)),
    part(box(0.04, 0.04, 0.7), accent, at(0.42, -0.05, -1.4, 0, -0.6, -0.2)),
  ];
  // teeth
  for (let i = 0; i < 4; i++) {
    const x = -0.24 + i * 0.16;
    headParts.push(part(cone(0.04, 0.12, 4), 0xffffff, at(x, -0.18, -1.58, Math.PI, 0, 0)));
  }
  // mane
  for (let i = 0; i < 7; i++) {
    const a = -1.2 + (i / 6) * 2.4;
    headParts.push(part(cone(0.12, 0.55, 4), accent, at(Math.sin(a) * 0.5, 0.25 + Math.cos(a) * 0.35, -0.25, 1.35, 0, -a * 0.8)));
  }
  head.add(new THREE.Mesh(merge(headParts), mat));

  const eyes = new THREE.MeshBasicMaterial({ color: glow });
  const eyeGeo = new THREE.SphereGeometry(0.1, 8, 6);
  for (const x of [-0.3, 0.3]) {
    const e = new THREE.Mesh(eyeGeo, eyes);
    e.position.set(x, 0.26, -1.12);
    head.add(e);
  }
  const mouthGlow = new THREE.Mesh(
    new THREE.CircleGeometry(0.28, 14),
    new THREE.MeshBasicMaterial({ color: glow, transparent: true, opacity: 0, depthWrite: false }),
  );
  mouthGlow.position.set(0, -0.12, -1.67);
  head.add(mouthGlow);
  group.add(head);
  return { group, head, eyes, mouthGlow };
}

// ---------------------------------------------------------------------------
// Torii gate frame (seal panel and label are separate meshes)

export function toriiGeometry(w: number): THREE.BufferGeometry {
  const half = w / 2;
  const h = 2.3;
  return merge([
    part(cyl(0.13, 0.15, h, 10), COLORS.toriiRed, at(-half, h / 2, 0)),
    part(cyl(0.13, 0.15, h, 10), COLORS.toriiRed, at(half, h / 2, 0)),
    part(cyl(0.18, 0.18, 0.18, 10), COLORS.toriiBlack, at(-half, 0.09, 0)),
    part(cyl(0.18, 0.18, 0.18, 10), COLORS.toriiBlack, at(half, 0.09, 0)),
    // nuki (lower beam) and kasagi (top beam with upturned ends)
    part(box(w + 0.5, 0.14, 0.18), COLORS.toriiRed, at(0, h - 0.45, 0)),
    part(box(w + 0.7, 0.16, 0.28), COLORS.toriiRed, at(0, h, 0)),
    part(box(w + 0.9, 0.12, 0.34), COLORS.toriiBlack, at(0, h + 0.13, 0)),
    part(box(0.5, 0.12, 0.34), COLORS.toriiBlack, at(-(w + 0.9) / 2 - 0.15, h + 0.21, 0, 0, 0, 0.32)),
    part(box(0.5, 0.12, 0.34), COLORS.toriiBlack, at((w + 0.9) / 2 + 0.15, h + 0.21, 0, 0, 0, -0.32)),
    part(box(0.14, 0.42, 0.14), COLORS.toriiRed, at(0, h - 0.22, 0)),
  ]);
}

// ---------------------------------------------------------------------------
// Fortress

export function fortressGeometry(width: number, kind: 'gatehouse' | 'castle'): THREE.BufferGeometry {
  const w = width + 1.6;
  const d = 3;
  const parts: THREE.BufferGeometry[] = [
    // stone base with a darker plinth and a gate
    part(box(w, 1.7, d), COLORS.stone, at(0, 0.85, -d / 2)),
    part(box(w + 0.3, 0.3, d + 0.3), COLORS.stoneDark, at(0, 0.15, -d / 2)),
    part(box(width * 0.55, 1.2, 0.12), 0x3b2416, at(0, 0.6, 0.01)),
    part(box(width * 0.55 + 0.3, 0.16, 0.2), COLORS.toriiBlack, at(0, 1.25, 0.02)),
    // wooden hall
    part(box(w - 0.8, 1.1, d - 0.8), COLORS.wood, at(0, 2.25, -d / 2)),
    part(box(w - 0.6, 0.12, d - 0.6), COLORS.toriiBlack, at(0, 1.76, -d / 2)),
  ];
  // windows
  for (let i = -1; i <= 1; i++) parts.push(part(box(0.45, 0.4, 0.06), 0xffc46b, at(i * (w / 4), 2.3, -0.38)));
  // roof (square pyramid) with wide eaves
  const roof = (y: number, size: number, height: number) => {
    parts.push(part(cone(size, height, 4), COLORS.roofTile, at(0, y, -d / 2, 0, Math.PI / 4, 0, 1, 1, 0.62)));
    parts.push(part(box(size * 1.42, 0.08, size * 0.9), COLORS.toriiBlack, at(0, y - height / 2 + 0.04, -d / 2)));
  };
  roof(3.35, w * 0.78, 1.2);
  if (kind === 'castle') {
    parts.push(part(box(w - 1.8, 1.0, d - 1.3), 0xf1ece2, at(0, 4.0, -d / 2)));
    for (let i = -1; i <= 1; i += 2) parts.push(part(box(0.4, 0.35, 0.06), 0x2a2a2a, at(i * 0.7, 4.05, -0.67)));
    roof(4.95, w * 0.6, 1.1);
    parts.push(part(box(w - 3, 0.8, d - 1.8), 0xf1ece2, at(0, 5.6, -d / 2)));
    roof(6.35, w * 0.42, 0.95);
    parts.push(part(cone(0.16, 0.5, 5), COLORS.gold, at(-0.55, 6.9, -d / 2, 0, 0, 0.5)));
    parts.push(part(cone(0.16, 0.5, 5), COLORS.gold, at(0.55, 6.9, -d / 2, 0, 0, -0.5)));
  } else {
    parts.push(part(box(0.7, 0.6, 0.7), COLORS.wood, at(0, 4.0, -d / 2)));
    roof(4.45, 0.9, 0.6);
  }
  // corner banners
  for (const s of [-1, 1]) {
    parts.push(part(cyl(0.04, 0.04, 2.2, 6), COLORS.toriiBlack, at(s * (w / 2 - 0.15), 2.8, -0.1)));
    parts.push(part(box(0.06, 1.1, 0.55), 0xb91c1c, at(s * (w / 2 - 0.15), 3.3, 0.2)));
    parts.push(part(box(0.07, 0.3, 0.3), 0xfff1e0, at(s * (w / 2 - 0.15), 3.35, 0.2)));
  }
  return merge(parts);
}

// ---------------------------------------------------------------------------
// Obstacles

export function spinnerGeometry(len: number): THREE.BufferGeometry {
  return merge([
    part(cyl(0.3, 0.38, 0.5, 10), COLORS.iron, at(0, 0.25, 0)),
    part(box(len * 2, 0.08, 0.26), COLORS.blade, at(0, 0.45, 0)),
    part(box(len * 2 + 0.1, 0.03, 0.06), 0x9aa4b1, at(0, 0.45, -0.14)),
    part(cyl(0.12, 0.12, 0.16, 8), COLORS.gold, at(0, 0.56, 0)),
  ]);
}

export function sawGeometry(radius: number): THREE.BufferGeometry {
  const parts = [part(cyl(radius, radius, 0.08, 18), COLORS.blade, at(0, 0, 0, Math.PI / 2, 0, 0)), part(cyl(radius * 0.3, radius * 0.3, 0.12, 10), COLORS.iron, at(0, 0, 0, Math.PI / 2, 0, 0))];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    parts.push(part(cone(0.08, 0.2, 3), COLORS.blade, at(Math.cos(a) * radius, Math.sin(a) * radius, 0, 0, 0, a - Math.PI / 2)));
  }
  return merge(parts);
}

export function sawTrackGeometry(span: number): THREE.BufferGeometry {
  return merge([
    part(box(span, 0.12, 0.3), 0x3a3a44, at(0, 0.06, 0)),
    part(box(0.2, 0.4, 0.4), COLORS.iron, at(-span / 2, 0.2, 0)),
    part(box(0.2, 0.4, 0.4), COLORS.iron, at(span / 2, 0.2, 0)),
  ]);
}

export function wallGeometry(w: number, d: number): THREE.BufferGeometry {
  const parts = [part(box(w, 0.9, d), COLORS.stone, at(0, 0.45, 0)), part(box(w + 0.1, 0.14, d + 0.1), COLORS.stoneDark, at(0, 0.95, 0))];
  // stacked stone texture blocks along the front face
  const n = Math.max(1, Math.round(w / 0.6));
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + (i + 0.5) * (w / n);
    parts.push(part(box(w / n - 0.06, 0.3, 0.04), i % 2 ? COLORS.stoneDark : 0xb4b1aa, at(x, 0.3 + (i % 2) * 0.32, d / 2 + 0.01)));
  }
  return merge(parts);
}

// ---------------------------------------------------------------------------
// Scenery

export function treeGeometry(foliage: number, trunk: number, variant: number): THREE.BufferGeometry {
  const darker = new THREE.Color(foliage).multiplyScalar(0.85).getHex();
  if (variant === 0) {
    // round blossom tree
    return merge([
      part(cyl(0.12, 0.18, 1.4, 6), trunk, at(0, 0.7, 0)),
      part(cyl(0.06, 0.08, 0.7, 5), trunk, at(0.3, 1.3, 0, 0, 0, -0.7)),
      part(ico(0.85, 0), foliage, at(0, 1.9, 0)),
      part(ico(0.6, 0), darker, at(0.6, 1.6, 0.2)),
      part(ico(0.55, 0), foliage, at(-0.55, 1.65, -0.1)),
    ]);
  }
  // tall pine / layered tree
  return merge([
    part(cyl(0.1, 0.16, 1.2, 6), trunk, at(0, 0.6, 0)),
    part(cone(0.9, 1.2, 7), darker, at(0, 1.5, 0)),
    part(cone(0.7, 1.0, 7), foliage, at(0, 2.2, 0)),
    part(cone(0.45, 0.8, 7), darker, at(0, 2.8, 0)),
  ]);
}

export function lanternGeometry(stone: number): THREE.BufferGeometry {
  return merge([
    part(box(0.5, 0.15, 0.5), stone, at(0, 0.075, 0)),
    part(cyl(0.1, 0.12, 0.7, 6), stone, at(0, 0.5, 0)),
    part(box(0.45, 0.1, 0.45), stone, at(0, 0.9, 0)),
    part(box(0.36, 0.34, 0.36), stone, at(0, 1.12, 0)),
    part(cone(0.42, 0.3, 4), stone, at(0, 1.44, 0, 0, Math.PI / 4, 0)),
    part(sphere(0.06, 5, 4), stone, at(0, 1.62, 0)),
  ]);
}

/** Glowing window of a stone lantern (rendered with an unlit material). */
export function lanternLightGeometry(): THREE.BufferGeometry {
  return new THREE.BoxGeometry(0.38, 0.2, 0.38).translate(0, 1.12, 0);
}

export function bambooGeometry(color: number): THREE.BufferGeometry {
  const dark = new THREE.Color(color).multiplyScalar(0.8).getHex();
  const parts: THREE.BufferGeometry[] = [];
  const stalks = [
    [0, 0, 3.2],
    [0.35, 0.2, 2.6],
    [-0.3, 0.25, 2.9],
    [0.1, -0.35, 2.2],
  ];
  for (const [x, z, h] of stalks) {
    parts.push(part(cyl(0.06, 0.07, h, 6), color, at(x, h / 2, z)));
    for (let y = 0.6; y < h; y += 0.6) parts.push(part(cyl(0.075, 0.075, 0.05, 6), dark, at(x, y, z)));
    parts.push(part(cone(0.25, 0.6, 4), dark, at(x + 0.1, h, z, 0, 0, -0.6)));
  }
  return merge(parts);
}

export function rockGeometry(color: number): THREE.BufferGeometry {
  return merge([part(dodeca(0.5), color, at(0, 0.2, 0, 0.3, 0.5, 0, 1, 0.6, 0.9)), part(dodeca(0.3), color, at(0.45, 0.12, 0.1, 0.2, 0.1, 0.4, 1, 0.7, 1))]);
}

export function mountainGeometry(color: number): THREE.BufferGeometry {
  // Snow caps tinted toward the mountain colour so they don't glow at night.
  const snow = new THREE.Color(color).lerp(new THREE.Color(0xf4f4f8), 0.55).getHex();
  return merge([part(cone(1, 1, 6), color, at(0, 0.5, 0)), part(cone(0.32, 0.32, 6), snow, at(0, 0.84, 0))]);
}

// ---------------------------------------------------------------------------
// Elite enemies (all face −z like the others; enemies are turned to face the player by the view)

/** Kitsune runner: a quick orange fox spirit in a white mask. */
export function runnerGeometry(): THREE.BufferGeometry {
  const fur = 0xf97316;
  const dark = 0xc2410c;
  return merge([
    part(cyl(0.035, 0.04, 0.2, 5), dark, at(-0.08, 0.1, -0.1), [1, 0.22]),
    part(cyl(0.035, 0.04, 0.2, 5), dark, at(0.08, 0.1, -0.1), [-1, 0.22]),
    part(cyl(0.035, 0.04, 0.2, 5), dark, at(-0.08, 0.1, 0.12), [-1, 0.22]),
    part(cyl(0.035, 0.04, 0.2, 5), dark, at(0.08, 0.1, 0.12), [1, 0.22]),
    part(sphere(0.17, 8, 6), fur, at(0, 0.27, 0, 0, 0, 0, 0.85, 0.75, 1.35)),
    part(sphere(0.1, 6, 5), 0xfff7ed, at(0, 0.24, -0.16)),
    part(sphere(0.13, 8, 6), fur, at(0, 0.43, -0.2)),
    part(box(0.2, 0.12, 0.06), 0xffffff, at(0, 0.43, -0.32)),
    part(box(0.03, 0.06, 0.02), 0xdc2626, at(-0.05, 0.47, -0.355)),
    part(box(0.03, 0.06, 0.02), 0xdc2626, at(0.05, 0.47, -0.355)),
    part(cone(0.045, 0.12, 4), 0xffffff, at(0, 0.41, -0.38, -Math.PI / 2, 0, 0)),
    part(cone(0.055, 0.16, 4), fur, at(-0.08, 0.58, -0.18, 0, 0, 0.25)),
    part(cone(0.055, 0.16, 4), fur, at(0.08, 0.58, -0.18, 0, 0, -0.25)),
    part(cone(0.03, 0.06, 4), 0x1f2937, at(-0.1, 0.65, -0.18, 0, 0, 0.25)),
    part(cone(0.03, 0.06, 4), 0x1f2937, at(0.1, 0.65, -0.18, 0, 0, -0.25)),
    // big bushy tail with a white tip
    part(sphere(0.12, 7, 5), fur, at(0, 0.38, 0.3, 0.9, 0, 0, 0.9, 1.8, 0.9)),
    part(sphere(0.08, 6, 4), 0xffffff, at(0, 0.55, 0.42)),
  ]);
}

/** Shield oni: a blue oni behind a big round wooden shield. */
export function shieldGeometry(): THREE.BufferGeometry {
  const blue = 0x3b82f6;
  const blueDark = 0x1d4ed8;
  return merge([
    part(cyl(0.07, 0.08, 0.2), blueDark, at(-0.11, 0.1, 0.04), [0.7, 0.22]),
    part(cyl(0.07, 0.08, 0.2), blueDark, at(0.11, 0.1, 0.04), [-0.7, 0.22]),
    part(ico(0.29, 1), blue, at(0, 0.42, 0.05, 0, 0, 0, 1, 1, 0.9)),
    part(cyl(0.26, 0.28, 0.1, 8), COLORS.loincloth, at(0, 0.22, 0.05)),
    part(cone(0.05, 0.18, 6), COLORS.horn, at(-0.13, 0.72, 0.05, 0, 0, 0.4)),
    part(cone(0.05, 0.18, 6), COLORS.horn, at(0.13, 0.72, 0.05, 0, 0, -0.4)),
    part(sphere(0.05, 6, 4), 0xffffff, at(-0.09, 0.62, -0.18)),
    part(sphere(0.05, 6, 4), 0xffffff, at(0.09, 0.62, -0.18)),
    // shield: wooden disc, iron rim, red crest
    part(cyl(0.34, 0.34, 0.07, 14), 0x8b5a2b, at(0, 0.4, -0.3, Math.PI / 2, 0, 0)),
    part(cyl(0.36, 0.36, 0.04, 14), COLORS.iron, at(0, 0.4, -0.27, Math.PI / 2, 0, 0)),
    part(cyl(0.13, 0.13, 0.08, 10), 0xdc2626, at(0, 0.4, -0.34, Math.PI / 2, 0, 0)),
    part(cyl(0.05, 0.05, 0.09, 8), COLORS.gold, at(0, 0.4, -0.35, Math.PI / 2, 0, 0)),
  ]);
}

/** Tengu archer: red long-nosed mountain spirit with black wings and a bow. */
export function archerGeometry(): THREE.BufferGeometry {
  const robe = 0xe7c58f;
  const face = 0xdc2626;
  const wing = 0x1f2937;
  return merge([
    part(cyl(0.06, 0.07, 0.18), 0x44403c, at(-0.08, 0.09, 0), [0.8, 0.2]),
    part(cyl(0.06, 0.07, 0.18), 0x44403c, at(0.08, 0.09, 0), [-0.8, 0.2]),
    part(cyl(0.14, 0.2, 0.38, 8), robe, at(0, 0.36, 0)),
    part(cyl(0.21, 0.21, 0.05, 8), 0x7c2d12, at(0, 0.28, 0)),
    part(sphere(0.16, 8, 6), face, at(0, 0.67, 0)),
    part(cone(0.045, 0.24, 5), face, at(0, 0.66, -0.25, -Math.PI / 2, 0, 0)),
    part(box(0.12, 0.08, 0.12), 0x111111, at(0, 0.83, -0.02)),
    part(box(0.05, 0.03, 0.02), 0x111111, at(-0.06, 0.71, -0.15)),
    part(box(0.05, 0.03, 0.02), 0x111111, at(0.06, 0.71, -0.15)),
    // wings
    part(box(0.05, 0.42, 0.26), wing, at(-0.2, 0.55, 0.16, 0.3, 0.5, 0.35)),
    part(box(0.05, 0.42, 0.26), wing, at(0.2, 0.55, 0.16, 0.3, -0.5, -0.35)),
    // bow held out in front
    part(new THREE.TorusGeometry(0.22, 0.018, 4, 12, Math.PI), 0x6b3f1d, at(0.18, 0.45, -0.18, 0, Math.PI / 2, Math.PI / 2)),
    part(box(0.008, 0.44, 0.008), 0xf5f5f4, at(0.18, 0.45, -0.18)),
  ]);
}

/** Tanuki bomber: a round raccoon-dog hauling a lit bomb. */
export function bomberGeometry(): THREE.BufferGeometry {
  const fur = 0x8d6e63;
  const dark = 0x3e2723;
  return merge([
    part(cyl(0.06, 0.07, 0.14), dark, at(-0.1, 0.07, 0), [0.9, 0.16]),
    part(cyl(0.06, 0.07, 0.14), dark, at(0.1, 0.07, 0), [-0.9, 0.16]),
    part(ico(0.26, 1), fur, at(0, 0.34, 0)),
    part(sphere(0.17, 8, 6), 0xd7ccc8, at(0, 0.3, -0.13)),
    part(sphere(0.16, 8, 6), fur, at(0, 0.6, -0.04)),
    part(box(0.28, 0.08, 0.1), dark, at(0, 0.62, -0.14)),
    part(sphere(0.03, 5, 4), 0xffffff, at(-0.06, 0.63, -0.2)),
    part(sphere(0.03, 5, 4), 0xffffff, at(0.06, 0.63, -0.2)),
    part(sphere(0.035, 5, 4), 0x111111, at(0, 0.56, -0.2)),
    part(sphere(0.05, 5, 4), dark, at(-0.11, 0.74, -0.02)),
    part(sphere(0.05, 5, 4), dark, at(0.11, 0.74, -0.02)),
    // striped tail
    part(cyl(0.07, 0.06, 0.1, 6), fur, at(0, 0.24, 0.3, 1.1, 0, 0)),
    part(cyl(0.065, 0.06, 0.08, 6), dark, at(0, 0.28, 0.38, 1.1, 0, 0)),
    part(cyl(0.06, 0.04, 0.1, 6), fur, at(0, 0.32, 0.46, 1.1, 0, 0)),
    // the bomb on its back, fuse and spark
    part(sphere(0.17, 10, 8), 0x1c1917, at(0, 0.6, 0.2)),
    part(cyl(0.05, 0.05, 0.05, 8), 0x57534e, at(0, 0.78, 0.2)),
    part(cyl(0.012, 0.012, 0.12, 4), 0xa8a29e, at(0.02, 0.86, 0.22, 0.3, 0, -0.3)),
    part(sphere(0.04, 5, 4), 0xfacc15, at(0.05, 0.93, 0.24)),
  ]);
}

export function arrowGeometry(): THREE.BufferGeometry {
  return merge([
    part(box(0.03, 0.03, 0.62), 0x6b3f1d, at(0, 0, 0)),
    part(cone(0.04, 0.1, 4), 0x9ca3af, at(0, 0, -0.35, -Math.PI / 2, 0, 0)),
    part(box(0.12, 0.01, 0.1), 0xf5f5f4, at(0, 0, 0.27)),
  ]);
}

/** The rival clan's cannon: an oni mask on a dark cart. Faces +z (toward the player). */
export function rivalLauncherGeometry(): { body: THREE.BufferGeometry; eyes: THREE.BufferGeometry } {
  const red = 0xb91c1c;
  const redDark = 0x7f1d1d;
  const parts = [
    part(box(1.5, 0.35, 1.1), 0x292524, at(0, 0.2, 0)),
    part(box(1.6, 0.06, 1.2), COLORS.gold, at(0, 0.39, 0)),
    part(cyl(0.26, 0.26, 0.14, 10), 0x1c1917, at(-0.8, 0.22, 0.3, 0, 0, Math.PI / 2)),
    part(cyl(0.26, 0.26, 0.14, 10), 0x1c1917, at(0.8, 0.22, 0.3, 0, 0, Math.PI / 2)),
    part(cyl(0.26, 0.26, 0.14, 10), 0x1c1917, at(-0.8, 0.22, -0.3, 0, 0, Math.PI / 2)),
    part(cyl(0.26, 0.26, 0.14, 10), 0x1c1917, at(0.8, 0.22, -0.3, 0, 0, Math.PI / 2)),
    // barrel pointing toward the player (+z)
    part(cyl(0.3, 0.38, 1.1, 10), redDark, at(0, 0.75, 0.2, Math.PI / 2 + 0.25, 0, 0)),
    // oni mask over the muzzle
    part(sphere(0.55, 10, 8), red, at(0, 0.95, 0.55, 0, 0, 0, 1, 0.95, 0.7)),
    part(box(0.75, 0.12, 0.2), 0x111111, at(0, 1.22, 0.85)),
    part(cone(0.1, 0.5, 6), COLORS.horn, at(-0.32, 1.45, 0.55, -0.2, 0, 0.35)),
    part(cone(0.1, 0.5, 6), COLORS.horn, at(0.32, 1.45, 0.55, -0.2, 0, -0.35)),
    part(box(0.5, 0.14, 0.1), 0x111111, at(0, 0.72, 0.92)),
    part(cone(0.06, 0.16, 4), 0xffffff, at(-0.17, 0.72, 0.96, Math.PI, 0, 0)),
    part(cone(0.06, 0.16, 4), 0xffffff, at(0.17, 0.72, 0.96, Math.PI, 0, 0)),
    part(cone(0.05, 0.12, 4), 0xffffff, at(-0.17, 0.84, 0.94)),
    part(cone(0.05, 0.12, 4), 0xffffff, at(0.17, 0.84, 0.94)),
  ];
  const eyes = merge([part(sphere(0.09, 8, 6), 0xffffff, at(-0.2, 1.08, 0.9)), part(sphere(0.09, 8, 6), 0xffffff, at(0.2, 1.08, 0.9))]);
  return { body: merge(parts), eyes };
}

/** Twin rails along a rival fortress's wall top. */
export function rivalRailGeometry(width: number): THREE.BufferGeometry {
  return merge([
    part(box(width + 1.6, 0.08, 0.12), 0x1c1917, at(0, 0.04, -0.35)),
    part(box(width + 1.6, 0.08, 0.12), 0x1c1917, at(0, 0.04, 0.35)),
  ]);
}

/** Small roadside shrine (hokora) with a banner in its kind's colour. */
export function shrineGeometry(color: number): THREE.BufferGeometry {
  return merge([
    part(box(1.1, 0.25, 1.1), COLORS.stone, at(0, 0.12, 0)),
    part(box(0.8, 0.2, 0.8), COLORS.stoneDark, at(0, 0.35, 0)),
    part(box(0.6, 0.55, 0.55), COLORS.wood, at(0, 0.72, 0)),
    part(box(0.36, 0.3, 0.04), color, at(0, 0.72, 0.28)),
    part(cone(0.62, 0.42, 4), COLORS.roofTile, at(0, 1.2, 0, 0, Math.PI / 4, 0)),
    part(sphere(0.07, 6, 4), COLORS.gold, at(0, 1.45, 0)),
    part(cyl(0.03, 0.03, 1.3, 5), COLORS.toriiBlack, at(0.62, 0.65, 0.3)),
    part(box(0.04, 0.7, 0.3), color, at(0.62, 0.9, 0.48)),
  ]);
}

// ---------------------------------------------------------------------------
// Bosses. Each returns static body geometry plus separately animated parts.

/** Stone platform the Giant and Dragon guard (it's what your ninjas hit). */
export function bossArenaGeometry(width: number): THREE.BufferGeometry {
  const w = width + 2;
  return merge([
    part(box(w, 0.6, 3.4), COLORS.stoneDark, at(0, 0.3, -1.7)),
    part(box(w - 0.4, 0.3, 3), COLORS.stone, at(0, 0.75, -1.7)),
    part(cyl(0.18, 0.2, 2.4, 8), COLORS.toriiRed, at(-w / 2 + 0.3, 1.2, -0.1)),
    part(cyl(0.18, 0.2, 2.4, 8), COLORS.toriiRed, at(w / 2 - 0.3, 1.2, -0.1)),
    part(box(w + 0.4, 0.22, 0.3), COLORS.toriiBlack, at(0, 2.45, -0.1)),
    part(box(w, 0.16, 0.24), COLORS.toriiRed, at(0, 2.05, -0.1)),
  ]);
}

export interface GiantParts {
  body: THREE.BufferGeometry;
  /** Right arm with the club, pivot at the shoulder (origin). */
  arm: THREE.BufferGeometry;
  shoulder: THREE.Vector3;
}

export function giantGeometry(): GiantParts {
  const skin = 0xb91c1c;
  const dark = 0x7f1d1d;
  const body = merge([
    part(cyl(0.45, 0.5, 1.6, 8), dark, at(-0.7, 0.8, 0)),
    part(cyl(0.45, 0.5, 1.6, 8), dark, at(0.7, 0.8, 0)),
    part(ico(1.5, 1), skin, at(0, 2.7, 0, 0, 0, 0, 1.1, 1.05, 0.85)),
    part(sphere(1.05, 10, 8), 0xf87171, at(0, 2.5, -0.55, 0, 0, 0, 1, 1, 0.6)),
    part(cyl(1.45, 1.6, 0.6, 12), COLORS.loincloth, at(0, 1.55, 0)),
    part(box(1.2, 0.12, 0.12), 0x1a1a1a, at(0, 1.55, -1.55)),
    part(box(1.0, 0.12, 0.12), 0x1a1a1a, at(0, 1.75, -1.5)),
    part(sphere(0.85, 10, 8), skin, at(0, 4.4, -0.1)),
    part(sphere(0.2, 8, 6), 0xfde047, at(-0.32, 4.55, -0.82)),
    part(sphere(0.2, 8, 6), 0xfde047, at(0.32, 4.55, -0.82)),
    part(sphere(0.09, 6, 4), 0x111111, at(-0.32, 4.55, -1.0)),
    part(sphere(0.09, 6, 4), 0x111111, at(0.32, 4.55, -1.0)),
    part(box(0.9, 0.22, 0.2), 0x2b0707, at(0, 4.05, -0.85)),
    part(cone(0.12, 0.32, 4), 0xffffff, at(-0.3, 3.95, -0.9, Math.PI, 0, 0)),
    part(cone(0.12, 0.32, 4), 0xffffff, at(0.3, 3.95, -0.9, Math.PI, 0, 0)),
    part(cone(0.25, 1.1, 6), COLORS.horn, at(-0.55, 5.35, -0.1, 0, 0, 0.45)),
    part(cone(0.25, 1.1, 6), COLORS.horn, at(0.55, 5.35, -0.1, 0, 0, -0.45)),
    part(box(1.3, 0.35, 0.5), 0x111827, at(0, 5.0, 0.1)),
    // left arm resting
    part(cyl(0.38, 0.32, 1.8, 8), skin, at(-1.75, 2.8, -0.1, 0.2, 0, 0.35)),
    part(sphere(0.42, 8, 6), skin, at(-2.05, 1.9, -0.35)),
    // shoulder plates
    part(box(1.0, 0.45, 1.1), COLORS.iron, at(-1.55, 3.75, 0, 0, 0, 0.35)),
    part(box(1.0, 0.45, 1.1), COLORS.iron, at(1.55, 3.75, 0, 0, 0, -0.35)),
  ]);
  const armParts = [
    part(cyl(0.38, 0.32, 1.8, 8), skin, at(0, -0.9, 0)),
    part(sphere(0.42, 8, 6), skin, at(0, -1.85, 0)),
    // kanabo held pointing forward/up
    part(cyl(0.45, 0.18, 3.6, 8), 0x3b2a22, at(0, -1.6, -1.6, -Math.PI / 2 + 0.25, 0, 0)),
  ];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const t = 0.35 + (i % 3) * 0.3;
    armParts.push(part(cone(0.1, 0.3, 4), COLORS.iron, at(Math.cos(a) * 0.42, -1.6 + Math.sin(a) * 0.42 * 0.25 - 0.2, -2.4 - t, Math.sin(a) * 1.4, 0, Math.cos(a) * 1.4)));
  }
  return { body, arm: merge(armParts), shoulder: new THREE.Vector3(1.85, 3.7, -0.1) };
}

export interface DragonParts {
  segment: THREE.BufferGeometry;
  head: THREE.BufferGeometry;
}

export function dragonGeometry(): DragonParts {
  const scale = 0x1e3a8a;
  const belly = 0xfde68a;
  const mane = 0xfbbf24;
  const segment = merge([
    part(ico(0.7, 1), scale, at(0, 0, 0, 0, 0, 0, 1, 0.9, 1.15)),
    part(sphere(0.45, 8, 6), belly, at(0, -0.35, 0, 0, 0, 0, 1.1, 0.6, 1)),
    part(cone(0.18, 0.55, 4), mane, at(0, 0.75, 0, -0.3, 0, 0)),
  ]);
  const head = merge([
    part(box(1.4, 1.0, 1.6), scale, at(0, 0, 0)),
    part(box(1.1, 0.55, 1.2), scale, at(0, -0.1, -1.3)),
    part(box(1.0, 0.22, 1.0), 0x172554, at(0, -0.55, -1.15, 0.25, 0, 0)),
    part(sphere(0.18, 8, 6), 0xfde047, at(-0.45, 0.3, -0.7)),
    part(sphere(0.18, 8, 6), 0xfde047, at(0.45, 0.3, -0.7)),
    part(cone(0.16, 1.4, 6), mane, at(-0.45, 0.9, 0.5, 1.0, 0, 0.3)),
    part(cone(0.16, 1.4, 6), mane, at(0.45, 0.9, 0.5, 1.0, 0, -0.3)),
    part(box(0.05, 0.05, 1.6), mane, at(-0.65, -0.3, -1.9, 0, 0.5, 0.2)),
    part(box(0.05, 0.05, 1.6), mane, at(0.65, -0.3, -1.9, 0, -0.5, -0.2)),
    part(cone(0.35, 0.9, 5), mane, at(0, 0.3, 0.9, 1.4, 0, 0)),
    part(cone(0.07, 0.2, 4), 0xffffff, at(-0.35, -0.42, -1.75, Math.PI, 0, 0)),
    part(cone(0.07, 0.2, 4), 0xffffff, at(0.35, -0.42, -1.75, Math.PI, 0, 0)),
  ]);
  return { segment, head };
}

export interface LordParts {
  body: THREE.BufferGeometry;
  /** Arm holding a war fan, pivot at the shoulder (origin). */
  arm: THREE.BufferGeometry;
  shoulder: THREE.Vector3;
}

export function lordGeometry(): LordParts {
  const armor = 0x1f2937;
  const lacing = 0xb91c1c;
  const gold = COLORS.gold;
  const body = merge([
    part(box(2.4, 0.8, 1.6), armor, at(0, 0.4, 0)),
    part(cyl(0.9, 1.2, 1.8, 8), armor, at(0, 1.6, 0)),
    part(box(2.0, 0.18, 1.3), lacing, at(0, 1.3, -0.1)),
    part(box(2.0, 0.18, 1.3), lacing, at(0, 1.75, -0.1)),
    part(box(1.0, 0.5, 1.2), armor, at(-1.25, 2.3, 0, 0, 0, 0.3)),
    part(box(1.0, 0.5, 1.2), armor, at(1.25, 2.3, 0, 0, 0, -0.3)),
    part(cyl(0.32, 0.28, 1.2, 8), armor, at(-1.4, 1.6, -0.2, 0.3, 0, 0.2)),
    // head: mask (menpo) and helmet (kabuto) with a golden crest
    part(sphere(0.55, 10, 8), 0x111111, at(0, 2.85, 0)),
    part(box(0.75, 0.45, 0.2), 0x991b1b, at(0, 2.75, -0.5)),
    part(box(0.6, 0.06, 0.04), 0xfde047, at(0, 2.92, -0.61)),
    part(cyl(0.75, 0.95, 0.45, 10), armor, at(0, 3.25, 0)),
    part(cyl(0.98, 1.05, 0.12, 12), armor, at(0, 3.05, 0.05)),
    part(box(0.12, 1.1, 0.12), gold, at(-0.45, 3.8, -0.4, 0, 0, 0.5)),
    part(box(0.12, 1.1, 0.12), gold, at(0.45, 3.8, -0.4, 0, 0, -0.5)),
    part(sphere(0.16, 6, 4), gold, at(0, 3.5, -0.62)),
  ]);
  const arm = merge([
    part(cyl(0.32, 0.28, 1.2, 8), armor, at(0, -0.6, 0)),
    part(sphere(0.3, 8, 6), armor, at(0, -1.2, 0)),
    // gunbai war fan
    part(cyl(0.05, 0.05, 1.0, 5), 0x3b2a22, at(0, -1.2, -0.6, -Math.PI / 2, 0, 0)),
    part(cyl(0.6, 0.6, 0.08, 14), gold, at(0, -1.2, -1.4, Math.PI / 2, 0, 0)),
    part(cyl(0.25, 0.25, 0.1, 12), 0xb91c1c, at(0, -1.2, -1.42, Math.PI / 2, 0, 0)),
  ]);
  return { body, arm, shoulder: new THREE.Vector3(1.4, 2.3, 0) };
}
