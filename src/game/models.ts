import * as THREE from 'three';
import { createPlateTexture } from './pbrTextures';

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
    /** Dusk (0..1): the horizon turns to uHorizonSun toward the set sun and thin cloud catches its light. */
    uDusk: { value: number };
    uHorizonSun: { value: THREE.Color };
  };
} {
  const uniforms = {
    uTopColor: { value: new THREE.Color('#1d4ed8') },
    uHorizonColor: { value: new THREE.Color('#fed7aa') },
    uSunDir: { value: new THREE.Vector3(0.55, 0.42, 0.45).normalize() },
    uSunColor: { value: new THREE.Color('#fff7ed') },
    uNightFactor: { value: 0.0 },
    uDusk: { value: 0.0 },
    uHorizonSun: { value: new THREE.Color('#f0a26c') },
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
      uniform float uDusk;
      uniform vec3 uHorizonSun;
      varying vec3 vWorldPos;

      float hash(vec2 p) {
        return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
      }

      void main() {
        vec3 dir = normalize(vWorldPos);
        float h = clamp(dir.y, 0.0, 1.0);
        vec3 col = mix(uHorizonColor, uTopColor, pow(h, 0.55));
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        if (uDusk > 0.0) {
          // Blue hour. The twilight arch: the horizon under the set sun is peach, passing through a pale
          // band into the blue; the far side of the sky is the earth's shadow, a dull violet-blue.
          vec2 sa = normalize(uSunDir.xz);
          float toward = dot(normalize(dir.xz + vec2(1e-5)), sa) * 0.5 + 0.5;
          float arch = pow(toward, 1.5);
          vec3 hz = mix(uHorizonColor, uHorizonSun, arch);
          vec3 mid = mix(uTopColor * 1.25, vec3(0.62, 0.70, 0.86), arch * 0.8);
          vec3 dk = h < 0.16 ? mix(hz, mid, smoothstep(0.0, 0.16, h)) : mix(mid, uTopColor, pow(smoothstep(0.16, 0.95, h), 0.7));
          dk += uSunColor * pow(sunDot, 10.0) * 0.5 * exp(-h * 5.0);
          // thin streaks of cloud low in the sky: dark against the bright arch, faintly pink on their lit edge
          vec2 suv = vec2(atan(dir.z, dir.x) * 2.2, h * 26.0);
          float cs = 0.0, ca = 0.5;
          for (int i = 0; i < 4; i++) {
            vec2 ip = floor(suv), fp = fract(suv);
            fp = fp * fp * (3.0 - 2.0 * fp);
            cs += mix(mix(hash(ip), hash(ip + vec2(1.0, 0.0)), fp.x), mix(hash(ip + vec2(0.0, 1.0)), hash(ip + vec2(1.0, 1.0)), fp.x), fp.y) * ca;
            ca *= 0.5; suv *= vec2(2.0, 2.3);
          }
          float streak = smoothstep(0.5, 0.74, cs) * smoothstep(0.015, 0.07, h) * (1.0 - smoothstep(0.2, 0.42, h));
          vec3 cc = mix(vec3(0.16, 0.19, 0.30), vec3(0.80, 0.46, 0.38), arch * smoothstep(0.62, 0.9, cs));
          dk = mix(dk, cc, streak * 0.75);
          col = mix(col, dk, uDusk);
        } else {
          // Warm golden-hour sun halo & disc
          col += uSunColor * pow(sunDot, 16.0) * 0.45 * (1.0 - uNightFactor * 0.85);
          col += uSunColor * smoothstep(0.996, 0.999, sunDot) * (1.0 - uNightFactor);
        }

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
