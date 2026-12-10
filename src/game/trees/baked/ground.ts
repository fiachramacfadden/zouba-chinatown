import * as THREE from 'three';

// What lies under the street trees, placed from the survey and the street geometry:
//  - litter: fallen leaves (fresh and dry), the species' fruit (angsana discs, Yellow Flame and
//    rain-tree pods, trumpet capsules, berries) and flowers, from each species' litter atlas (drawn
//    by tools/blender/trees/textures.py). Densest under the crown, swept thin on the open road and
//    drifted into the gutter along the kerb line, where wind and traffic leave it. Built for the
//    trees within LITTER_R of the camera.
//  - root heave under mature trees (girth >= 1.2 m, not palms): surface roots out of the soil at
//    the foot, and the footpath bulging over each root (its own pavers, world-mapped like the
//    footpath around) with a crack along the crest and a few across it. Kerbs are not lifted yet.

export interface GroundQuery {
  y: (x: number, z: number) => number;
  road: (x: number, z: number) => boolean;
}
export interface GroundTree {
  x: number;
  z: number;
  y: number;
  girth: number;
  crownR: number;
  species: string;
  palm: boolean;
  litter: { leaf: number[]; pod: number[]; podSize: number; podShape: string; flower: number[] };
}

const LITTER_R = 45;

function rnd(seed: number) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 4294967296;
  };
}

/** litter item at (x, z) in the gutter? (on the road, footpath within 0.6 m) */
function nearKerbOnRoad(q: GroundQuery, x: number, z: number) {
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    if (!q.road(x + Math.cos(a) * 0.6, z + Math.sin(a) * 0.6)) return true;
  }
  return false;
}

interface LitterSet {
  mesh: THREE.InstancedMesh;
  cells: THREE.InstancedBufferAttribute;
  tint: THREE.InstancedBufferAttribute;
  cap: number;
}

export class TreeGround {
  private litter = new Map<string, LitterSet>();
  private trees: GroundTree[] = [];
  private cache = new Map<GroundTree, { m: Float32Array; c: Float32Array; t: Float32Array; n: number; sp: string }>();
  private key = '';
  private heave: THREE.Mesh | null = null;
  private heaveTris = 0;
  stats = { litter: 0, heaved: 0 };

  constructor(private group: THREE.Group, private q: GroundQuery, private renderer: THREE.WebGLRenderer) {}

  async build(trees: GroundTree[], atlasUrl: (sp: string) => string, load: (url: string) => Promise<THREE.Texture>) {
    this.trees = trees;
    const species = [...new Set(trees.map((t) => t.species))];
    await Promise.all(
      species.map(async (sp) => {
        let map: THREE.Texture;
        try {
          map = await load(atlasUrl(sp));
        } catch {
          return;
        }
        const geo = litterGeometry();
        const cap = 16000;
        const cells = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
        const tint = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1);
        geo.setAttribute('aCell', cells);
        geo.setAttribute('aTint', tint);
        const mat = litterMaterial(map);
        const mesh = new THREE.InstancedMesh(geo, mat, cap);
        mesh.count = 0;
        mesh.frustumCulled = false;
        mesh.receiveShadow = true;
        mesh.name = `bakedTrees:litter:${sp}`;
        this.group.add(mesh);
        this.litter.set(sp, { mesh, cells, tint, cap });
      }),
    );
    this.buildHeave();
  }

  private makeLitter(t: GroundTree) {
    const q = this.q;
    const r = rnd(Math.floor(t.x * 73.1) ^ Math.floor(t.z * 191.7) ^ 0x5bd1);
    const R = Math.max(2, t.crownR);
    const L = t.litter;
    const out: number[] = [], cells: number[] = [], tints: number[] = [];
    const m = new THREE.Matrix4(), qu = new THREE.Quaternion(), s = new THREE.Vector3(), p = new THREE.Vector3(), e = new THREE.Euler();
    // per m^2 under the crown centre (swept daily: modest on the footpath, more in the gutter)
    const base = t.palm ? 0.25 : 3.2;
    const n = Math.min(2400, Math.round(Math.PI * R * R * base * 0.55));
    for (let i = 0; i < n; i++) {
      const a = r() * Math.PI * 2;
      const rr = R * Math.sqrt(r()) * 1.05;
      let x = t.x + Math.cos(a) * rr, z = t.z + Math.sin(a) * rr;
      const road = q.road(x, z);
      let keep = 1 - 0.55 * (rr / R) ** 2;
      if (road) {
        if (nearKerbOnRoad(q, x, z)) keep *= 1.0;
        else {
          // open road: traffic blows most of it to the kerb; move some there, drop the rest
          if (r() < 0.35) {
            // drift toward the nearest footpath edge
            for (let k = 0; k < 10; k++) {
              const b = (k / 10) * Math.PI * 2;
              let hit = -1;
              for (let d = 0.6; d < 4; d += 0.4)
                if (!q.road(x + Math.cos(b) * d, z + Math.sin(b) * d)) {
                  hit = d;
                  break;
                }
              if (hit > 0) {
                const dd = hit - 0.15 - r() * 0.45;
                x += Math.cos(b) * dd;
                z += Math.sin(b) * dd;
                break;
              }
            }
          } else keep *= 0.08;
        }
      } else keep *= 0.75;
      if (r() > keep) continue;
      // what it is: mostly leaves, then fruit, then flowers
      const u = r();
      const hasFlower = L.flower[0] + L.flower[1] + L.flower[2] > 0;
      const cell = u < 0.55 ? 0 : u < 0.8 ? 1 : u < 0.93 || !hasFlower ? 2 : 3;
      const size = cell === 2 ? Math.max(0.02, L.podSize) * (0.85 + 0.3 * r()) : cell === 3 ? 0.035 + 0.02 * r() : (t.palm ? 0.5 : 0.07) * (0.7 + 0.6 * r());
      const y = q.y(x, z) + 0.004 + r() * 0.004;
      e.set(-Math.PI / 2 + (r() - 0.5) * 0.25, r() * Math.PI * 2, (r() - 0.5) * 0.25, 'YXZ');
      qu.setFromEuler(e);
      s.set(size, size, size * (0.6 + 0.6 * r()));
      p.set(x, y, z);
      m.compose(p, qu, s);
      out.push(...m.elements);
      cells.push(cell);
      tints.push(r());
    }
    return { m: new Float32Array(out), c: new Float32Array(cells), t: new Float32Array(tints), n: cells.length, sp: t.species };
  }

  update(cam: THREE.Vector3) {
    const near = this.trees.filter((t) => Math.hypot(t.x - cam.x, t.z - cam.z) < LITTER_R + t.crownR);
    const key = near.map((t) => `${t.x.toFixed(1)},${t.z.toFixed(1)}`).join('|');
    let tris = 0, calls = 0;
    if (key !== this.key) {
      this.key = key;
      const fill = new Map<string, number>();
      for (const t of near) {
        let c = this.cache.get(t);
        if (!c) this.cache.set(t, (c = this.makeLitter(t)));
        const L = this.litter.get(t.species);
        if (!L) continue;
        let k = fill.get(t.species) ?? 0;
        const n = Math.min(c.n, L.cap - k);
        (L.mesh.instanceMatrix.array as Float32Array).set(c.m.subarray(0, n * 16), k * 16);
        (L.cells.array as Float32Array).set(c.c.subarray(0, n), k);
        (L.tint.array as Float32Array).set(c.t.subarray(0, n), k);
        k += n;
        fill.set(t.species, k);
      }
      for (const [sp, L] of this.litter) {
        L.mesh.count = fill.get(sp) ?? 0;
        L.mesh.instanceMatrix.needsUpdate = true;
        L.cells.needsUpdate = true;
        L.tint.needsUpdate = true;
      }
      this.stats.litter = [...fill.values()].reduce((a, b) => a + b, 0);
    }
    for (const L of this.litter.values())
      if (L.mesh.count > 0) {
        tris += L.mesh.count * 4;
        calls++;
      }
    if (this.heave) {
      tris += this.heaveTris;
      calls++;
    }
    return { tris, calls };
  }

  /** root heave, surface roots and cracks under every mature tree (static, one mesh) */
  private buildHeave() {
    const q = this.q;
    const P: number[] = [], C: number[] = [], I: number[] = [], A: number[] = [];
    const quad = (pts: THREE.Vector3[], col: THREE.Color) => {
      const b = P.length / 3;
      for (const v of pts) {
        P.push(v.x, v.y, v.z);
        C.push(col.r, col.g, col.b);
        A.push(0);
      }
      for (let k = 1; k + 1 < pts.length; k++) I.push(b, b + k, b + k + 1);
    };
    const pave = new THREE.Color(0.47, 0.45, 0.42), crack = new THREE.Color(0.06, 0.055, 0.05), root = new THREE.Color(0.2, 0.17, 0.14), soil = new THREE.Color(0.13, 0.1, 0.08);
    let heaved = 0;
    for (const t of this.trees) {
      if (t.palm || t.girth < 1.2 || q.road(t.x, t.z)) continue;
      const r = rnd(Math.floor(t.x * 31.7) ^ Math.floor(t.z * 57.3) ^ 0x9e37);
      heaved++;
      const R0 = t.girth / (2 * Math.PI);
      const y0 = q.y(t.x, t.z);
      // bare soil at the foot, slightly mounded
      const ring = 18, rs = R0 + 0.45 + 0.15 * t.girth;
      const b0 = P.length / 3;
      P.push(t.x, y0 + 0.05, t.z);
      C.push(soil.r, soil.g, soil.b);
      A.push(0);
      for (let k = 0; k <= ring; k++) {
        const a = (k / ring) * Math.PI * 2, w = rs * (0.9 + 0.2 * r());
        P.push(t.x + Math.cos(a) * w, y0 + 0.01, t.z + Math.sin(a) * w);
        const c = soil.clone().lerp(pave, 0.15 * r());
        C.push(c.r, c.g, c.b);
        A.push(0);
      }
      for (let k = 1; k <= ring; k++) I.push(b0, b0 + k + 1, b0 + k);
      // surface roots: tapered half-buried ridges radiating from the foot, lifting what is over them
      const nr = 4 + Math.floor(r() * 4);
      const roots: { a: number; len: number }[] = [];
      for (let k = 0; k < nr; k++) {
        const a = (k / nr) * Math.PI * 2 + r() * 0.6;
        const len = 1.2 + t.girth * (0.6 + 0.6 * r());
        roots.push({ a, len });
        const seg = 6;
        let px = t.x + Math.cos(a) * R0 * 0.8, pz = t.z + Math.sin(a) * R0 * 0.8, ang = a;
        for (let s = 0; s < seg; s++) {
          const f = s / seg;
          const w = (0.16 + 0.05 * t.girth) * (1 - f * 0.8);
          ang += (r() - 0.5) * 0.35;
          const nx = px + Math.cos(ang) * (len / seg), nz = pz + Math.sin(ang) * (len / seg);
          const h = w * 0.45 * (1 - f * 0.5);
          const sx = -Math.sin(ang) * w * 0.5, sz = Math.cos(ang) * w * 0.5;
          const yA = q.y(px, pz) + 0.005, yB = q.y(nx, nz) + 0.005;
          if (f < 0.45) {
            quad([new THREE.Vector3(px - sx, yA, pz - sz), new THREE.Vector3(nx - sx * 0.85, yB, nz - sz * 0.85), new THREE.Vector3(nx, yB + h * 0.9, nz), new THREE.Vector3(px, yA + h, pz)], root);
            quad([new THREE.Vector3(px, yA + h, pz), new THREE.Vector3(nx, yB + h * 0.9, nz), new THREE.Vector3(nx + sx * 0.85, yB, nz + sz * 0.85), new THREE.Vector3(px + sx, yA, pz + sz)], root.clone().multiplyScalar(0.75));
          }
          px = nx;
          pz = nz;
        }
      }
      // the footpath heaved over each root: a smooth bulge in the paving itself (same pavers, laid in
      // world space so they line up with the footpath around), cracked along its crest and across it
      for (const { a, len } of roots) {
        const L = len * 0.85, W = 0.55 + 0.1 * t.girth, h0 = 0.02 + 0.012 * t.girth;
        const nu = 10, nv = 6;
        const ca = Math.cos(a), sa = Math.sin(a), cx0 = t.x + ca * rs, cz0 = t.z + sa * rs;
        const grid: THREE.Vector3[] = [];
        let onRoad = false;
        for (let i = 0; i <= nu && !onRoad; i++)
          for (let j = 0; j <= nv; j++) {
            const u = (i / nu) * L, v = (j / nv - 0.5) * W;
            const x = cx0 + ca * u - sa * v, z = cz0 + sa * u + ca * v;
            if (q.road(x, z)) {
              onRoad = true;
              break;
            }
            const along = Math.sin(Math.PI * Math.min(1, (i / nu) * 1.15)) ** 0.7;
            const across = Math.cos((j / nv - 0.5) * Math.PI) ** 2;
            grid.push(new THREE.Vector3(x, q.y(x, z) + 0.003 + h0 * along * across, z));
          }
        if (onRoad || grid.length < (nu + 1) * (nv + 1)) continue;
        const b = P.length / 3;
        for (const g of grid) {
          P.push(g.x, g.y, g.z);
          C.push(1, 1, 1);
          A.push(1);
        }
        for (let i = 0; i < nu; i++)
          for (let j = 0; j < nv; j++) {
            const k = b + i * (nv + 1) + j;
            I.push(k, k + 1, k + nv + 2, k, k + nv + 2, k + nv + 1);
          }
        // cracks: one wandering along the crest, a few across it
        const seam = (x0: number, z0: number, x1: number, z1: number, w: number) => {
          const dx = x1 - x0, dz = z1 - z0, l = Math.hypot(dx, dz) || 1, nx = (-dz / l) * w, nz = (dx / l) * w;
          const y0 = q.y(x0, z0), y1 = q.y(x1, z1);
          const hh = (xx: number, zz: number, yy: number) => {
            // height of the bulge under the point (nearest grid vertex)
            const u = (xx - cx0) * ca + (zz - cz0) * sa, v = -(xx - cx0) * sa + (zz - cz0) * ca;
            const i = Math.round(Math.max(0, Math.min(nu, (u / L) * nu))), j = Math.round(Math.max(0, Math.min(nv, (v / W + 0.5) * nv)));
            return Math.max(yy, grid[i * (nv + 1) + j].y) + 0.002;
          };
          quad([new THREE.Vector3(x0 - nx, hh(x0, z0, y0), z0 - nz), new THREE.Vector3(x0 + nx, hh(x0, z0, y0), z0 + nz), new THREE.Vector3(x1 + nx, hh(x1, z1, y1), z1 + nz), new THREE.Vector3(x1 - nx, hh(x1, z1, y1), z1 - nz)], crack);
        };
        let px = cx0 + ca * 0.1, pz = cz0 + sa * 0.1;
        for (let k = 1; k <= 8; k++) {
          const u = (k / 8) * L * 0.9, off = (r() - 0.5) * 0.08;
          const nx2 = cx0 + ca * u - sa * off, nz2 = cz0 + sa * u + ca * off;
          seam(px, pz, nx2, nz2, 0.006 + 0.004 * r());
          px = nx2;
          pz = nz2;
        }
        for (let k = 0; k < 3; k++) {
          const u = L * (0.25 + 0.5 * r()), w2 = W * (0.3 + 0.15 * r());
          seam(cx0 + ca * u + sa * w2, cz0 + sa * u - ca * w2, cx0 + ca * (u + 0.05) - sa * w2, cz0 + sa * (u + 0.05) + ca * w2, 0.004);
        }
      }
    }
    this.stats.heaved = heaved;
    if (!I.length) return;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setAttribute('aPave', new THREE.Float32BufferAttribute(A, 1));
    g.setIndex(I);
    g.computeVertexNormals();
    const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    // heaved paving takes the footpath's own pavers (the grey set of streetscape.ts, 3.5 m square, same
    // world mapping and the same tone lift), so the bulge reads as the footpath lifting, not a new object
    const paveC = new THREE.TextureLoader().load('/textures/pbr/pave_atlas_diff.jpg');
    paveC.wrapS = paveC.wrapT = THREE.RepeatWrapping;
    paveC.colorSpace = THREE.SRGBColorSpace;
    paveC.anisotropy = 8;
    mat.onBeforeCompile = (sh) => {
      sh.uniforms.uPaveC = { value: paveC };
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPave;\nvarying float vPave;\nvarying vec3 vHW;')
        .replace('#include <begin_vertex>', '#include <begin_vertex>\nvPave = aPave;\nvHW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D uPaveC;\nvarying float vPave;\nvarying vec3 vHW;')
        .replace(
          '#include <color_fragment>',
          `#include <color_fragment>
  if (vPave > 0.5) {
    vec2 uv = vHW.xz / 3.5;
    vec3 c = textureGrad(uPaveC, vec2(fract(uv.x) * 0.5, fract(uv.y)), dFdx(uv) * vec2(0.5, 1.0), dFdy(uv) * vec2(0.5, 1.0)).rgb;
    diffuseColor.rgb = max(vec3(0.185) + (c - vec3(0.185)) * 1.7, vec3(0.02)) * vec3(1.66, 1.6, 1.5);
  }`,
        );
    };
    mat.customProgramCacheKey = () => 'bakedHeave';
    const mesh = new THREE.Mesh(g, mat);
    mesh.name = 'bakedTrees:heave';
    mesh.receiveShadow = true;
    mesh.castShadow = false;
    this.group.add(mesh);
    this.heave = mesh;
    this.heaveTris = I.length / 3;
  }
}

/** a slightly curled card (3 x 2 vertices), corners at +-0.5, normal +z */
function litterGeometry() {
  const g = new THREE.PlaneGeometry(1, 1, 2, 1);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setZ(i, Math.abs(p.getX(i)) > 0.25 ? 0.08 : 0);
  g.computeVertexNormals();
  return g;
}

function litterMaterial(map: THREE.Texture) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.85, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCell;\nattribute float aTint;\nvarying float vTint;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\n  vMapUv = vec2(uv.x, 1.0 - uv.y) * 0.5 + vec2(mod(aCell, 2.0), floor(aCell / 2.0)) * 0.5;\n  vTint = aTint;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vTint;')
      .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= mix(vec3(0.7, 0.68, 0.62), vec3(1.08, 1.02, 0.92), vTint);');
  };
  m.customProgramCacheKey = () => 'bakedLitter';
  return m;
}
