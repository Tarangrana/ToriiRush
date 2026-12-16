import * as THREE from 'three';
import { Kind, Team, type BossKind, type FortressState, type GateState, type Hazard, type ObstacleState, type ShrineKind, type ShrineState, type SimEvent } from '../sim/types';
import type { World } from '../sim/world';
import { Environment } from './environment';
import { Bolts, Fx, Splats } from './fx';
import { InkView } from './inkView';
import { toonMaterial } from './geometry';
import { ELEMENT_COLORS, HpPlate, TextLabel, gateText } from './labels';
import { buildLauncher, fortressGeometry, rivalLauncherGeometry, rivalRailGeometry, sawGeometry, shrineGeometry, bossArenaGeometry, giantGeometry, dragonGeometry, lordGeometry, sawTrackGeometry, spinnerGeometry, toriiGeometry, wallGeometry, type LauncherParts } from './models';
import { COLORS, PALETTES } from './palette';
import type { Renderer } from './renderer';
import { UnitsView } from './unitsView';
import { heroPuff } from './heroes';
import { launcherModel, type LauncherModel } from './launchers';

export const SHRINE_INFO: Record<ShrineKind, { color: number; label: string }> = {
  drum: { color: 0xef4444, label: 'Drum' },
  lantern: { color: 0xf472b6, label: 'Heart' },
  sage: { color: 0xa855f7, label: 'Master' },
  mirror: { color: 0x22d3ee, label: 'Twins' },
};

interface ShrineView {
  state: ShrineState;
  ring: THREE.Mesh<THREE.RingGeometry, THREE.MeshBasicMaterial>;
  shown: number;
}

const SEAL_COLOR = { mul: COLORS.sealMul, add: COLORS.sealAdd, sub: COLORS.sealCurse, elem: 0xffffff } as const;

interface GateView {
  state: GateState;
  group: THREE.Group;
  panel: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  label: TextLabel;
  labelMesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  fade: number;
}

interface BossView {
  kind: BossKind;
  group: THREE.Group;
  arm: THREE.Group | null;
  armAngle: number;
  segments: THREE.Mesh[];
  head: THREE.Mesh | null;
}

interface FortressView {
  group: THREE.Group;
  body: THREE.Mesh;
  plate: HpPlate;
  sprite: THREE.Sprite;
  rubble: THREE.Mesh;
  baseX: number;
  boss: BossView | null;
}

interface HazardView {
  kind: Hazard['kind'];
  mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial | THREE.MeshLambertMaterial>;
  column: THREE.Mesh | null;
}

export const BOSS_NAMES: Record<BossKind, string> = { giant: 'Oni Giant', dragon: 'Storm Dragon', lord: 'Castle Lord' };

export interface ViewOptions {
  quality: 'high' | 'low';
  /** Armory picks: hero model, launcher model and sash colour. */
  hero: string;
  launcher: string;
  band: number;
}

/** Everything you see during a level. Reads the World each frame; never changes it. */
export class LevelView {
  private readonly env: Environment;
  private readonly units: UnitsView;
  readonly fx: Fx;
  private readonly bolts: Bolts;
  private readonly splats: Splats;
  readonly ink: InkView;
  private readonly gates: GateView[] = [];
  private readonly obstacleMeshes: { o: ObstacleState; mesh: THREE.Object3D }[] = [];
  private readonly fortresses: FortressView[] = [];
  private readonly shrines: ShrineView[] = [];
  private readonly hazardViews = new Map<number, HazardView>();
  private readonly launcher: LauncherParts;
  private readonly root = new THREE.Group();
  private readonly disposables: { dispose(): void }[] = [];
  private shakeAmt = 0;
  private time = 0;
  private intro = 0;
  private readonly cam = { x: 0, z: 0 };
  /** Camera pull-back factor: grows with the crowd. */
  private zoom = 1;
  private readonly band: number;
  private readonly heroPuff: number;
  private readonly launcherModel: LauncherModel;
  private shots = 0;
  /** Translucent launcher of your best run (ghost race). */
  private ghostLauncher: THREE.Group | null = null;
  /** The rival clan's oni cannon (rival stages only). */
  private rival: { group: THREE.Group; eyes: THREE.MeshBasicMaterial } | null = null;

  constructor(
    private readonly r: Renderer,
    private readonly world: World,
    opts: ViewOptions,
  ) {
    const scene = r.scene;
    this.band = opts.band;
    this.heroPuff = heroPuff(opts.hero);
    this.launcherModel = launcherModel(opts.launcher);
    this.env = new Environment(scene, world, PALETTES[world.level.theme], opts.quality);
    this.units = new UnitsView(scene, opts.hero, opts.band);
    this.fx = new Fx(scene, opts.quality);
    this.bolts = new Bolts(scene);
    this.splats = new Splats(scene);
    this.ink = new InkView(scene);
    scene.add(this.root);

    for (const g of world.gates) this.gates.push(this.buildGate(g));
    for (const o of world.obstacles) this.buildObstacle(o);
    for (const sh of world.shrines) this.shrines.push(this.buildShrine(sh));
    for (const f of world.fortresses) this.fortresses.push(this.buildFortress(f));

    this.launcher = this.launcherModel.build();
    this.root.add(this.launcher.group);
    this.launcher.group.traverse((o) => {
      if (o instanceof THREE.Mesh) this.track(o.material as THREE.Material);
    });
    this.buildRival();
    this.cam.x = world.launcher.x;
    this.cam.z = world.launcher.z;
    this.placeCamera(0);
  }

  private track<T extends { dispose(): void }>(d: T): T {
    this.disposables.push(d);
    return d;
  }

  private buildShrine(sh: ShrineState): ShrineView {
    const info = SHRINE_INFO[sh.kind];
    const group = new THREE.Group();
    group.position.set(sh.x, 0, -sh.z);
    const body = new THREE.Mesh(this.track(shrineGeometry(info.color)), toonMaterial());
    body.position.z = -0.2;
    body.scale.setScalar(1.15);
    group.add(body);
    const base = new THREE.Mesh(
      this.track(new THREE.RingGeometry(1.15, 1.3, 40).rotateX(-Math.PI / 2)),
      this.track(new THREE.MeshBasicMaterial({ color: 0x1d2033, transparent: true, opacity: 0.35, depthWrite: false })),
    );
    base.position.y = 0.03;
    group.add(base);
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.15, 1.3, 40, 1, 0, 0.001),
      this.track(new THREE.MeshBasicMaterial({ color: 0x22d3ee, transparent: true, opacity: 0.9, depthWrite: false, side: THREE.DoubleSide })),
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.04;
    group.add(ring);
    const label = this.track(new TextLabel(256, 96, '#ffffff'));
    label.set(info.label);
    const sprite = new THREE.Sprite(this.track(new THREE.SpriteMaterial({ map: label.texture, transparent: true, depthWrite: false })));
    sprite.scale.set(2.2, 0.82, 1);
    sprite.position.y = 2.5;
    group.add(sprite);
    this.root.add(group);
    return { state: sh, ring, shown: 0 };
  }

  /** Oni cannon riding a rail along the top of each rival fortress's wall. */
  private buildRival(): void {
    const w = this.world;
    const stages = w.level.stages.map((s, i) => (s.rival ? i : -1)).filter((i) => i >= 0);
    if (stages.length === 0) return;
    const geo = rivalLauncherGeometry();
    this.track(geo.body);
    this.track(geo.eyes);
    for (const i of stages) {
      const f = w.fortresses[i];
      const rail = new THREE.Mesh(this.track(rivalRailGeometry(f.width)), toonMaterial());
      rail.position.set(0, 1.7, -(f.z + 0.7));
      this.root.add(rail);
    }
    const group = new THREE.Group();
    group.add(new THREE.Mesh(geo.body, toonMaterial()));
    const eyes = this.track(new THREE.MeshBasicMaterial({ color: 0xfde047 }));
    group.add(new THREE.Mesh(geo.eyes, eyes));
    group.visible = false;
    this.root.add(group);
    this.rival = { group, eyes };
  }

  private buildGate(g: GateState): GateView {
    const group = new THREE.Group();
    group.position.set(g.x, 0, -g.z);
    group.add(new THREE.Mesh(this.track(toriiGeometry(g.w)), toonMaterial()));
    if (g.twoWay) {
      // Red bands mark gates the rival's troops can use too.
      const bandMat = this.track(new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide }));
      const bandGeo = this.track(new THREE.PlaneGeometry(g.w - 0.26, 0.14));
      for (const y of [0.12, 1.88]) {
        const band = new THREE.Mesh(bandGeo, bandMat);
        band.position.set(0, y, 0.02);
        group.add(band);
      }
    }

    const panel = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(g.w - 0.26, 1.9)),
      this.track(new THREE.MeshBasicMaterial({ color: g.op === 'elem' ? ELEMENT_COLORS[g.elem] : SEAL_COLOR[g.op], transparent: true, opacity: 0.38, depthWrite: false, side: THREE.DoubleSide })),
    );
    panel.position.y = 1.0;
    group.add(panel);

    const label = this.track(new TextLabel(256, 128, '#ffffff'));
    if (g.op === 'elem') label.icon(g.elem);
    else label.set(gateText(g.op, g.op === 'mul' ? g.v : g.remaining));
    const lw = Math.min(2.4, Math.max(1.5, g.w * 0.8));
    const labelMesh = new THREE.Mesh(
      this.track(new THREE.PlaneGeometry(lw, lw / 2)),
      this.track(new THREE.MeshBasicMaterial({ map: label.texture, transparent: true, depthWrite: false })),
    );
    labelMesh.position.set(0, 1.2, 0.06);
    labelMesh.rotation.x = -0.35;
    labelMesh.renderOrder = 2;
    group.add(labelMesh);
    this.root.add(group);
    return { state: g, group, panel, label, labelMesh, fade: 1 };
  }

  private buildObstacle(o: ObstacleState): void {
    if (o.type === 'spinner') {
      const mesh = new THREE.Mesh(this.track(spinnerGeometry(o.len)), toonMaterial());
      mesh.position.set(o.x, 0, -o.z);
      this.root.add(mesh);
      this.obstacleMeshes.push({ o, mesh });
    } else if (o.type === 'saw') {
      const track = new THREE.Mesh(this.track(sawTrackGeometry(o.move.range * 2 + o.radius * 2)), toonMaterial());
      track.position.set(o.x0, 0, -o.z);
      this.root.add(track);
      const mesh = new THREE.Mesh(this.track(sawGeometry(o.radius)), toonMaterial());
      mesh.position.set(o.x, o.radius * 0.75, -o.z);
      this.root.add(mesh);
      this.obstacleMeshes.push({ o, mesh });
    } else {
      const mesh = new THREE.Mesh(this.track(wallGeometry(o.w, o.d)), toonMaterial());
      mesh.position.set(o.x, 0, -o.z);
      this.root.add(mesh);
    }
  }

  private buildFortress(f: FortressState): FortressView {
    const { width, kind, z, maxHp: hp } = f;
    const group = new THREE.Group();
    group.position.set(0, 0, -z);
    const arena = f.boss === 'giant' || f.boss === 'dragon';
    const body = new THREE.Mesh(this.track(arena ? bossArenaGeometry(width) : fortressGeometry(width, kind)), toonMaterial());
    group.add(body);
    const bossView = f.boss ? this.buildBoss(f.boss, group) : null;
    const plate = this.track(new HpPlate());
    plate.set(hp, hp, f.boss ? BOSS_NAMES[f.boss] : '');
    const sprite = new THREE.Sprite(this.track(new THREE.SpriteMaterial({ map: plate.texture, depthTest: false, transparent: true })));
    sprite.scale.set(3.2, 1.6, 1);
    sprite.position.set(0, f.boss === 'giant' ? 8.4 : f.boss === 'dragon' ? 8.8 : kind === 'castle' ? 8.2 : 5.9, -1.5);
    sprite.renderOrder = 5;
    group.add(sprite);
    const rubbleGeo = this.track(new THREE.DodecahedronGeometry(1, 0));
    const rubble = new THREE.Mesh(rubbleGeo, this.track(new THREE.MeshLambertMaterial({ color: COLORS.stoneDark, flatShading: true })));
    rubble.scale.set(width / 2 + 0.6, 0.6, 1.6);
    rubble.position.set(0, 0.2, -1.5);
    rubble.visible = false;
    group.add(rubble);
    this.root.add(group);
    return { group, body, plate, sprite, rubble, baseX: 0, boss: bossView };
  }

  private buildBoss(kind: BossKind, parent: THREE.Group): BossView {
    const group = new THREE.Group();
    // Bosses are modelled facing −z; turn them to face the player.
    group.rotation.y = Math.PI;
    parent.add(group);
    const view: BossView = { kind, group, arm: null, armAngle: 0, segments: [], head: null };
    if (kind === 'giant') {
      const g = giantGeometry();
      group.position.set(0, 0.9, -2.2);
      group.scale.setScalar(1.35);
      group.add(new THREE.Mesh(this.track(g.body), toonMaterial()));
      const arm = new THREE.Group();
      arm.position.copy(g.shoulder);
      arm.add(new THREE.Mesh(this.track(g.arm), toonMaterial()));
      group.add(arm);
      view.arm = arm;
    } else if (kind === 'dragon') {
      const g = dragonGeometry();
      this.track(g.segment);
      group.rotation.y = 0;
      for (let i = 0; i < 14; i++) {
        const seg = new THREE.Mesh(g.segment, toonMaterial());
        seg.scale.setScalar(1.35 - i * 0.05);
        parent.add(seg);
        view.segments.push(seg);
      }
      view.head = new THREE.Mesh(this.track(g.head), toonMaterial());
      view.head.scale.setScalar(1.4);
      parent.add(view.head);
    } else {
      const g = lordGeometry();
      group.position.set(0, 1.7, -0.9);
      group.scale.setScalar(1.15);
      group.add(new THREE.Mesh(this.track(g.body), toonMaterial()));
      const arm = new THREE.Group();
      arm.position.copy(g.shoulder);
      arm.add(new THREE.Mesh(this.track(g.arm), toonMaterial()));
      group.add(arm);
      view.arm = arm;
    }
    return view;
  }

  /** Animate a boss: wind-up during warnings, strike, idle sway. */
  private animateBoss(bv: BossView, dt: number): void {
    const w = this.world;
    const t = this.time;
    const warning = w.hazards.some((h) => h.warn > 0 && h.kind !== 'sweep');
    const striking = w.hazards.some((h) => h.warn <= 0 && h.struck && h.active > h.dur - 0.25 && h.kind !== 'sweep');
    if (bv.arm) {
      const target = striking ? 0.6 : warning ? -2.3 : Math.sin(t * 1.5) * 0.15;
      bv.armAngle += (target - bv.armAngle) * Math.min(1, dt * (striking ? 30 : 6));
      bv.arm.rotation.x = bv.armAngle;
    }
    if (bv.kind === 'giant') {
      const dx = w.launcher.x;
      bv.group.rotation.y = Math.PI - Math.atan2(dx, 30) * 0.8;
      bv.group.position.y = 0.9 + Math.sin(t * 2) * 0.05;
    }
    if (bv.kind === 'dragon' && bv.head) {
      const sweep = w.hazards.find((h) => h.kind === 'sweep' && h.warn <= 0);
      for (let i = 0; i < bv.segments.length; i++) {
        const k = t * 1.3 - i * 0.38;
        bv.segments[i].position.set(Math.sin(k) * 3.4, 4.6 + Math.sin(k * 1.7) * 0.7, -2 - i * 0.45 + Math.cos(k) * 0.6);
      }
      const hx = sweep ? sweep.colX : Math.sin(t * 1.3 + 0.4) * 3.4;
      const hy = sweep ? 3.2 : 5 + Math.sin(t * 2.2) * 0.4;
      bv.head.position.x += (hx - bv.head.position.x) * Math.min(1, dt * 6);
      bv.head.position.y += (hy - bv.head.position.y) * Math.min(1, dt * 4);
      bv.head.position.z = 0.8;
      bv.head.rotation.y = Math.PI;
      bv.head.rotation.x = sweep ? 0.4 : 0.1;
    }
  }

  /** Keep a mesh per boss hazard: red lane markings, fire bands, rising walls. */
  private syncHazards(): void {
    const seen = new Set<number>();
    for (const h of this.world.hazards) {
      seen.add(h.id);
      let hv = this.hazardViews.get(h.id);
      if (!hv) {
        hv = this.buildHazard(h);
        this.hazardViews.set(h.id, hv);
      }
      const pulse = 0.5 + Math.sin(this.time * 14) * 0.5;
      if (h.kind === 'wall') {
        const up = h.warn > 0 ? 1 - h.warn / 0.6 : Math.min(1, h.active / 0.4);
        hv.mesh.scale.y = Math.max(0.02, up);
        hv.mesh.position.y = 0.55 * up;
      } else if (h.warn > 0) {
        hv.mesh.material.opacity = 0.2 + pulse * 0.35;
      } else {
        hv.mesh.material.opacity = h.kind === 'slam' ? Math.max(0, h.active / h.dur) * 0.8 : 0.25;
        if (h.kind === 'slam') hv.mesh.material.color.setHex(0xffffff);
        if (hv.column) {
          hv.column.visible = true;
          hv.column.position.x = h.colX;
          if (Math.random() < 0.8) this.fx.burst(h.colX + (Math.random() - 0.5), 0.6, -(h.z0 + Math.random() * (h.z1 - h.z0)), Math.random() < 0.5 ? 0xf97316 : 0xfde047, 3, 3, 0.12, 0.5, -2);
        }
      }
    }
    for (const [id, hv] of this.hazardViews) {
      if (seen.has(id)) continue;
      this.root.remove(hv.mesh);
      hv.mesh.geometry.dispose();
      hv.mesh.material.dispose();
      if (hv.column) {
        this.root.remove(hv.column);
        hv.column.geometry.dispose();
        (hv.column.material as THREE.Material).dispose();
      }
      this.hazardViews.delete(id);
    }
  }

  private buildHazard(h: Hazard): HazardView {
    const w = h.x1 - h.x0;
    const d = h.z1 - h.z0;
    const cx = (h.x0 + h.x1) / 2;
    const cz = -(h.z0 + h.z1) / 2;
    if (h.kind === 'wall') {
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 1.1, d), new THREE.MeshLambertMaterial({ color: COLORS.stone, flatShading: true }));
      mesh.position.set(cx, 0, cz);
      this.root.add(mesh);
      return { kind: h.kind, mesh, column: null };
    }
    const color = h.kind === 'slam' ? 0xef4444 : h.kind === 'sweep' ? 0xf97316 : 0xa855f7;
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.3, depthWrite: false }),
    );
    mesh.position.set(cx, 0.05, cz);
    mesh.renderOrder = 1;
    this.root.add(mesh);
    let column: THREE.Mesh | null = null;
    if (h.kind === 'sweep') {
      column = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 2.6, d),
        new THREE.MeshBasicMaterial({ color: 0xfb923c, transparent: true, opacity: 0.45, blending: THREE.AdditiveBlending, depthWrite: false }),
      );
      column.position.set(h.colX, 1.3, cz);
      column.visible = false;
      this.root.add(column);
    }
    return { kind: h.kind, mesh, column };
  }

  /** Show the ghost launcher at x (sim), or hide it with null. */
  setGhost(x: number | null): void {
    if (x === null) {
      if (this.ghostLauncher) this.ghostLauncher.visible = false;
      return;
    }
    if (!this.ghostLauncher) {
      const g = buildLauncher([0xffffff, 0xffffff, 0xffffff]).group;
      const mat = this.track(new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.3, depthWrite: false }));
      g.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          this.track(o.material as THREE.Material);
          o.material = mat;
        }
      });
      this.root.add(g);
      this.ghostLauncher = g;
    }
    this.ghostLauncher.visible = true;
    this.ghostLauncher.position.set(x, 0.02, -this.world.launcher.z);
  }

  /** Start the intro camera swoop. */
  startIntro(): void {
    this.intro = 1;
  }

  shake(amount: number): void {
    this.shakeAmt = Math.min(1.2, this.shakeAmt + amount);
  }

  /** React visually to a simulation event. */
  onEvent(e: SimEvent): void {
    const fx = this.fx;
    switch (e.t) {
      case 'fire': {
        const m = this.launcherModel;
        fx.puff(e.x, 1.1, -e.z + 0.4, 0.25, m.muzzle, 0.25);
        if (m.sparks !== undefined && this.shots++ % 3 === 0) fx.burst(e.x, 1.15, -e.z + 0.3, m.sparks, 2, 2.2, 0.06, 0.35, 6);
        break;
      }
      case 'grandmaster':
        fx.puff(e.x, 1.2, -e.z, 1.1, 0xfde68a, 0.6);
        fx.burst(e.x, 1.2, -e.z, COLORS.grandmasterBand, 24, 5, 0.14, 0.8);
        this.shake(0.35);
        break;
      case 'death': {
        const z = -e.z;
        if (e.cause === 'clear') {
          fx.puff(e.x, 0.4, z, 0.45, 0xffffff, 0.45);
          break;
        }
        if (e.cause === 'fortress') {
          if (Math.random() < 0.35) fx.burst(e.x, 0.8, z, 0xffb347, 2, 3, 0.08, 0.4);
          break;
        }
        // Fallen units leave ink on the road: indigo for ninjas, crimson for oni.
        if (e.kind === Kind.Ninja || e.kind === Kind.Grandmaster) {
          if (Math.random() < 0.5) this.splats.add(e.x, e.z, 0x1e1b4b, e.kind === Kind.Ninja ? 0.55 : 1.6);
        } else this.splats.add(e.x, e.z, e.kind === Kind.Shield ? 0x1e3a8a : e.kind === Kind.Runner ? 0x9a3412 : 0x7f1d1d, e.kind === Kind.Brute ? 1.5 : 0.65);
        if (e.kind === Kind.Ninja) fx.burst(e.x, 0.4, z, Math.random() < 0.5 ? this.heroPuff : this.band, 3, 2.6, 0.09, 0.5);
        else if (e.kind === Kind.Oni) fx.burst(e.x, 0.35, z, COLORS.oni, 4, 2.8, 0.1, 0.55);
        else if (e.kind === Kind.Runner) fx.burst(e.x, 0.35, z, 0xf97316, 5, 3, 0.09, 0.5);
        else if (e.kind === Kind.Shield) {
          fx.burst(e.x, 0.4, z, 0x3b82f6, 5, 3, 0.1, 0.6);
          fx.burst(e.x, 0.4, z, 0x8b5a2b, 4, 3.5, 0.14, 0.7);
        } else if (e.kind === Kind.Archer) {
          fx.burst(e.x, 0.5, z, 0xdc2626, 4, 3, 0.1, 0.55);
          fx.burst(e.x, 0.6, z, 0x1f2937, 4, 2, 0.12, 0.8, 4);
        } else if (e.kind === Kind.Bomber) fx.burst(e.x, 0.4, z, 0x8d6e63, 4, 3, 0.1, 0.5);
        else if (e.kind === Kind.Brute) {
          fx.burst(e.x, 0.8, z, COLORS.brute, 18, 4, 0.16, 0.8);
          fx.puff(e.x, 0.8, z, 0.9, 0xffffff, 0.5);
          this.shake(0.2);
        } else {
          fx.burst(e.x, 1, z, COLORS.grandmasterBody, 20, 4, 0.16, 0.8);
          fx.puff(e.x, 1, z, 1, 0xffffff, 0.5);
        }
        if (e.cause === 'breach') this.shake(0.5);
        break;
      }
      case 'gate': {
        const color = e.team === Team.Enemy ? 0xef4444 : e.op === 'add' ? COLORS.sealAdd : COLORS.sealMul;
        if (Math.random() < 0.3) fx.burst(e.x, 1.1, -e.z, color, 2, 2, 0.07, 0.35, 4);
        break;
      }
      case 'element':
        if (Math.random() < 0.35) fx.burst(e.x, 1.2, -e.z, ELEMENT_COLORS[e.elem] ?? 0xffffff, 2, 2.2, 0.07, 0.4, 3);
        break;
      case 'splash':
        fx.burst(e.x, 0.4, -e.z, Math.random() < 0.5 ? 0xf97316 : 0xfde047, e.r > 1 ? 7 : 4, e.r > 1 ? 4 : 3, 0.1, 0.45, 6);
        if (Math.random() < 0.25) fx.puff(e.x, 0.5, -e.z, e.r * 0.7, 0xfb923c, 0.35);
        break;
      case 'freeze':
        fx.burst(e.x, 0.5, -e.z, 0xbae6fd, 4, 2, 0.09, 0.7, 3);
        break;
      case 'chain':
        this.bolts.arc(e.pts, e.frost);
        break;
      case 'shrine': {
        const color = e.team === Team.Player ? SHRINE_INFO[e.kind].color : 0xef4444;
        fx.burst(e.x, 1.2, -e.z, color, 30, 5, 0.12, 0.9, 6);
        fx.puff(e.x, 1, -e.z, 1.4, color, 0.6);
        break;
      }
      case 'ghost':
        fx.puff(e.x, 0.6, -e.z, 0.5, 0xe0f2fe, 0.5);
        break;
      case 'blast':
        fx.burst(e.x, 0.5, -e.z, 0xf97316, 26, 6, 0.14, 0.7);
        fx.burst(e.x, 0.5, -e.z, 0xfacc15, 16, 5, 0.1, 0.5);
        for (let i = 0; i < 4; i++) fx.puff(e.x + (Math.random() - 0.5), 0.6, -e.z + (Math.random() - 0.5), 0.9, 0x57534e, 0.8);
        this.shake(0.35);
        break;
      case 'rivalFire':
        if (Math.random() < 0.5) fx.puff(e.x, 1.6, -e.z, 0.3, 0xfca5a5, 0.3);
        break;
      case 'warlord':
        fx.puff(e.x, 1.6, -e.z, 1.2, 0xfca5a5, 0.6);
        fx.burst(e.x, 1.6, -e.z, 0xb91c1c, 24, 5, 0.14, 0.8);
        this.shake(0.3);
        break;
      case 'curse':
        if (Math.random() < 0.5) fx.burst(e.x, 1, -e.z, COLORS.sealCurse, 3, 2, 0.08, 0.4, 4);
        break;
      case 'gateSpent': {
        const color = e.op === 'add' ? COLORS.sealAdd : COLORS.sealCurse;
        fx.burst(e.x, 1.2, -e.z, color, 30, 4, 0.12, 0.8, 8);
        fx.puff(e.x, 1.2, -e.z, 1.2, color, 0.5);
        break;
      }
      case 'fortressHit':
        break;
      case 'bossStrike':
        if (e.kind === 'slam') {
          for (let i = 0; i < 8; i++) fx.burst(e.x + (Math.random() - 0.5) * 2, 0.3, -(this.world.lineZ + Math.random() * 30), COLORS.stone, 6, 4, 0.16, 0.8);
          for (let i = 0; i < 5; i++) fx.puff(e.x + (Math.random() - 0.5) * 2, 0.6, -(this.world.lineZ + 2 + i * 5), 1.3, 0xd6d3d1, 0.7);
          this.shake(0.8);
        } else if (e.kind === 'wall') {
          fx.puff(e.x, 0.6, -e.z, 1.6, 0xd6d3d1, 0.8);
          this.shake(0.3);
        } else if (e.kind === 'shuffle') {
          for (const g of this.world.gates) if (g.stage === this.world.stage) fx.burst(g.x, 1.2, -g.z, 0xa855f7, 10, 3, 0.1, 0.6, 2);
        }
        break;
      case 'bossPhase':
        this.shake(0.6);
        break;
      case 'fortressDestroyed': {
        const f = this.fortresses[e.stage];
        f.body.visible = false;
        if (f.boss) {
          f.boss.group.visible = false;
          for (const s of f.boss.segments) s.visible = false;
          if (f.boss.head) f.boss.head.visible = false;
        }
        f.sprite.visible = false;
        f.rubble.visible = true;
        const z = -e.z;
        fx.burst(e.x, 1.5, z, COLORS.stone, 60, 8, 0.3, 1.4);
        fx.burst(e.x, 2.5, z, COLORS.wood, 40, 7, 0.25, 1.3);
        fx.burst(e.x, 3.5, z, COLORS.roofTile, 30, 6, 0.28, 1.3);
        for (let i = 0; i < 10; i++) fx.puff(e.x + (Math.random() - 0.5) * 5, 1 + Math.random() * 3, z + (Math.random() - 0.5) * 3, 1.3 + Math.random(), 0xeeeeee, 1.1);
        this.shake(1);
        break;
      }
      case 'breach':
        this.shake(0.6);
        break;
      case 'won': {
        const L = this.world.launcher;
        for (let i = 0; i < 6; i++) {
          const colors = [0xf43f5e, 0xfacc15, 0x22d3ee, 0x34d399, 0xa78bfa, 0xffffff];
          this.fx.burst(L.x + (Math.random() - 0.5) * 6, 5, -L.z - 8 - Math.random() * 8, colors[i], 30, 6, 0.12, 2.2, 5);
        }
        break;
      }
      default:
        break;
    }
  }

  /** Sync visuals to the world. `dt` is real time since the last frame. */
  update(dt: number): void {
    const w = this.world;
    this.time += dt;
    this.fx.beginFrame();

    // gates
    for (const gv of this.gates) {
      const g = gv.state;
      gv.group.position.x = g.x;
      if (g.op === 'add' || g.op === 'sub') gv.label.set(gateText(g.op, Math.max(0, g.remaining)));
      if (g.broken) gv.fade = Math.max(0, gv.fade - dt * 3);
      const flash = Math.max(0, g.flash) * 4;
      gv.panel.material.opacity = (0.32 + flash * 0.4 + Math.sin(this.time * 3 + g.index) * 0.04) * gv.fade;
      gv.panel.visible = gv.fade > 0.01;
      gv.labelMesh.visible = gv.fade > 0.01;
      gv.labelMesh.material.opacity = gv.fade;
      const s = 1 + flash * 0.12;
      gv.labelMesh.scale.set(s, s, 1);
    }

    // obstacles
    for (const { o, mesh } of this.obstacleMeshes) {
      if (o.type === 'spinner') mesh.rotation.y = o.angle;
      else if (o.type === 'saw') {
        mesh.position.x = o.x;
        mesh.rotation.z -= dt * 9;
      }
    }

    // fortresses
    w.fortresses.forEach((f, i) => {
      const fv = this.fortresses[i];
      if (!f.alive) return;
      fv.plate.set(f.hp, f.maxHp, f.boss ? BOSS_NAMES[f.boss] : '');
      if (fv.boss) this.animateBoss(fv.boss, dt);
      const k = Math.max(0, f.shake) * 5;
      fv.group.position.x = (Math.random() - 0.5) * 0.12 * k;
      const pulse = 1 + k * 0.012;
      if (!fv.boss) fv.body.scale.set(pulse, 1 / pulse, pulse);
      fv.sprite.visible = i === w.stage || f.hp < f.maxHp;
    });

    // shrines: the ring fills cyan (yours) or red (theirs)
    for (const sv of this.shrines) {
      const p = sv.state.progress;
      if (Math.abs(p - sv.shown) > 0.01 || (sv.state.owner !== -1 && sv.shown !== p)) {
        sv.shown = p;
        sv.ring.geometry.dispose();
        sv.ring.geometry = new THREE.RingGeometry(1.15, 1.3, 40, 1, Math.PI / 2, Math.max(0.001, Math.abs(p) * Math.PI * 2));
        sv.ring.material.color.setHex(p >= 0 ? 0x22d3ee : 0xef4444);
      }
      if (sv.state.owner !== -1) sv.ring.material.opacity = 0.65 + Math.sin(this.time * 4) * 0.25;
    }

    this.syncHazards();

    // rival cannon
    if (this.rival) {
      const R = w.rival;
      const g = this.rival.group;
      g.visible = R.active;
      if (R.active) {
        g.position.set(R.x, 1.7, -(R.z + 0.7) - R.recoil * 0.3);
        this.rival.eyes.color.setHSL(0.15, 1, 0.55 + Math.sin(this.time * 6) * 0.1 + R.recoil * 0.2);
      }
    }

    // launcher
    const L = w.launcher;
    this.launcher.group.position.set(L.x, 0, -L.z);
    this.launcher.head.position.z = 0.2 + L.recoil * 0.28;
    this.launcher.head.rotation.x = L.recoil * 0.08;
    this.launcher.mouthGlow.material.opacity = L.recoil * 0.9;
    const wheel = Math.sin(this.time * 2) * 0.02;
    this.launcher.group.rotation.z = (L.targetX - L.x) * 0.02 + wheel * 0.1;

    this.units.update(w, this.time);
    this.fx.update(dt);
    this.bolts.update(dt);
    this.splats.update(dt);
    this.ink.update(w);
    this.placeCamera(dt);
    this.env.update(dt, -this.cam.z - 6);
  }

  private placeCamera(dt: number): void {
    const r = this.r;
    const L = this.world.launcher;
    const k = dt > 0 ? Math.min(1, dt * 5) : 1;
    this.cam.x += (L.x - this.cam.x) * k;
    this.cam.z += (L.z - this.cam.z) * Math.min(1, dt * 6 || 1);

    // Framing solved offline so that, for each screen shape, the launcher sits ~80% down the
    // screen, the road edges just fit, and the fortress with its HP plate stays in view.
    const cam = r.camera;
    const f = cameraFraming(r.aspect);
    if (cam.fov !== f.fov) {
      cam.fov = f.fov;
      cam.updateProjectionMatrix();
    }
    const pitch = THREE.MathUtils.degToRad(f.pitch);
    // Pull back a little as the crowd grows, so a big army feels big.
    const want = 1 + Math.min(0.22, this.world.playerCount / 1500);
    this.zoom += (want - this.zoom) * Math.min(1, dt * 1.5);
    const height = f.height * this.zoom;
    const back = f.back * this.zoom;
    const camZ = -(this.cam.z - back);
    const lookZ = camZ - height / Math.tan(pitch);
    let cx = this.cam.x * 0.3;
    let cy = height;
    let cz = camZ;
    let lx = this.cam.x * 0.22;
    let ly = 0;
    let lz = lookZ;

    if (this.intro > 0) {
      // Swoop from above the far fortress down to the play view.
      this.intro = Math.max(0, this.intro - dt / 1.8);
      const t = this.intro * this.intro * (3 - 2 * this.intro);
      const fort = this.world.fortress;
      const hx = 0;
      const hz = -(fort.z - 6);
      cx += (hx - cx) * t;
      cy += (cy * 0.6 + 8 - cy) * t;
      cz += (hz + 14 - cz) * t;
      lx += (hx - lx) * t;
      lz += (hz - 6 - lz) * t;
      ly += 1 * t;
    }

    if (this.shakeAmt > 0) {
      this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.5);
      const s = this.shakeAmt * this.shakeAmt * 0.6;
      cx += (Math.random() - 0.5) * s;
      cy += (Math.random() - 0.5) * s;
      cz += (Math.random() - 0.5) * s * 0.5;
    }
    cam.position.set(cx, cy, cz);
    cam.lookAt(lx, ly, lz);
  }

  get introActive(): boolean {
    return this.intro > 0;
  }

  dispose(): void {
    const scene = this.r.scene;
    this.env.dispose(scene);
    for (const sv of this.shrines) sv.ring.geometry.dispose();
    for (const hv of this.hazardViews.values()) {
      hv.mesh.geometry.dispose();
      hv.mesh.material.dispose();
      hv.column?.geometry.dispose();
    }
    this.units.dispose();
    this.fx.dispose();
    this.bolts.dispose();
    this.splats.dispose();
    this.ink.dispose();
    scene.remove(this.root);
    this.root.traverse((o) => {
      if (o instanceof THREE.Mesh && o.geometry && !this.disposables.includes(o.geometry)) o.geometry.dispose();
    });
    for (const d of this.disposables) d.dispose();
  }
}

interface Framing {
  fov: number;
  height: number;
  back: number;
  pitch: number;
}

// [aspect, fov, height, distance behind launcher, pitch in degrees]
const FRAMING: [number, number, number, number, number][] = [
  [0.46, 65, 14, 11.5, 29],
  [0.5625, 58, 13.5, 13.5, 25],
  [0.75, 56, 16, 15, 29],
  [1.2, 52, 19, 18, 30],
  [1.8, 50, 20.5, 21.5, 28],
];

function cameraFraming(aspect: number): Framing {
  const t = FRAMING;
  if (aspect <= t[0][0]) return { fov: t[0][1], height: t[0][2], back: t[0][3], pitch: t[0][4] };
  for (let i = 1; i < t.length; i++) {
    if (aspect <= t[i][0]) {
      const a = t[i - 1];
      const b = t[i];
      const k = (aspect - a[0]) / (b[0] - a[0]);
      const mix = (j: number) => a[j] + (b[j] - a[j]) * k;
      return { fov: Math.round(mix(1) * 10) / 10, height: mix(2), back: mix(3), pitch: mix(4) };
    }
  }
  const z = t[t.length - 1];
  return { fov: z[1], height: z[2], back: z[3], pitch: z[4] };
}
