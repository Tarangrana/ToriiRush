import * as THREE from 'three';

export type Quality = 'high' | 'low';

/**
 * "Rolling world": everything bends down gently toward the horizon. Applied in every vertex
 * shader through three.js's shared project_vertex chunk (and the sprite shader), and in this
 * class's screen projection and road raycast so the HUD and the brush line up with it.
 */
export const ROLL = 0.0009;
let rollInstalled = false;
function installRollingWorld(): void {
  if (rollInstalled) return;
  rollInstalled = true;
  const bend = `mvPosition.y -= ${ROLL.toFixed(5)} * mvPosition.z * mvPosition.z;`;
  THREE.ShaderChunk.project_vertex = THREE.ShaderChunk.project_vertex.replace(
    'gl_Position = projectionMatrix * mvPosition;',
    `${bend}\n\tgl_Position = projectionMatrix * mvPosition;`,
  );
  const sprite = THREE.ShaderLib.sprite;
  sprite.vertexShader = sprite.vertexShader.replace('gl_Position = projectionMatrix * mvPosition;', `${bend}\n\tgl_Position = projectionMatrix * mvPosition;`);
}

/** Woodblock-print finish: ink outlines from depth edges, paper grain, soft vignette. */
const POST_FRAG = /* glsl */ `
#include <packing>
uniform sampler2D tColor;
uniform sampler2D tDepth;
uniform vec2 resolution;
uniform float cameraNear;
uniform float cameraFar;
varying vec2 vUv;

float viewZ(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  return -perspectiveDepthToViewZ(d, cameraNear, cameraFar);
}

float hash(vec2 p) {
  return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
}

void main() {
  vec2 px = 1.0 / resolution;
  vec3 col = texture2D(tColor, vUv).rgb;
  float z = viewZ(vUv);
  float zl = viewZ(vUv - vec2(px.x, 0.0));
  float zr = viewZ(vUv + vec2(px.x, 0.0));
  float zd = viewZ(vUv - vec2(0.0, px.y));
  float zu = viewZ(vUv + vec2(0.0, px.y));
  float diff = (abs(zl - z) + abs(zr - z) + abs(zd - z) + abs(zu - z)) / max(z, 1.0);
  float edge = smoothstep(0.035, 0.09, diff) * (1.0 - smoothstep(60.0, 110.0, z));
  col = mix(col, vec3(0.09, 0.08, 0.14), edge * 0.8);
  // paper: fine grain plus slow fibres
  float grain = hash(floor(vUv * resolution / 1.5));
  float fibre = hash(floor(vec2(vUv.x * resolution.x / 9.0, vUv.y * resolution.y / 2.0)));
  col *= 0.965 + grain * 0.035 + fibre * 0.012;
  // warm the shadows a touch and darken the corners
  col = mix(col, col * vec3(1.03, 1.0, 0.95), 0.6);
  vec2 c = vUv - 0.5;
  col *= 1.0 - 0.32 * pow(length(c) * 1.25, 2.4);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;

const POST_VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/** Owns the WebGL renderer, the scene and the camera, and keeps them sized to the window. */
export class Renderer {
  readonly gl: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly camera = new THREE.PerspectiveCamera(55, 1, 0.5, 260);
  quality: Quality;
  private width = 1;
  private height = 1;
  private rt: THREE.WebGLRenderTarget | null = null;
  private readonly post: { scene: THREE.Scene; camera: THREE.OrthographicCamera; material: THREE.ShaderMaterial };

  constructor(
    readonly canvas: HTMLCanvasElement,
    quality: Quality,
  ) {
    installRollingWorld();
    this.quality = quality;
    this.gl = new THREE.WebGLRenderer({ canvas, antialias: quality === 'high', powerPreference: 'high-performance' });
    this.gl.outputColorSpace = THREE.SRGBColorSpace;
    const material = new THREE.ShaderMaterial({
      vertexShader: POST_VERT,
      fragmentShader: POST_FRAG,
      uniforms: {
        tColor: { value: null },
        tDepth: { value: null },
        resolution: { value: new THREE.Vector2(1, 1) },
        cameraNear: { value: this.camera.near },
        cameraFar: { value: this.camera.far },
      },
      depthTest: false,
      depthWrite: false,
    });
    const scene = new THREE.Scene();
    scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material));
    this.post = { scene, camera: new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), material };
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  setQuality(q: Quality): void {
    this.quality = q;
    this.resize();
  }

  get aspect(): number {
    return this.width / this.height;
  }

  /** The woodblock pass runs on high quality only. */
  private get postEnabled(): boolean {
    return this.quality === 'high';
  }

  resize(): void {
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.width = w;
    this.height = h;
    const maxDpr = this.quality === 'high' ? 2 : 1.25;
    const dpr = Math.min(window.devicePixelRatio || 1, maxDpr);
    this.gl.setPixelRatio(dpr);
    this.gl.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    const pw = Math.max(1, Math.round(w * dpr));
    const ph = Math.max(1, Math.round(h * dpr));
    if (this.postEnabled) {
      if (!this.rt) {
        const depthTexture = new THREE.DepthTexture(pw, ph);
        this.rt = new THREE.WebGLRenderTarget(pw, ph, { depthTexture, samples: 4 });
      }
      this.rt.setSize(pw, ph);
      this.post.material.uniforms.tColor.value = this.rt.texture;
      this.post.material.uniforms.tDepth.value = this.rt.depthTexture;
      (this.post.material.uniforms.resolution.value as THREE.Vector2).set(pw, ph);
    } else if (this.rt) {
      this.rt.dispose();
      this.rt = null;
    }
  }

  /** When set, render() draws this instead of the game (the Armory's showroom). */
  view: { scene: THREE.Scene; camera: THREE.PerspectiveCamera } | null = null;

  get size(): { w: number; h: number } {
    return { w: this.width, h: this.height };
  }

  render(): void {
    const scene = this.view?.scene ?? this.scene;
    const camera = this.view?.camera ?? this.camera;
    if (this.postEnabled && this.rt) {
      const u = this.post.material.uniforms;
      u.cameraNear.value = camera.near;
      u.cameraFar.value = camera.far;
      this.gl.setRenderTarget(this.rt);
      this.gl.render(scene, camera);
      this.gl.setRenderTarget(null);
      this.gl.render(this.post.scene, this.post.camera);
    } else {
      this.gl.render(scene, camera);
    }
  }

  private readonly ray = new THREE.Raycaster();
  private readonly ground = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private readonly hit = new THREE.Vector3();
  private readonly tmp = new THREE.Vector3();

  /** Where a screen point lands on the road (sim coordinates), allowing for the rolling world. */
  groundPoint(clientX: number, clientY: number): { x: number; z: number } | null {
    const rect = this.canvas.getBoundingClientRect();
    const sx = clientX - rect.left;
    const sy = clientY - rect.top;
    // The flat-ground hit, nudged until its bent position lands under the finger.
    let ax = sx;
    let ay = sy;
    let hit: THREE.Vector3 | null = null;
    for (let i = 0; i < 4; i++) {
      const ndc = new THREE.Vector2((ax / rect.width) * 2 - 1, -(ay / rect.height) * 2 + 1);
      this.ray.setFromCamera(ndc, this.camera);
      if (!this.ray.ray.intersectPlane(this.ground, this.hit)) return hit ? { x: hit.x, z: -hit.z } : null;
      hit = this.hit.clone();
      const p = this.project(hit.x, 0, hit.z);
      if (!p) break;
      ax += sx - p.x;
      ay += sy - p.y;
    }
    return hit ? { x: hit.x, z: -hit.z } : null;
  }

  /** Screen position (CSS pixels) of a three.js world point, bent like the world, or null if behind the camera. */
  project(x: number, y: number, z: number): { x: number; y: number } | null {
    const v = this.tmp.set(x, y, z).applyMatrix4(this.camera.matrixWorldInverse);
    if (v.z > -0.1) return null;
    v.y -= ROLL * v.z * v.z;
    v.applyMatrix4(this.camera.projectionMatrix);
    return { x: (v.x * 0.5 + 0.5) * this.width, y: (-v.y * 0.5 + 0.5) * this.height };
  }
}
