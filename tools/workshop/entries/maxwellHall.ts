import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// The whole Maxwell hall, built by the game's own builders in hall-local axes (the hall's centre at
// the origin, +z the front steps), so the floor, a stall bay in place and a length of aisle can be
// photographed from fixed cameras. before = the source at the object's baseRef.
//   lod 0: the close-up dressing with every prop (camera where the shot's camera is)
//   lod 1: the close-up dressing as it draws from 12 m (small props culled)
//   lod 2: the far stand-in only
const q = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');

export async function buildHall(o: BuildOpts, camPos: THREE.Vector3 | null): Promise<THREE.Group> {
  const base = (f: string) => import(/* @vite-ignore */ `/out/workshop/base-origin-am-integrate3/src/game/${f}`);
  const hall = o.variant === 'before' ? await base('maxwellHall.ts') : await import('../../../src/game/maxwellHall');
  const stalls = o.variant === 'before' ? await base('maxwellStalls.ts') : await import('../../../src/game/maxwellStalls');
  const dress = o.variant === 'before' ? await base('hawker/maxwellDressing.ts') : await import('../../../src/game/hawker/maxwellDressing');
  const root = new THREE.Group();
  const mg = new THREE.Group();
  mg.name = 'maxwellHall';
  root.add(mg);
  // the granite platform the hall stands on (singaporeWorld.ts builds it; plain here)
  const plat = new THREE.Mesh(new THREE.BoxGeometry(39.2, 0.86, 78.4), new THREE.MeshStandardMaterial({ color: '#8f8b84', roughness: 0.85 }));
  plat.position.y = 0.43;
  mg.add(plat);
  const out: any = { ceilingFans: [], nightLights: [], steamParticles: [], hawkerCooks: [], hawkerDiners: [], hawkerStanding: [], maxwellTables: [] };
  hall.buildMaxwellHall(mg, stalls.MAXWELL_HERO_STALLS, out);
  for (const nl of out.nightLights as THREE.PointLight[]) nl.intensity = o.night ? 42 : 5;
  if (o.night) hall.setMaxwellNight?.(true);
  if (o.variant !== 'before') {
    // the hall's own light field (maxwellLight.ts), as singaporeWorld.ts applies it in the game
    const hl = await import('../../../src/game/maxwellLight');
    hl.applyHallLight(mg);
    (window as any).__hallLight?.setNight?.(!!o.night);
    (window as any).__zb = { timeOfDay: o.night ? 'night' : 'day' };
  }
  for (const p of out.steamParticles) p.mesh.removeFromParent();
  if (o.lod < 2) {
    const d = new dress.MaxwellDressing('high', out.stallLod);
    // the dressing places itself in the world; here the hall sits at the origin
    d.root.position.set(0, 0, 0);
    d.root.rotation.set(0, 0, 0);
    d.root.updateMatrix();
    d.root.updateMatrixWorld(true);
    root.add(d.root);
    const cam = camPos ? camPos.clone() : new THREE.Vector3(7.5, 2.5, 20);
    const far = cam.clone();
    if (o.lod === 1) far.y += 12; // same zones, props picked as from 12 m
    d.update(cam, 0.4);
    if (o.lod === 1) (d as any).scatter.update(far, (d as any).zones, true);
    // dish photographs load asynchronously
    await new Promise((r) => setTimeout(r, 1500));
    root.userData.dressing = d.info();
  }
  // the engine's counts for the notes: what the hall itself draws
  let tris = 0, draws = 0, floorTris = 0;
  const by: [string, number][] = [];
  root.traverse((ob) => {
    const m = ob as THREE.Mesh;
    if (!m.isMesh || !m.visible) return;
    let vis = true;
    for (let p: THREE.Object3D | null = m; p; p = p.parent) if (!p.visible) vis = false;
    if (!vis) return;
    const g = m.geometry;
    const n = (g.index ? g.index.count : g.attributes.position.count) / 3;
    const inst = (m as unknown as THREE.InstancedMesh).isInstancedMesh ? (m as unknown as THREE.InstancedMesh).count : 1;
    if (inst === 0) return;
    tris += n * inst;
    draws++;
    if (m.name.startsWith('mxFloor')) floorTris += n;
    const mt = ([] as THREE.Material[]).concat(m.material)[0] as THREE.MeshStandardMaterial;
    by.push([`${m.parent?.name || ''}/${m.name || mt.name || (mt.map ? 'map' : '#' + (mt.color?.getHexString?.() ?? '?'))}${mt.vertexColors ? '/vc' : ''}`, Math.round(n * inst)]);
  });
  // the camera stands under the hall's roof: the game opens the exposure there by day (GameEngine eye adaptation)
  root.userData.adapt = 1.9;
  root.userData.stats = { hallTris: Math.round(tris), hallDraws: draws, top: by.sort((a, b) => b[1] - a[1]).slice(0, 16), floorTris: Math.round(floorTris), dressing: root.userData.dressing ?? null };
  return root;
}

export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const all = import.meta.glob('../objects/maxwell*.json', { eager: true }) as Record<string, { default: any }>;
  const cfg = all[`../objects/${q.get('obj')}.json`]?.default ?? { shots: {} };
  const s = cfg.shots[q.get('shot') || 'aisle'];
  return buildHall(o, s ? new THREE.Vector3(...(s.pos as [number, number, number])) : null);
}
