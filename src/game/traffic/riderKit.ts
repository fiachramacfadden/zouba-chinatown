// Motorcycle riders' helmets (Singapore law: every rider and pillion wears one). The rider is a pooled
// pedestrian avatar seated on a hero-traffic motorcycle (GameEngine.attachDriver); the helmet hangs off
// the avatar's head bone so it follows the head. Open-face and full-face shells in the common colours
// (white, black, silver, red), a dark visor on the full-face ones. One shared geometry per part, four
// materials: a few draw calls per rider within the level-0 distance only.
import * as THREE from 'three';

const COLOURS = ['#f2f3f4', '#17181b', '#b9bdc2', '#a3121c'];
let parts: { crown: THREE.BufferGeometry; sides: THREE.BufferGeometry; visor: THREE.BufferGeometry; mats: THREE.Material[]; visorMat: THREE.Material } | null = null;

// SphereGeometry: phi runs round the vertical axis with +z (forward) at phi = pi / 2; theta from the top
const R = 0.128;
const FACE = (100 * Math.PI) / 180; // the face opening
function build() {
  const crown = new THREE.SphereGeometry(R, 20, 6, 0, Math.PI * 2, 0, Math.PI * 0.3);
  const sides = new THREE.SphereGeometry(R, 20, 8, Math.PI / 2 + FACE / 2, Math.PI * 2 - FACE, Math.PI * 0.3, Math.PI * 0.3);
  const visor = new THREE.SphereGeometry(R * 1.01, 12, 6, Math.PI / 2 - FACE / 2, FACE, Math.PI * 0.3, Math.PI * 0.26);
  for (const g of [crown, sides, visor]) g.scale(0.92, 1.0, 1.08);
  const mats = COLOURS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.25, metalness: 0.05, side: THREE.DoubleSide }));
  const visorMat = new THREE.MeshStandardMaterial({ color: '#0d0f12', roughness: 0.05, metalness: 0.3, side: THREE.DoubleSide });
  return { crown, sides, visor, mats, visorMat };
}

/**
 * A helmet on the avatar's head bone (or null when the avatar has none), set square to the vehicle
 * (`frame`: the motorcycle's group) when fitted. `seed` picks the colour and open- or full-face.
 */
export function fitHelmet(model: THREE.Object3D, seed: number, frame?: THREE.Object3D): THREE.Object3D | null {
  parts ??= build();
  let head: THREE.Object3D | null = null;
  model.traverse((o) => {
    if (!head && (o as THREE.Bone).isBone && /(^|[:_])Head$/i.test(o.name)) head = o;
  });
  if (!head) return null;
  const h = head as THREE.Object3D;
  const g = new THREE.Group();
  g.name = 'riderHelmet';
  const mat = parts.mats[seed % parts.mats.length];
  for (const geo of [parts.crown, parts.sides]) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = true;
    g.add(m);
  }
  if (seed % 3 !== 0) g.add(new THREE.Mesh(parts.visor, parts.visorMat)); // full-face: a dark visor
  // bone space may be scaled (centimetre rigs) and turned: work in the vehicle's frame, in metres
  (frame ?? model).updateMatrixWorld(true);
  const bq = new THREE.Quaternion(), bs = new THREE.Vector3(), bp = new THREE.Vector3();
  h.matrixWorld.decompose(bp, bq, bs);
  const fq = new THREE.Quaternion();
  (frame ?? model).getWorldQuaternion(fq);
  const inv = bq.clone().invert();
  g.quaternion.copy(inv).multiply(fq);
  const k = 1 / Math.max(1e-6, bs.x);
  g.scale.setScalar(k);
  // the skull's centre: ~10 cm above the head bone (top of the neck), 2 cm forward, in the vehicle frame
  g.position.copy(new THREE.Vector3(0, 0.1, 0.02).applyQuaternion(fq).applyQuaternion(inv).multiplyScalar(k));
  h.add(g);
  return g;
}
