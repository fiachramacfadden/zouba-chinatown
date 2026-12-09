// Gate for the Chinatown street-dressing kit (src/game/chinatownKit.ts): every builder, called as in the kit's
// example calls, must add something with finite positions, stand where it was asked (its bounding box contains or
// touches the requested point / frontage), sit on the street side of a frontage, and stay small (triangles).
//   npx tsx scripts/test-chinatown-kit.ts
import * as THREE from 'three';

// a canvas stub: the kit paints its textures on 2D canvases; node has none, so drawing is a no-op here
const ctx = new Proxy({} as Record<string, unknown>, {
  get: (t, k) => (k === 'getImageData' ? (_x: number, _y: number, w: number, h: number) => ({ data: new Uint8ClampedArray(w * h * 4) }) : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => ({ addColorStop() {} }) : k in t ? t[k as string] : () => undefined),
  set: (t, k, v) => ((t[k as string] = v), true),
});
(globalThis as any).document = { createElement: () => ({ width: 0, height: 0, getContext: () => ctx }) };

const K = await import('../src/game/chinatownKit');
const fails: string[] = [];
const root = new THREE.Group();
function check(name: string, o: THREE.Object3D, near: THREE.Vector3, maxTris: number, slack = 1.5) {
  o.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(o);
  if (box.isEmpty()) fails.push(`${name}: adds nothing`);
  let tris = 0;
  o.traverse((m) => {
    const g = (m as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    if (!g) return;
    const a = g.attributes.position.array as ArrayLike<number>;
    for (let i = 0; i < a.length; i++) if (!Number.isFinite(a[i])) { fails.push(`${name}: a position is not a number`); break; }
    tris += (g.index ? g.index.count : g.attributes.position.count) / 3;
  });
  if (box.distanceToPoint(near) > slack) fails.push(`${name}: built ${box.distanceToPoint(near).toFixed(2)} m from where asked`);
  if (tris > maxTris) fails.push(`${name}: ${tris} triangles (budget ${maxTris})`);
  console.log(`${name.padEnd(22)} ${String(Math.round(tris)).padStart(6)} tris  box ${box.min.toArray().map((v) => v.toFixed(1))} .. ${box.max.toArray().map((v) => v.toFixed(1))}`);
}
const a: [number, number] = [42, 289], b: [number, number] = [35, 285];
const f = K.frontage(a, b);
const mid = new THREE.Vector3((a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);

const net = K.addScaffoldNet(root, { a, b, yBottom: 3.6, yTop: 12.6, out: 0.35 });
check('addScaffoldNet', net, mid.clone().setY(8), 2000);
// the net stands on the out side of the frontage
{
  const p = new THREE.Vector3();
  (net.children[0] as THREE.Mesh).getWorldPosition(p);
  const side = (p.x - mid.x) * f.nx + (p.z - mid.z) * f.nz;
  if (Math.abs(side - 0.35) > 0.01) fails.push(`addScaffoldNet: net ${side.toFixed(2)} m off the facade, asked 0.35`);
}
check('addAirconUnit split', K.addAirconUnit(root, { x: 40, y: 6.2, z: 287, yaw: 2.1, kind: 'split', seed: 3 }), new THREE.Vector3(40, 6.2, 287), 400);
check('addAirconUnit window', K.addAirconUnit(root, { x: 40, y: 6.2, z: 287, yaw: 2.1, kind: 'window', seed: 4 }), new THREE.Vector3(40, 6.2, 287), 400);
check('addDownpipe', K.addDownpipe(root, { x: 40, z: 287, yaw: 2.1, yBottom: 0.1, yTop: 11.5 }), new THREE.Vector3(40, 5, 287), 400);
check('addWeatherStain', K.addWeatherStain(root, { a, b, yTop: 11, height: 4, strength: 0.5, seed: 1 }), mid.clone().setY(9), 10);
check('addHangingMedallion', K.addHangingMedallion(root, { x: 43, y: 7, z: 283, yaw: -2, kind: 'red', size: 1.1 }), new THREE.Vector3(43, 7, 283), 100);
check('addLanternString', K.addLanternString(root, { a: [60, 7.6, 297], b: [66, 7.6, 285], sag: 0.6, kind: 'icicle' }), new THREE.Vector3(63, 7, 291), 3000);
check('addLanternString red', K.addLanternString(root, { a: [60, 7.6, 297], b: [66, 7.6, 285], sag: 0.6, kind: 'lantern' }), new THREE.Vector3(63, 7, 291), 3000);
check('addHangingSignboard', K.addHangingSignboard(root, { x: 45, y: 5.5, z: 288, yaw: 2.1, text: '茶行', w: 0.5, h: 1.6 }), new THREE.Vector3(45, 5.5, 288), 100);
check('addPintuPagar', K.addPintuPagar(root, { x: 44, z: 289, yaw: 2.1, w: 1.4, h: 1.5 }), new THREE.Vector3(44, 1, 289), 100);
check('addJalousieShutter', K.addJalousieShutter(root, { x: 44, y: 6, z: 289, yaw: 2.1, w: 0.9, h: 2.2, open: 0.3 }), new THREE.Vector3(44, 6, 289), 100);
check('addMural', K.addMural(root, { a, b, yBottom: 9, yTop: 16, seed: 2 }), mid.clone().setY(12), 10);
const clutter = K.addFiveFootClutter(root, { a, b, depth: 1.4, seed: 7 });
check('addFiveFootClutter', clutter, mid.clone().setY(0.4), 20000, 4.5);
// clutter stays within the five-foot way: in front of the facade, no deeper than asked
clutter.traverse((m) => {
  if (!(m as THREE.Mesh).isMesh || (m as THREE.InstancedMesh).isInstancedMesh) return; // the contact shadows: one instanced decal set
  const d = (m.position.x - a[0]) * f.nx + (m.position.z - a[1]) * f.nz;
  if (d < 0 || d > 1.4 + 0.65) fails.push(`addFiveFootClutter: an item ${d.toFixed(2)} m from the facade`);
});
if (fails.length) {
  console.error(`chinatown kit: ${fails.length} failures\n  ` + fails.join('\n  '));
  process.exit(1);
}
console.log('chinatown kit: all builders pass');
