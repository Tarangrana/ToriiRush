import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { itemsOf } from '../src/game/catalog';
import { HERO_MODELS, heroGeometry, heroGrandmasterGeometry, heroPuff } from '../src/render/heroes';
import { LAUNCHER_MODELS, launcherModel } from '../src/render/launchers';

const tris = (g: THREE.BufferGeometry) => g.getAttribute('position').count / 3;

function launcherTris(o: THREE.Object3D): number {
  let n = 0;
  o.traverse((c) => {
    if (c instanceof THREE.Mesh) n += (c.geometry.index ? c.geometry.index.count : c.geometry.getAttribute('position').count) / 3;
  });
  return n;
}

describe('hero models', () => {
  const base = tris(heroGeometry('shadow', 0x22d3ee));

  it('every hero in the Armory has a model, and every model is in the Armory', () => {
    expect(Object.keys(HERO_MODELS).sort()).toEqual(itemsOf('hero').map((h) => h.id).sort());
  });

  for (const h of itemsOf('hero')) {
    it(`${h.id}: fits the crowd budget, runs, and has a Grandmaster`, () => {
      const g = heroGeometry(h.id, 0x22d3ee);
      // Up to 900 of these share the screen: stay near the Shadow Ninja's cost.
      expect(tris(g)).toBeLessThanOrEqual(base * 1.5);
      // Running limbs need swing weights, and some of them must move.
      const swing = g.getAttribute('swing');
      expect(swing).toBeDefined();
      expect(Array.from(swing.array as Float32Array).some((v) => v !== 0)).toBe(true);
      g.computeBoundingBox();
      // Roughly a ninja's size, standing on the ground.
      expect(g.boundingBox!.min.y).toBeGreaterThanOrEqual(-0.01);
      expect(g.boundingBox!.max.y).toBeGreaterThan(0.6);
      expect(g.boundingBox!.max.y).toBeLessThan(1.05);
      const gm = heroGrandmasterGeometry(h.id);
      gm.computeBoundingBox();
      expect(gm.boundingBox!.max.y).toBeGreaterThan(g.boundingBox!.max.y * 2.5);
      expect(heroPuff(h.id)).toBeTypeOf('number');
    });
  }

  it('the sash colour is painted on the model', () => {
    const colours = (c: number) => {
      const col = heroGeometry('ronin', c).getAttribute('color');
      const want = new THREE.Color(c);
      let n = 0;
      for (let i = 0; i < col.count; i++) if (Math.abs(col.getX(i) - want.r) < 1e-4 && Math.abs(col.getY(i) - want.g) < 1e-4 && Math.abs(col.getZ(i) - want.b) < 1e-4) n++;
      return n;
    };
    expect(colours(0x84cc16)).toBeGreaterThan(0);
  });
});

describe('launcher models', () => {
  it('every launcher in the Armory has a model, and every model is in the Armory', () => {
    expect(Object.keys(LAUNCHER_MODELS).sort()).toEqual(itemsOf('launcher').map((l) => l.id).sort());
  });

  const jade = launcherTris(launcherModel('jade').build().group);
  for (const l of itemsOf('launcher')) {
    it(`${l.id}: builds a recoiling head with eyes and a muzzle glow`, () => {
      const parts = launcherModel(l.id).build();
      expect(parts.group.children).toContain(parts.head);
      expect(parts.head.position.y).toBeGreaterThan(0.8);
      expect(parts.eyes).toBeInstanceOf(THREE.MeshBasicMaterial);
      expect(parts.mouthGlow.material.transparent).toBe(true);
      // The muzzle sits at the front (−z) of the head.
      expect(parts.mouthGlow.position.z).toBeLessThan(-1);
      expect(launcherTris(parts.group)).toBeLessThan(jade * 2.2);
    });
  }

  it('unknown ids fall back to the starter dragon', () => {
    expect(launcherModel('nope')).toBe(LAUNCHER_MODELS.jade);
  });
});
