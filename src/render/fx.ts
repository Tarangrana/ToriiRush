import * as THREE from 'three';

/** Pooled particle bursts (debris cubes) and soft puffs, all instanced. */
export class Fx {
  private readonly debris: THREE.InstancedMesh;
  private readonly puffs: THREE.InstancedMesh;
  private readonly cap: number;
  private readonly puffCap = 160;
  // debris state (structure of arrays)
  private readonly px: Float32Array;
  private readonly py: Float32Array;
  private readonly pz: Float32Array;
  private readonly vx: Float32Array;
  private readonly vy: Float32Array;
  private readonly vz: Float32Array;
  private readonly life: Float32Array;
  private readonly maxLife: Float32Array;
  private readonly size: Float32Array;
  private readonly spin: Float32Array;
  private readonly grav: Float32Array;
  private live = 0;
  // puffs
  private readonly fx: Float32Array;
  private readonly fy: Float32Array;
  private readonly fz: Float32Array;
  private readonly flife: Float32Array;
  private readonly fmax: Float32Array;
  private readonly fsize: Float32Array;
  private puffLive = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();
  /** New particles allowed this frame (keeps huge battles cheap). */
  private budget = 0;

  constructor(
    private readonly scene: THREE.Scene,
    quality: 'high' | 'low',
  ) {
    this.cap = quality === 'high' ? 900 : 400;
    const n = this.cap;
    this.px = new Float32Array(n);
    this.py = new Float32Array(n);
    this.pz = new Float32Array(n);
    this.vx = new Float32Array(n);
    this.vy = new Float32Array(n);
    this.vz = new Float32Array(n);
    this.life = new Float32Array(n);
    this.maxLife = new Float32Array(n);
    this.size = new Float32Array(n);
    this.spin = new Float32Array(n);
    this.grav = new Float32Array(n);
    this.debris = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshLambertMaterial({ flatShading: true }), n);
    this.debris.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    this.debris.frustumCulled = false;
    this.debris.count = 0;
    scene.add(this.debris);

    const pc = this.puffCap;
    this.fx = new Float32Array(pc);
    this.fy = new Float32Array(pc);
    this.fz = new Float32Array(pc);
    this.flife = new Float32Array(pc);
    this.fmax = new Float32Array(pc);
    this.fsize = new Float32Array(pc);
    this.puffs = new THREE.InstancedMesh(
      new THREE.IcosahedronGeometry(1, 1),
      new THREE.MeshLambertMaterial({ color: 0xffffff, transparent: true, opacity: 0.55, depthWrite: false, flatShading: true }),
      pc,
    );
    this.puffs.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(pc * 3), 3);
    this.puffs.frustumCulled = false;
    this.puffs.count = 0;
    scene.add(this.puffs);
  }

  /** Called once per rendered frame before spawning, to cap new particles. */
  beginFrame(): void {
    this.budget = Math.max(40, Math.round(this.cap * 0.12));
  }

  /** Burst of `count` small cubes at a three.js position. */
  burst(x: number, y: number, z: number, color: number, count: number, speed = 3, size = 0.1, life = 0.6, gravity = 14): void {
    const n = Math.min(count, this.budget);
    this.budget -= n;
    for (let k = 0; k < n; k++) {
      if (this.live >= this.cap) return;
      const i = this.live++;
      const a = Math.random() * Math.PI * 2;
      const up = 0.4 + Math.random();
      this.px[i] = x;
      this.py[i] = y;
      this.pz[i] = z;
      this.vx[i] = Math.cos(a) * speed * Math.random();
      this.vy[i] = up * speed;
      this.vz[i] = Math.sin(a) * speed * Math.random();
      this.maxLife[i] = this.life[i] = life * (0.6 + Math.random() * 0.6);
      this.size[i] = size * (0.6 + Math.random() * 0.8);
      this.spin[i] = Math.random() * 10;
      this.grav[i] = gravity;
      this.c.setHex(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
      this.debris.setColorAt(i, this.c);
    }
  }

  puff(x: number, y: number, z: number, size = 0.5, color = 0xffffff, life = 0.5): void {
    if (this.puffLive >= this.puffCap) return;
    const i = this.puffLive++;
    this.fx[i] = x;
    this.fy[i] = y;
    this.fz[i] = z;
    this.fmax[i] = this.flife[i] = life;
    this.fsize[i] = size;
    this.c.setHex(color);
    this.puffs.setColorAt(i, this.c);
  }

  update(dt: number): void {
    const { m, q, e, v, s } = this;
    let i = 0;
    while (i < this.live) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) {
        this.swap(i, --this.live);
        continue;
      }
      this.vy[i] -= this.grav[i] * dt;
      this.px[i] += this.vx[i] * dt;
      this.py[i] += this.vy[i] * dt;
      this.pz[i] += this.vz[i] * dt;
      if (this.py[i] < 0.05) {
        this.py[i] = 0.05;
        this.vy[i] *= -0.35;
        this.vx[i] *= 0.6;
        this.vz[i] *= 0.6;
      }
      const t = this.life[i] / this.maxLife[i];
      const sz = this.size[i] * Math.min(1, t * 2.5);
      e.set(this.spin[i] * t, this.spin[i] * 0.7 * t, 0);
      q.setFromEuler(e);
      v.set(this.px[i], this.py[i], this.pz[i]);
      s.set(sz, sz, sz);
      m.compose(v, q, s);
      this.debris.setMatrixAt(i, m);
      i++;
    }
    this.debris.count = this.live;
    this.debris.instanceMatrix.needsUpdate = true;
    if (this.debris.instanceColor) this.debris.instanceColor.needsUpdate = true;

    q.identity();
    i = 0;
    while (i < this.puffLive) {
      this.flife[i] -= dt;
      if (this.flife[i] <= 0) {
        this.swapPuff(i, --this.puffLive);
        continue;
      }
      const t = 1 - this.flife[i] / this.fmax[i];
      const sz = this.fsize[i] * (0.4 + t * 0.9) * (1 - t * t * 0.6);
      this.fy[i] += dt * 0.8;
      v.set(this.fx[i], this.fy[i], this.fz[i]);
      s.set(sz, sz, sz);
      m.compose(v, q, s);
      this.puffs.setMatrixAt(i, m);
      i++;
    }
    this.puffs.count = this.puffLive;
    this.puffs.instanceMatrix.needsUpdate = true;
    if (this.puffs.instanceColor) this.puffs.instanceColor.needsUpdate = true;
  }

  private swap(a: number, b: number): void {
    if (a === b) return;
    for (const arr of [this.px, this.py, this.pz, this.vx, this.vy, this.vz, this.life, this.maxLife, this.size, this.spin, this.grav]) arr[a] = arr[b];
    const col = this.debris.instanceColor!;
    col.setXYZ(a, col.getX(b), col.getY(b), col.getZ(b));
  }

  private swapPuff(a: number, b: number): void {
    if (a === b) return;
    for (const arr of [this.fx, this.fy, this.fz, this.flife, this.fmax, this.fsize]) arr[a] = arr[b];
    const col = this.puffs.instanceColor!;
    col.setXYZ(a, col.getX(b), col.getY(b), col.getZ(b));
  }

  dispose(): void {
    for (const mesh of [this.debris, this.puffs]) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      (mesh.material as THREE.Material).dispose();
      mesh.dispose();
    }
  }
}

/** Short-lived jagged lightning arcs (thunder chains). */
export class Bolts {
  private readonly mesh: THREE.LineSegments;
  private readonly pos: Float32Array;
  private readonly col: Float32Array;
  private readonly life: Float32Array;
  private readonly cap = 900;
  private n = 0;

  constructor(private readonly scene: THREE.Scene) {
    this.pos = new Float32Array(this.cap * 6);
    this.col = new Float32Array(this.cap * 6);
    this.life = new Float32Array(this.cap);
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute('color', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.mesh = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }

  /** Arc through sim points [x0, z0, x1, z1, ...] at chest height. */
  arc(pts: number[], frost: boolean): void {
    const r = frost ? 0.6 : 1;
    const g = frost ? 0.9 : 0.95;
    const b = frost ? 1 : 0.4;
    for (let i = 0; i + 3 < pts.length; i += 2) {
      let px = pts[i];
      let py = 0.7;
      let pz = -pts[i + 1];
      const tx = pts[i + 2];
      const tz = -pts[i + 3];
      for (let k = 1; k <= 4; k++) {
        if (this.n >= this.cap) return;
        const t = k / 4;
        const nx = px + (tx - px) / (5 - k) + (k < 4 ? (Math.random() - 0.5) * 0.4 : 0);
        const nz = pz + (tz - pz) / (5 - k) + (k < 4 ? (Math.random() - 0.5) * 0.4 : 0);
        const ny = 0.7 + (k < 4 ? Math.random() * 0.5 : 0);
        const o = this.n * 6;
        this.pos.set([px, py, pz, nx, ny, nz], o);
        this.col.set([r, g, b, r, g, b], o);
        this.life[this.n] = 0.18 + t * 0.02;
        this.n++;
        px = nx;
        py = ny;
        pz = nz;
      }
    }
  }

  update(dt: number): void {
    let w = 0;
    for (let i = 0; i < this.n; i++) {
      this.life[i] -= dt;
      if (this.life[i] <= 0) continue;
      if (w !== i) {
        this.life[w] = this.life[i];
        this.pos.copyWithin(w * 6, i * 6, i * 6 + 6);
        this.col.copyWithin(w * 6, i * 6, i * 6 + 6);
      }
      const fade = Math.min(1, this.life[w] / 0.1);
      for (let k = 0; k < 6; k++) this.col[w * 6 + k] *= 0.85 + fade * 0.15;
      w++;
    }
    this.n = w;
    const geo = this.mesh.geometry;
    geo.setDrawRange(0, this.n * 2);
    (geo.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    (geo.attributes.color as THREE.BufferAttribute).needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    (this.mesh.material as THREE.Material).dispose();
  }
}

/** Flat ink splats left on the road where units fall; they shrink away after a few seconds. */
export class Splats {
  private readonly mesh: THREE.InstancedMesh;
  private readonly cap = 360;
  private readonly x = new Float32Array(this.cap);
  private readonly z = new Float32Array(this.cap);
  private readonly rot = new Float32Array(this.cap);
  private readonly size = new Float32Array(this.cap);
  private readonly life = new Float32Array(this.cap);
  private next = 0;
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly v = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly c = new THREE.Color();

  constructor(private readonly scene: THREE.Scene) {
    const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    const mat = new THREE.MeshBasicMaterial({ map: splatTexture(), transparent: true, depthWrite: false, opacity: 0.85 });
    this.mesh = new THREE.InstancedMesh(geo, mat, this.cap);
    this.mesh.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(this.cap * 3), 3);
    this.mesh.frustumCulled = false;
    this.mesh.count = this.cap;
    this.mesh.renderOrder = 0;
    for (let i = 0; i < this.cap; i++) {
      this.m.makeScale(0, 0, 0);
      this.mesh.setMatrixAt(i, this.m);
    }
    scene.add(this.mesh);
  }

  /** A splat at sim position (x, z). Overwrites the oldest one when full. */
  add(x: number, z: number, color: number, size: number): void {
    const i = this.next;
    this.next = (this.next + 1) % this.cap;
    this.x[i] = x;
    this.z[i] = z;
    this.rot[i] = Math.random() * Math.PI * 2;
    this.size[i] = size * (0.8 + Math.random() * 0.5);
    this.life[i] = 3.5 + Math.random();
    this.c.setHex(color);
    this.mesh.setColorAt(i, this.c);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }

  update(dt: number): void {
    const { m, q, e, v, s } = this;
    for (let i = 0; i < this.cap; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const k = this.life[i] <= 0 ? 0 : Math.min(1, this.life[i]) * this.size[i];
      e.set(0, this.rot[i], 0);
      q.setFromEuler(e);
      v.set(this.x[i], 0.025 + (i % 7) * 0.0008, -this.z[i]);
      s.set(k, 1, k);
      m.compose(v, q, s);
      this.mesh.setMatrixAt(i, m);
    }
    this.mesh.instanceMatrix.needsUpdate = true;
  }

  dispose(): void {
    this.scene.remove(this.mesh);
    this.mesh.geometry.dispose();
    const mat = this.mesh.material as THREE.MeshBasicMaterial;
    mat.map?.dispose();
    mat.dispose();
  }
}

function splatTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(32, 32, 16, 0, Math.PI * 2);
  ctx.fill();
  // droplets around the blot
  for (let i = 0; i < 9; i++) {
    const a = Math.random() * Math.PI * 2;
    const r = 18 + Math.random() * 10;
    ctx.beginPath();
    ctx.arc(32 + Math.cos(a) * r, 32 + Math.sin(a) * r, 2 + Math.random() * 4, 0, Math.PI * 2);
    ctx.fill();
  }
  return new THREE.CanvasTexture(c);
}
