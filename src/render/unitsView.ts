import * as THREE from 'three';
import { ALL_KINDS, Kind, Team } from '../sim/types';
import type { World } from '../sim/world';
import { unitMaterial } from './geometry';
import { archerGeometry, arrowGeometry, bomberGeometry, bruteGeometry, oniGeometry, runnerGeometry, shadowGeometry, shieldGeometry } from './models';
import { heroGeometry, heroGrandmasterGeometry } from './heroes';
import { COLORS } from './palette';

const CAPS: Record<Kind, number> = {
  [Kind.Ninja]: 900,
  [Kind.Grandmaster]: 24,
  [Kind.Oni]: 420,
  [Kind.Brute]: 60,
  [Kind.Runner]: 200,
  [Kind.Shield]: 160,
  [Kind.Archer]: 80,
  [Kind.Bomber]: 120,
};
const ARROW_CAP = 160;

const BOB: Record<Kind, number> = {
  [Kind.Ninja]: 0.09,
  [Kind.Grandmaster]: 0.18,
  [Kind.Oni]: 0.07,
  [Kind.Brute]: 0.1,
  [Kind.Runner]: 0.1,
  [Kind.Shield]: 0.05,
  [Kind.Archer]: 0.06,
  [Kind.Bomber]: 0.08,
};
const STRIDE: Record<Kind, number> = {
  [Kind.Ninja]: 16,
  [Kind.Grandmaster]: 7,
  [Kind.Oni]: 13,
  [Kind.Brute]: 7,
  [Kind.Runner]: 22,
  [Kind.Shield]: 9,
  [Kind.Archer]: 11,
  [Kind.Bomber]: 12,
};

/** Draws every unit with one instanced mesh per kind, plus blob shadows. */
export class UnitsView {
  private readonly meshes: Record<Kind, THREE.InstancedMesh>;
  private readonly shadows: THREE.InstancedMesh;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly counts = new Int32Array(ALL_KINDS.length);
  private readonly arrows: THREE.InstancedMesh;
  /** Glowing orbs over elemental ninjas. */
  private readonly orbs: THREE.InstancedMesh;
  private readonly c = new THREE.Color();
  /** Orb colour for each element bitmask (blend of its elements). */
  private readonly elemColors: THREE.Color[] = [];

  constructor(
    private readonly scene: THREE.Scene,
    hero: string,
    band: number,
  ) {
    const mk = (geo: THREE.BufferGeometry, cap: number) => {
      // Stride angle per instance drives the running limbs in the vertex shader.
      if (geo.getAttribute('swing')) geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1).setUsage(THREE.DynamicDrawUsage));
      else {
        geo.setAttribute('swing', new THREE.BufferAttribute(new Float32Array(geo.getAttribute('position').count), 1));
        geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(cap), 1));
      }
      const mesh = new THREE.InstancedMesh(geo, unitMaterial(), cap);
      mesh.frustumCulled = false;
      mesh.count = 0;
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      // Per-instance tint: white = normal; used for hit flashes and frozen enemies.
      mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(cap * 3).fill(1), 3);
      mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
      scene.add(mesh);
      return mesh;
    };
    this.meshes = {
      [Kind.Ninja]: mk(heroGeometry(hero, band), CAPS[Kind.Ninja]),
      [Kind.Grandmaster]: mk(heroGrandmasterGeometry(hero, COLORS.grandmasterBand), CAPS[Kind.Grandmaster]),
      [Kind.Oni]: mk(oniGeometry(), CAPS[Kind.Oni]),
      [Kind.Brute]: mk(bruteGeometry(), CAPS[Kind.Brute]),
      [Kind.Runner]: mk(runnerGeometry(), CAPS[Kind.Runner]),
      [Kind.Shield]: mk(shieldGeometry(), CAPS[Kind.Shield]),
      [Kind.Archer]: mk(archerGeometry(), CAPS[Kind.Archer]),
      [Kind.Bomber]: mk(bomberGeometry(), CAPS[Kind.Bomber]),
    };
    this.arrows = mk(arrowGeometry(), ARROW_CAP);
    this.orbs = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.085, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), CAPS[Kind.Ninja] + CAPS[Kind.Grandmaster]);
    this.orbs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array((CAPS[Kind.Ninja] + CAPS[Kind.Grandmaster]) * 3), 3);
    this.orbs.frustumCulled = false;
    this.orbs.count = 0;
    scene.add(this.orbs);
    const base = [new THREE.Color(1, 0.45, 0.1), new THREE.Color(0.55, 0.88, 1), new THREE.Color(0.6, 1, 0.65), new THREE.Color(1, 0.9, 0.25)];
    for (let mask = 0; mask < 16; mask++) {
      const col = new THREE.Color(0, 0, 0);
      let n = 0;
      for (let b = 0; b < 4; b++) {
        if (mask & (1 << b)) {
          col.add(base[b]);
          n++;
        }
      }
      this.elemColors.push(n ? col.multiplyScalar(1 / n) : new THREE.Color(1, 1, 1));
    }
    this.shadows = new THREE.InstancedMesh(
      shadowGeometry(),
      new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.22, depthWrite: false }),
      ALL_KINDS.reduce((n: number, k) => n + CAPS[k], 0),
    );
    this.shadows.frustumCulled = false;
    this.shadows.count = 0;
    this.shadows.renderOrder = -1;
    scene.add(this.shadows);
  }

  update(world: World, time: number): void {
    const counts = this.counts;
    counts.fill(0);
    let sc = 0;
    let oc = 0;
    const c = this.c;
    const won = world.state === 'won';
    const lost = world.state === 'lost';
    const { m, q, e, p, s } = this;

    for (const u of world.units) {
      const kind = u.kind;
      const idx = counts[kind];
      if (idx >= CAPS[kind]) continue;
      counts[kind] = idx + 1;

      const speed = Math.hypot(u.vx, u.vz);
      const phase = u.age * STRIDE[kind] + u.id * 1.7;
      let y = 0;
      let roll = 0;
      let facing = speed > 0.05 ? Math.atan2(-u.vx, u.vz) : u.team === Team.Player ? 0 : Math.PI;
      const celebrating = (won && u.team === Team.Player) || (lost && u.team === Team.Enemy);
      if (celebrating) {
        y = Math.abs(Math.sin(time * 7 + u.id)) * 0.45 * (kind === Kind.Ninja || kind === Kind.Oni ? 1 : 0.6);
        facing = u.team === Team.Player ? Math.PI + Math.sin(time * 3 + u.id) * 0.4 : 0;
      } else if (speed > 0.3) {
        y = Math.abs(Math.sin(phase)) * BOB[kind];
        roll = Math.sin(phase) * 0.14;
      }
      let scale = 1;
      if (u.hitTimer > 0) scale = 1 + u.hitTimer * 1.2;
      if (u.age < 0.12) scale *= 0.5 + (u.age / 0.12) * 0.5;

      e.set(-0.12 * Math.min(1, speed / 3), facing, roll, 'YXZ');
      q.setFromEuler(e);
      p.set(u.x, y, -u.z);
      s.set(scale, scale, scale);
      m.compose(p, q, s);
      this.meshes[kind].setMatrixAt(idx, m);
      const stride = this.meshes[kind].geometry.getAttribute('aPhase') as THREE.InstancedBufferAttribute;
      stride.setX(idx, celebrating || u.frozen > 0 || speed < 0.3 ? 0 : phase);
      if (u.frozen > 0) c.setRGB(0.55, 0.9, 1.8);
      else if (u.hitTimer > 0.05) c.setRGB(1.8, 1.8, 1.8);
      else c.setRGB(1, 1, 1);
      this.meshes[kind].setColorAt(idx, c);

      if (u.elem && u.team === Team.Player) {
        const top = kind === Kind.Grandmaster ? 2.5 : 0.98;
        q.identity();
        p.set(u.x, y + top + Math.sin(time * 6 + u.id) * 0.05, -u.z);
        const os = kind === Kind.Grandmaster ? 2.2 : 1;
        s.set(os, os, os);
        m.compose(p, q, s);
        this.orbs.setMatrixAt(oc, m);
        this.orbs.setColorAt(oc, this.elemColors[u.elem & 15]);
        oc++;
      }

      const r = u.r * 1.5 * (1 - Math.min(0.4, y));
      q.identity();
      p.set(u.x, 0.025, -u.z);
      s.set(r, 1, r);
      m.compose(p, q, s);
      this.shadows.setMatrixAt(sc++, m);
    }

    for (const k of ALL_KINDS) {
      const mesh = this.meshes[k];
      mesh.count = counts[k];
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      (mesh.geometry.getAttribute('aPhase') as THREE.BufferAttribute).needsUpdate = true;
    }
    this.orbs.count = oc;
    this.orbs.instanceMatrix.needsUpdate = true;
    if (this.orbs.instanceColor) this.orbs.instanceColor.needsUpdate = true;

    // Arrows fly at chest height, pointing along their flight.
    let ac = 0;
    q.identity();
    s.set(1, 1, 1);
    for (const a of world.arrows) {
      if (ac >= ARROW_CAP) break;
      e.set(0, Math.atan2(-a.vx, a.vz), 0);
      q.setFromEuler(e);
      p.set(a.x, 0.6, -a.z);
      m.compose(p, q, s);
      this.arrows.setMatrixAt(ac++, m);
    }
    this.arrows.count = ac;
    this.arrows.instanceMatrix.needsUpdate = true;
    this.shadows.count = sc;
    this.shadows.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    (this.orbs.material as THREE.Material).dispose();
    for (const mesh of [...Object.values(this.meshes), this.arrows, this.orbs]) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.dispose();
    }
    this.scene.remove(this.shadows);
    this.shadows.geometry.dispose();
    (this.shadows.material as THREE.Material).dispose();
    this.shadows.dispose();
  }
}
