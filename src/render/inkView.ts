import * as THREE from 'three';
import type { World } from '../sim/world';

const WIDTH = 0.95;

/** Sumi ink strokes painted on the road, plus a live preview while the player paints. */
export class InkView {
  private readonly meshes = new Map<number, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>();
  private readonly texture: THREE.CanvasTexture;
  private preview: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> | null = null;
  private previewLen = -1;

  constructor(private readonly scene: THREE.Scene) {
    this.texture = brushTexture();
  }

  private material(opacity: number): THREE.MeshBasicMaterial {
    return new THREE.MeshBasicMaterial({ map: this.texture, color: 0x1e1b4b, transparent: true, opacity, depthWrite: false });
  }

  update(world: World): void {
    const live = new Set<number>();
    for (const s of world.strokes) {
      live.add(s.id);
      let mesh = this.meshes.get(s.id);
      if (!mesh) {
        mesh = new THREE.Mesh(ribbon(s.pts), this.material(0.85));
        mesh.renderOrder = 1;
        this.scene.add(mesh);
        this.meshes.set(s.id, mesh);
      }
      mesh.material.opacity = 0.85 * Math.min(1, s.life / 1.2);
    }
    for (const [id, mesh] of this.meshes) {
      if (live.has(id)) continue;
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
      this.meshes.delete(id);
    }
  }

  /** Show the stroke being painted (sim points), or hide it with null. */
  setPreview(points: number[] | null): void {
    if (!points || points.length < 4) {
      if (this.preview) this.preview.visible = false;
      this.previewLen = -1;
      return;
    }
    if (points.length === this.previewLen) return;
    this.previewLen = points.length;
    if (!this.preview) {
      this.preview = new THREE.Mesh(new THREE.BufferGeometry(), this.material(0.55));
      this.preview.renderOrder = 1;
      this.scene.add(this.preview);
    }
    this.preview.geometry.dispose();
    this.preview.geometry = ribbon(points);
    this.preview.visible = true;
  }

  dispose(): void {
    for (const mesh of this.meshes.values()) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
      mesh.material.dispose();
    }
    this.meshes.clear();
    if (this.preview) {
      this.scene.remove(this.preview);
      this.preview.geometry.dispose();
      this.preview.material.dispose();
    }
    this.texture.dispose();
  }
}

/** A flat ribbon along sim points (x, z pairs), lying just above the road. */
function ribbon(pts: number[]): THREE.BufferGeometry {
  const n = pts.length / 2;
  const pos = new Float32Array(n * 2 * 3);
  const uv = new Float32Array(n * 2 * 2);
  let along = 0;
  for (let i = 0; i < n; i++) {
    const x = pts[i * 2];
    const z = pts[i * 2 + 1];
    const a = Math.max(0, i - 1);
    const b = Math.min(n - 1, i + 1);
    let tx = pts[b * 2] - pts[a * 2];
    let tz = pts[b * 2 + 1] - pts[a * 2 + 1];
    const l = Math.hypot(tx, tz) || 1;
    tx /= l;
    tz /= l;
    if (i > 0) along += Math.hypot(x - pts[(i - 1) * 2], z - pts[(i - 1) * 2 + 1]);
    // Taper the ends like a real brush stroke.
    const taper = Math.min(1, (i + 1) / 3, (n - i) / 3);
    const half = (WIDTH / 2) * (0.45 + 0.55 * taper);
    const nx = -tz * half;
    const nz = tx * half;
    pos.set([x + nx, 0.04, -(z + nz), x - nx, 0.04, -(z - nz)], i * 6);
    uv.set([along / 2.5, 0, along / 2.5, 1], i * 4);
  }
  const index: number[] = [];
  for (let i = 0; i < n - 1; i++) {
    const k = i * 2;
    index.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.setIndex(index);
  return geo;
}

/** A ragged, streaky brush texture (alpha only matters; colour comes from the material). */
function brushTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);
  for (let i = 0; i < 60; i++) {
    const y = 8 + Math.random() * 48;
    const h = 2 + Math.random() * 6;
    ctx.fillStyle = `rgba(255,255,255,${(0.25 + Math.random() * 0.6).toFixed(2)})`;
    ctx.fillRect(0, y - h / 2, 256, h);
  }
  // ragged edges
  ctx.globalCompositeOperation = 'destination-out';
  for (let x = 0; x < 256; x += 4) {
    ctx.fillRect(x, 0, 4, 4 + Math.random() * 8);
    ctx.fillRect(x, 64 - 4 - Math.random() * 8, 4, 12);
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping;
  return t;
}
