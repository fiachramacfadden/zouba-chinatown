import * as THREE from 'three';
import type { BuildOpts } from '../registry';
import type { DetailObject } from '../../../src/game/objects/kit';
import { asphalt, canvas, pavers, rnd } from './ground';

// Every finished street object together on a 30 m length of paved street, at the spacing a real
// street has, so the set can be judged as a whole from eye height by day and at night.
//
// Frame: the street runs along x (-15 to +15), the kerb face is at z = 0, the carriageway is z > 0
// and the footway runs back 5 m to a plain rendered wall (workshop scenery, as are the road, the
// pavers and the yellow lines). Each object is built by its own workshop entry, so it is exactly
// what its own sheet shows; an entry's private scenery (marked userData.scenery) is left out.
//
//   x -14.2        signal pole: vehicle head, pedestrian head, push button
//   x -13.8..-10.8 dropped crossing: flush kerbs, tactile warning and guidance tiles, bollards
//   x -10.0        heritage lamp post carrying the Pagoda St name plates
//   x  -8.6        litter bin
//   x  -7.6..-3.4  market kiosk with its goods
//   x  -2.4        A-frame menu board; hanging light-box sign above on the wall
//   x  -1.3, 0.7   two potted kumquats flanking a doorway; a string of five lanterns between
//   x  -1.5        gully at an inlet kerb;  x 1.2 access cover
//   x   2.5..11.5  bus stop: shelter, seat, cases, pole sign at x 11.95
//   x  13.8        standard street-lighting column
export const STREET = { len: 30, foot: 5, wallH: 6.2, kerbZ: 0 };

type Sub = (o: BuildOpts) => Promise<THREE.Object3D>;

export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const K = await import('../../../src/game/objects/groundKit');
  const { REGISTRY } = await import('../registry');
  const g = new THREE.Group();
  const lod = Math.min(2, Math.max(0, o.lod)) as 0 | 1 | 2;
  const H = K.KERB.h, low = K.KERB.low, P = K.KERB.pitch;
  const X0 = -STREET.len / 2, X1 = STREET.len / 2;
  // dropped crossing between cx0 and cx0 + 3 m
  const cx0 = -13.8;
  const fx = (x: number) => { const t = x - cx0; return t <= 0 || t >= 3 ? 0 : t < 0.6 ? t / 0.6 : t > 2.4 ? (3 - t) / 0.6 : 1; };
  const fz = (z: number) => (z > -0.825 ? 1 : z < -2.025 ? 0 : (z + 2.025) / 1.2);
  const hAt = (x: number, z: number) => H - (H - low) * fx(x) * fz(z);

  // ---- scenery ---------------------------------------------------------------------------------
  const flat = (w: number, d: number, mat: THREE.Material, x: number, y: number, z: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.set(x, y, z);
    m.userData.noShadow = true;
    g.add(m);
    return m;
  };
  const at = asphalt();
  at.repeat.set(STREET.len / 2, 4);
  flat(STREET.len + 20, 8, new THREE.MeshStandardMaterial({ map: at, roughness: 0.92 }), 0, 0.0015, 4.42);
  const channel = canvas(512, 512, (c) => {
    c.fillStyle = '#8f8c84';
    c.fillRect(0, 0, 512, 512);
    const q = rnd(5);
    for (let i = 0; i < 30000; i++) { const v = 105 + q() * 70; c.fillStyle = `rgba(${v},${v - 2},${v - 8},0.5)`; c.fillRect(q() * 512, q() * 512, 1 + q() * 2, 1 + q() * 2); }
    for (let i = 0; i < 40; i++) { c.fillStyle = `rgba(50,46,38,${0.04 + q() * 0.08})`; c.beginPath(); c.ellipse(q() * 512, q() * 512, 30 + q() * 120, 10 + q() * 30, 0, 0, 7); c.fill(); }
  });
  channel.repeat.set(STREET.len / 0.8, 1);
  flat(STREET.len + 20, 0.4, new THREE.MeshStandardMaterial({ map: channel, roughness: 0.9 }), 0, 0.002, 0.22);
  const yellow = new THREE.MeshStandardMaterial({ color: '#d9a316', roughness: 0.7 });
  for (const z of [0.52, 0.7]) flat(STREET.len + 20, 0.1, yellow, 0, 0.003, z);
  // signalised crossing: two lines across the carriageway and a stop line before it
  const white = new THREE.MeshStandardMaterial({ color: '#d8d6cf', roughness: 0.75 });
  for (const x of [cx0 + 0.1, cx0 + 2.9]) flat(0.15, 7.2, white, x, 0.0032, 4.6);
  flat(0.3, 3.4, white, cx0 + 4.2, 0.0032, 2.7);
  // footway of clay pavers at 45 degrees, dipping to the dropped kerb
  const pv = pavers();
  const xs = [X0 - 10, cx0, cx0 + 0.6, cx0 + 2.4, cx0 + 3, X1 + 10], zs = [-K.KERB.w + 0.001, -0.825, -2.025, -STREET.foot];
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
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
  // the wall behind: painted render with a doorway recess, a plinth course and weather streaks
  const wallTex = canvas(1024, 512, (c) => {
    c.fillStyle = '#ded5c4';
    c.fillRect(0, 0, 1024, 512);
    const q = rnd(21);
    for (let i = 0; i < 50000; i++) { const v = 200 + q() * 40; c.fillStyle = `rgba(${v},${v - 6},${v - 20},0.35)`; c.fillRect(q() * 1024, q() * 512, 1 + q() * 2, 1 + q() * 2); }
    for (let i = 0; i < 90; i++) { const x = q() * 1024, l = 60 + q() * 260; const gr = c.createLinearGradient(0, 0, 0, l); gr.addColorStop(0, `rgba(70,62,50,${0.05 + q() * 0.1})`); gr.addColorStop(1, 'rgba(70,62,50,0)'); c.fillStyle = gr; c.fillRect(x, 0, 2 + q() * 9, l); }
    const gr = c.createLinearGradient(0, 430, 0, 512); gr.addColorStop(0, 'rgba(60,54,46,0)'); gr.addColorStop(1, 'rgba(60,54,46,0.45)'); c.fillStyle = gr; c.fillRect(0, 430, 1024, 82);
  });
  wallTex.repeat.set((STREET.len + 20) / 12, 1);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(STREET.len + 20, STREET.wallH, 0.3), new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.88 }));
  wall.position.set(0, STREET.wallH / 2 + H, -STREET.foot - 0.15);
  g.add(wall);
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.3, 0.06), new THREE.MeshStandardMaterial({ color: '#3d2a20', roughness: 0.6 }));
  door.position.set(-0.3, H + 1.15, -STREET.foot + 0.02);
  g.add(door);
  // the workshop's own ground would show through the gully pit: lower it under this scene
  g.addEventListener('added', () => { const wg = g.parent?.getObjectByName('workshopGround'); if (wg) wg.position.y = -0.4; });

  // ---- ground furniture --------------------------------------------------------------------------
  const place = (obj: DetailObject, x: number, y: number, z: number, ry = 0, rx = 0) => {
    const p = obj.lods[lod].toGroup();
    p.position.set(x, y, z);
    p.rotation.set(rx, ry, 0);
    g.add(p);
    return p;
  };
  const units: Record<string, DetailObject> = {};
  const unit = (k: Parameters<typeof K.buildKerbUnit>[0]) => (units[k] ??= K.buildKerbUnit(k));
  const i0 = Math.round(X0 / P), i1 = Math.round(X1 / P), ic = Math.round(cx0 / P), ig = Math.round(-1.5 / P);
  for (let i = i0; i < i1; i++) {
    const k = i - ic;
    const kind = k === 0 ? 'dropL' : k >= 1 && k <= 3 ? 'flush' : k === 4 ? 'dropR' : i === ig ? 'inlet' : i >= Math.round(2.4 / P) && i < Math.round(11.6 / P) ? 'bare' : Math.abs(i) % 2 ? 'black' : 'white';
    place(unit(kind), (i + 0.5) * P, 0, 0);
  }
  place(K.buildGully(), (ig + 0.5) * P, 0, 0);
  const warn = K.buildTactileTile('warn'), dir = K.buildTactileTile('dir');
  for (let i = 0; i < 6; i++) for (const z of [-0.125 - 0.15, -0.125 - 0.45]) place(warn, cx0 + 0.75 + i * 0.3, low, z, (((i * 7 + (z < -0.4 ? 3 : 0)) % 4) * Math.PI) / 2);
  const th = Math.atan2(H - low, 1.2);
  for (let n = 0; n < 4; n++) { const d = 0.15 + n * 0.3; place(dir, cx0 + 1.5, low + Math.sin(th) * d, -0.825 - Math.cos(th) * d, 0, th).rotateY(n % 2 ? Math.PI : 0); }
  for (let n = 0; n < 6; n++) place(dir, cx0 + 1.5, H, -2.03 - 0.15 - n * 0.3, n % 2 ? 0 : Math.PI);
  const sb = K.buildSteelBollard();
  for (const x of [cx0 - 0.3, cx0 + 3.3, cx0 + 4.5]) place(sb, x, H, -0.42, 0);
  place(K.buildAccessCover(), 1.2, H, -2.4, 0.02);

  // ---- the objects, each from its own entry ---------------------------------------------------------
  const sub = async (id: string, x: number, z: number, yaw = 0, y = H) => {
    const e = REGISTRY[id];
    if (!e) throw new Error(`street_set: no workshop entry "${id}"`);
    const s = await (e.build as Sub)({ variant: 'after', lod, night: o.night });
    const drop: THREE.Object3D[] = [];
    s.traverse((c) => { if (c.userData.scenery) drop.push(c); });
    drop.forEach((c) => c.removeFromParent());
    s.position.set(x, y, z);
    s.rotation.y = yaw;
    g.add(s);
    return s;
  };
  await sub('signalPole', -14.2, -0.5, -Math.PI / 2);
  await sub('heritageLamp', -10.0, -0.6, Math.PI / 2);
  const sign = await sub('streetSign', -10.0, -0.6, 0);
  sign.traverse((c) => { const m = c as THREE.Mesh; if (m.isMesh && m.geometry.type === 'CylinderGeometry' && (m.geometry as THREE.CylinderGeometry).parameters.height > 1) m.visible = false; }); // the lamp post carries the plates
  await sub('litterBin', -8.6, -0.75, 0);
  await sub('kiosk', -5.5, -3.25, 0);
  // A-frame by the kiosk; the light-box sign on the wall above the doorway's left; two kumquats
  // flanking the door; a string of five lanterns hung from a bracket beside it
  const SS = await import('../../../src/game/objects/shopSigns');
  const af = SS.buildAFrame().lods[lod].toGroup();
  af.position.set(-2.5, H, -1.7);
  af.rotation.y = 0.35;
  g.add(af);
  const hs = SS.buildHangSign();
  hs.setNight(o.night);
  const hsg = hs.lods[lod].toGroup();
  // the sign's own frame hangs it off a wall face on its -x side: turn that to the street wall
  hsg.rotation.y = -Math.PI / 2;
  hsg.position.set(-2.2, H + 3.5, -STREET.foot + 0.15);
  g.add(hsg);
  await sub('pottedKumquat', -1.3, -4.55, 0.4);
  await sub('pottedKumquat', 0.7, -4.55, 2.2);
  const RL = await import('../../../src/game/objects/redLantern');
  const lantern = RL.buildRedLantern(), tassel = RL.buildLanternTassel();
  lantern.setNight(o.night);
  const ly = H + 1.55, lx = 1.6, lz = -STREET.foot + 0.55;
  for (let i = 0; i < 5; i++) {
    const l = lantern.lods[lod].toGroup();
    l.position.set(lx, ly + i * RL.RLANTERN.pitch + (i >= 2 ? RL.RLANTERN.tasselGap : 0), lz);
    l.rotation.y = i * 1.3;
    g.add(l);
  }
  if (lod < 2) { const t = tassel.lods[lod].toGroup(); t.position.set(lx, ly + 2 * RL.RLANTERN.pitch + RL.RLANTERN.tasselGap - 0.128, lz); g.add(t); }
  if (o.night) { const p = new THREE.PointLight('#ff5a2a', 2.2, 7, 2); p.position.set(lx, ly + 2.2, lz + 0.3); g.add(p); }
  const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.03, 0.6), new THREE.MeshStandardMaterial({ color: '#2a2a2a', roughness: 0.6, metalness: 0.4 }));
  bracket.position.set(lx, ly + 5 * RL.RLANTERN.pitch + RL.RLANTERN.tasselGap - 0.1, -STREET.foot + 0.3);
  g.add(bracket);
  await sub('busStop', 7.0, -1.75, 0);
  await sub('stdLamp', 13.8, -0.55, -Math.PI / 2);
  return g;
}
