import * as THREE from 'three';
import { baseModule, type BuildOpts } from '../registry';

// One signal post as the game arranges it (vehicle head over a pedestrian head at right angles,
// push button at 1.1 m), on the photographed fit: 130 mm galvanised post, heads 12 mm off it.
// The lit state follows the shot's name: veh* / ped* shots force one state each, everything else
// shows red with the standing man. `stats.json` gets the per-part triangle counts.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const g = new THREE.Group();
  if (o.variant === 'before') {
    const m = await baseModule('src/game/ltaFurniture.ts');
    const dark = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.2 });
    const pole = new THREE.Mesh(m.__ws_unitPole(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }));
    pole.scale.set(0.057, 3.75, 0.057);
    const veh = new THREE.Mesh(m.__ws_vehicleHeadGeometry(), dark);
    veh.position.set(0, 3.2, 0.267);
    const ped = new THREE.Mesh(m.__ws_pedHeadGeometry(), dark);
    ped.position.set(0.247, 2.3, 0);
    ped.rotation.y = Math.PI / 2;
    g.add(pole, veh, ped);
    return g;
  }
  const k = await import('../../../src/game/objects/signalKit');
  const { buildSignalLenses, ledCount } = await import('../../../src/game/objects/signalLens');
  const { triCount } = await import('../../../src/game/objects/kit');
  const F = k.SIGNAL_REAL, L = k.SIGNAL_LENS;
  const lod = o.lod as 0 | 1 | 2;
  const mat = (x: number, y: number, z: number, yaw: number, sx = 1, sy = 1) =>
    new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(sx, sy, 1));
  const VY = 3.2, PY = 2.3, H = VY + 0.5;
  const add = (obj: { lods: { toGroup(): THREE.Group }[] }, m: THREE.Matrix4) => {
    const p = obj.lods[lod].toGroup();
    p.applyMatrix4(m);
    g.add(p);
  };
  const vehM = mat(0, VY, F.vehOff, 0), pedM = mat(F.pedOff, PY, 0, Math.PI / 2);
  add(k.buildSignalPost({ height: H, rPole: F.rPole }), mat(0, 0, 0, 0));
  add(k.buildVehicleHead({ rPole: F.rPole, off: F.vehOff }), vehM);
  add(k.buildPedHead({ rPole: F.rPole, off: F.pedOff }), pedM);
  add(k.buildPushButton({ rPole: F.rPole }), mat(F.rPole + 0.036, 1.1, 0, Math.PI / 2));
  // lenses, placed and described exactly as ltaFurniture.ts does it
  const lensM: THREE.Matrix4[] = [], lensA: number[] = [];
  L.vehY.forEach((ly, li) => { lensM.push(vehM.clone().multiply(mat(0, ly, L.vehZ, 0, L.vehD, L.vehD))); lensA.push(li, 0, 0, 0); });
  L.pedY.forEach((ly, li) => { lensM.push(pedM.clone().multiply(mat(0, ly, L.pedZ, 0, L.pedD, L.pedD))); lensA.push(li === 0 ? 3 : 4, 0, 0, li === 0 ? 1 : 2); });
  const shot = new URLSearchParams(location.search).get('shot') || '';
  // a fixed clock (the flashing man is caught lit)
  const set = buildSignalLenses(lensM, lensA, { level: lod, clock: () => 0.6 });
  const veh = /Amber/.test(shot) ? 'amber' : /Green/.test(shot) ? 'green' : /Off|rake|bracket|base|top|button/.test(shot) ? 'off' : 'red';
  const ped = /pedGreen/.test(shot) ? 'green' : /pedCount/.test(shot) ? 'flash' : /Off|rake/.test(shot) ? 'off' : 'red';
  set.setVehicleAspect(veh);
  set.setPedState(ped, 14);
  set.setNight(o.night);
  g.add(...set.meshes);
  const t = (p: 'veh' | 'ped' | 'button' | 'post') => ([0, 1, 2] as const).map((q) => triCount(k.signalGeometry(p, q, H, { rPole: F.rPole, off: p === 'ped' ? F.pedOff : F.vehOff })));
  const lensTris = (name: string) => { const m = set.meshes.find((x) => x.name === name)!; return triCount(m.geometry); };
  g.userData.stats = {
    parts: { veh: t('veh'), ped: t('ped'), button: t('button'), post: t('post') },
    [`lens${lod}`]: { vehLens: lensTris('ltaSignalLenses'), glow: lensTris('ltaSignalGlow'), pedLens: lensTris('ltaPedLenses') },
    leds: { red: ledCount('red') + 1, amber: ledCount('amber') + 1, green: ledCount('green') + 1 },
    state: { veh, ped },
  };
  return g;
}
