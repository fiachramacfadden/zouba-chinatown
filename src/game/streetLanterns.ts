import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Red lanterns strung across Pagoda St and Trengganu St, the Chinatown night signature: rows of
 * silk lanterns on catenary wires from facade to facade, every few metres down the street. Each
 * wire is anchored where it meets the buildings (found by walking out from the street centre until
 * inside a footprint), so the rows span the real street width.
 *
 * Three draw calls for the whole set (lantern bodies, brass caps and tassels, wires). Bodies glow
 * softly by day (sunlit silk) and strongly at night, where the bloom picks them up and each lantern
 * adds a small red-orange pool to the night light field (worldAO.ts).
 */

export interface LanternLight {
  x: number;
  z: number;
  h: number;
}
/** Night-field sources, one per lantern (filled by buildStreetLanterns). */
export const lanternLights: LanternLight[] = [];

export const streetLanternMaterial = new THREE.MeshStandardMaterial({
  color: '#c0121a',
  emissive: '#ff1e0a',
  emissiveIntensity: 0.22,
  roughness: 0.55,
});
const trimMaterial = new THREE.MeshStandardMaterial({ color: '#b8892b', roughness: 0.4, metalness: 0.6 });
const wireMaterial = new THREE.MeshStandardMaterial({ color: '#1b1b1b', roughness: 0.7 });

// Ribbed silk: the glow is strongest through the panels and dimmer at the bamboo ribs and the ends.
streetLanternMaterial.onBeforeCompile = (sh) => {
  sh.vertexShader = sh.vertexShader
    .replace('#include <common>', '#include <common>\nvarying vec3 slP;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nslP = position;');
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nvarying vec3 slP;')
    .replace(
      '#include <emissivemap_fragment>',
      `#include <emissivemap_fragment>
      float slA = atan(slP.z, slP.x);
      float slRib = 0.72 + 0.28 * smoothstep(0.0, 0.35, abs(sin(slA * 6.0)));
      float slEnd = 1.0 - smoothstep(0.12, 0.2, abs(slP.y));
      totalEmissiveRadiance *= slRib * (0.55 + 0.45 * slEnd);
      diffuseColor.rgb *= 0.85 + 0.15 * slRib;`
    );
};
streetLanternMaterial.customProgramCacheKey = () => 'streetLantern1';

/** Day or night glow. */
export function setStreetLanternsNight(night: boolean) {
  streetLanternMaterial.emissiveIntensity = night ? 1.7 : 0.22;
}

const R = 0.24; // lantern radius
const HH = 0.24; // half height

function lanternBody() {
  const pts: THREE.Vector2[] = [];
  for (let i = 0; i <= 10; i++) {
    const t = i / 10;
    const y = -HH + t * 2 * HH;
    const r = R * (0.42 + 0.58 * Math.sin(Math.PI * t));
    pts.push(new THREE.Vector2(r, y));
  }
  return new THREE.LatheGeometry(pts, 14);
}

function lanternTrim() {
  const capT = new THREE.CylinderGeometry(R * 0.44, R * 0.44, 0.05, 12).translate(0, HH + 0.02, 0);
  const capB = new THREE.CylinderGeometry(R * 0.44, R * 0.44, 0.05, 12).translate(0, -HH - 0.02, 0);
  const hook = new THREE.CylinderGeometry(0.006, 0.006, 0.34, 3).translate(0, HH + 0.2, 0);
  const tassel = new THREE.CylinderGeometry(0.012, 0.035, 0.26, 6).translate(0, -HH - 0.18, 0);
  const g = mergeGeometries([capT, capB, hook, tassel].map((x) => x.toNonIndexed()));
  return g;
}

export interface StreetLanternOpts {
  scene: THREE.Scene;
  roads: { p: [number, number][]; n?: string }[];
  insideSolid: (x: number, z: number) => boolean;
  /** Ground height; 0 if omitted. */
  groundY?: (x: number, z: number) => number;
}

/** Streets that carry lantern rows, and the stretch of each (metres along, from its first point). */
const STREETS = ['Pagoda Street', 'Trengganu Street'];
const ROW_STEP = 4.2; // metres between rows along the street
const ANCHOR_Y = 6.6; // wire height at the facades (above the stall canopies)
const SAG = 0.55;
const SPACING = 1.15; // lantern pitch along a wire

export function buildStreetLanterns(o: StreetLanternOpts) {
  lanternLights.length = 0;
  const bodyM: THREE.Matrix4[] = [];
  const wires: THREE.BufferGeometry[] = [];
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  const tint: THREE.Color[] = [];
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const gy = o.groundY ?? (() => 0);
  for (const road of o.roads) {
    if (!road.n || !STREETS.includes(road.n)) continue;
    const p = road.p;
    let carry = ROW_STEP / 2;
    for (let i = 0; i + 1 < p.length; i++) {
      const [ax, az] = p[i], [bx, bz] = p[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      if (L < 0.5) continue;
      const ux = (bx - ax) / L, uz = (bz - az) / L;
      const nx = -uz, nz = ux;
      for (let s = carry; s < L; s += ROW_STEP) {
        const cx = ax + ux * s, cz = az + uz * s;
        if (o.insideSolid(cx, cz)) continue;
        // walk out to the facades on each side
        const reach = (sg: number) => {
          for (let d = 2; d <= 12; d += 0.25) if (o.insideSolid(cx + nx * d * sg, cz + nz * d * sg)) return d - 0.15;
          return null;
        };
        const dl = reach(-1), dr = reach(1);
        if (dl == null || dr == null || dl + dr < 6 || dl + dr > 20) continue;
        const x0 = cx - nx * dl, z0 = cz - nz * dl, x1 = cx + nx * dr, z1 = cz + nz * dr;
        const span = dl + dr;
        const y0 = gy(cx, cz) + ANCHOR_Y + (rnd() - 0.5) * 0.25;
        const wireY = (t: number) => y0 - SAG * 4 * t * (1 - t);
        // wire: short straight pieces along the catenary
        const SEG = 8;
        for (let k = 0; k < SEG; k++) {
          const t0 = k / SEG, t1 = (k + 1) / SEG;
          const a = new THREE.Vector3(x0 + (x1 - x0) * t0, wireY(t0), z0 + (z1 - z0) * t0);
          const b = new THREE.Vector3(x0 + (x1 - x0) * t1, wireY(t1), z0 + (z1 - z0) * t1);
          const len = a.distanceTo(b);
          const g = new THREE.CylinderGeometry(0.008, 0.008, len, 3, 1, true);
          q.setFromUnitVectors(up, b.clone().sub(a).normalize());
          g.applyMatrix4(new THREE.Matrix4().compose(a.clone().add(b).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
          wires.push(g.toNonIndexed());
        }
        // lanterns along it, clear of the walls
        const n = Math.max(2, Math.floor((span - 1.4) / SPACING));
        for (let k = 0; k < n; k++) {
          const t = (0.7 + (k + 0.5) * ((span - 1.4) / n)) / span;
          const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
          const y = wireY(t) - 0.44 - HH;
          const m = new THREE.Matrix4().compose(
            new THREE.Vector3(x, y, z),
            new THREE.Quaternion().setFromAxisAngle(up, rnd() * Math.PI),
            new THREE.Vector3(1, 1, 1).multiplyScalar(0.92 + rnd() * 0.16)
          );
          bodyM.push(m);
          // silk dyed in batches: slightly different reds
          tint.push(new THREE.Color().setHSL(0.995 + (rnd() - 0.5) * 0.02, 0.85, 0.42 + rnd() * 0.08));
          lanternLights.push({ x, z, h: y });
        }
      }
      carry = ((carry - L) % ROW_STEP + ROW_STEP) % ROW_STEP;
    }
  }
  const group = new THREE.Group();
  group.name = 'streetLanterns';
  if (!bodyM.length) return { group, count: 0 };
  const body = new THREE.InstancedMesh(lanternBody(), streetLanternMaterial, bodyM.length);
  const trim = new THREE.InstancedMesh(lanternTrim(), trimMaterial, bodyM.length);
  bodyM.forEach((m, i) => {
    body.setMatrixAt(i, m);
    trim.setMatrixAt(i, m);
    body.setColorAt(i, tint[i].convertSRGBToLinear().multiplyScalar(2.2));
  });
  body.castShadow = trim.castShadow = true;
  body.name = 'streetLanternBodies';
  trim.name = 'streetLanternTrim';
  body.computeBoundingSphere();
  trim.computeBoundingSphere();
  group.add(body, trim);
  const wg = mergeGeometries(wires);
  for (const w of wires) w.dispose();
  const wire = new THREE.Mesh(wg, wireMaterial);
  wire.name = 'streetLanternWires';
  group.add(wire);
  o.scene.add(group);
  return { group, count: bodyM.length };
}
