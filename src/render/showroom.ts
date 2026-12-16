// The Armory's 3D showroom: a stone dais under a torii and two blossom trees at dusk, petals
// drifting down. The item you're looking at stands on a turntable you can spin with a finger.
// It also paints the Armory's card pictures, from the same models the battle uses.
import * as THREE from 'three';
import type { ItemKind } from '../game/catalog';
import { at, box, cyl, merge, part, unitMaterial } from './geometry';
import { heroGeometry, heroGrandmasterGeometry } from './heroes';
import { launcherModel, type LaunchVoice } from './launchers';
import { lanternGeometry, toriiGeometry, treeGeometry, type LauncherParts } from './models';
import { COLORS } from './palette';

export interface ShowLook {
  hero: string;
  band: number;
}

const PETALS = 70;

function skyTexture(): THREE.Texture {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 256;
  const g = c.getContext('2d')!;
  const grad = g.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, '#1e1b4b');
  grad.addColorStop(0.45, '#6d3a7c');
  grad.addColorStop(0.75, '#e07a5f');
  grad.addColorStop(1, '#f4c48a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** A hero squad as a tiny instanced mesh, so the running-limbs shader works here too. */
function heroMesh(geo: THREE.BufferGeometry, count: number): THREE.InstancedMesh {
  geo.setAttribute('aPhase', new THREE.InstancedBufferAttribute(new Float32Array(count), 1));
  const m = new THREE.InstancedMesh(geo, unitMaterial(), count);
  m.frustumCulled = false;
  return m;
}

export class Showroom {
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  private readonly turntable = new THREE.Group();
  private readonly env = new THREE.Group();
  private display: THREE.Object3D | null = null;
  private squad: THREE.InstancedMesh | null = null;
  private launcher: LauncherParts | null = null;
  private launcherVoice: LaunchVoice = 'dragon';
  private kind: ItemKind = 'hero';
  private yaw = 0.45;
  private spinV = 0;
  private dragging = false;
  private time = 0;
  private recoil = 0;
  private nextShot = 1.5;
  private readonly petals: THREE.Points;
  private readonly petalV: Float32Array;
  private readonly confetti: THREE.Points;
  private readonly confettiV: Float32Array;
  private confettiT = 0;
  private readonly disposables: { dispose(): void }[] = [];
  private readonly dummy = new THREE.Object3D();

  constructor() {
    const s = this.scene;
    s.background = this.track(skyTexture());
    s.fog = new THREE.Fog(0x6d3a7c, 14, 34);
    s.add(new THREE.HemisphereLight(0xffe7d1, 0x3b2a4a, 1.6));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.2);
    key.position.set(4, 7, 6);
    s.add(key);
    const rim = new THREE.DirectionalLight(0x93c5fd, 1.2);
    rim.position.set(-5, 4, -6);
    s.add(rim);

    const mat = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    this.track(mat);
    const add = (g: THREE.BufferGeometry, x: number, y: number, z: number, scale = 1, ry = 0) => {
      const m = new THREE.Mesh(this.track(g), mat);
      m.position.set(x, y, z);
      m.scale.setScalar(scale);
      m.rotation.y = ry;
      this.env.add(m);
      return m;
    };
    // ground: raked gravel with a stone path to the dais
    add(merge([part(cyl(14, 14, 0.2, 40), 0x5b5470, at(0, -0.1, 0))]), 0, 0, 0);
    add(merge([part(box(1.6, 0.04, 8), 0x8a8299, at(0, 0.02, 5))]), 0, 0, 0);
    // the dais the turntable sits on
    add(
      merge([
        part(cyl(2.3, 2.45, 0.28, 32), 0x6b6478, at(0, 0.14, 0)),
        part(cyl(2.13, 2.13, 0.06, 32), COLORS.gold, at(0, 0.31, 0)),
        part(cyl(2.05, 2.08, 0.18, 32), 0x7c2d12, at(0, 0.39, 0)),
        part(cyl(1.6, 1.6, 0.012, 32), 0x9a5b2e, at(0, 0.486, 0)),
      ]),
      0,
      0,
      0,
    );
    add(toriiGeometry(4.2), 0, 0, -3.6, 1.35);
    add(treeGeometry(0xf9a8d4, 0x5b3a29, 0), -5.2, 0, -3.4, 1.6, 0.4);
    add(treeGeometry(0xfbcfe8, 0x5b3a29, 0), 5.4, 0, -4.2, 1.8, 2.2);
    add(treeGeometry(0x3f6212, 0x3a2a1a, 1), -7, 0, -7, 2.2);
    add(treeGeometry(0x365314, 0x3a2a1a, 1), 7.5, 0, -8, 2.4);
    add(lanternGeometry(0x9ca3af), -2.9, 0, 0.6, 1.1);
    add(lanternGeometry(0x9ca3af), 2.9, 0, 0.6, 1.1);
    const glow = this.track(new THREE.MeshBasicMaterial({ color: 0xffd27a }));
    for (const x of [-2.9, 2.9]) {
      const l = new THREE.Mesh(this.track(new THREE.BoxGeometry(0.38, 0.2, 0.38)), glow);
      l.position.set(x, 1.12 * 1.1, 0.6);
      l.scale.setScalar(1.1);
      this.env.add(l);
    }
    s.add(this.env);
    this.turntable.position.y = 0.5;
    s.add(this.turntable);

    // drifting petals
    const pg = new THREE.BufferGeometry();
    const pos = new Float32Array(PETALS * 3);
    this.petalV = new Float32Array(PETALS * 2);
    for (let i = 0; i < PETALS; i++) {
      pos[i * 3] = (Math.random() - 0.5) * 14;
      pos[i * 3 + 1] = Math.random() * 7;
      pos[i * 3 + 2] = (Math.random() - 0.5) * 10 - 1;
      this.petalV[i * 2] = 0.3 + Math.random() * 0.5;
      this.petalV[i * 2 + 1] = Math.random() * 6.28;
    }
    pg.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.petals = new THREE.Points(this.track(pg), this.track(new THREE.PointsMaterial({ color: 0xfbcfe8, size: 0.09, sizeAttenuation: true })));
    s.add(this.petals);

    // confetti for unlocks
    const cg = new THREE.BufferGeometry();
    const n = 160;
    const cpos = new Float32Array(n * 3);
    const ccol = new Float32Array(n * 3);
    const palette = [0xfacc15, 0xf472b6, 0x22d3ee, 0xffffff, 0xf97316, 0xa78bfa].map((c) => new THREE.Color(c));
    for (let i = 0; i < n; i++) {
      const c = palette[i % palette.length];
      ccol.set([c.r, c.g, c.b], i * 3);
    }
    cg.setAttribute('position', new THREE.BufferAttribute(cpos, 3));
    cg.setAttribute('color', new THREE.BufferAttribute(ccol, 3));
    this.confettiV = new Float32Array(n * 3);
    this.confetti = new THREE.Points(this.track(cg), this.track(new THREE.PointsMaterial({ size: 0.12, vertexColors: true, transparent: true })));
    this.confetti.visible = false;
    s.add(this.confetti);
  }

  private track<T extends { dispose(): void }>(x: T): T {
    this.disposables.push(x);
    return x;
  }

  /** Put an item on the turntable: a hero squad (heroes and sashes) or a launcher. */
  show(kind: ItemKind, id: string, look: ShowLook): void {
    this.clearDisplay();
    this.kind = kind;
    if (kind === 'launcher') {
      const model = launcherModel(id);
      this.launcherVoice = model.voice;
      const parts = model.build();
      parts.group.scale.setScalar(0.95);
      parts.group.rotation.y = Math.PI;
      parts.group.position.z = 0.15;
      this.launcher = parts;
      this.display = parts.group;
      this.nextShot = 1.2;
    } else {
      const heroId = kind === 'hero' ? id : look.hero;
      const band = look.band;
      const g = new THREE.Group();
      // the hero up front, two clanmates behind, and the Grandmaster watching over them
      const squad = heroMesh(heroGeometry(heroId, band), 3);
      const gm = heroMesh(heroGrandmasterGeometry(heroId, COLORS.grandmasterBand), 1);
      gm.position.set(0, 0, -1.05);
      gm.scale.setScalar(0.62);
      this.setInstance(gm, 0, 0, 0, 0, 1, 0);
      g.add(squad, gm);
      g.rotation.y = Math.PI;
      this.squad = squad;
      this.display = g;
    }
    this.turntable.add(this.display);
  }

  private setInstance(m: THREE.InstancedMesh, i: number, x: number, y: number, z: number, scale: number, phase: number): void {
    const d = this.dummy;
    d.position.set(x, y, z);
    d.rotation.set(0, 0, 0);
    d.scale.setScalar(scale);
    d.updateMatrix();
    m.setMatrixAt(i, d.matrix);
    m.instanceMatrix.needsUpdate = true;
    const a = m.geometry.getAttribute('aPhase') as THREE.InstancedBufferAttribute;
    a.setX(i, phase);
    a.needsUpdate = true;
  }

  private clearDisplay(): void {
    if (!this.display) return;
    this.turntable.remove(this.display);
    this.display.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        const m = o.material as THREE.Material;
        if (m !== unitMaterial()) m.dispose();
      }
    });
    this.display = null;
    this.squad = null;
    this.launcher = null;
  }

  /** A tap on the dais: the launcher fires (its voice is returned for the sound), heroes spin. */
  fire(): LaunchVoice | null {
    this.nextShot = 2.5;
    if (this.launcher) {
      this.recoil = 1;
      return this.launcherVoice;
    }
    this.spinV = 7;
    return null;
  }

  /** Spin the turntable by a drag of `dx` CSS pixels. */
  drag(dx: number, active: boolean): void {
    this.dragging = active;
    if (!active) return;
    this.yaw += dx * 0.012;
    this.spinV = dx * 0.012 * 60;
  }

  celebrate(): void {
    const pos = this.confetti.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      pos.setXYZ(i, (Math.random() - 0.5) * 0.6, 1.6 + Math.random() * 0.5, (Math.random() - 0.5) * 0.6);
      const a = Math.random() * Math.PI * 2;
      const sp = 1.5 + Math.random() * 3;
      this.confettiV.set([Math.cos(a) * sp, 4 + Math.random() * 4, Math.sin(a) * sp], i * 3);
    }
    pos.needsUpdate = true;
    this.confetti.visible = true;
    (this.confetti.material as THREE.PointsMaterial).opacity = 1;
    this.confettiT = 2.2;
    this.spinV = 9;
  }

  /** Camera for a screen of w×h CSS pixels whose free (uncovered) area is `free`. */
  frame(w: number, h: number, free: { x: number; y: number; w: number; h: number }): void {
    const cam = this.camera;
    cam.aspect = w / h;
    // Back off until the dais and its item fit the free area, both across and up.
    const t = Math.tan(THREE.MathUtils.degToRad(cam.fov / 2));
    const fw = Math.max(0.2, free.w / w);
    const fh = Math.max(0.2, free.h / h);
    const needW = 5.3;
    const needH = this.kind === 'launcher' ? 3.9 : 3.7;
    const dist = THREE.MathUtils.clamp(Math.max(needW / (2 * t * cam.aspect * fw), needH / (2 * t * fh)), 7, 32);
    const look = this.kind === 'launcher' ? 1.3 : 1.25;
    cam.position.set(0, look + dist * 0.2, dist);
    cam.lookAt(0, look, 0);
    const fog = this.scene.fog as THREE.Fog;
    fog.near = dist + 5;
    fog.far = dist + 26;
    // Shift the picture's centre to the middle of the free area.
    const cx = free.x + free.w / 2;
    const cy = free.y + free.h / 2;
    cam.setViewOffset(w, h, w / 2 - cx, h / 2 - cy, w, h);
    cam.updateProjectionMatrix();
  }

  update(dt: number): void {
    this.time += dt;
    const t = this.time;
    if (!this.dragging) {
      this.spinV += (0.35 - this.spinV) * Math.min(1, dt * 1.5);
      this.yaw += this.spinV * dt;
    }
    this.turntable.rotation.y = this.yaw;

    if (this.squad) {
      // run in place for a few seconds, then stand; the clanmates lag half a stride
      const running = t % 6 < 3.6;
      const ph = running ? t * 11 : 0;
      const bob = running ? Math.abs(Math.sin(ph)) * 0.08 : Math.sin(t * 2) * 0.015;
      this.setInstance(this.squad, 0, 0, bob, 0.55, 2.4, ph);
      this.setInstance(this.squad, 1, -1.15, bob * 0.6, -0.2, 1.7, ph + 1.6);
      this.setInstance(this.squad, 2, 1.15, bob * 0.6, -0.2, 1.7, ph + 3.1);
    }
    if (this.launcher) {
      this.nextShot -= dt;
      if (this.nextShot <= 0) {
        this.recoil = 1;
        this.nextShot = 2.5;
      }
      this.recoil = Math.max(0, this.recoil - dt * 4);
      const L = this.launcher;
      L.head.position.z = 0.2 + this.recoil * 0.28;
      L.head.rotation.x = this.recoil * 0.08;
      L.mouthGlow.material.opacity = this.recoil * 0.9;
      L.eyes.color.setHSL(L.eyes.color.getHSL({ h: 0, s: 0, l: 0 }).h, 1, 0.75 + Math.sin(t * 3) * 0.08);
    }

    // petals fall and sway, wrapping round
    const pos = this.petals.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      let y = pos.getY(i) - this.petalV[i * 2] * dt;
      if (y < 0) y += 7;
      pos.setY(i, y);
      pos.setX(i, pos.getX(i) + Math.sin(t * 0.9 + this.petalV[i * 2 + 1]) * 0.25 * dt);
    }
    pos.needsUpdate = true;

    if (this.confettiT > 0) {
      this.confettiT -= dt;
      const cp = this.confetti.geometry.getAttribute('position') as THREE.BufferAttribute;
      const v = this.confettiV;
      for (let i = 0; i < cp.count; i++) {
        v[i * 3 + 1] -= 9 * dt;
        v[i * 3] *= 1 - dt * 0.8;
        v[i * 3 + 2] *= 1 - dt * 0.8;
        cp.setXYZ(i, cp.getX(i) + v[i * 3] * dt, Math.max(0.5, cp.getY(i) + v[i * 3 + 1] * dt), cp.getZ(i) + v[i * 3 + 2] * dt);
      }
      cp.needsUpdate = true;
      (this.confetti.material as THREE.PointsMaterial).opacity = Math.min(1, this.confettiT / 0.6);
      if (this.confettiT <= 0) this.confetti.visible = false;
    }
  }

  /**
   * Card pictures: each item on its own against the dusk sky, framed from the front-left.
   * Rendered into a corner of the main canvas and copied out straight away, so it never shows.
   */
  thumbnails(gl: THREE.WebGLRenderer, items: { kind: ItemKind; id: string; look: ShowLook }[], size = 160): string[] {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x2a2340);
    scene.add(new THREE.HemisphereLight(0xffe7d1, 0x3b2a4a, 1.8));
    const key = new THREE.DirectionalLight(0xfff1dc, 2.4);
    key.position.set(3, 5, 6);
    scene.add(key);
    const rim = new THREE.DirectionalLight(0xf9a8d4, 1.4);
    rim.position.set(-4, 3, -5);
    scene.add(rim);
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 50);
    const out: string[] = [];
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = size;
    const ctx = canvas.getContext('2d')!;
    const dpr = gl.getPixelRatio();
    const prevTarget = gl.getRenderTarget();
    gl.setRenderTarget(null);
    const vp = new THREE.Vector4();
    gl.getViewport(vp);
    gl.setScissorTest(true);
    gl.setViewport(0, 0, size / dpr, size / dpr);
    gl.setScissor(0, 0, size / dpr, size / dpr);
    for (const it of items) {
      const obj = this.thumbObject(it.kind, it.id, it.look);
      scene.add(obj);
      const box = new THREE.Box3().setFromObject(obj);
      const sphere = box.getBoundingSphere(new THREE.Sphere());
      const dir = new THREE.Vector3(-0.42, 0.32, 1).normalize();
      const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(cam.fov / 2))) * 0.92;
      cam.position.copy(sphere.center).addScaledVector(dir, dist);
      cam.lookAt(sphere.center);
      cam.updateProjectionMatrix();
      gl.render(scene, cam);
      ctx.clearRect(0, 0, size, size);
      const src = gl.domElement;
      ctx.drawImage(src, 0, src.height - size, size, size, 0, 0, size, size);
      out.push(canvas.toDataURL('image/png'));
      scene.remove(obj);
      obj.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const m = o.material as THREE.Material;
          if (m !== unitMaterial()) m.dispose();
        }
      });
    }
    gl.setScissorTest(false);
    gl.setViewport(vp);
    gl.setRenderTarget(prevTarget);
    return out;
  }

  private thumbObject(kind: ItemKind, id: string, look: ShowLook): THREE.Object3D {
    if (kind === 'launcher') {
      const g = launcherModel(id).build().group;
      g.rotation.y = Math.PI;
      return g;
    }
    const m = heroMesh(heroGeometry(kind === 'hero' ? id : look.hero, look.band), 1);
    this.setInstance(m, 0, 0, 0, 0, 1, 0);
    const g = new THREE.Group();
    g.add(m);
    g.rotation.y = Math.PI;
    // InstancedMesh bounds come from the geometry; Box3.setFromObject handles it via its matrix.
    return g;
  }

  dispose(): void {
    this.clearDisplay();
    for (const d of this.disposables) d.dispose();
  }
}
