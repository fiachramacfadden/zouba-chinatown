import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { DAY_HAZE, RenderPipeline, SUN_DIR } from '../../src/game/renderPipeline';
import { installWorldAO, bakeWorldAO, bakeNightLights, nightParams, waoParams } from '../../src/game/worldAO';
import { buildHeroGround, HeroReflection, heroWet } from '../../src/game/ground/hero';
import { toWorld, type StretchData } from '../../src/game/ground/hero/stretch';
import SHOTS from './shots.json';

// Hero-ground bench: the hero stretches, built by the game's own code, under the game's sky, sun,
// tone curve, post chain, world AO and night light field, with plain stand-in facades, stalls, lamp
// posts and trees so shadows, reflections and contact shade have something to come from.
//   bench.html?shot=<name>&tod=day|dusk|night&wet=0..1&tier=high|medium|low&hud=0&orbit=1&old=1
// window.__ready is set when the frame is final; window.__stats holds the numbers.

type Shot = { st: string; s: number; c: number; h: number; yaw: number; pitch: number; fov?: number; sunEl?: number; sunAz?: number; at?: string; n?: number; ctx?: number };
const q = new URLSearchParams(location.search);
const shotName = q.get('shot') || 'sbr_walk';
const tod = (q.get('tod') || 'day') as 'day' | 'dusk' | 'night';
const wet = Number(q.get('wet') || 0);
const tier = (q.get('tier') || 'high') as 'high' | 'medium' | 'low';
const hud = document.getElementById('hud')!;
if (q.get('dbg')) (globalThis as any).__hgDebug = Number(q.get('dbg'));
if (q.get('hud') === '0') hud.className = 'off';

const DAY_SUN = 4.0, DAY_SUN_COLOR = '#fff2df', DAY_ENV = 1.0, DAY_HEMI = 0.3, DAY_HEMI_SKY = '#e6e9ea', DAY_HEMI_GROUND = '#b49a7a';
const W = window.innerWidth, H = window.innerHeight;
const renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(W, H);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.debug.checkShaderErrors = true;
renderer.debug.onShaderError = (gl, program, vs, fs) => {
  const msg = `${gl.getProgramInfoLog(program) || ''} ${gl.getShaderInfoLog(fs) || ''} ${gl.getShaderInfoLog(vs) || ''}`.slice(0, 1500);
  console.error('[shader] compile failed: ' + msg);
  (window as any).__shaderError = msg;
};
document.body.appendChild(renderer.domElement);
installWorldAO();

const scene = new THREE.Scene();
scene.background = DAY_HAZE.clone();
const camera = new THREE.PerspectiveCamera(60, W / H, 0.02, 1500);
const pipeline = new RenderPipeline(renderer, scene, camera, W, H);
pipeline.setQuality(tier === 'low' ? 'low' : tier === 'medium' ? 'medium' : 'high');
scene.environmentIntensity = DAY_ENV;
const hemi = new THREE.HemisphereLight(DAY_HEMI_SKY, DAY_HEMI_GROUND, DAY_HEMI);
scene.add(hemi);
// The game lights shade with its baked GI volumes (bounce off sunlit streets and walls); the bench has
// none, so a soft fill stands in for it by day (shade in the 2025-02-24 photos is about 0.9 of sun-lit
// luminance on the paving's own scale: the street is full of bounced light)
const bounce = new THREE.HemisphereLight('#d9d4c8', '#a89a84', 0.55);
scene.add(bounce);
const sun = new THREE.DirectionalLight(DAY_SUN_COLOR, DAY_SUN);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
sun.shadow.bias = -0.0002;
sun.shadow.normalBias = 0.01;
sun.shadow.radius = 2.0;
scene.add(sun, sun.target);

// ---------------------------------------------------------------- stand-in context
function facadeTexture(seed: number) {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 512;
  const g = c.getContext('2d')!;
  const pal = ['#e8dcc2', '#9fc7c0', '#e3b7a5', '#f0e6c8', '#b9c9de', '#e9d27e', '#d8a6a0'];
  g.fillStyle = pal[seed % pal.length];
  g.fillRect(0, 0, 256, 512);
  // two upper storeys of shuttered windows, a cornice, the five-foot-way opening below
  for (let f = 0; f < 2; f++)
    for (let k = 0; k < 3; k++) {
      g.fillStyle = ['#3d6b5a', '#6b3d3a', '#2f4f6f', '#5a4a3a'][(seed + k + f) % 4];
      g.fillRect(28 + k * 76, 60 + f * 150, 46, 100);
      g.fillStyle = 'rgba(0,0,0,0.25)';
      for (let l = 0; l < 10; l++) g.fillRect(28 + k * 76, 64 + f * 150 + l * 10, 46, 3);
    }
  g.fillStyle = 'rgba(0,0,0,0.15)';
  g.fillRect(0, 360, 256, 10);
  g.fillStyle = '#2a2622';
  g.fillRect(0, 380, 256, 132);
  g.fillStyle = '#c8b890';
  for (let k = 0; k < 4; k++) g.fillRect(8 + k * 64, 380, 12, 132);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
function contextFor(d: StretchData, edgeL: (s: number) => number, edgeR: (s: number) => number) {
  const grp = new THREE.Group();
  grp.name = 'benchContext';
  const [ux, uz] = d.u;
  const yawOf = Math.atan2(-uz, ux); // rotation.y that maps local +x to u
  // shophouse fronts: 5 m bays, 10 to 13 m tall, along the footway edges (beyond the stretch too)
  for (const side of [1, -1]) {
    // (a pedestrian street starts at the road it leaves: no stand-ins back over that road)
    for (let s = d.kind === 'pedestrian' ? Math.max(d.s0 - 25, 3) : d.s0 - 25, k = 0; s < d.s1 + 25; s += 5.1, k++) {
      // a side street opens where the surveyed kerb turns away
      const kt = side > 0 ? d.kerbL : d.kerbR;
      if (d.kind === 'road' && kt.length && s + 2.55 > kt[kt.length - 1][0] - 0.5 && s < kt[kt.length - 1][0] + 9) continue;
      const e = side > 0 ? edgeL(Math.max(d.s0, Math.min(d.s1, s))) : edgeR(Math.max(d.s0, Math.min(d.s1, s)));
      const hgt = 10 + ((k * 37 + side * 11) % 4);
      const depth = 14;
      const c = e + side * depth / 2;
      const [x, z] = toWorld(d, s + 2.55, c);
      const box = new THREE.Mesh(new THREE.BoxGeometry(5.0, hgt, depth), [
        new THREE.MeshStandardMaterial({ color: '#cfc6b8', roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ color: '#cfc6b8', roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ color: '#8a7a6a', roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ color: '#cfc6b8', roughness: 0.9 }),
        new THREE.MeshStandardMaterial({ map: facadeTexture(k * 3 + (side > 0 ? 1 : 0)), roughness: 0.85 }),
        new THREE.MeshStandardMaterial({ map: facadeTexture(k * 5 + (side > 0 ? 2 : 0)), roughness: 0.85 }),
      ]);
      box.position.set(x, hgt / 2 + 0.135, z);
      box.rotation.y = yawOf;
      box.castShadow = box.receiveShadow = true;
      grp.add(box);
    }
  }
  // Pagoda St stalls: two rows of kiosks with roofs, in front of the shopfronts
  if (d.kind === 'pedestrian') {
    for (const [cc, side] of [[d.surface!.c1 - 1.6, 1], [d.surface!.c0 + 1.6, -1]] as [number, number][])
      // (not back past the street's own mouth: there they stood on South Bridge Rd)
      for (let s = Math.max(d.s0 - 20, 6); s < d.s1 + 20; s += 3.2) {
        if (d.trees.some((t) => Math.abs(t[0] - s - 1.5) < 1.8 && Math.abs(t[1] - cc) < 2.5)) continue;
        const [x, z] = toWorld(d, s + 1.5, cc);
        const body = new THREE.Mesh(new THREE.BoxGeometry(2.9, 2.4, 2.0), new THREE.MeshStandardMaterial({ color: ['#e9e4da', '#d9d2c4', '#efe9dd'][Math.floor(Math.abs(s)) % 3], roughness: 0.7 }));
        body.position.set(x, 1.2 + 0.15, z);
        body.rotation.y = yawOf;
        const roof = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.12, 2.6), new THREE.MeshStandardMaterial({ color: '#7a2a26', roughness: 0.6 }));
        const [rx, rz] = toWorld(d, s + 1.5, cc - side * 0.25);
        roof.position.set(rx, 2.75, rz);
        roof.rotation.y = yawOf;
        body.castShadow = body.receiveShadow = roof.castShadow = true;
        grp.add(body, roof);
      }
  }
  // lamp posts (positions from the LTA survey) and trees (NParks)
  for (const l of d.lamps) {
    const [x, z] = toWorld(d, l[0], l[1]);
    const heritage = /PAS/.test(l[3]);
    const hh = heritage ? 4.2 : 9;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, hh, 12), new THREE.MeshStandardMaterial({ color: heritage ? '#2a2c28' : '#6a6658', metalness: 0.5, roughness: 0.5 }));
    pole.position.set(x, hh / 2 + 0.135, z);
    pole.castShadow = true;
    grp.add(pole);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.3, 0.35), new THREE.MeshStandardMaterial({ color: '#222', emissive: tod === 'day' ? '#000' : heritage ? '#ffcf96' : '#fff1de', emissiveIntensity: 6 }));
    head.position.set(x, hh + 0.2, z);
    grp.add(head);
  }
  for (const t of d.trees) {
    const [x, z] = toWorld(d, t[0], t[1]);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 3.2, 12), new THREE.MeshStandardMaterial({ color: '#5a5048', roughness: 0.9 }));
    trunk.position.set(x, 1.6 + 0.13, z);
    const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(1.8, 2), new THREE.MeshStandardMaterial({ color: '#3d5a2a', roughness: 0.9 }));
    crown.position.set(x, 4.2, z);
    crown.scale.set(1, 0.8, 1);
    trunk.castShadow = crown.castShadow = true;
    grp.add(trunk, crown);
  }
  return grp;
}

// ---------------------------------------------------------------- the old floor, for "before" shots
function oldGround() {
  const g = new THREE.Mesh(new THREE.PlaneGeometry(600, 600), new THREE.MeshStandardMaterial({ color: '#6d6c68', roughness: 0.95 }));
  g.rotation.x = -Math.PI / 2;
  g.position.y = -0.02;
  g.receiveShadow = true;
  return g;
}

async function main() {
  const t0 = performance.now();
  heroWet.wet.value = wet;
  nightParams.z = wet;
  const { list, summary } = await buildHeroGround(scene, tier);
  const buildMs = Math.round(performance.now() - t0);
  const shot0 = (SHOTS as Record<string, { ctx?: number }>)[shotName];
  if (q.get('ctx') !== '0' && shot0?.ctx !== 0) for (const st of list) scene.add(contextFor(st.data, st.sec.edgeL, st.sec.edgeR));
  scene.add(oldGround());
  const shots = SHOTS as Record<string, Shot>;
  const shot = { ...(shots[shotName] ?? Object.values(shots)[0]) };
  const st = list.find((x) => x.data.id === shot.st) ?? list[0];
  const d = st.data;
  const [ux, uz] = d.u;
  // a shot may be set relative to an item of the layout: "at": "sewer" | "gully" | "grating" | "tree" | ...
  if (shot.at) {
    const it = st.layout.covers.filter((c) => c.kind === shot.at)[shot.n ?? 0];
    if (it) { shot.s += it.s; shot.c += it.c; }
  }
  const [cx, cz] = toWorld(d, shot.s, shot.c);
  const yaw = (shot.yaw * Math.PI) / 180, pitch = (shot.pitch * Math.PI) / 180;
  // view direction in local (s, c), then to world
  const ls = Math.cos(yaw) * Math.cos(pitch), lc = Math.sin(yaw) * Math.cos(pitch);
  const dir = new THREE.Vector3(ls * ux - lc * uz, Math.sin(pitch), ls * uz + lc * ux);
  camera.fov = shot.fov ?? 60;
  camera.near = 0.02;
  camera.position.set(cx, shot.h, cz);
  camera.lookAt(camera.position.clone().add(dir));
  camera.updateProjectionMatrix();
  // sun: the game's own (12:30, 8 Dec) unless the shot asks for a raking one
  const sdir = shot.sunEl !== undefined ? new THREE.Vector3(Math.cos(shot.sunEl) * Math.sin(shot.sunAz!), Math.sin(shot.sunEl), Math.cos(shot.sunEl) * Math.cos(shot.sunAz!)) : SUN_DIR.clone();
  const tgt = camera.position.clone().addScaledVector(dir.clone().setY(0).normalize(), Math.min(14, shot.h * 6 + 2));
  tgt.y = 0;
  sun.target.position.copy(tgt);
  sun.position.copy(tgt).addScaledVector(sdir, 80);
  const half = 26;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 200 });
  sun.shadow.camera.updateProjectionMatrix();

  await new Promise<void>((res) => pipeline.loadDaySky(() => res(), () => res()));
  for (let i = 0; i < 100 && !scene.getObjectByName('photoSky'); i++) await new Promise((r) => setTimeout(r, 100));
  scene.updateMatrixWorld(true);
  // world AO from the stand-in city, as the engine bakes it
  try {
    bakeWorldAO(renderer, scene, { size: 2048, exclude: (o) => /photoSky|sky/i.test(o.name) });
    waoParams.x = 1;
    waoParams.w = 0.55;
  } catch (e) {
    console.warn('wao', e);
  }
  if (tod !== 'day') bounce.intensity = 0;
  if (tod !== 'day') {
    const warm = new THREE.Color('#ffd3a4'), led = new THREE.Color('#fff0dc');
    const lights = list.flatMap((s) => s.data.lamps.map((l) => {
      const [x, z] = toWorld(s.data, l[0], l[1]);
      const heritage = /PAS/.test(l[3]);
      return { x, z, h: heritage ? 4.4 : 9, color: heritage ? warm : led, power: heritage ? 0.8 : 0.95 };
    }));
    // shop and five-foot-way light spilling out along the facades
    for (const s of list)
      for (let k = s.data.s0; k < s.data.s1; k += 5.1)
        for (const e of [s.sec.edgeL(k) + 0.8, s.sec.edgeR(k) - 0.8]) {
          const [x, z] = toWorld(s.data, k + 2.5, e);
          lights.push({ x, z, h: 3, color: led, power: 0.5, low: true } as any);
        }
    bakeNightLights(renderer, lights, 2048);
    nightParams.x = 1;
    pipeline.setNight(true, tod === 'dusk');
    const sky = scene.getObjectByName('photoSky');
    if (tod === 'night') {
      if (sky) sky.visible = false;
      scene.background = new THREE.Color('#121826');
      scene.environmentIntensity = 0.2;
      scene.fog = new THREE.FogExp2('#26272d', 0.0018);
      hemi.color.set('#6f80a0');
      hemi.intensity = 0.5;
      sun.color.set('#a9bcd8');
      sun.intensity = 0.45;
    } else {
      if (sky) sky.visible = false;
      scene.background = new THREE.Color('#5a6f9c');
      scene.environmentIntensity = 0.9;
      scene.fog = new THREE.FogExp2('#6c7ea6', 0.0013);
      hemi.color.set('#8fa6d8');
      hemi.groundColor.set('#5b5048');
      hemi.intensity = 0.35;
      sun.intensity = 0;
    }
  }
  const refl = new HeroReflection(W, H);
  const heroGroups = list.map((s) => s.group);
  let controls: OrbitControls | null = null;
  if (q.get('orbit') === '1') {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.target.copy(camera.position.clone().addScaledVector(dir, 3));
  }
  // numbers
  let texN = 0;
  const per: Record<string, unknown>[] = list.map((s) => s.stats);
  const stats = { shot: shotName, tod, wet, tier, buildMs, ...summary, per };
  (window as any).__stats = stats;
  hud.textContent = `${shotName} ${tod} wet ${wet} ${tier}\n${summary.triangles} tris, ${summary.drawCalls} draws, build ${buildMs} ms`;
  void texN;
  let frames = 0;
  const loop = () => {
    controls?.update();
    renderer.shadowMap.needsUpdate = true;
    refl.update(renderer, scene, camera, heroGroups);
    pipeline.render(0.37);
    if (++frames === 3) (window as any).__ready = true;
    // stills: stop once the frame is final (software GL takes seconds a frame; the screenshot must get in)
    if (frames < 3 || controls) requestAnimationFrame(loop);
  };
  loop();
}
main().catch((e) => {
  console.error(e);
  (window as any).__error = String(e?.stack || e);
});
