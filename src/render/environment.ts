import * as THREE from 'three';
import { Rng } from '../core/rng';
import { FIELD } from '../sim/config';
import type { World } from '../sim/world';
import { at, box, merge, part, sphere, toonMaterial } from './geometry';
import { bambooGeometry, lanternGeometry, lanternLightGeometry, mountainGeometry, rockGeometry, treeGeometry } from './models';
import { COLORS, type Palette } from './palette';

/** Static world: sky, ground, road, rails, scenery, lights, and drifting ambient particles. */
export class Environment {
  readonly group = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];
  private drift!: THREE.Points;
  private driftVel!: Float32Array;
  private driftMat!: THREE.PointsMaterial;
  private time = 0;
  private waterTex: THREE.CanvasTexture | null = null;

  constructor(
    scene: THREE.Scene,
    world: World,
    private readonly palette: Palette,
    quality: 'high' | 'low',
  ) {
    const P = palette;
    scene.background = this.track(skyTexture(P.skyTop, P.skyBottom));
    scene.fog = new THREE.Fog(P.fog, P.fogNear, P.fogFar);

    const hemi = new THREE.HemisphereLight(P.hemiSky, P.hemiGround, P.hemiIntensity);
    const sun = new THREE.DirectionalLight(P.sun, P.sunIntensity);
    sun.position.set(-6, 14, 8);
    this.group.add(hemi, sun);

    const len = world.totalLength;
    const rng = new Rng(world.level.id * 31 + 7);
    this.buildGround(len, rng);
    this.buildRoad(len);
    this.buildStageFurniture(world);
    this.buildScenery(len, rng, quality);
    this.buildRivers(world, rng);
    this.buildDrift(quality);
    scene.add(this.group);
  }

  private track<T extends { dispose(): void }>(d: T): T {
    this.disposables.push(d);
    return d;
  }

  private buildGround(len: number, rng: Rng): void {
    const P = this.palette;
    const geo = new THREE.PlaneGeometry(140, len + 140, 28, Math.ceil((len + 140) / 5));
    geo.rotateX(-Math.PI / 2);
    const a = new THREE.Color(P.grass);
    const b = new THREE.Color(P.grassDark);
    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      c.copy(a).lerp(b, rng.next() * 0.8);
      colors.set([c.r, c.g, c.b], i * 3);
      // gentle hills away from the road
      const x = pos.getX(i);
      const dist = Math.max(0, Math.abs(x) - 9);
      pos.setY(i, -0.02 + Math.min(2.5, dist * dist * 0.004) * rng.next());
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const ground = new THREE.Mesh(this.track(geo), toonMaterial());
    ground.position.z = -len / 2;
    this.group.add(ground);
  }

  private buildRoad(len: number): void {
    const P = this.palette;
    const total = len + 30;
    const tex = this.track(roadTexture(P.road, P.roadLine));
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(1, total / (FIELD.halfWidth * 2));
    const road = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(FIELD.halfWidth * 2, total).rotateX(-Math.PI / 2)),
      this.track(new THREE.MeshLambertMaterial({ map: tex })),
    );
    road.position.set(0, 0.01, -(total / 2 - 12));
    this.group.add(road);

    const curbGeo = merge([
      part(box(0.45, 0.28, total), P.curb, at(-FIELD.halfWidth - 0.22, 0.14, 0)),
      part(box(0.45, 0.28, total), P.curb, at(FIELD.halfWidth + 0.22, 0.14, 0)),
    ]);
    const curbs = new THREE.Mesh(this.track(curbGeo), toonMaterial());
    curbs.position.z = -(total / 2 - 12);
    this.group.add(curbs);
  }

  /** Launcher rails and the defense rope at the start of every stage. */
  private buildStageFurniture(world: World): void {
    const parts: THREE.BufferGeometry[] = [];
    const ropeParts: THREE.BufferGeometry[] = [];
    const span = FIELD.halfWidth * 2;
    for (const z0 of world.stageStarts) {
      const z = -z0;
      parts.push(part(box(span, 0.1, 0.14), 0x4a3a2c, at(0, 0.06, z - 0.45)));
      parts.push(part(box(span, 0.1, 0.14), 0x4a3a2c, at(0, 0.06, z + 0.75)));
      for (let x = -span / 2 + 0.4; x < span / 2; x += 0.9) parts.push(part(box(0.22, 0.06, 1.6), 0x6b4f37, at(x, 0.03, z + 0.15)));
      const lz = -(z0 + FIELD.lineOffset) - 0.1;
      ropeParts.push(part(box(span + 0.6, 0.12, 0.12), 0xe8dcc0, at(0, 0.32, lz)));
      for (const s of [-1, 1]) ropeParts.push(part(box(0.18, 0.7, 0.18), COLORS.toriiBlack, at(s * (FIELD.halfWidth + 0.3), 0.35, lz)));
      for (let x = -span / 2 + 0.6; x < span / 2; x += 1.2) ropeParts.push(part(box(0.14, 0.26, 0.02), 0xffffff, at(x, 0.15, lz - 0.02, 0, 0, 0.15)));
    }
    this.group.add(new THREE.Mesh(this.track(merge(parts)), toonMaterial()));
    this.group.add(new THREE.Mesh(this.track(merge(ropeParts)), toonMaterial()));
  }

  private buildScenery(len: number, rng: Rng, quality: 'high' | 'low'): void {
    const P = this.palette;
    type Placement = { x: number; z: number; ry: number; s: number };
    const trees: Placement[][] = [[], [], [], []];
    const bamboo: Placement[] = [];
    const rocks: Placement[] = [];
    const lanterns: Placement[] = [];
    const density = quality === 'high' ? 1 : 0.55;

    for (let z = -16; z < len + 40; z += 1.6) {
      for (const side of [-1, 1]) {
        if (rng.next() > density) continue;
        const x = side * (6.2 + rng.next() * rng.next() * 22);
        const p = { x, z: -(z + rng.range(-0.7, 0.7)), ry: rng.range(0, Math.PI * 2), s: rng.range(0.8, 1.35) };
        const r = rng.next();
        const [tw, bw] = P.flora ?? [0.62, 0.18, 0.2];
        if (r < tw) trees[rng.int(0, 3)].push(p);
        else if (r < tw + bw) bamboo.push(p);
        else rocks.push({ ...p, s: p.s * rng.range(0.6, 1.4) });
      }
    }
    for (let z = 2; z < len + 10; z += 5.5) {
      for (const side of [-1, 1]) lanterns.push({ x: side * 5.35, z: -z, ry: 0, s: 1 });
    }

    const add = (geo: THREE.BufferGeometry, list: Placement[], mat: THREE.Material = toonMaterial()) => {
      if (list.length === 0) {
        geo.dispose();
        return;
      }
      const mesh = new THREE.InstancedMesh(this.track(geo), mat, list.length);
      const m = new THREE.Matrix4();
      list.forEach((p, i) => mesh.setMatrixAt(i, m.copy(at(p.x, 0, p.z, 0, p.ry, 0, p.s))));
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      this.group.add(mesh);
    };
    for (let v = 0; v < 4; v++) add(treeGeometry(P.foliage[v % P.foliage.length], P.trunk, v < 2 ? 0 : 1), trees[v]);
    add(bambooGeometry(P.bamboo), bamboo);
    add(rockGeometry(P.rock), rocks);
    add(lanternGeometry(P.rock), lanterns);
    add(lanternLightGeometry(), lanterns, this.track(new THREE.MeshBasicMaterial({ color: P.lanternGlow })));

    // Distant mountains: unlit, unfogged silhouettes against the sky.
    const mountains: Placement[] = [];
    for (let i = 0; i < 10; i++) {
      const side = i % 2 ? 1 : -1;
      mountains.push({ x: side * rng.range(10, 55), z: -(len + rng.range(45, 95)), ry: rng.range(0, 6), s: rng.range(9, 17) });
    }
    const mGeo = mountainGeometry(P.mountains);
    mGeo.scale(1, 0.75, 1);
    add(mGeo, mountains, this.track(new THREE.MeshBasicMaterial({ vertexColors: true, fog: false })));
  }

  private buildDrift(quality: 'high' | 'low'): void {
    const d = this.palette.drift;
    const n = quality === 'high' ? d.count : Math.round(d.count * 0.5);
    const pos = new Float32Array(n * 3);
    this.driftVel = new Float32Array(n * 3);
    const rng = new Rng(99);
    for (let i = 0; i < n; i++) {
      pos.set([rng.range(-14, 14), rng.range(0.3, 9), rng.range(-40, 8)], i * 3);
      this.driftVel.set([rng.range(-0.3, 0.3), d.glow ? rng.range(-0.15, 0.15) : -rng.range(0.25, 0.6), rng.range(0.1, 0.6)], i * 3);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.driftMat = new THREE.PointsMaterial({
      color: d.color,
      size: d.size,
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
      blending: d.glow ? THREE.AdditiveBlending : THREE.NormalBlending,
      map: this.track(dotTexture()),
      fog: !d.glow,
    });
    this.drift = new THREE.Points(this.track(geo), this.track(this.driftMat));
    this.drift.frustumCulled = false;
    this.group.add(this.drift);
  }

  /** Animate drifting particles around the camera focus (three.js coordinates). */
  /** Rivers crossing the road under wooden bridges (frozen in winter). Purely scenery. */
  private buildRivers(world: World, rng: Rng): void {
    const P = this.palette;
    const parts: THREE.BufferGeometry[] = [];
    const rivers: number[] = [];
    world.level.stages.forEach((s, i) => {
      if (!rng.chance(0.45)) return;
      const start = world.stageStarts[i];
      for (let tries = 0; tries < 6; tries++) {
        const z = rng.range(5, s.length - 4);
        const clear = s.gates.every((g) => Math.abs(g.z - z) > 2.4) && s.obstacles.every((o) => Math.abs(o.z - z) > 2.4) && (s.shrines ?? []).every((sh) => Math.abs(sh.z - z) > 2.4);
        if (clear) {
          rivers.push(start + z);
          break;
        }
      }
    });
    if (rivers.length === 0) return;
    const roadW = FIELD.halfWidth * 2 + 0.9;
    const wood = 0x8b5a2b;
    const dark = 0x5d3a1a;
    for (const rz of rivers) {
      const z = -rz;
      parts.push(part(box(roadW, 0.12, 3.2), wood, at(0, 0.06, z)));
      for (let x = -roadW / 2 + 0.25; x < roadW / 2; x += 0.5) parts.push(part(box(0.06, 0.02, 3.2), dark, at(x, 0.125, z)));
      for (const sx of [-1, 1]) {
        parts.push(part(box(0.14, 0.14, 3.4), COLORS.toriiRed, at(sx * (roadW / 2), 0.55, z)));
        for (const dz of [-1.5, 0, 1.5]) parts.push(part(box(0.16, 0.6, 0.16), COLORS.toriiRed, at(sx * (roadW / 2), 0.3, z + dz)));
        parts.push(part(sphere(0.13, 6, 4), COLORS.gold, at(sx * (roadW / 2), 0.66, z - 1.5)));
        parts.push(part(sphere(0.13, 6, 4), COLORS.gold, at(sx * (roadW / 2), 0.66, z + 1.5)));
      }
      // stone banks
      for (const dz of [-1.45, 1.45]) parts.push(part(box(140, 0.1, 0.35), P.rock, at(0, 0.05, z + dz)));
    }
    this.group.add(new THREE.Mesh(this.track(merge(parts)), toonMaterial()));
    // water (or ice) band
    this.waterTex = this.track(waterTexture(P.frozen ?? false));
    this.waterTex.wrapS = THREE.RepeatWrapping;
    this.waterTex.wrapT = THREE.RepeatWrapping;
    this.waterTex.repeat.set(30, 1);
    const mat = this.track(new THREE.MeshLambertMaterial({ color: P.water ?? 0x5fb4e8, map: this.waterTex }));
    const geo = this.track(new THREE.PlaneGeometry(140, 2.6).rotateX(-Math.PI / 2));
    for (const rz of rivers) {
      const water = new THREE.Mesh(geo, mat);
      water.position.set(0, 0.03, -rz);
      this.group.add(water);
    }
    if (P.frozen) this.waterTex = null;
  }

  update(dt: number, focusZ: number): void {
    this.time += dt;
    if (this.waterTex) this.waterTex.offset.x -= dt * 0.04;
    const pos = this.drift.geometry.attributes.position as THREE.BufferAttribute;
    const arr = pos.array as Float32Array;
    const v = this.driftVel;
    const glow = this.palette.drift.glow;
    for (let i = 0; i < arr.length; i += 3) {
      arr[i] += (v[i] + Math.sin(this.time * 0.8 + i) * 0.25) * dt;
      arr[i + 1] += v[i + 1] * dt;
      arr[i + 2] += v[i + 2] * dt;
      if (glow) v[i + 1] += Math.sin(this.time * 1.3 + i * 0.7) * 0.02 * dt;
      const rel = arr[i + 2] - focusZ;
      if (arr[i + 1] < 0.1 || arr[i + 1] > 10 || rel > 12 || rel < -45) {
        arr[i] = (Math.random() - 0.5) * 28;
        arr[i + 1] = glow ? Math.random() * 4 + 0.5 : 6 + Math.random() * 4;
        arr[i + 2] = focusZ - 40 + Math.random() * 48;
      }
    }
    pos.needsUpdate = true;
    if (glow) this.driftMat.opacity = 0.65 + Math.sin(this.time * 3) * 0.25;
  }

  dispose(scene: THREE.Scene): void {
    scene.remove(this.group);
    for (const d of this.disposables) d.dispose();
  }
}

function skyTexture(top: string, bottom: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  const g = ctx.createLinearGradient(0, 0, 0, 256);
  g.addColorStop(0, top);
  g.addColorStop(0.75, bottom);
  g.addColorStop(1, bottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function roadTexture(base: string, line: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = base;
  ctx.fillRect(0, 0, 256, 256);
  const rng = new Rng(5);
  // staggered stone slabs
  const rows = 4;
  const h = 256 / rows;
  for (let r = 0; r < rows; r++) {
    const cols = 3;
    const w = 256 / cols;
    const off = r % 2 ? w / 2 : 0;
    for (let k = -1; k < cols; k++) {
      const x = k * w + off;
      ctx.fillStyle = `rgba(0,0,0,${rng.range(0, 0.06).toFixed(3)})`;
      ctx.fillRect(x + 3, r * h + 3, w - 6, h - 6);
      ctx.strokeStyle = line;
      ctx.lineWidth = 4;
      ctx.strokeRect(x + 2, r * h + 2, w - 4, h - 4);
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

function dotTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 32;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(16, 16, 0, 16, 16, 16);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.5, 'rgba(255,255,255,0.8)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

function waterTexture(frozen: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 32;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 64, 32);
  ctx.strokeStyle = frozen ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.75)';
  ctx.lineWidth = frozen ? 1 : 2;
  for (let i = 0; i < 6; i++) {
    const y = 3 + i * 5 + Math.random() * 2;
    ctx.beginPath();
    if (frozen) {
      ctx.moveTo(Math.random() * 64, Math.random() * 32);
      ctx.lineTo(Math.random() * 64, Math.random() * 32);
    } else {
      ctx.moveTo(0, y);
      for (let x = 0; x <= 64; x += 8) ctx.lineTo(x, y + Math.sin(x / 6 + i) * 1.5);
    }
    ctx.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
