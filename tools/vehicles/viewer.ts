// Standalone vehicle viewer: ONE vehicle on a neutral ground under the game's daylight (same HDR
// environment, sun, hemisphere fill, tone curve and exposure), built by the game's own vehicle code.
//
//   /tools/vehicles/viewer.html?v=busDouble&cam=front34&lod=near&driver=1&steer=0
//
// v:   busDouble busSingle taxi sedan premium suv hatch mpv van lorry police
// cam: front34 side rear34 front driver wheel interior (or "x,y,z,tx,ty,tz,fov")
// lod: near | mid | far
// Sets window.__ready when the frame is drawn and window.__stats to the frame's numbers.
import * as THREE from 'three';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { buildSedan } from '../../src/game/sedan';
import { buildPoliceCar } from '../../src/game/policeCar';
import { buildSgBus, CHINATOWN_ROUTES } from '../../src/game/transit';
import { busPlan } from '../../src/game/bus/busSpec';
import * as seatPose from '../../src/game/vehicles/seatPose';
import { loadRocketbox, pickLook } from '../../src/game/peopleLook';
import { DAY_HDRI_URL, DAY_EXPOSURE, processDayHdr } from '../../src/game/renderPipeline';

const q = new URLSearchParams(location.search);
const V = q.get('v') ?? 'busDouble';
const CAM = q.get('cam') ?? 'front34';
const LOD = q.get('lod') ?? 'near';
const DRIVER = q.get('driver') !== '0';
const STEER = Number(q.get('steer') ?? 0);
const W = Number(q.get('w') ?? innerWidth), H = Number(q.get('h') ?? innerHeight);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.toneMapping = THREE.NeutralToneMapping;
renderer.toneMappingExposure = DAY_EXPOSURE;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color('#9aa0a6');
scene.add(new THREE.HemisphereLight('#e6e9ea', '#b49a7a', 0.3));
const sun = new THREE.DirectionalLight('#fff2df', 4.0);
sun.position.set(-14, 22, 12);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
const sc = sun.shadow.camera;
sc.left = sc.bottom = -10;
sc.right = sc.top = 10;
sc.near = 2;
sc.far = 70;
sun.shadow.bias = -0.0003;
sun.shadow.normalBias = 0.02;
scene.add(sun);

// neutral ground: mid-grey asphalt with a faint 1 m grid for scale
{
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d')!;
  g.fillStyle = '#6f7275';
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) {
    const v = 95 + Math.random() * 40;
    g.fillStyle = `rgba(${v},${v},${v},0.5)`;
    g.fillRect(Math.random() * 256, Math.random() * 256, 1.5, 1.5);
  }
  g.strokeStyle = 'rgba(0,0,0,0.12)';
  g.strokeRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(80, 80);
  t.anisotropy = 8;
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: t, roughness: 0.92, metalness: 0 }));
  ground.receiveShadow = true;
  scene.add(ground);
}

interface Built { group: THREE.Group; wheels: THREE.Object3D[]; near?: THREE.Object3D[]; far?: THREE.Object3D[]; mid?: THREE.Object3D[]; bus?: 'single' | 'double' }
function build(): Built {
  const plate = 'SKX 4821C';
  switch (V) {
    case 'busDouble': { const b = buildSgBus('double', CHINATOWN_ROUTES[0], 'SG6021A'); return { ...b, bus: 'double' }; }
    case 'busSingle': { const b = buildSgBus('single', CHINATOWN_ROUTES[1] ?? CHINATOWN_ROUTES[0], 'SG3040B'); return { ...b, bus: 'single' }; }
    case 'taxi': return buildSedan({ style: 'prius', livery: 'cdg', plate: 'SHD 3187M', plateStyle: 'black', sign: 'TAXI' });
    case 'police': return buildPoliceCar('QX 1234B') as unknown as Built;
    case 'lorry': return buildSedan({ style: 'lorry', livery: 'private', color: '#f2f3f4', plate: 'GBB 2231K', plateStyle: 'black', lorryBody: 'aluminium', cargo: 'crates' });
    case 'premium': return buildSedan({ style: 'premium', livery: 'private', color: '#17181b', plate, plateStyle: 'black' });
    case 'suv': return buildSedan({ style: 'suv', livery: 'private', color: '#5b6066', plate, plateStyle: 'black' });
    case 'hatch': return buildSedan({ style: 'hatch', livery: 'private', color: '#8e1b1b', plate, plateStyle: 'black' });
    case 'mpv': return buildSedan({ style: 'mpv', livery: 'private', color: '#f2f3f4', plate, plateStyle: 'black' });
    case 'van': return buildSedan({ style: 'van', livery: 'private', color: '#f2f3f4', plate, plateStyle: 'black' });
    default: return buildSedan({ style: 'sedan', livery: 'private', color: '#b9bdc2', plate, plateStyle: 'black' });
  }
}

const built = build();
const group = built.group;
scene.add(group);
// level of detail, the way the engine switches it
const anyB = built as unknown as { setLod?: (l: number) => void };
const level = LOD === 'near' ? 0 : LOD === 'mid' ? 1 : 2;
if (anyB.setLod) anyB.setLod(level);
else {
  for (const m of built.near ?? []) m.visible = level === 0;
  for (const m of built.far ?? []) m.visible = level !== 0;
  if (built.bus && level !== 0) { const inner = group.getObjectByName('busInterior'); if (inner) inner.visible = false; }
}
// steering: the engine turns the front wheels about y
for (const w of built.wheels) if (w.userData.front) w.rotation.y = STEER;
// ?hide=a,b hides named meshes (to look at what is behind them)
for (const n of (q.get('hide') ?? '').split(',').filter(Boolean)) group.traverse((o) => { if (o.name === n) o.visible = false; });
group.updateMatrixWorld(true);

const box = new THREE.Box3();
group.traverse((o) => {
  const m = o as THREE.Mesh;
  if (!m.isMesh || !m.visible || !m.geometry) return;
  m.geometry.computeBoundingBox();
  box.union(m.geometry.boundingBox!.clone().applyMatrix4(m.matrixWorld));
});
const size = box.getSize(new THREE.Vector3());
const hl = Math.max(box.max.z, -box.min.z), hw = Math.min(1.4, Math.max(box.max.x, -box.min.x)), ht = size.y;

// seat and wheel positions for the close-ups
const isBus = Boolean(built.bus);
// hip point of the driving seat per vehicle (fixed here, so before and after are framed alike)
const SEATS: Record<string, [number, number, number]> = { van: [-0.38, 0.72, 0.9], lorry: [-0.38, 0.98, 1.72], mpv: [-0.38, 0.75, 0.75], suv: [-0.38, 0.62, -0.05], hatch: [-0.38, 0.58, -0.07] };
const seat = isBus ? busPlan(built.bus!).driverSeat.clone() : new THREE.Vector3(...(SEATS[V] ?? [-0.36, 0.45, -0.1]));
const head = seat.clone().add(new THREE.Vector3(0, 0.62, 0));
const fw = built.wheels.find((w) => w.userData.front && w.position.x < 0) ?? built.wheels[0];

const camera = new THREE.PerspectiveCamera(32, W / H, 0.05, 300);
const tgt = new THREE.Vector3(0, ht * 0.45, 0);
const fit = (w: number, h: number) => Math.max(w / (2 * Math.tan(THREE.MathUtils.degToRad(16)) * (W / H)), h / (2 * Math.tan(THREE.MathUtils.degToRad(16)))) * 1.12;
const dist = fit(hl * 2 * 0.6 + hw * 2 * 0.82, ht * 1.1) + hl * 0.75;
const CAMS: Record<string, () => void> = {
  front34: () => { camera.position.set(-dist * 0.55, ht * 0.62, dist * 0.78); },
  rear34: () => { camera.position.set(dist * 0.55, ht * 0.62, -dist * 0.78); },
  side: () => { camera.position.set(-fit(hl * 2, ht) - hw, ht * 0.5, 0); },
  front: () => { camera.fov = 26; camera.position.set(0, ht * 0.5, hl + Math.max(ht, hw * 2) * 2.6); tgt.set(0, ht * 0.48, 0); },
  driver: () => { camera.fov = 30; camera.position.set(head.x + 0.25, head.y + 0.12, hl + (isBus ? 2.0 : 1.5)); tgt.set(head.x, head.y - 0.22, head.z + 0.3); },
  wheel: () => { camera.fov = 28; camera.position.set(fw.position.x - 1.9, fw.position.y + 0.35, fw.position.z + 1.0); tgt.copy(fw.position); },
  interior: () => {
    camera.fov = 62;
    if (isBus) { camera.position.set(0.62, seat.y + 0.8, seat.z - 0.25); tgt.set(seat.x, seat.y + 0.28, seat.z + 0.42); }
    else { camera.position.set(0.42, head.y - 0.02, head.z + 0.12); tgt.set(seat.x, head.y - 0.33, head.z + 0.3); }
  },
};
if (CAMS[CAM]) CAMS[CAM]();
else {
  const n = CAM.split(',').map(Number);
  camera.position.set(n[0], n[1], n[2]);
  tgt.set(n[3], n[4], n[5]);
  if (n[6]) camera.fov = n[6];
}
camera.lookAt(tgt);
camera.updateProjectionMatrix();

async function addDriver() {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  // the driver the game would seat here: a bus captain in the plain uniform shirt (the attire system's
  // uniform body), an everyday local in a car; ?who=<body> loads one body file as it is
  let model: THREE.Object3D;
  const who = q.get('who');
  if (who) model = (await loader.loadAsync('/models/rb/' + who + '.glb')).scene;
  else {
    const rb = await loadRocketbox((url: string) => loader.loadAsync(url), { tier: 'low' });
    const v = Number(q.get('dv') ?? 41);
    model = isBus ? rb.make(false, 70, pickLook(false, 70, 'cook'), 'cook', { attire: { shirt: '#7c6aa6' } }).model : V === 'police' ? rb.make(false, v, pickLook(false, v, 'police'), 'police').model : rb.make(false, v, pickLook(false, v, 'ped'), 'ped').model;
  }
  model.traverse((o) => { const m = o as THREE.Mesh; if (m.isMesh) { m.frustumCulled = false; m.castShadow = false; } });
  group.add(model);
  model.updateMatrixWorld(true);
  const bones = seatPose.seatBones(model);
  const hipsBone = bones.hips ?? model.getObjectByName('Pelvis');
  const hipH = hipsBone ? hipsBone.getWorldPosition(new THREE.Vector3()).y - model.getWorldPosition(new THREE.Vector3()).y : 0.95;
  // seated the way the game seats them: bus captains on the cushion, car drivers at the model's seat
  if (isBus) model.position.set(seat.x, seat.y + 0.06 - hipH, seat.z);
  else model.position.copy((group.userData.zbDoorInfo?.seat as THREE.Vector3 | undefined) ?? new THREE.Vector3(-0.36, -0.5, -0.1));
  model.updateMatrixWorld(true);
  const sp = seatPose as unknown as { poseAtWheel?: (m: THREE.Object3D, g: THREE.Object3D, k: number) => void };
  const frame = group.getWorldQuaternion(new THREE.Quaternion());
  if (sp.poseAtWheel) sp.poseAtWheel(model, group, 1);
  else seatPose.applySeatPose(model, frame, isBus ? 'bus-wheel' : 'wheel', 1);
  model.updateMatrixWorld(true);
}

async function env() {
  const hdr = await new RGBELoader().setDataType(THREE.FloatType).loadAsync(DAY_HDRI_URL);
  const img = hdr.image as { data: Float32Array; width: number; height: number };
  img.data = processDayHdr(img.data, img.width, img.height);
  hdr.needsUpdate = true;
  hdr.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  scene.environment = pm.fromEquirectangular(hdr).texture;
  scene.environmentIntensity = 1.0;
}

(async () => {
  const errs: string[] = [];
  try { await env(); } catch (e) { errs.push('env: ' + e); }
  if (DRIVER) { try { await addDriver(); } catch (e) { errs.push('driver: ' + e); } }
  // let async texture bakes land, then draw
  for (let i = 0; i < 4; i++) { await new Promise((r) => setTimeout(r, 150)); renderer.render(scene, camera); }
  const tex = new Set<THREE.Texture>();
  let tris = 0, meshes = 0;
  group.traverse((o) => {
    const m = o as THREE.Mesh & { isInstancedMesh?: boolean; count?: number };
    if (!m.isMesh || !m.geometry) return;
    let vis = true;
    for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!p.visible) vis = false;
    if (!vis || (m as unknown as { isSkinnedMesh?: boolean }).isSkinnedMesh) return;
    const mat0 = Array.isArray(m.material) ? m.material[0] : m.material;
    if ((mat0 as THREE.Material).colorWrite === false) return;
    const g = m.geometry;
    const n = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    tris += n * (m.isInstancedMesh ? m.count ?? 1 : 1);
    meshes++;
    for (const mat of Array.isArray(m.material) ? m.material : [m.material]) for (const v of Object.values(mat)) if (v && (v as THREE.Texture).isTexture) tex.add(v as THREE.Texture);
  });
  if (q.get('dump')) {
    const rows: Record<string, number> = {};
    group.traverse((o) => {
      const m = o as THREE.Mesh & { isInstancedMesh?: boolean; count?: number };
      if (!m.isMesh || !m.geometry) return;
      let vis = true;
      for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!p.visible) vis = false;
      if (!vis) return;
      const g = m.geometry;
      const n = ((g.index ? g.index.count : g.getAttribute('position').count) / 3) * (m.isInstancedMesh ? m.count ?? 1 : 1);
      const k = m.name || (m.userData.front !== undefined ? 'wheel' : 'mesh');
      rows[k] = (rows[k] ?? 0) + Math.round(n);
    });
    (window as unknown as Record<string, unknown>).__dump = rows;
  }
  let texBytes = 0;
  for (const t of tex) { const im = t.image as { width?: number; height?: number } | undefined; if (im?.width && im.height) texBytes += im.width * im.height * 4 * (t.generateMipmaps ? 1.33 : 1); }
  (window as unknown as Record<string, unknown>).__stats = { v: V, lod: LOD, tris: Math.round(tris), draws: meshes, calls: renderer.info.render.calls, textures: tex.size, texMB: +(texBytes / 1048576).toFixed(1), size: [size.x, size.y, size.z].map((n) => +n.toFixed(2)), errs };
  (window as unknown as Record<string, unknown>).__ready = true;
})();
