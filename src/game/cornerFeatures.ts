import * as THREE from 'three';

// Distinctive corner buildings the generic shophouse kit can't express. The Working Capitol
// (Telok Ayer St / Boon Tat St): a white 1930s art deco block with a rounded corner drum,
// curved wrap-around balconies with solid parapets, vertical fins and a flagpole.

const GROUND_H = 4.2, FLOOR_H = 3.6;

function seg(x: number, z: number, ang: number) {
  return [x + Math.sin(ang), z + Math.cos(ang)];
}

export function buildCornerFeatures(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'corner-features';
  const white = new THREE.MeshStandardMaterial({ color: new THREE.Color('#eeeeea'), roughness: 0.85 });
  const shade = new THREE.MeshStandardMaterial({ color: new THREE.Color('#c9cbc6'), roughness: 0.9 });
  const glass = new THREE.MeshStandardMaterial({ color: new THREE.Color('#2c3438'), roughness: 0.15, metalness: 0.2 });
  const add = (geo: THREE.BufferGeometry, mat: THREE.Material, x: number, y: number, z: number, ry = 0) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.y = ry;
    m.castShadow = true;
    m.receiveShadow = true;
    g.add(m);
    return m;
  };

  // The Working Capitol corner (game XZ, from the shophouse frontage lines of both streets)
  const cx = -393.75, cz = 43.62;
  const bx = 0.25, bz = 0.968; // outward bisector
  const th = Math.atan2(bx, bz);
  const top = GROUND_H + 2 * FLOOR_H + 0.7;
  const R = 2.3;
  const ox = cx - bx * 1.1, oz = cz - bz * 1.1; // drum centre, set back into the block
  // drum (upper storeys), half cylinder facing the junction
  add(new THREE.CylinderGeometry(R, R, top - (GROUND_H - 0.3), 32, 1, false, th - Math.PI / 2, Math.PI), white, ox, (top + GROUND_H - 0.3) / 2, oz);
  // ribbon windows round the drum on each storey
  for (let f = 0; f < 2; f++) {
    const y = GROUND_H + f * FLOOR_H + 1.6;
    add(new THREE.CylinderGeometry(R + 0.02, R + 0.02, 1.2, 32, 1, true, th - Math.PI / 2 + 0.25, Math.PI - 0.5), glass, ox, y, oz);
  }
  // curved wrap-around balconies: slab + solid parapet, one per upper floor
  for (let f = 0; f < 2; f++) {
    const y = GROUND_H + f * FLOOR_H;
    add(new THREE.CylinderGeometry(R + 0.95, R + 0.95, 0.16, 36, 1, false, th - Math.PI / 2, Math.PI), white, ox, y + 0.08, oz);
    add(new THREE.CylinderGeometry(R + 0.95, R + 0.95, 1.0, 36, 1, true, th - Math.PI / 2, Math.PI), white, ox, y + 0.66, oz).material = white;
    add(new THREE.CylinderGeometry(R + 0.97, R + 0.97, 0.08, 36, 1, true, th - Math.PI / 2, Math.PI), shade, ox, y + 1.12, oz);
  }
  // crowning band and three vertical fins rising above the parapet
  add(new THREE.CylinderGeometry(R + 0.25, R + 0.25, 0.45, 32, 1, false, th - Math.PI / 2, Math.PI), white, ox, top + 0.2, oz);
  for (const a of [-0.55, 0, 0.55]) {
    const [fx, fz] = seg(0, 0, th + a);
    add(new THREE.BoxGeometry(0.18, top - GROUND_H + 1.6, 0.55), white, ox + fx * (R + 0.2), (top + GROUND_H) / 2 + 0.8, oz + fz * (R + 0.2), th + a);
  }
  // flagpole
  add(new THREE.CylinderGeometry(0.05, 0.06, 5.5, 8), shade, ox, top + 2.9, oz);

  // straight balconies running along both street fronts from the drum
  const fronts: [number, number, number, number][] = [
    [0.511, -0.86, 0.86, 0.511], // Telok Ayer: along, normal
    [-0.863, -0.506, -0.506, 0.863], // Boon Tat
  ];
  for (const [ax, az, nx, nz] of fronts) {
    const len = 12;
    const sx = cx + ax * (len / 2 + 0.6) + nx * 0.45, sz = cz + az * (len / 2 + 0.6) + nz * 0.45;
    const ry = Math.atan2(-az, ax);
    for (let f = 0; f < 2; f++) {
      const y = GROUND_H + f * FLOOR_H;
      add(new THREE.BoxGeometry(len, 0.16, 0.9), white, sx, y + 0.08, sz, ry);
      add(new THREE.BoxGeometry(len, 1.0, 0.1), white, sx + nx * 0.42, y + 0.66, sz + nz * 0.42, ry);
    }
  }
  return g;
}
