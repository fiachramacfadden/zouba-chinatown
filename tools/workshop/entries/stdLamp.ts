import * as THREE from 'three';
import { baseModule, type BuildOpts } from '../registry';

// The single-arm column with its own LED board and glass (led: true) and the number 148 of the
// photographed column. At night the entry adds what the game supplies at SLAMP_LIGHTS: one light
// under the lantern, so the pool on the ground can be judged with the lamp.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const g = new THREE.Group();
  if (o.variant === 'before') {
    const m = await baseModule('src/game/ltaFurniture.ts');
    const { body, lens } = m.__ws_stdLampGeometry(false);
    g.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 })));
    g.add(new THREE.Mesh(lens, new THREE.MeshStandardMaterial({ color: '#dfe3e6', roughness: 0.25 })));
    return g;
  }
  const { buildStdLamp, buildStdLampDigit, SLAMP_LIGHTS, SLAMP_NUMBER } = await import('../../../src/game/objects/stdLamp');
  const shot = new URLSearchParams(location.search).get('shot') || '';
  const twin = /Twin/.test(shot);
  const lamp = buildStdLamp({ twin, led: true });
  lamp.setNight(o.night);
  g.add(lamp.lods[o.lod].toGroup());
  [1, 4, 8].forEach((d, i) => {
    const fig = buildStdLampDigit(d).lods[o.lod].toGroup();
    fig.position.y = -i * SLAMP_NUMBER.pitch;
    g.add(fig);
  });
  if (o.night)
    for (const p of twin ? [SLAMP_LIGHTS.a, SLAMP_LIGHTS.b] : [SLAMP_LIGHTS.a]) {
      const l = new THREE.SpotLight(SLAMP_LIGHTS.color, 420, 30, 1.15, 0.8, 2);
      l.position.set(p[0], p[1] - 0.05, p[2]);
      l.target.position.set(p[0], 0, p[2] + 1.5);
      g.add(l, l.target);
    }
  g.userData.stats = { column: { single: buildStdLamp({ twin: false, led: true }).lods.map((l) => l.tris), twin: buildStdLamp({ twin: true, led: true }).lods.map((l) => l.tris), noLed: buildStdLamp({ twin: false }).lods.map((l) => l.tris) } };
  return g;
}
