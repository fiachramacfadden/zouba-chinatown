import * as THREE from 'three';
import type { BuildOpts } from '../registry';

// The bus stop as the game places it: shelter, pole sign at the head of the stop, and the printed
// faces of one of the game's own stops (src/game/busStop.ts STOP_INFO). The paving pad and the
// kerb line are workshop scenery.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const K = await import('../../../src/game/objects/busStopKit');
  const g = new THREE.Group();
  const lod = Math.min(2, Math.max(0, o.lod));
  const info = { code: '05013', name: 'Chinatown Stn Exit C', services: ['2', '12', '33', '54', '143', '190'] };
  g.add(K.buildBusShelter().lods[lod].toGroup());
  const sign = K.buildBusPoleSign(info.services.length).lods[lod].toGroup();
  sign.position.set(K.BUSSTOP.pole.x, 0, K.BUSSTOP.pole.z);
  g.add(sign);
  const faces = K.buildBusStopFaces(info);
  faces.setNight(o.night);
  g.add(faces.group);
  // scenery: paving slabs 600 x 600 under the shelter, a kerb edge and a strip of road
  const c = document.createElement('canvas');
  c.width = c.height = 512;
  const d = c.getContext('2d')!;
  d.fillStyle = '#8d8b86';
  d.fillRect(0, 0, 512, 512);
  let s = 5;
  const r = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
  for (let i = 0; i < 30000; i++) { const v = 110 + r() * 50; d.fillStyle = `rgba(${v},${v - 2},${v - 6},0.5)`; d.fillRect(r() * 512, r() * 512, 1 + r() * 2, 1 + r() * 2); }
  d.strokeStyle = 'rgba(60,56,50,0.8)';
  d.lineWidth = 3;
  d.strokeRect(0, 0, 512, 512);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(24, 10);
  tex.anisotropy = 8;
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 6), new THREE.MeshStandardMaterial({ map: tex, roughness: 0.9 }));
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.002, -0.9);
  pad.userData.noShadow = true;
  g.add(pad);
  const road = new THREE.Mesh(new THREE.PlaneGeometry(14.4, 5), new THREE.MeshStandardMaterial({ color: '#3d3e40', roughness: 0.93 }));
  road.rotation.x = -Math.PI / 2;
  road.position.set(0, 0.001, 4.6);
  road.userData.noShadow = true;
  g.add(road);
  return g;
}
