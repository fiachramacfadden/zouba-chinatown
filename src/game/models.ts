import * as THREE from 'three';
import { createPlateTexture } from './pbrTextures';

export interface SculptedHumanRig {
  group: THREE.Group;
  hips: THREE.Group;
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  forearmL: THREE.Group;
  armR: THREE.Group;
  forearmR: THREE.Group;
  thighL: THREE.Group;
  shinL: THREE.Group;
  thighR: THREE.Group;
  shinR: THREE.Group;
}

export interface HumanStyleOptions {
  skinColor?: string;
  jacketColor: string;
  shirtColor: string;
  pantsColor: string;
  shoeColor?: string;
  hairColor?: string;
  hasSunglasses?: boolean;
  hasBackpack?: boolean;
  hasApron?: boolean;
  isMonkRobe?: boolean;
  scale?: number;
}

/**
 * Builds an articulated, organically sculpted 3D humanoid rig (ZERO Minecraft cubes!)
 * Features rounded limbs, knee & elbow joints, collars, jacket lapels, sneakers, facial features.
 */
export function createSculptedHuman(opts: HumanStyleOptions): SculptedHumanRig {
  const group = new THREE.Group();
  const s = opts.scale ?? 1;
  group.scale.setScalar(s);

  // Soft contact shadow disc right under feet
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.46, 20),
    new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.025;
  group.add(shadow);

  const skinMat = new THREE.MeshStandardMaterial({
    color: opts.skinColor ?? '#e9bc95',
    roughness: 0.62,
    metalness: 0.02,
  });
  const jacketMat = new THREE.MeshStandardMaterial({
    color: opts.jacketColor,
    roughness: 0.68,
    metalness: 0.05,
  });
  const shirtMat = new THREE.MeshStandardMaterial({
    color: opts.shirtColor,
    roughness: 0.72,
  });
  const pantsMat = new THREE.MeshStandardMaterial({
    color: opts.pantsColor,
    roughness: 0.82,
  });
  const shoeMat = new THREE.MeshStandardMaterial({
    color: opts.shoeColor ?? '#f8fafc',
    roughness: 0.45,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: opts.hairColor ?? '#1c1917',
    roughness: 0.8,
  });
  const beltMat = new THREE.MeshStandardMaterial({
    color: '#18181b',
    roughness: 0.4,
    metalness: 0.3,
  });

  // HIPS (pelvis pivot at y = 0.92m for realistic 1.78m human proportions!)
  const hips = new THREE.Group();
  hips.position.y = 0.92;
  group.add(hips);

  const pelvis = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.18, 0.18, 14), pantsMat);
  pelvis.scale.set(1.15, 1, 0.72);
  pelvis.castShadow = true;
  hips.add(pelvis);

  // Leather belt + metallic buckle
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.198, 0.195, 0.055, 16), beltMat);
  belt.scale.set(1.15, 1, 0.74);
  belt.position.y = 0.06;
  hips.add(belt);
  const buckle = new THREE.Mesh(
    new THREE.BoxGeometry(0.07, 0.05, 0.03),
    new THREE.MeshStandardMaterial({ color: '#d4af37', metalness: 0.85, roughness: 0.2 })
  );
  buckle.position.set(0, 0.06, 0.15);
  hips.add(buckle);

  // TORSO (tapered chest & shoulders)
  const torso = new THREE.Group();
  torso.position.y = 0.08;
  hips.add(torso);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.185, 0.52, 16), jacketMat);
  chest.scale.set(1.18, 1, 0.68);
  chest.position.y = 0.27;
  chest.castShadow = true;
  torso.add(chest);

  // Rounded shoulders cap
  const shoulders = new THREE.Mesh(new THREE.CapsuleGeometry(0.12, 0.34, 8, 12), jacketMat);
  shoulders.rotation.z = Math.PI / 2;
  shoulders.scale.set(1, 1, 0.95);
  shoulders.position.y = 0.49;
  shoulders.castShadow = true;
  torso.add(shoulders);

  // Inner shirt V-front & upturned jacket collar
  const shirtPanel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.1, 0.46, 12), shirtMat);
  shirtPanel.scale.set(1, 1, 0.45);
  shirtPanel.position.set(0, 0.27, 0.12);
  torso.add(shirtPanel);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.11, 0.032, 8, 16),
    opts.isMonkRobe ? jacketMat : shirtMat
  );
  collar.rotation.x = Math.PI / 2 + 0.18;
  collar.position.set(0, 0.53, 0.01);
  torso.add(collar);

  if (opts.hasApron) {
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(0.22, 0.23, 0.62, 12, 1, true, -Math.PI * 0.45, Math.PI * 0.9),
      new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.7, side: THREE.DoubleSide })
    );
    apron.scale.set(1.1, 1, 0.78);
    apron.position.set(0, 0.05, 0.03);
    torso.add(apron);
  }

  if (opts.hasBackpack) {
    // Sleek GTA urban sling / backpack
    const bag = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.16, 0.22, 8, 12),
      new THREE.MeshStandardMaterial({ color: '#1e293b', roughness: 0.65 })
    );
    bag.scale.set(1.15, 1, 0.62);
    bag.position.set(0, 0.3, -0.2);
    bag.castShadow = true;
    torso.add(bag);
    const pocket = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 0.16, 0.07),
      new THREE.MeshStandardMaterial({ color: '#334155', roughness: 0.6 })
    );
    pocket.position.set(0, 0.2, -0.28);
    torso.add(pocket);
  }

  // NECK + SCULPTED HEAD
  const head = new THREE.Group();
  head.position.set(0, 0.56, 0);
  torso.add(head);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.082, 0.12, 12), skinMat);
  neck.position.y = 0.04;
  head.add(neck);

  // Cranium + sculpted jaw
  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.145, 18, 16), skinMat);
  cranium.scale.set(0.92, 1.08, 0.98);
  cranium.position.y = 0.2;
  cranium.castShadow = true;
  head.add(cranium);

  // Subtle nose + ears
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 8), skinMat);
  nose.rotation.x = Math.PI / 2.2;
  nose.position.set(0, 0.19, 0.142);
  head.add(nose);

  for (const ex of [-0.135, 0.135]) {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.032, 8, 8), skinMat);
    ear.scale.set(0.5, 1.1, 0.8);
    ear.position.set(ex, 0.19, 0);
    head.add(ear);
  }

  // Styled sculpted hair cap
  const hairTop = new THREE.Mesh(
    new THREE.SphereGeometry(0.154, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairTop.scale.set(0.95, 1.04, 1.04);
  hairTop.position.set(0, 0.215, -0.015);
  hairTop.castShadow = true;
  head.add(hairTop);

  // Eyes / GTA Aviator Sunglasses
  if (opts.hasSunglasses) {
    const lensMat = new THREE.MeshPhysicalMaterial({
      color: '#09090b',
      metalness: 0.7,
      roughness: 0.08,
      clearcoat: 1,
    });
    for (const sx of [-0.052, 0.052]) {
      const lens = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.044, 0.02), lensMat);
      lens.position.set(sx, 0.22, 0.136);
      head.add(lens);
    }
    const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.014, 0.02), beltMat);
    bridge.position.set(0, 0.23, 0.138);
    head.add(bridge);
  } else {
    const eyeMat = new THREE.MeshBasicMaterial({ color: '#18181b' });
    for (const ex of [-0.048, 0.048]) {
      const eye = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), eyeMat);
      eye.position.set(ex, 0.215, 0.132);
      head.add(eye);
    }
  }

  // ARTICULATED ARMS (Upper arm -> Elbow -> Forearm -> Hand)
  const buildArm = (side: -1 | 1) => {
    const upper = new THREE.Group();
    upper.position.set(side * 0.3, 0.47, 0);
    torso.add(upper);

    const upperMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.22, 8, 10), jacketMat);
    upperMesh.position.y = -0.14;
    upperMesh.castShadow = true;
    upper.add(upperMesh);

    const forearm = new THREE.Group();
    forearm.position.y = -0.28;
    upper.add(forearm);

    const lowerMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.055, 0.2, 8, 10), skinMat);
    lowerMesh.position.y = -0.13;
    lowerMesh.castShadow = true;
    forearm.add(lowerMesh);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 10), skinMat);
    hand.scale.set(0.85, 1.15, 0.7);
    hand.position.y = -0.27;
    forearm.add(hand);

    return { upper, forearm };
  };

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // ARTICULATED LEGS (Thigh -> Knee -> Shin -> Sculpted Sneaker)
  const buildLeg = (side: -1 | 1) => {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.125, -0.05, 0);
    hips.add(thigh);

    const thighMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.088, 0.3, 8, 12), pantsMat);
    thighMesh.position.y = -0.2;
    thighMesh.castShadow = true;
    thigh.add(thighMesh);

    const shin = new THREE.Group();
    shin.position.y = -0.42;
    thigh.add(shin);

    const shinMesh = new THREE.Mesh(new THREE.CapsuleGeometry(0.068, 0.3, 8, 12), pantsMat);
    shinMesh.position.y = -0.19;
    shinMesh.castShadow = true;
    shin.add(shinMesh);

    // Sculpted sneaker with sole
    const sneaker = new THREE.Mesh(new THREE.CapsuleGeometry(0.062, 0.14, 6, 10), shoeMat);
    sneaker.rotation.x = Math.PI / 2;
    sneaker.scale.set(1.0, 1.0, 0.72);
    sneaker.position.set(0, -0.4, 0.055);
    sneaker.castShadow = true;
    shin.add(sneaker);

    return { thigh, shin };
  };

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  return {
    group,
    hips,
    torso,
    head,
    armL: leftArm.upper,
    forearmL: leftArm.forearm,
    armR: rightArm.upper,
    forearmR: rightArm.forearm,
    thighL: leftLeg.thigh,
    shinL: leftLeg.shin,
    thighR: rightLeg.thigh,
    shinR: rightLeg.shin,
  };
}

/** Realistic GTA procedural gait animation with bent knees, bent elbows, hip bounce & sprint lean */
export function animateHumanGait(
  rig: SculptedHumanRig,
  cycle: number,
  speedRatio: number, // 0 = idle, 0.5 = walk, 1 = sprint
  dt: number,
  isSitting: boolean,
  handshakeTimer: number
) {
  if (isSitting) {
    rig.hips.position.y = 0.58;
    rig.torso.rotation.x = 0.05;
    rig.thighL.rotation.x = -1.48;
    rig.thighR.rotation.x = -1.48;
    rig.shinL.rotation.x = 1.42;
    rig.shinR.rotation.x = 1.42;
    rig.armL.rotation.x = -0.45;
    rig.armR.rotation.x = -0.45;
    rig.forearmL.rotation.x = -0.5;
    rig.forearmR.rotation.x = -0.5;
    return;
  }

  if (speedRatio > 0.05) {
    const stride = 0.55 + speedRatio * 0.45;
    const sin = Math.sin(cycle);
    const cos = Math.cos(cycle);

    // Subtle vertical stride bounce + athletic forward lean
    rig.hips.position.y = 0.92 + Math.abs(sin) * 0.055 * speedRatio;
    rig.torso.rotation.x = 0.06 + speedRatio * 0.16;
    rig.torso.rotation.y = sin * 0.12 * speedRatio;

    // Thighs swing smoothly
    rig.thighL.rotation.x = sin * stride;
    rig.thighR.rotation.x = -sin * stride;

    // Realistic trailing knee bend (knees only bend backwards: positive X rotation!)
    rig.shinL.rotation.x = Math.max(0.08, -cos * 0.75 * speedRatio + 0.25);
    rig.shinR.rotation.x = Math.max(0.08, cos * 0.75 * speedRatio + 0.25);

    // Opposite natural arm swing with bent elbows
    rig.armL.rotation.x = -sin * stride * 0.85;
    rig.armR.rotation.x = sin * stride * 0.85;
    rig.forearmL.rotation.x = -0.35 - Math.max(0, sin) * 0.55 * speedRatio;
    rig.forearmR.rotation.x = -0.35 - Math.max(0, -sin) * 0.55 * speedRatio;
  } else {
    // Relaxed GTA idle breathing & stance
    const relax = Math.min(1, dt * 10);
    rig.hips.position.y += (0.92 - rig.hips.position.y) * relax;
    rig.torso.rotation.x += (0 - rig.torso.rotation.x) * relax;
    rig.torso.rotation.y += (0 - rig.torso.rotation.y) * relax;
    rig.thighL.rotation.x *= 0.82;
    rig.thighR.rotation.x *= 0.82;
    rig.shinL.rotation.x *= 0.82;
    rig.shinR.rotation.x *= 0.82;
    rig.armL.rotation.x *= 0.82;
    rig.armR.rotation.x *= 0.82;
    rig.forearmL.rotation.x += (-0.18 - rig.forearmL.rotation.x) * relax;
    rig.forearmR.rotation.x += (-0.18 - rig.forearmR.rotation.x) * relax;
  }

  if (handshakeTimer > 0) {
    rig.armR.rotation.x = -1.05 + Math.sin(handshakeTimer * 18) * 0.18;
    rig.forearmR.rotation.x = -0.35;
  }
}

export interface SculptedVehicleRig {
  group: THREE.Group;
  bodyTilt: THREE.Group;
  frontWheelPivots: THREE.Group[];
  wheels: THREE.Mesh[];
  headlights: THREE.SpotLight[];
  brakeLightMat: THREE.MeshStandardMaterial;
}

/**
 * Builds an aerodynamic sculpted Singapore Sedan / ComfortDelGro Taxi with:
 * - Extruded curved car silhouette (hood, sloped windshield, fastback rear)
 * - Glossy MeshPhysicalMaterial automotive clearcoat paint
 * - Chrome grille, detailed headlamps, reactive red brake lights, alloy wheels + steering pivots!
 */
export function createSculptedVehicle(opts: {
  bodyColor: string;
  isTaxi: boolean;
  plate: string;
}): SculptedVehicleRig {
  const group = new THREE.Group();
  const bodyTilt = new THREE.Group();
  group.add(bodyTilt);

  // Soft dark under-chassis ground shadow
  const shadow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.55, 5.15),
    new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity: 0.44,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.035;
  group.add(shadow);

  // Glossy automotive clearcoat paint!
  const paintMat = new THREE.MeshPhysicalMaterial({
    color: opts.bodyColor,
    metalness: 0.42,
    roughness: 0.18,
    clearcoat: 1.0,
    clearcoatRoughness: 0.07,
  });

  const glassMat = new THREE.MeshPhysicalMaterial({
    color: '#0f172a',
    metalness: 0.2,
    roughness: 0.05,
    transmission: 0.25,
    clearcoat: 1.0,
  });

  const chromeMat = new THREE.MeshStandardMaterial({
    color: '#e5e7eb',
    metalness: 0.92,
    roughness: 0.15,
  });

  const trimMat = new THREE.MeshStandardMaterial({ color: '#18181b', roughness: 0.75 });
  const tireMat = new THREE.MeshStandardMaterial({ color: '#1c1917', roughness: 0.92 });

  // 1. Extruded curved sedan side profile (X = along length, Y = height, extruded along width)
  const profile = new THREE.Shape();
  profile.moveTo(-2.3, 0.38);
  profile.lineTo(2.32, 0.38);
  profile.quadraticCurveTo(2.42, 0.56, 2.34, 0.84); // Rounded front bumper
  profile.lineTo(1.28, 0.98); // Sloped aerodynamic hood
  profile.lineTo(0.62, 1.56); // Sloped A-pillar windshield
  profile.lineTo(-0.78, 1.56); // Sleek roofline
  profile.lineTo(-1.55, 1.04); // Sloped rear fastback glass
  profile.lineTo(-2.22, 0.96); // Rear trunk deck
  profile.quadraticCurveTo(-2.36, 0.72, -2.3, 0.38); // Rear bumper

  const bodyGeo = new THREE.ExtrudeGeometry(profile, {
    depth: 1.88,
    bevelEnabled: true,
    bevelThickness: 0.1,
    bevelSize: 0.08,
    bevelSegments: 3,
  });
  // Rotate so car faces +Z and is centered on X
  bodyGeo.translate(0, 0, -0.94);
  bodyGeo.rotateY(-Math.PI / 2);

  const bodyMesh = new THREE.Mesh(bodyGeo, paintMat);
  bodyMesh.castShadow = true;
  bodyMesh.receiveShadow = true;
  bodyTilt.add(bodyMesh);

  // Dark recessed cabin glass wrap (slightly inset & wider than cabin pillars)
  const glassShape = new THREE.Shape();
  glassShape.moveTo(1.12, 1.0);
  glassShape.lineTo(0.58, 1.49);
  glassShape.lineTo(-0.74, 1.49);
  glassShape.lineTo(-1.42, 1.04);
  glassShape.closePath();
  const glassGeo = new THREE.ExtrudeGeometry(glassShape, {
    depth: 1.94,
    bevelEnabled: false,
  });
  glassGeo.translate(0, 0, -0.97);
  glassGeo.rotateY(-Math.PI / 2);
  const cabinGlass = new THREE.Mesh(glassGeo, glassMat);
  bodyTilt.add(cabinGlass);

  // Chrome radiator grille + lower air intake
  const grille = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.24, 0.08), chromeMat);
  grille.position.set(0, 0.66, 2.39);
  bodyTilt.add(grille);

  const lowerGrille = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.14, 0.08), trimMat);
  lowerGrille.position.set(0, 0.44, 2.38);
  bodyTilt.add(lowerGrille);

  // Side mirrors
  for (const sx of [-1.06, 1.06]) {
    const mir = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.12, 6, 8), paintMat);
    mir.rotation.z = Math.PI / 2;
    mir.position.set(sx, 1.08, 0.72);
    bodyTilt.add(mir);
  }

  // Headlights + SpotLight beams
  const headMat = new THREE.MeshStandardMaterial({
    color: '#fefce8',
    emissive: '#fef08a',
    emissiveIntensity: 0.9,
  });
  const brakeLightMat = new THREE.MeshStandardMaterial({
    color: '#dc2626',
    emissive: '#ef4444',
    emissiveIntensity: 0.75,
  });
  const headlights: THREE.SpotLight[] = [];

  for (const sx of [-0.74, 0.74]) {
    const hl = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.17, 0.1), headMat);
    hl.position.set(sx, 0.74, 2.36);
    bodyTilt.add(hl);

    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.18, 0.1), brakeLightMat);
    tl.position.set(sx, 0.8, -2.33);
    bodyTilt.add(tl);

    const spot = new THREE.SpotLight('#fef9c3', 0, 28, Math.PI / 5, 0.45, 1.2);
    spot.position.set(sx, 0.82, 2.45);
    const target = new THREE.Object3D();
    target.position.set(sx, 0.1, 15);
    bodyTilt.add(target);
    spot.target = target;
    bodyTilt.add(spot);
    headlights.push(spot);
  }

  // Chrome dual exhausts
  const exhaust = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.2, 10), chromeMat);
  exhaust.rotation.x = Math.PI / 2;
  exhaust.position.set(0.6, 0.36, -2.36);
  bodyTilt.add(exhaust);

  // Glowing Singapore TAXI roof dome!
  if (opts.isTaxi) {
    const dome = new THREE.Mesh(
      new THREE.CapsuleGeometry(0.14, 0.48, 8, 12),
      new THREE.MeshStandardMaterial({
        color: '#fef08a',
        emissive: '#facc15',
        emissiveIntensity: 1.15,
      })
    );
    dome.rotation.z = Math.PI / 2;
    dome.position.set(0, 1.72, 0.1);
    bodyTilt.add(dome);
  }

  // Authentic Singapore license plates
  const plateMat = new THREE.MeshStandardMaterial({ map: createPlateTexture(opts.plate) });
  const fp = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.16), plateMat);
  fp.position.set(0, 0.48, 2.43);
  bodyTilt.add(fp);
  const rp = new THREE.Mesh(new THREE.PlaneGeometry(0.68, 0.16), plateMat);
  rp.rotation.y = Math.PI;
  rp.position.set(0, 0.54, -2.38);
  bodyTilt.add(rp);

  // Detailed Wheels (Tire + Silver Alloy Rim + Front Steering Pivots!)
  const tireGeo = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 20);
  tireGeo.rotateZ(Math.PI / 2);
  const rimGeo = new THREE.CylinderGeometry(0.22, 0.22, 0.28, 12);
  rimGeo.rotateZ(Math.PI / 2);

  const wheels: THREE.Mesh[] = [];
  const frontWheelPivots: THREE.Group[] = [];

  const wheelSpecs: [number, number, boolean][] = [
    [-1.02, 1.46, true],
    [1.02, 1.46, true],
    [-1.02, -1.38, false],
    [1.02, -1.38, false],
  ];

  for (const [wx, wz, isFront] of wheelSpecs) {
    const pivot = new THREE.Group();
    pivot.position.set(wx, 0.36, wz);
    const wheelMesh = new THREE.Mesh(tireGeo, tireMat);
    wheelMesh.castShadow = true;
    const rim = new THREE.Mesh(rimGeo, chromeMat);
    wheelMesh.add(rim);
    pivot.add(wheelMesh);
    group.add(pivot);
    wheels.push(wheelMesh);
    if (isFront) frontWheelPivots.push(pivot);
  }

  return { group, bodyTilt, frontWheelPivots, wheels, headlights, brakeLightMat };
}

/**
 * Custom GLSL Tropical Singapore Sky Dome with Golden-Hour Horizon, Sun Disc & Night Market Twilight!
 */
export function createSkyDome(): {
  mesh: THREE.Mesh;
  uniforms: {
    uTopColor: { value: THREE.Color };
    uHorizonColor: { value: THREE.Color };
    uSunDir: { value: THREE.Vector3 };
    uSunColor: { value: THREE.Color };
    uNightFactor: { value: number };
  };
} {
  const uniforms = {
    uTopColor: { value: new THREE.Color('#1d4ed8') },
    uHorizonColor: { value: new THREE.Color('#fed7aa') },
    uSunDir: { value: new THREE.Vector3(0.55, 0.42, 0.45).normalize() },
    uSunColor: { value: new THREE.Color('#fff7ed') },
    uNightFactor: { value: 0.0 },
  };

  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms,
    vertexShader: `
      varying vec3 vWorldPos;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: `
      uniform vec3 uTopColor;
      uniform vec3 uHorizonColor;
      uniform vec3 uSunDir;
      uniform vec3 uSunColor;
      uniform float uNightFactor;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));

        // Warm golden-hour sun halo & disc
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        col += uSunColor * pow(sunDot, 16.0) * 0.45 * (1.0 - uNightFactor * 0.85);
        col += uSunColor * smoothstep(0.996, 0.999, sunDot) * (1.0 - uNightFactor);

        // City-centre night: no stars through the light pollution. Instead a sodium-orange glow on the
        // horizon fading up into a dull brown-grey, and low cloud lit from below by the city.
        if (uNightFactor > 0.0) {
          float glow = exp(-max(dir.y, 0.0) * 9.0);
          col += vec3(0.15, 0.095, 0.06) * glow * uNightFactor;
          vec2 cuv = dir.xz / (dir.y + 0.12) * 1.6;
          float cl = 0.0, amp = 0.5;
          for (int i = 0; i < 4; i++) {
            vec2 ip = floor(cuv), fp = fract(cuv);
            fp = fp * fp * (3.0 - 2.0 * fp);
            float n = mix(mix(hash(ip), hash(ip + vec2(1.0, 0.0)), fp.x), mix(hash(ip + vec2(0.0, 1.0)), hash(ip + vec2(1.0, 1.0)), fp.x), fp.y);
            cl += n * amp; amp *= 0.5; cuv *= 2.1;
          }
          float cover = smoothstep(0.42, 0.78, cl) * smoothstep(0.02, 0.2, dir.y);
          col = mix(col, vec3(0.105, 0.105, 0.115) * (0.6 + 0.5 * glow + 0.4 * (1.0 - h)) + vec3(0.05, 0.03, 0.015) * glow, cover * 0.7 * uNightFactor);
        }

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });

  const mesh = new THREE.Mesh(new THREE.SphereGeometry(220, 32, 20), mat);
  return { mesh, uniforms };
}
