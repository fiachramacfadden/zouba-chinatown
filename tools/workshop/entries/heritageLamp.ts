import * as THREE from 'three';
import { baseModule, type BuildOpts } from '../registry';

// The twin-head post with the stencilled 8 of the photographed one. Shots whose name contains
// "Off" show it without the festive-light fixings; every other shot has them (as on Pagoda St).
// At night the entry also adds what the game supplies at HLAMP_LIGHTS: one warm light per lantern,
// so the pool on the ground can be judged with the lamp.
export default async function build(o: BuildOpts): Promise<THREE.Object3D> {
  const g = new THREE.Group();
  if (o.variant === 'before') {
    const m = await baseModule('src/game/ltaFurniture.ts');
    const { body, lens } = m.__ws_heritageLampGeometry(true);
    g.add(new THREE.Mesh(body, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 })));
    const glass = new THREE.Mesh(lens, new THREE.MeshStandardMaterial({ color: '#d6d8d4', emissive: '#ffd89a', emissiveIntensity: o.night ? 1.9 : 0.05, roughness: 0.3, side: THREE.DoubleSide }));
    glass.userData.noShadow = true;
    g.add(glass);
    return g;
  }
  const { buildHeritageLamp, buildLampDigit, buildLampFestive, HLAMP_LIGHTS, HLAMP_FESTIVE_LEDS } = await import('../../../src/game/objects/heritageLamp');
  const shot = new URLSearchParams(location.search).get('shot') || '';
  const festive = !/Off/.test(shot);
  const lamp = buildHeritageLamp({ twin: true, festive });
  lamp.setNight(o.night);
  g.add(lamp.lods[o.lod].toGroup());
  g.add(buildLampDigit(8).lods[o.lod].toGroup());
  if (o.night)
    for (const p of [HLAMP_LIGHTS.hi, HLAMP_LIGHTS.lo]) {
      // downward only, as the lantern's roof shades everything above it
      const l = new THREE.SpotLight(HLAMP_LIGHTS.color, 26, 12, 1.3, 0.7, 2);
      l.position.set(p[0], p[1] - 0.05, p[2]);
      l.target.position.set(p[0], 0, p[2]);
      g.add(l.target);
      g.add(l);
    }
  const f = buildLampFestive();
  g.userData.stats = { festive: { tris: f.lods.map((l) => l.tris), leds: HLAMP_FESTIVE_LEDS }, post: { tris: buildHeritageLamp({ twin: true }).lods.map((l) => l.tris), single: buildHeritageLamp({ twin: false }).lods.map((l) => l.tris) } };
  return g;
}
