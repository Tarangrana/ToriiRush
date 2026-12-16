import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const tmpEuler = new THREE.Euler();
const tmpQuat = new THREE.Quaternion();

/** Build a transform matrix from position, rotation (radians) and scale. */
export function at(
  x = 0,
  y = 0,
  z = 0,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = sx,
  sz = sx,
): THREE.Matrix4 {
  tmpEuler.set(rx, ry, rz);
  tmpQuat.setFromEuler(tmpEuler);
  return new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), tmpQuat, new THREE.Vector3(sx, sy, sz));
}

/**
 * A limb for the running animation: [k, pivotY]. Vertices below `pivotY` swing forward/back by
 * k × (pivotY − y) × sin(stride). Opposite legs use opposite signs; arms swing against the legs.
 */
export type Limb = [k: number, pivotY: number];

/** A copy of `geo`, transformed, flattened (non-indexed) and painted one vertex colour. */
export function part(geo: THREE.BufferGeometry, color: number, m?: THREE.Matrix4, limb?: Limb): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const name of Object.keys(g.attributes)) if (name !== 'position' && name !== 'normal') g.deleteAttribute(name);
  if (m) g.applyMatrix4(m);
  const c = new THREE.Color(color);
  const n = g.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) {
    arr[i * 3] = c.r;
    arr[i * 3 + 1] = c.g;
    arr[i * 3 + 2] = c.b;
  }
  g.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  const swing = new Float32Array(n);
  if (limb) {
    const pos = g.attributes.position;
    for (let i = 0; i < n; i++) swing[i] = limb[0] * Math.max(0, limb[1] - pos.getY(i));
  }
  g.setAttribute('swing', new THREE.BufferAttribute(swing, 1));
  geo.dispose();
  return g;
}

/** Scale a merged geometry, swing weights included (they're distances too). */
export function scaleWithSwing(g: THREE.BufferGeometry, k: number): THREE.BufferGeometry {
  g.scale(k, k, k);
  const sw = g.getAttribute('swing') as THREE.BufferAttribute | undefined;
  if (sw) {
    for (let i = 0; i < sw.count; i++) sw.setX(i, sw.getX(i) * k);
    sw.needsUpdate = true;
  }
  return g;
}

/** Merge painted parts into one geometry (one draw call). */
export function merge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const merged = mergeGeometries(parts, false);
  if (!merged) throw new Error('mergeGeometries failed');
  for (const p of parts) p.dispose();
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

// Shorthand primitive constructors.
export const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt: number, rb: number, h: number, seg = 8) => new THREE.CylinderGeometry(rt, rb, h, seg);
export const cone = (r: number, h: number, seg = 6) => new THREE.ConeGeometry(r, h, seg);
export const sphere = (r: number, w = 8, h = 6) => new THREE.SphereGeometry(r, w, h);
export const ico = (r: number, detail = 1) => new THREE.IcosahedronGeometry(r, detail);
export const dodeca = (r: number) => new THREE.DodecahedronGeometry(r, 0);

let unitShared: THREE.MeshLambertMaterial | null = null;
/**
 * Material for instanced units: like the toon material, plus running limbs. Each instance has an
 * `aPhase` (stride angle); each vertex a `swing` weight from `part(..., limb)`.
 */
export function unitMaterial(): THREE.MeshLambertMaterial {
  if (!unitShared) {
    const m = new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
    m.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float swing;\nattribute float aPhase;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\ntransformed.z += swing * sin(aPhase);');
    };
    m.customProgramCacheKey = () => 'unit-limbs';
    unitShared = m;
  }
  return unitShared;
}

let shared: THREE.MeshLambertMaterial | null = null;
/** The flat-shaded vertex-colour material almost everything uses. */
export function toonMaterial(): THREE.MeshLambertMaterial {
  shared ??= new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true });
  return shared;
}
