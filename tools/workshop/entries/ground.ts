import * as THREE from 'three';
import type { BuildOpts } from '../registry';
import type { DetailObject } from '../../../src/game/objects/kit';

// Ground furniture seen in place: a length of kerb between a road and a footpath of clay pavers,
// with a painted run, a gully at an inlet unit, a dropped crossing with tactile tiles, bollards
// and an access cover. The road, the pavers and the yellow lines are workshop scenery only (plain
// canvas textures made here); every other piece is the game's own builder.

export const canvas = (w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true) => {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
};
export const rnd = (seed: number) => () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);

/** herringbone of 200 x 100 mm clay pavers, 1.6 m square, tiling; returns colour and bump */
export function pavers() {
  const N = 16, P = 64, S = N * P;
  const cols = ['#857c74', '#93847a', '#9d8273', '#a98b78', '#7a736d', '#9a7a6c', '#8e867c', '#a89582', '#807064', '#8b8178', '#77706a'];
  const bricks: { x: number; y: number; w: number; h: number; c: string }[] = [];
  const r = rnd(7);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const k = (((i - j) % 4) + 4) % 4;
      if (k === 0) bricks.push({ x: i, y: j, w: 2, h: 1, c: cols[Math.floor(r() * cols.length)] });
      if (k === 3) bricks.push({ x: i, y: j, w: 1, h: 2, c: cols[Math.floor(r() * cols.length)] });
    }
  const each = (g: CanvasRenderingContext2D, fn: (x: number, y: number, w: number, h: number, c: string) => void) => {
    for (const b of bricks) for (const ox of [0, -N]) for (const oy of [0, -N]) fn((b.x + ox) * P, (b.y + oy) * P, b.w * P, b.h * P, b.c);
  };
  const map = canvas(S, S, (g) => {
    g.fillStyle = '#4a443d';
    g.fillRect(0, 0, S, S);
    each(g, (x, y, w, h, c) => { g.fillStyle = c; g.fillRect(x + 2, y + 2, w - 4, h - 4); });
    const id = g.getImageData(0, 0, S, S), q = rnd(11);
    for (let i = 0; i < id.data.length; i += 4) { const n = (q() - 0.5) * 26; id.data[i] += n; id.data[i + 1] += n; id.data[i + 2] += n; }
    g.putImageData(id, 0, 0);
    // dirt drifts
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(40,36,30,${0.03 + q() * 0.06})`; g.beginPath(); g.ellipse(q() * S, q() * S, 40 + q() * 160, 30 + q() * 90, q() * 3, 0, 7); g.fill(); }
  });
  const bump = canvas(S, S, (g) => {
    g.fillStyle = '#000';
    g.fillRect(0, 0, S, S);
    each(g, (x, y, w, h) => { g.fillStyle = '#777'; g.fillRect(x + 2, y + 2, w - 4, h - 4); g.fillStyle = '#fff'; g.fillRect(x + 5, y + 5, w - 10, h - 10); });
  }, false);
  return { map, bump };
}

export function asphalt() {
  return canvas(512, 512, (g) => {
    g.fillStyle = '#3b3c3e';
    g.fillRect(0, 0, 512, 512);
    const q = rnd(3);
    for (let i = 0; i < 26000; i++) { const v = 30 + q() * 70; g.fillStyle = `rgb(${v},${v},${v + 2})`; g.fillRect(q() * 512, q() * 512, 1 + q() * 2, 1 + q() * 2); }
  });
}

export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const K = await import('../../../src/game/objects/groundKit');
  const g = new THREE.Group();
  const lod = Math.min(2, Math.max(0, o.lod)) as 0 | 1 | 2;
  const place = (obj: DetailObject, x: number, y: number, z: number, ry = 0, rx = 0) => {
    const p = obj.lods[lod].toGroup();
    p.position.set(x, y, z);
    p.rotation.set(rx, ry, 0);
    g.add(p);
    return p;
  };
  const H = K.KERB.h, low = K.KERB.low, P = K.KERB.pitch;
  // footpath height: a dropped crossing between x = 0 and 3 m
  const fx = (x: number) => (x <= 0 || x >= 3 ? 0 : x < 0.6 ? x / 0.6 : x > 2.4 ? (3 - x) / 0.6 : 1);
  const fz = (z: number) => (z > -0.825 ? 1 : z < -2.025 ? 0 : (z + 2.025) / 1.2);
  const hAt = (x: number, z: number) => H - (H - low) * fx(x) * fz(z);

  // scenery: road, footpath, double yellow lines
  // (the road is left open over the gully pit)
  const G = K.GULLY, gz0 = K.KERB.batter - 0.004 + G.off + 0.008, gx = -4.5 * P;
  const hole = [gx - G.len / 2 + 0.008, gz0, gx + G.len / 2 - 0.008, gz0 + G.wid - 0.016];
  const rp: number[] = [], ru: number[] = [], ri: number[] = [];
  const rq = (x0: number, z0: number, x1: number, z1: number) => {
    const b = rp.length / 3;
    for (const [x, z] of [[x0, z1], [x1, z1], [x1, z0], [x0, z0]]) { rp.push(x, 0.0015, z); ru.push(x, z); }
    ri.push(b, b + 1, b + 2, b, b + 2, b + 3);
  };
  // asphalt beyond a concrete channel strip 0.42 m wide along the kerb (the gully's apron lies in it)
  rq(-7, 0.42, 7, 7);
  const nRoad = ri.length;
  const ax0 = gx - G.apronLen / 2, ax1 = gx + G.apronLen / 2;
  rq(-7, 0.02, ax0, 0.42); rq(ax1, 0.02, 7, 0.42);
  rq(ax0, 0.02, hole[0], 0.42); rq(hole[2], 0.02, ax1, 0.42); rq(hole[0], 0.02, hole[2], hole[1]); rq(hole[0], hole[3], hole[2], 0.42);
  const rg = new THREE.BufferGeometry();
  rg.setAttribute('position', new THREE.Float32BufferAttribute(rp, 3));
  rg.setAttribute('uv', new THREE.Float32BufferAttribute(ru, 2));
  rg.setIndex(ri);
  rg.addGroup(0, nRoad, 0);
  rg.addGroup(nRoad, ri.length - nRoad, 1);
  rg.computeVertexNormals();
  const channel = canvas(512, 512, (c) => {
    c.fillStyle = '#8f8c84';
    c.fillRect(0, 0, 512, 512);
    const q = rnd(5);
    for (let i = 0; i < 30000; i++) { const v = 105 + q() * 70; c.fillStyle = `rgba(${v},${v - 2},${v - 8},0.5)`; c.fillRect(q() * 512, q() * 512, 1 + q() * 2, 1 + q() * 2); }
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(50,46,38,${0.04 + q() * 0.08})`; c.beginPath(); c.ellipse(q() * 512, q() * 512, 30 + q() * 120, 10 + q() * 30, 0, 0, 7); c.fill(); }
  });
  const road = new THREE.Mesh(rg, [new THREE.MeshStandardMaterial({ map: asphalt(), roughness: 0.92 }), new THREE.MeshStandardMaterial({ map: channel, roughness: 0.9 })]);
  road.userData.noShadow = true;
  g.add(road);
  // the workshop's own ground would show through the gully pit: lower it under this scene
  g.addEventListener('added', () => { const wg = g.parent?.getObjectByName('workshopGround'); if (wg) wg.position.y = -0.4; });
  const pv = pavers();
  const xs = [-7, 0, 0.6, 2.4, 3, 7], zs = [-K.KERB.w + 0.001, -0.825, -2.025, -5];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  // pavers laid at 45 degrees to the kerb, as on Pagoda St
  const c45 = Math.SQRT1_2 / 1.6;
  for (const z of zs) for (const x of xs) { pos.push(x, hAt(x, z), z); uv.push((x - z) * c45, (x + z) * c45); }
  for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < xs.length - 1; i++) { const a = j * xs.length + i, b = a + 1, c = a + xs.length, d = c + 1; idx.push(a, b, c, b, d, c); }
  const fg = new THREE.BufferGeometry();
  fg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  fg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  fg.setIndex(idx);
  fg.computeVertexNormals();
  const foot = new THREE.Mesh(fg, new THREE.MeshStandardMaterial({ map: pv.map, bumpMap: pv.bump, bumpScale: 1.5, roughness: 0.86 }));
  foot.userData.noShadow = true;
  g.add(foot);
  const yellow = new THREE.MeshStandardMaterial({ color: '#d9a316', roughness: 0.7 });
  for (const z of [0.52, 0.7]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(14, 0.1), yellow); l.rotation.x = -Math.PI / 2; l.position.set(0, 0.003, z); l.userData.noShadow = true; g.add(l); }

  // kerb line
  const units: Record<string, DetailObject> = {};
  const unit = (k: Parameters<typeof K.buildKerbUnit>[0]) => (units[k] ??= K.buildKerbUnit(k));
  for (let i = -11; i <= 10; i++) {
    const x = (i + 0.5) * P;
    const kind = i === 0 ? 'dropL' : i >= 1 && i <= 3 ? 'flush' : i === 4 ? 'dropR' : i >= 5 ? 'bare' : i === -5 ? 'inlet' : Math.abs(i) % 2 ? 'black' : 'white';
    place(unit(kind), x, 0, 0);
  }
  place(K.buildGully(), -4.5 * P, 0, 0);
  // tactile tiles: two rows of warning tiles behind the dropped kerb, a guidance strip leading to them
  const warn = K.buildTactileTile('warn'), dir = K.buildTactileTile('dir');
  for (let i = 0; i < 6; i++) for (const z of [-0.125 - 0.15, -0.125 - 0.45]) place(warn, 0.75 + i * 0.3, low, z, (((i * 7 + (z < -0.4 ? 3 : 0)) % 4) * Math.PI) / 2);
  const th = Math.atan2(H - low, 1.2);
  for (let n = 0; n < 4; n++) { const d = 0.15 + n * 0.3; place(dir, 1.5, low + Math.sin(th) * d, -0.825 - Math.cos(th) * d, 0, th).rotateY(n % 2 ? Math.PI : 0); }
  for (let n = 0; n < 3; n++) place(dir, 1.5, H, -2.03 - 0.15 - n * 0.3, n % 2 ? 0 : Math.PI);
  // bollards and the cover
  const sb = K.buildSteelBollard();
  for (const x of [-0.3, 3.3, -1.5]) place(sb, x, H, -0.42, x === -1.5 ? 0.5 : 0);
  const ib = K.buildIslandBollard();
  place(ib, -4.3, H, -0.6, 0.4);
  place(ib, -3.6, H, -0.6, 2.1);
  place(K.buildAccessCover(), -1.55, H, -1.75, 0.02);
  return g;
}
