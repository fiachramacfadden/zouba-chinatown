import * as THREE from 'three';
import {
  createAsphaltPbr,
  createBarkPbr,
  createHawkerFloorPbr,
  createHawkerSignTexture,
  createShophousePbr,
  createSidewalkPbr,
  createStreetSignTexture,
  createVerticalSignTexture,
} from './pbrTextures';
import {
  createSculptedHuman,
  createSculptedVehicle,
  SculptedHumanRig,
  SculptedVehicleRig,
} from './models';

export interface ColliderBox {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  label?: string;
}

export type InteractableKind =
  | 'npc'
  | 'stall'
  | 'vehicle'
  | 'seat'
  | 'landmark'
  | 'prop';

export interface InteractableEntity {
  id: string;
  kind: InteractableKind;
  name: string;
  cnName: string;
  position: THREE.Vector3;
  radius: number;
  vocabIds: string[];
  menuVocabIds?: string[];
  persona?: string;
  colorVocabId?: string;
  mesh?: THREE.Object3D;
  vehicleState?: {
    rig: SculptedVehicleRig;
    heading: number;
    speed: number;
    steerAngle: number;
    plate: string;
    colorHex: string;
    isSports?: boolean;
  };
  npcState?: {
    rig: SculptedHumanRig;
    baseYaw: number;
    handshakeTimer: number;
    greeted: boolean;
    /** Optional patrol path for living strolling locals! */
    patrol?: { a: THREE.Vector2; b: THREE.Vector2; t: number; dir: number; speed: number };
  };
  seatYaw?: number;
}

export interface TrafficCar {
  group: THREE.Group;
  waypoints: THREE.Vector2[];
  currentWp: number;
  speed: number;
  baseSpeed: number;
  wheels: THREE.Mesh[];
}

export interface SteamParticle {
  mesh: THREE.Mesh;
  origin: THREE.Vector3;
  phase: number;
  riseHeight: number;
  speed: number;
}

export interface WorldBuildResult {
  colliders: ColliderBox[];
  interactables: InteractableEntity[];
  swayingLanterns: { mesh: THREE.Object3D; phase: number }[];
  mapLandmarks: { name: string; cnName: string; x: number; z: number; color: string }[];
  maxwellRoofGroup: THREE.Group;
  ceilingFans: THREE.Object3D[];
  trafficCars: TrafficCar[];
  steamParticles: SteamParticle[];
  nightLights: THREE.PointLight[];
  beaconMaterials: THREE.MeshStandardMaterial[];
  lanternMaterial: THREE.MeshStandardMaterial;
  skyscraperWindowMats: THREE.MeshStandardMaterial[];
}

function makeSkyscraperTexture(baseHex: string, tintHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 256, 512);

  // Curtain-wall glass grid with varied lit office windows!
  for (let y = 12; y < 500; y += 18) {
    for (let x = 10; x < 246; x += 22) {
      const lit = Math.random();
      if (lit > 0.72) {
        ctx.fillStyle = '#fef3c7';
      } else if (lit > 0.45) {
        ctx.fillStyle = tintHex;
      } else {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.78)';
      }
      ctx.fillRect(x, y, 16, 11);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  return tex;
}

function makeShadowDisc(radius: number, opacity = 0.28): THREE.Mesh {
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(radius, 18),
    new THREE.MeshBasicMaterial({
      color: '#000000',
      transparent: true,
      opacity,
      depthWrite: false,
    })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.y = 0.03;
  return mesh;
}

export function buildChinatownWorld(scene: THREE.Scene): WorldBuildResult {
  const colliders: ColliderBox[] = [];
  const interactables: InteractableEntity[] = [];
  const swayingLanterns: { mesh: THREE.Object3D; phase: number }[] = [];
  const mapLandmarks: { name: string; cnName: string; x: number; z: number; color: string }[] = [];
  const ceilingFans: THREE.Object3D[] = [];
  const trafficCars: TrafficCar[] = [];
  const steamParticles: SteamParticle[] = [];
  const nightLights: THREE.PointLight[] = [];
  const beaconMaterials: THREE.MeshStandardMaterial[] = [];
  const skyscraperWindowMats: THREE.MeshStandardMaterial[] = [];

  const addBoxCollider = (cx: number, cz: number, w: number, d: number, label?: string) => {
    colliders.push({
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      label,
    });
  };

  const addSteamEmitter = (x: number, y: number, z: number, count = 4, color = '#fffbeb') => {
    for (let i = 0; i < count; i++) {
      const puff = new THREE.Mesh(
        new THREE.SphereGeometry(0.24, 8, 8),
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: 0.34,
          depthWrite: false,
        })
      );
      puff.position.set(x, y, z);
      scene.add(puff);
      steamParticles.push({
        mesh: puff,
        origin: new THREE.Vector3(
          x + (Math.random() - 0.5) * 0.4,
          y,
          z + (Math.random() - 0.5) * 0.4
        ),
        phase: (i / count) * Math.PI * 2 + Math.random(),
        riseHeight: 2.4 + Math.random() * 1.0,
        speed: 0.65 + Math.random() * 0.35,
      });
    }
  };

  // ========================
  // 1. EXPANSIVE GRANITE SIDEWALK GROUND (340m x 340m)
  // ========================
  const swPbr = createSidewalkPbr(46);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(340, 340),
    new THREE.MeshStandardMaterial({
      map: swPbr.map,
      bumpMap: swPbr.bumpMap,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // ========================
  // 2. EXPANSIVE MULTI-AVENUE SINGAPORE ROAD GRID (200m x 200m PLAYABLE!)
  // ========================
  const roadPbrEW = createAsphaltPbr(14);
  const roadMatEW = new THREE.MeshStandardMaterial({
    map: roadPbrEW.map,
    bumpMap: roadPbrEW.bumpMap,
    bumpScale: 0.06,
    roughnessMap: roadPbrEW.roughnessMap,
    roughness: 0.82,
    metalness: 0.08,
  });
  const roadPbrNS = createAsphaltPbr(14);
  const roadMatNS = new THREE.MeshStandardMaterial({
    map: roadPbrNS.map,
    bumpMap: roadPbrNS.bumpMap,
    bumpScale: 0.06,
    roughnessMap: roadPbrNS.roughnessMap,
    roughness: 0.82,
    metalness: 0.08,
  });

  const addRoad = (x: number, z: number, len: number, width: number, vertical: boolean) => {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(len, width),
      vertical ? roadMatNS : roadMatEW
    );
    mesh.rotation.x = -Math.PI / 2;
    if (vertical) mesh.rotation.z = Math.PI / 2;
    mesh.position.set(x, 0.024, z);
    mesh.receiveShadow = true;
    scene.add(mesh);
  };

  // East-West Avenues:
  addRoad(0, 2, 210, 12.5, false); // Kadayanallur St (Central Spine)
  addRoad(0, -58, 210, 12.5, false); // Sago Street / Upper Cross
  addRoad(0, 56, 210, 12.5, false); // Erskine Road / Maxwell Link
  // North-South Avenues:
  addRoad(-28, -2, 200, 12.5, true); // South Bridge Road
  addRoad(28, -2, 200, 12.5, true); // Maxwell Road
  addRoad(-84, -2, 200, 12.5, true); // New Bridge Road (Outer West)
  addRoad(84, -2, 200, 12.5, true); // Club Street / Tanjong Pagar Link (Outer East)

  const intersectionMat = new THREE.MeshStandardMaterial({
    color: '#25282e',
    roughness: 0.85,
    metalness: 0.06,
  });
  for (const ix of [-84, -28, 28, 84]) {
    for (const iz of [-58, 2, 56]) {
      const patch = new THREE.Mesh(new THREE.PlaneGeometry(12.8, 12.8), intersectionMat);
      patch.rotation.x = -Math.PI / 2;
      patch.position.set(ix, 0.032, iz);
      patch.receiveShadow = true;
      scene.add(patch);
    }
  }

  // Zebra Crosswalks + Flashing Singapore Belisha Beacons
  const addZebraCrosswalk = (cx: number, cz: number, verticalRoad: boolean, withBeacons = true) => {
    const stripeMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.65 });
    for (let i = -4; i <= 4; i++) {
      const stripe = new THREE.Mesh(
        new THREE.PlaneGeometry(verticalRoad ? 3.5 : 0.72, verticalRoad ? 0.72 : 3.5),
        stripeMat
      );
      stripe.rotation.x = -Math.PI / 2;
      stripe.position.set(
        verticalRoad ? cx : cx + i * 1.15,
        0.04,
        verticalRoad ? cz + i * 1.15 : cz
      );
      scene.add(stripe);
    }
    if (withBeacons) {
      const poleMat = new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.7, roughness: 0.35 });
      const beaconMat = new THREE.MeshStandardMaterial({
        color: '#fbbf24',
        emissive: '#f59e0b',
        emissiveIntensity: 1.0,
      });
      beaconMaterials.push(beaconMat);
      for (const offset of [-7.0, 7.0]) {
        const bx = verticalRoad ? cx + 2.5 : cx + offset;
        const bz = verticalRoad ? cz + offset : cz + 2.5;
        const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.09, 3.3, 10), poleMat);
        pole.position.set(bx, 1.65, bz);
        scene.add(pole);
        const orb = new THREE.Mesh(new THREE.SphereGeometry(0.24, 14, 12), beaconMat);
        orb.position.set(bx, 3.4, bz);
        scene.add(orb);
      }
    }
  };

  addZebraCrosswalk(0, 2, true, true);
  addZebraCrosswalk(-28, 18, false, true);
  addZebraCrosswalk(28, 18, false, true);
  addZebraCrosswalk(-28, -22, false, false);
  addZebraCrosswalk(28, -22, false, false);

  // Authentic Singapore Green LTA Street Signs + Traffic Light Gantries!
  const addStreetSignPost = (x: number, z: number, streetEn: string, streetCn: string, rotY = 0) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.075, 3.6, 8),
      new THREE.MeshStandardMaterial({ color: '#52525b', metalness: 0.75, roughness: 0.3 })
    );
    pole.position.y = 1.8;
    g.add(pole);
    const board = new THREE.Mesh(
      new THREE.BoxGeometry(2.1, 0.54, 0.06),
      new THREE.MeshStandardMaterial({ map: createStreetSignTexture(streetEn, streetCn) })
    );
    board.position.set(0, 3.35, 0);
    g.add(board);
    scene.add(g);
  };

  addStreetSignPost(-20.5, 9.2, 'KADAYANALLUR ST', '卡达耶那鲁街', 0);
  addStreetSignPost(-21.2, -5.5, 'SOUTH BRIDGE RD', '桥南路', Math.PI / 2);
  addStreetSignPost(21.2, 9.2, 'MAXWELL RD', '麦士威路', -Math.PI / 2);
  addStreetSignPost(-35.2, -5.5, 'PAGODA STREET', '宝塔街', 0);
  addStreetSignPost(35.2, -5.5, 'ANN SIANG HILL', '安详山', 0);

  // Traffic lights at main intersections
  const addTrafficLight = (x: number, z: number, rotY: number) => {
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    g.rotation.y = rotY;
    const metal = new THREE.MeshStandardMaterial({ color: '#27272a', metalness: 0.75, roughness: 0.3 });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 5.2, 10), metal);
    pole.position.y = 2.6;
    g.add(pole);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.0, 8), metal);
    arm.rotation.z = Math.PI / 2;
    arm.position.set(1.4, 5.0, 0);
    g.add(arm);
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.42, 1.15, 0.32), metal);
    housing.position.set(2.4, 4.7, 0);
    g.add(housing);
    const colors = ['#ef4444', '#f59e0b', '#22c55e'];
    colors.forEach((col, i) => {
      const lamp = new THREE.Mesh(
        new THREE.CircleGeometry(0.11, 10),
        new THREE.MeshBasicMaterial({ color: i === 2 ? col : '#1f2937' })
      );
      lamp.position.set(2.4, 5.02 - i * 0.32, 0.17);
      g.add(lamp);
    });
    scene.add(g);
  };
  addTrafficLight(-21.2, 9.6, 0);
  addTrafficLight(21.2, -5.6, Math.PI);
  addTrafficLight(-34.8, -5.6, -Math.PI / 2);
  addTrafficLight(34.8, 9.6, Math.PI / 2);

  // ========================
  // 3. DISTRICT 1: MAXWELL FOOD CENTRE (麦士威熟食中心)
  // ========================
  mapLandmarks.push({
    name: 'Maxwell Food Centre',
    cnName: '麦士威熟食中心',
    x: 0,
    z: 27,
    color: '#f59e0b',
  });

  const hfPbr = createHawkerFloorPbr();
  const hawkerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(40, 0.28, 34),
    new THREE.MeshStandardMaterial({
      map: hfPbr.map,
      bumpMap: hfPbr.bumpMap,
      bumpScale: 0.03,
      roughnessMap: hfPbr.roughnessMap,
      roughness: 0.62,
      metalness: 0.08,
    })
  );
  hawkerFloor.position.set(0, 0.14, 28);
  hawkerFloor.receiveShadow = true;
  scene.add(hawkerFloor);

  // Weathered Colonial Cream Pillars & Architraves
  const creamMat = new THREE.MeshStandardMaterial({ color: '#ece2cf', roughness: 0.72 });
  const tealSteel = new THREE.MeshStandardMaterial({
    color: '#0f766e',
    metalness: 0.45,
    roughness: 0.38,
  });

  for (const px of [-19, -9.5, 0, 9.5, 19]) {
    for (const pz of [12, 28, 44]) {
      if ((px === 0 || px === -9.5 || px === 9.5) && pz === 28) continue;
      if (px === 0 && pz === 12) continue;
      const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.48, 6.4, 14), creamMat);
      col.position.set(px, 3.3, pz);
      col.castShadow = true;
      col.receiveShadow = true;
      scene.add(col);
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.75, 1.12), tealSteel);
      plinth.position.set(px, 0.48, pz);
      scene.add(plinth);
      addBoxCollider(px, pz, 1.05, 1.05, 'maxwell-col');
    }
  }

  // Cutaway Heritage Steel-Truss Roof Group!
  const maxwellRoofGroup = new THREE.Group();
  const roofLeft = new THREE.Mesh(new THREE.BoxGeometry(42, 0.35, 18.5), tealSteel);
  roofLeft.position.set(0, 8.5, 20.0);
  roofLeft.rotation.x = 0.27;
  roofLeft.castShadow = true;
  maxwellRoofGroup.add(roofLeft);

  const roofRight = new THREE.Mesh(new THREE.BoxGeometry(42, 0.35, 18.5), tealSteel);
  roofRight.position.set(0, 8.5, 36.0);
  roofRight.rotation.x = -0.27;
  roofRight.castShadow = true;
  maxwellRoofGroup.add(roofRight);

  const skylight = new THREE.Mesh(
    new THREE.BoxGeometry(40.5, 1.1, 2.8),
    new THREE.MeshStandardMaterial({
      color: '#fef3c7',
      emissive: '#fbbf24',
      emissiveIntensity: 0.36,
    })
  );
  skylight.position.set(0, 10.6, 28);
  maxwellRoofGroup.add(skylight);

  // Spinning industrial hawker fans
  const fanMat = new THREE.MeshStandardMaterial({ color: '#334155', metalness: 0.6 });
  for (const fx of [-10, 0, 10]) {
    const fan = new THREE.Group();
    fan.position.set(fx, 6.4, 24.5);
    fan.add(new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.22, 12), fanMat));
    for (let b = 0; b < 4; b++) {
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.04, 2.3), fanMat);
      blade.rotation.y = (b * Math.PI) / 2;
      blade.position.set(Math.sin((b * Math.PI) / 2) * 1.15, 0, Math.cos((b * Math.PI) / 2) * 1.15);
      fan.add(blade);
    }
    maxwellRoofGroup.add(fan);
    ceilingFans.push(fan);
  }
  scene.add(maxwellRoofGroup);

  // Grand Maxwell Front Signboard Fascia
  const fascia = new THREE.Mesh(new THREE.BoxGeometry(40, 1.5, 0.9), creamMat);
  fascia.position.set(0, 6.5, 12);
  scene.add(fascia);

  const maxwellSignTex = createHawkerSignTexture(
    '麦士威熟食中心',
    'MAXWELL FOOD CENTRE · CHINATOWN',
    'OPEN',
    '#115e59',
    '#fef08a'
  );
  const maxwellSign = new THREE.Mesh(
    new THREE.BoxGeometry(16.5, 2.5, 0.38),
    new THREE.MeshStandardMaterial({
      map: maxwellSignTex,
      emissive: '#ffffff',
      emissiveMap: maxwellSignTex,
      emissiveIntensity: 0.32,
      roughness: 0.25,
    })
  );
  maxwellSign.position.set(0, 7.2, 11.48);
  scene.add(maxwellSign);

  const maxwellWarmLight = new THREE.PointLight('#ffedd5', 28, 44, 1.3);
  maxwellWarmLight.position.set(0, 5.8, 27);
  scene.add(maxwellWarmLight);
  nightLights.push(maxwellWarmLight);

  // --- DETAILED MAXWELL HAWKER STALLS (BACK ROW + SIDE STALLS!) ---
  const buildHawkerStall = (opts: {
    id: string;
    x: number;
    z: number;
    rotY?: number;
    cnTitle: string;
    enTitle: string;
    price: string;
    signBg: string;
    accentColor: string;
    foodStyle: 'chicken' | 'noodles' | 'kopi' | 'durian';
    vocabIds: string[];
    menuVocabIds: string[];
    persona: string;
  }) => {
    const g = new THREE.Group();
    g.position.set(opts.x, 0.28, opts.z);
    if (opts.rotY) g.rotation.y = opts.rotY;

    const steelMat = new THREE.MeshStandardMaterial({
      color: '#cbd5e1',
      metalness: 0.82,
      roughness: 0.22,
    });
    const wallMat = new THREE.MeshStandardMaterial({ color: '#f1f5f9', roughness: 0.55 });

    // Tiled kitchen back wall + brushed steel exhaust hood
    const backWall = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 4.5, 0.35),
      new THREE.MeshStandardMaterial({ color: '#292524', roughness: 0.7 })
    );
    backWall.position.set(0, 2.25, 2.0);
    g.add(backWall);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.75, 1.4), steelMat);
    hood.position.set(0, 3.25, 1.1);
    g.add(hood);

    for (const sx of [-4.1, 4.1]) {
      const sw = new THREE.Mesh(new THREE.BoxGeometry(0.4, 4.5, 4.4), wallMat);
      sw.position.set(sx, 2.25, 0);
      sw.castShadow = true;
      g.add(sw);
    }

    const topCap = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.4, 4.4), wallMat);
    topCap.position.set(0, 4.4, 0);
    g.add(topCap);

    // Warm fluorescent kitchen light strip
    const fluo = new THREE.Mesh(
      new THREE.BoxGeometry(7.0, 0.12, 0.32),
      new THREE.MeshStandardMaterial({
        color: '#fef9c3',
        emissive: '#fde047',
        emissiveIntensity: 1.1,
      })
    );
    fluo.position.set(0, 3.2, -0.7);
    g.add(fluo);

    // Lower tiled counter + stainless serving deck
    const counter = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 1.25, 1.2),
      new THREE.MeshStandardMaterial({ color: opts.accentColor, roughness: 0.35 })
    );
    counter.position.set(0, 0.62, -1.75);
    counter.castShadow = true;
    g.add(counter);

    const counterTop = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.14, 1.42), steelMat);
    counterTop.position.set(0, 1.32, -1.75);
    g.add(counterTop);

    // Glass sneeze guard showcase
    const glass = new THREE.Mesh(
      new THREE.BoxGeometry(3.8, 1.3, 0.85),
      new THREE.MeshPhysicalMaterial({
        color: '#e0f2fe',
        transparent: true,
        opacity: 0.28,
        roughness: 0.08,
        clearcoat: 1,
      })
    );
    glass.position.set(-1.8, 2.02, -1.75);
    g.add(glass);

    if (opts.foodStyle === 'chicken') {
      const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 3.4, 8), steelMat);
      rail.rotation.z = Math.PI / 2;
      rail.position.set(-1.8, 2.52, -1.75);
      g.add(rail);
      for (let i = 0; i < 4; i++) {
        const bird = new THREE.Mesh(
          new THREE.CapsuleGeometry(0.17, 0.3, 8, 12),
          new THREE.MeshStandardMaterial({
            color: i % 2 === 0 ? '#9a3412' : '#fef3c7',
            roughness: 0.25,
          })
        );
        bird.position.set(-2.9 + i * 0.72, 2.15, -1.75);
        g.add(bird);
      }
      const chopBlock = new THREE.Mesh(
        new THREE.CylinderGeometry(0.46, 0.46, 0.22, 16),
        new THREE.MeshStandardMaterial({ color: '#c99762', roughness: 0.82 })
      );
      chopBlock.position.set(1.6, 1.48, -1.75);
      g.add(chopBlock);
    } else if (opts.foodStyle === 'noodles') {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.5, 0.76, 16), steelMat);
      pot.position.set(-1.8, 1.74, -1.65);
      g.add(pot);
      for (let i = 0; i < 3; i++) {
        const bowl = new THREE.Mesh(
          new THREE.CylinderGeometry(0.26, 0.16, 0.18, 14),
          new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.22 })
        );
        bowl.position.set(0.8 + i * 0.78, 1.48, -1.75);
        g.add(bowl);
      }
    } else if (opts.foodStyle === 'kopi') {
      const boiler = new THREE.Mesh(
        new THREE.CylinderGeometry(0.44, 0.5, 0.98, 16),
        new THREE.MeshStandardMaterial({ color: '#d97706', metalness: 0.82, roughness: 0.22 })
      );
      boiler.position.set(-1.9, 1.86, -1.65);
      g.add(boiler);
      for (let i = 0; i < 4; i++) {
        const cup = new THREE.Mesh(
          new THREE.CylinderGeometry(0.14, 0.11, 0.2, 12),
          new THREE.MeshStandardMaterial({ color: '#ecfdf5', roughness: 0.2 })
        );
        cup.position.set(0.4 + i * 0.52, 1.48, -1.75);
        g.add(cup);
      }
    } else {
      for (let i = -2.6; i <= 2.6; i += 0.85) {
        const dur = new THREE.Mesh(
          new THREE.DodecahedronGeometry(0.32, 0),
          new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.72 })
        );
        dur.position.set(i, 1.65, -1.75);
        g.add(dur);
      }
    }

    // Backlit acrylic hawker lightbox with SGD price!
    const signTex = createHawkerSignTexture(opts.cnTitle, opts.enTitle, opts.price, opts.signBg);
    const sign = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 1.5, 0.3),
      new THREE.MeshStandardMaterial({
        map: signTex,
        emissive: '#ffffff',
        emissiveMap: signTex,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      })
    );
    sign.position.set(0, 3.92, -1.92);
    g.add(sign);

    scene.add(g);
    addBoxCollider(opts.x, opts.z, 8.8, 4.6, opts.id);
    if (opts.foodStyle !== 'durian') {
      addSteamEmitter(opts.x - 1.6, 2.4, opts.z - 1.5, 4);
    }

    interactables.push({
      id: opts.id,
      kind: 'stall',
      name: opts.enTitle,
      cnName: opts.cnTitle,
      position: new THREE.Vector3(opts.x, 1.5, opts.z - 3.4),
      radius: 4.5,
      vocabIds: opts.vocabIds,
      menuVocabIds: opts.menuVocabIds,
      persona: opts.persona,
      mesh: g,
    });
  };

  buildHawkerStall({
    id: 'stall-tiantian',
    x: -11.5,
    z: 40.5,
    cnTitle: '天天海南鸡饭',
    enTitle: 'Tian Tian Chicken Rice',
    price: '$5.50',
    signBg: '#1d4ed8',
    accentColor: '#1e3a8a',
    foodStyle: 'chicken',
    vocabIds: ['jifan', 'shui'],
    menuVocabIds: ['jifan', 'mian', 'shui'],
    persona: 'Famous Maxwell Hainanese Chicken Rice uncle serving fragrant rice and tender poached chicken.',
  });

  buildHawkerStall({
    id: 'stall-noodles',
    x: 0,
    z: 40.5,
    cnTitle: '真真粥品面档',
    enTitle: 'Zhen Zhen Noodles & Porridge',
    price: '$4.50',
    signBg: '#b91c1c',
    accentColor: '#7f1d1d',
    foodStyle: 'noodles',
    vocabIds: ['mian', 'jifan'],
    menuVocabIds: ['mian', 'jifan', 'cha'],
    persona: 'Bustling Maxwell noodle hawker tossing steaming bowls of wanton noodles and porridge.',
  });

  buildHawkerStall({
    id: 'stall-kopi',
    x: 11.5,
    z: 40.5,
    cnTitle: '南洋咖啡茶档',
    enTitle: 'Nanyang Kopi & Teh',
    price: '$1.80',
    signBg: '#78350f',
    accentColor: '#713f12',
    foodStyle: 'kopi',
    vocabIds: ['kafei', 'cha', 'shui'],
    menuVocabIds: ['kafei', 'cha', 'shui'],
    persona: 'Cheerful kopitiam auntie pulling aromatic Nanyang kopi and teh.',
  });

  // Outdoor Chinatown Durian Stall right beside Maxwell!
  const durianG = new THREE.Group();
  durianG.position.set(16.8, 0.28, 17.5);
  const dTable = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 1.0, 2.2),
    new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.8 })
  );
  dTable.position.y = 0.5;
  dTable.castShadow = true;
  durianG.add(dTable);
  const dCanopy = new THREE.Mesh(
    new THREE.BoxGeometry(4.9, 0.16, 2.8),
    new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.65 })
  );
  dCanopy.position.set(0, 2.95, 0);
  dCanopy.rotation.x = 0.16;
  durianG.add(dCanopy);
  for (let i = -1.5; i <= 1.5; i += 0.72) {
    const dur = new THREE.Mesh(
      new THREE.DodecahedronGeometry(0.32, 0),
      new THREE.MeshStandardMaterial({ color: '#65a30d', roughness: 0.72 })
    );
    dur.position.set(i, 1.28, 0);
    durianG.add(dur);
  }
  const dSign = new THREE.Mesh(
    new THREE.BoxGeometry(4.4, 0.96, 0.18),
    new THREE.MeshStandardMaterial({
      map: createHawkerSignTexture('猫山王榴莲', 'CHINATOWN DURIAN', '$18', '#166534'),
    })
  );
  dSign.position.set(0, 3.45, -1.2);
  durianG.add(dSign);
  scene.add(durianG);
  addBoxCollider(16.8, 17.5, 4.6, 2.6, 'stall-durian');
  interactables.push({
    id: 'stall-durian',
    kind: 'stall',
    name: 'Chinatown Durian Stall',
    cnName: '猫山王榴莲档',
    position: new THREE.Vector3(16.8, 1.4, 15.6),
    radius: 3.8,
    vocabIds: ['liulian', 'shui'],
    menuVocabIds: ['liulian', 'shui', 'cha'],
    persona: 'Lively Chinatown durian uncle selling fresh Mao Shan Wang durians (榴莲).',
    mesh: durianG,
  });

  // --- HAWKER TABLES, CHOPE TISSUE PACKS, CONDIMENTS & SEATED DINERS! ---
  const tablePositions = [
    [-11.5, 20.5],
    [-4, 20.5],
    [4, 20.5],
    [-11.5, 29],
    [-4, 29],
    [4, 29],
    [11.5, 29],
  ];
  tablePositions.forEach(([tx, tz], idx) => {
    const tGroup = new THREE.Group();
    tGroup.position.set(tx, 0.28, tz);
    tGroup.add(makeShadowDisc(1.5, 0.25));

    // Marble-top hawker table with metallic rim
    const top = new THREE.Mesh(
      new THREE.CylinderGeometry(1.18, 1.18, 0.09, 24),
      new THREE.MeshStandardMaterial({ color: '#f5f5f4', roughness: 0.28, metalness: 0.08 })
    );
    top.position.y = 0.84;
    top.castShadow = true;
    top.receiveShadow = true;
    tGroup.add(top);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(1.18, 0.04, 8, 28),
      new THREE.MeshStandardMaterial({ color: '#a1a1aa', metalness: 0.85, roughness: 0.22 })
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.84;
    tGroup.add(rim);

    const leg = new THREE.Mesh(
      new THREE.CylinderGeometry(0.12, 0.34, 0.82, 12),
      new THREE.MeshStandardMaterial({ color: '#27272a', metalness: 0.65, roughness: 0.35 })
    );
    leg.position.y = 0.41;
    tGroup.add(leg);

    // Table props: Singapore chope tissue packet, chili bottle, chopsticks, plates!
    const chili = new THREE.Mesh(
      new THREE.CylinderGeometry(0.045, 0.05, 0.2, 8),
      new THREE.MeshStandardMaterial({ color: '#dc2626', roughness: 0.3 })
    );
    chili.position.set(0.05, 0.98, 0.05);
    tGroup.add(chili);

    if (idx % 2 === 0) {
      const tissue = new THREE.Mesh(
        new THREE.BoxGeometry(0.28, 0.07, 0.16),
        new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.65 })
      );
      tissue.position.set(0.42, 0.92, -0.25);
      tissue.rotation.y = 0.45;
      tGroup.add(tissue);
    } else {
      const plate = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.2, 0.05, 14),
        new THREE.MeshStandardMaterial({ color: '#f8fafc', roughness: 0.2 })
      );
      plate.position.set(-0.35, 0.91, 0.22);
      tGroup.add(plate);
      const kopi = new THREE.Mesh(
        new THREE.CylinderGeometry(0.08, 0.065, 0.16, 10),
        new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.3 })
      );
      kopi.position.set(0.35, 0.97, 0.18);
      tGroup.add(kopi);
    }

    const stoolColor = idx % 2 === 0 ? '#dc2626' : '#1d4ed8';
    [0, Math.PI / 2, Math.PI, (3 * Math.PI) / 2].forEach((ang, sIdx) => {
      const sx = Math.cos(ang) * 1.55;
      const sz = Math.sin(ang) * 1.55;
      const sShad = makeShadowDisc(0.42, 0.24);
      sShad.position.set(sx, 0.02, sz);
      tGroup.add(sShad);

      const stool = new THREE.Mesh(
        new THREE.CylinderGeometry(0.28, 0.34, 0.5, 16),
        new THREE.MeshStandardMaterial({ color: stoolColor, roughness: 0.42 })
      );
      stool.position.set(sx, 0.25, sz);
      stool.castShadow = true;
      tGroup.add(stool);

      // Add a realistic seated diner on 2 tables so Maxwell feels alive!
      if ((idx === 1 || idx === 4) && sIdx === 1) {
        const diner = createSculptedHuman({
          jacketColor: idx === 1 ? '#0f766e' : '#7c3aed',
          shirtColor: '#f8fafc',
          pantsColor: '#1e293b',
          scale: 0.96,
        });
        diner.group.position.set(sx, 0, sz);
        diner.group.rotation.y = Math.PI;
        diner.hips.position.y = 0.56;
        diner.thighL.rotation.x = -1.48;
        diner.thighR.rotation.x = -1.48;
        diner.shinL.rotation.x = 1.42;
        diner.shinR.rotation.x = 1.42;
        diner.armL.rotation.x = -0.5;
        diner.armR.rotation.x = -0.55;
        tGroup.add(diner.group);
      }

      if (sIdx === 3) {
        interactables.push({
          id: `seat-maxwell-${idx}`,
          kind: 'seat',
          name: idx % 2 === 0 ? 'Red Hawker Stool' : 'Blue Hawker Stool',
          cnName: idx % 2 === 0 ? '红色椅子 (坐)' : '蓝色椅子 (坐)',
          position: new THREE.Vector3(tx + sx, 0.55, tz + sz),
          radius: 2.3,
          vocabIds: ['zuo', 'zhan'],
          colorVocabId: idx % 2 === 0 ? 'hong' : 'lan',
          seatYaw: 0,
        });
      }
    });

    scene.add(tGroup);
    addBoxCollider(tx, tz, 2.3, 2.3, `hawker-table-${idx}`);
  });

  // ========================
  // 4. DISTRICT 2: BUDDHA TOOTH RELIC TEMPLE (新加坡佛牙寺龙华院)
  // ========================
  mapLandmarks.push({
    name: 'Buddha Tooth Relic Temple',
    cnName: '新加坡佛牙寺',
    x: 0,
    z: -30,
    color: '#dc2626',
  });

  const templeGroup = new THREE.Group();
  templeGroup.position.set(0, 0, -30);

  const templePlaza = new THREE.Mesh(
    new THREE.BoxGeometry(40, 0.34, 42),
    new THREE.MeshStandardMaterial({ color: '#d6ccc2', roughness: 0.82 })
  );
  templePlaza.position.set(0, 0.17, 0);
  templePlaza.receiveShadow = true;
  templeGroup.add(templePlaza);

  const templeRed = new THREE.MeshStandardMaterial({ color: '#8f1d1d', roughness: 0.44 });
  const templeGold = new THREE.MeshStandardMaterial({
    color: '#f59e0b',
    metalness: 0.72,
    roughness: 0.24,
  });
  const templeRoofMat = new THREE.MeshStandardMaterial({
    color: '#3f1d0b',
    roughness: 0.45,
    metalness: 0.15,
  });
  const templeCream = new THREE.MeshStandardMaterial({ color: '#fef3c7', roughness: 0.65 });

  // Sweeping Tang-dynasty multi-tier pagoda structure
  const buildCurvedEave = (w: number, d: number, y: number) => {
    const eg = new THREE.Group();
    eg.position.set(0, y, -3);
    const main = new THREE.Mesh(new THREE.BoxGeometry(w, 0.72, d), templeRoofMat);
    main.castShadow = true;
    eg.add(main);
    const goldBand = new THREE.Mesh(new THREE.BoxGeometry(w + 0.45, 0.24, d + 0.45), templeGold);
    goldBand.position.y = -0.38;
    eg.add(goldBand);
    // Upturned curved corner eaves!
    for (const cx of [-w / 2, w / 2]) {
      for (const cz of [-d / 2, d / 2]) {
        const tip = new THREE.Mesh(new THREE.ConeGeometry(1.1, 1.5, 4), templeGold);
        tip.position.set(cx, 0.55, cz);
        tip.rotation.y = Math.PI / 4;
        eg.add(tip);
      }
    }
    templeGroup.add(eg);
  };

  const tier1 = new THREE.Mesh(new THREE.BoxGeometry(28, 8.0, 22), templeRed);
  tier1.position.set(0, 4.2, -3);
  tier1.castShadow = true;
  tier1.receiveShadow = true;
  templeGroup.add(tier1);

  for (let cx = -12; cx <= 12; cx += 4) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.5, 7.8, 14), templeRed);
    col.position.set(cx, 4.1, 9.5);
    col.castShadow = true;
    templeGroup.add(col);
  }

  buildCurvedEave(34, 27, 8.6);

  const tier2 = new THREE.Mesh(new THREE.BoxGeometry(21, 5.8, 16), templeRed);
  tier2.position.set(0, 11.8, -3);
  tier2.castShadow = true;
  templeGroup.add(tier2);
  const lattice2 = new THREE.Mesh(new THREE.BoxGeometry(21.4, 1.5, 16.4), templeCream);
  lattice2.position.set(0, 11.8, -3);
  templeGroup.add(lattice2);
  buildCurvedEave(26, 20.5, 15.0);

  const tier3 = new THREE.Mesh(new THREE.BoxGeometry(14, 4.4, 11), templeRed);
  tier3.position.set(0, 17.5, -3);
  templeGroup.add(tier3);
  buildCurvedEave(18, 14.5, 20.0);

  const topRoof = new THREE.Mesh(new THREE.ConeGeometry(10.8, 5.2, 4), templeRoofMat);
  topRoof.rotation.y = Math.PI / 4;
  topRoof.position.set(0, 22.8, -3);
  topRoof.castShadow = true;
  templeGroup.add(topRoof);

  const finial = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.72, 3.2, 14), templeGold);
  finial.position.set(0, 26.2, -3);
  templeGroup.add(finial);

  const templeSignTex = createHawkerSignTexture(
    '新加坡佛牙寺龙华院',
    'BUDDHA TOOTH RELIC TEMPLE',
    '唐代',
    '#7f1d1d',
    '#fde047'
  );
  const templeSign = new THREE.Mesh(
    new THREE.BoxGeometry(12.2, 2.4, 0.35),
    new THREE.MeshStandardMaterial({
      map: templeSignTex,
      emissive: '#ffffff',
      emissiveMap: templeSignTex,
      emissiveIntensity: 0.36,
    })
  );
  templeSign.position.set(0, 6.5, 10.0);
  templeGroup.add(templeSign);

  // Ornate bronze incense cauldron with glowing embers
  const cauldron = new THREE.Mesh(
    new THREE.CylinderGeometry(1.15, 0.82, 1.55, 18),
    new THREE.MeshStandardMaterial({ color: '#92400e', metalness: 0.78, roughness: 0.28 })
  );
  cauldron.position.set(0, 1.1, 14.5);
  cauldron.castShadow = true;
  templeGroup.add(cauldron);

  const embers = new THREE.Mesh(
    new THREE.CylinderGeometry(0.95, 0.95, 0.12, 16),
    new THREE.MeshBasicMaterial({ color: '#fb923c' })
  );
  embers.position.set(0, 1.88, 14.5);
  templeGroup.add(embers);

  const templeLight = new THREE.PointLight('#fb923c', 16, 38, 1.4);
  templeLight.position.set(0, 8, 13.5);
  templeGroup.add(templeLight);
  nightLights.push(templeLight);

  scene.add(templeGroup);
  addBoxCollider(0, -33, 29, 25, 'buddha-tooth-temple');
  addBoxCollider(0, -15.5, 2.4, 2.4, 'temple-cauldron');
  addSteamEmitter(0, 2.1, -15.5, 6, '#fef3c7');

  interactables.push({
    id: 'landmark-temple',
    kind: 'landmark',
    name: 'Buddha Tooth Relic Temple',
    cnName: '新加坡佛牙寺 (庙)',
    position: new THREE.Vector3(0, 2.0, -13.8),
    radius: 5.5,
    vocabIds: ['miao', 'hong', 'huang'],
    colorVocabId: 'hong',
    persona: 'Grand Tang-dynasty Buddhist temple across from Maxwell Food Centre in Chinatown.',
    mesh: templeGroup,
  });

  // ========================
  // 5. DISTRICT 3 & 4: 18 RICH HERITAGE PERANAKAN SHOPHOUSES (SOUTH BRIDGE, PAGODA ST & ANN SIANG HILL!)
  // ========================
  mapLandmarks.push({
    name: 'Pagoda & Smith St',
    cnName: '宝塔街 · 史密斯街',
    x: -54,
    z: -20,
    color: '#ef4444',
  });
  mapLandmarks.push({
    name: 'Ann Siang Hill',
    cnName: '安详山 · 客纳街',
    x: 54,
    z: -22,
    color: '#a855f7',
  });

  const shophouseSpecs = [
    { wall: '#a7f3d0', shutter: '#065f46', tile: '#0d9488', sign: '传统茶馆', en: 'Heritage Tea House', vocab: ['cha', 'shui'] },
    { wall: '#fde68a', shutter: '#92400e', tile: '#b45309', sign: '百年药材', en: 'TCM Herbal Hall', vocab: ['cha', 'hong'] },
    { wall: '#fecaca', shutter: '#991b1b', tile: '#dc2626', sign: '南洋丝绸', en: 'Chinatown Silk Shop', vocab: ['hong', 'huang'] },
    { wall: '#bae6fd', shutter: '#1e3a8a', tile: '#0284c7', sign: '古玩珍宝', en: 'Heritage Antiques', vocab: ['lan', 'denglong'] },
    { wall: '#fed7aa', shutter: '#7c2d12', tile: '#ea580c', sign: '牛车水点心', en: 'Smith St Dim Sum', vocab: ['mian', 'jifan'] },
    { wall: '#e9d5ff', shutter: '#581c87', tile: '#7e22ce', sign: '安详咖啡馆', en: 'Ann Siang Bistro', vocab: ['kafei', 'cha'] },
  ];

  const terracottaMat = new THREE.MeshStandardMaterial({ color: '#9a3412', roughness: 0.76 });
  const acUnitMat = new THREE.MeshStandardMaterial({ color: '#d4d4d8', roughness: 0.5, metalness: 0.35 });

  const buildShophouse = (
    x: number,
    z: number,
    facingDir: 'east' | 'west' | 'south' | 'north',
    idx: number,
    interactiveShop = false
  ) => {
    const spec = shophouseSpecs[idx % shophouseSpecs.length];
    const g = new THREE.Group();
    g.position.set(x, 0, z);
    const rotMap = { east: Math.PI / 2, west: -Math.PI / 2, south: 0, north: Math.PI };
    g.rotation.y = rotMap[facingDir];

    const pbr = createShophousePbr(spec.wall, spec.shutter, spec.tile);
    const wallMat = new THREE.MeshStandardMaterial({ color: spec.wall, roughness: 0.82 });
    const facadeMat = new THREE.MeshStandardMaterial({
      map: pbr.map,
      bumpMap: pbr.bumpMap,
      bumpScale: 0.08,
      roughness: 0.74,
    });

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(10.2, 12.2, 12.6),
      [wallMat, wallMat, wallMat, wallMat, facadeMat, wallMat]
    );
    body.position.y = 6.1;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    // 3D Projecting Five-Foot-Way Corbel Balcony + Molded Roof Eaves!
    const balcony = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.35, 1.3), creamMat);
    balcony.position.set(0, 5.9, 6.8);
    balcony.castShadow = true;
    g.add(balcony);

    // Architectural air-con compressor mounted on facade (instant Singapore realism!)
    const ac = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.62, 0.45), acUnitMat);
    ac.position.set(-3.4, 5.2, 6.55);
    g.add(ac);

    // Terracotta clay barrel roof
    const roof = new THREE.Mesh(new THREE.ConeGeometry(8.2, 3.4, 4), terracottaMat);
    roof.rotation.y = Math.PI / 4;
    roof.scale.set(0.96, 1, 1.18);
    roof.position.y = 13.9;
    roof.castShadow = true;
    g.add(roof);

    // Projecting glowing Chinatown vertical plaque
    const vTex = createVerticalSignTexture(
      spec.sign,
      idx % 2 === 0 ? '#991b1b' : '#1e3a8a',
      '#fef08a'
    );
    const vSign = new THREE.Mesh(
      new THREE.BoxGeometry(0.24, 4.2, 1.35),
      new THREE.MeshStandardMaterial({
        map: vTex,
        emissive: '#ffffff',
        emissiveMap: vTex,
        emissiveIntensity: 0.58,
      })
    );
    vSign.position.set(3.6, 8.2, 7.15);
    g.add(vSign);

    scene.add(g);
    const cw = facingDir === 'east' || facingDir === 'west' ? 12.8 : 10.4;
    const cd = facingDir === 'east' || facingDir === 'west' ? 10.4 : 12.8;
    addBoxCollider(x, z, cw, cd, `shophouse-${idx}`);

    if (interactiveShop) {
      const offX = facingDir === 'east' ? 8.2 : facingDir === 'west' ? -8.2 : 0;
      const offZ = facingDir === 'south' ? 8.2 : facingDir === 'north' ? -8.2 : 0;
      interactables.push({
        id: `shop-${x}-${z}`,
        kind: 'stall',
        name: spec.en,
        cnName: spec.sign,
        position: new THREE.Vector3(x + offX, 1.6, z + offZ),
        radius: 4.2,
        vocabIds: spec.vocab,
        menuVocabIds: ['cha', 'kafei', 'mian', 'jifan'],
        persona: `Historic Chinatown shophouse (${spec.en}).`,
        mesh: g,
      });
    }
  };

  // West Chinatown Block (South Bridge Road facing East)
  [-42, -31, -20, -9, 15, 26, 37, 48].forEach((sz, idx) => {
    buildShophouse(-43, sz, 'east', idx, idx === 4 || idx === 5);
  });
  // Parallel Pagoda St / New Bridge Road Back Row (facing West)
  [-42, -31, -20, -9, 15, 26, 37].forEach((sz, idx) => {
    buildShophouse(-67, sz, 'west', idx + 2, false);
  });

  // East Ann Siang Hill Boutique Shophouses (facing West)
  [-42, -31, -20, -9].forEach((sz, idx) => {
    buildShophouse(43, sz, 'west', idx + 3, idx === 3);
  });
  [-42, -31, -20, -9].forEach((sz, idx) => {
    buildShophouse(67, sz, 'east', idx + 1, false);
  });

  // Ann Siang Hill Outdoor Bistro Umbrellas & Patio Seating!
  for (const bz of [-16, -24, -32]) {
    const ug = new THREE.Group();
    ug.position.set(36.2, 0, bz);
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.05, 2.7, 8),
      new THREE.MeshStandardMaterial({ color: '#78350f' })
    );
    pole.position.y = 1.35;
    ug.add(pole);
    const canopy = new THREE.Mesh(
      new THREE.ConeGeometry(1.65, 0.65, 8),
      new THREE.MeshStandardMaterial({ color: bz === -24 ? '#991b1b' : '#f5f5f4', roughness: 0.7 })
    );
    canopy.position.y = 2.75;
    canopy.castShadow = true;
    ug.add(canopy);
    const tbl = new THREE.Mesh(
      new THREE.CylinderGeometry(0.65, 0.65, 0.06, 14),
      new THREE.MeshStandardMaterial({ color: '#27272a', metalness: 0.5 })
    );
    tbl.position.y = 0.8;
    ug.add(tbl);
    scene.add(ug);
  }

  // ========================
  // 6. DISTRICT 5: DUXTON PLAIN PARK (MULTI-BRANCHED RAIN TREES, PALMS & BENCHES!)
  // ========================
  mapLandmarks.push({
    name: 'Duxton Plain Park',
    cnName: '达士敦坪公园',
    x: 54,
    z: 28,
    color: '#22c55e',
  });

  const lawn = new THREE.Mesh(
    new THREE.BoxGeometry(38, 0.16, 38),
    new THREE.MeshStandardMaterial({ color: '#3f6212', roughness: 0.94 })
  );
  lawn.position.set(55, 0.08, 28);
  lawn.receiveShadow = true;
  scene.add(lawn);

  // Stone park footpath cutting diagonally
  const parkPath = new THREE.Mesh(
    new THREE.BoxGeometry(3.4, 0.18, 38),
    new THREE.MeshStandardMaterial({ color: '#d6d3d1', roughness: 0.85 })
  );
  parkPath.position.set(42, 0.09, 28);
  parkPath.receiveShadow = true;
  scene.add(parkPath);

  const barkPbr = createBarkPbr();
  const barkMat = new THREE.MeshStandardMaterial({
    map: barkPbr.map,
    bumpMap: barkPbr.bumpMap,
    bumpScale: 0.12,
    roughness: 0.92,
  });
  const leafMat1 = new THREE.MeshStandardMaterial({ color: '#15803d', roughness: 0.82 });
  const leafMat2 = new THREE.MeshStandardMaterial({ color: '#166534', roughness: 0.85 });
  const leafMat3 = new THREE.MeshStandardMaterial({ color: '#22c55e', roughness: 0.78 });

  /** Realistic multi-branched Singapore Rain Tree (Angsana / Samanea saman) */
  const buildRainTree = (x: number, z: number, id: string, interactive = false) => {
    const tg = new THREE.Group();
    tg.position.set(x, 0, z);
    tg.add(makeShadowDisc(4.2, 0.28));

    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.68, 3.6, 10), barkMat);
    trunk.position.y = 1.8;
    trunk.castShadow = true;
    tg.add(trunk);

    // 3 spreading boughs
    const branches: [number, number, number, number][] = [
      [0.45, 0.35, 1.1, 0.8],
      [-0.4, -0.35, -1.0, -0.7],
      [0.32, -0.42, 0.7, -1.1],
    ];
    branches.forEach(([rx, rz, ox, oz], bi) => {
      const b = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.32, 2.8, 8), barkMat);
      b.position.set(ox * 0.55, 4.1, oz * 0.55);
      b.rotation.set(rx, 0, rz);
      b.castShadow = true;
      tg.add(b);

      const puff = new THREE.Mesh(
        new THREE.DodecahedronGeometry(2.6, 1),
        bi === 0 ? leafMat1 : bi === 1 ? leafMat2 : leafMat3
      );
      puff.scale.set(1.45, 0.52, 1.38);
      puff.position.set(ox * 1.15, 5.4 + bi * 0.25, oz * 1.15);
      puff.castShadow = true;
      tg.add(puff);
    });

    const crown = new THREE.Mesh(new THREE.DodecahedronGeometry(3.1, 1), leafMat1);
    crown.scale.set(1.4, 0.5, 1.4);
    crown.position.y = 6.1;
    crown.castShadow = true;
    tg.add(crown);

    scene.add(tg);
    addBoxCollider(x, z, 1.3, 1.3, id);

    if (interactive) {
      interactables.push({
        id,
        kind: 'prop',
        name: 'Singapore Rain Tree',
        cnName: '大树 (树 shù)',
        position: new THREE.Vector3(x, 1.8, z),
        radius: 3.6,
        vocabIds: ['shu'],
        mesh: tg,
      });
    }
  };

  buildRainTree(48, 16, 'tree-park-1', true);
  buildRainTree(62, 24, 'tree-park-2', true);
  buildRainTree(48, 38, 'tree-park-3', false);
  buildRainTree(64, 40, 'tree-park-4', false);
  buildRainTree(-18, -11, 'tree-temple-1', true);
  buildRainTree(18, -11, 'tree-temple-2', false);
  buildRainTree(-19, 10.5, 'tree-maxwell-1', true);
  buildRainTree(37, 10.5, 'tree-corner-1', false);

  // Tropical Singapore Palm Trees lining Kadayanallur Street & Temple Plaza!
  const buildPalm = (x: number, z: number) => {
    const pg = new THREE.Group();
    pg.position.set(x, 0, z);
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.24, 5.6, 8), barkMat);
    trunk.position.y = 2.8;
    trunk.rotation.z = 0.06;
    trunk.castShadow = true;
    pg.add(trunk);
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * Math.PI * 2;
      const frond = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.6, 5), leafMat3);
      frond.scale.set(0.7, 1, 0.18);
      frond.position.set(Math.cos(ang) * 1.1, 5.6, Math.sin(ang) * 1.1);
      frond.rotation.z = -Math.PI / 2.6;
      frond.rotation.y = -ang;
      pg.add(frond);
    }
    scene.add(pg);
  };
  buildPalm(-14, -9.5);
  buildPalm(14, -9.5);
  buildPalm(37.5, 42);
  buildPalm(-36, 46);

  // Park Benches
  const buildBench = (x: number, z: number, rotY: number, id: string) => {
    const bg = new THREE.Group();
    bg.position.set(x, 0, z);
    bg.rotation.y = rotY;
    const wood = new THREE.MeshStandardMaterial({ color: '#78350f', roughness: 0.72 });
    const iron = new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.7, roughness: 0.35 });
    bg.add(makeShadowDisc(1.2, 0.22));
    const seat = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.68), wood);
    seat.position.y = 0.54;
    seat.castShadow = true;
    bg.add(seat);
    const back = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.54, 0.1), wood);
    back.position.set(0, 0.88, -0.32);
    back.rotation.x = -0.15;
    bg.add(back);
    for (const lx of [-0.95, 0.95]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.54, 0.58), iron);
      leg.position.set(lx, 0.27, 0);
      bg.add(leg);
    }
    scene.add(bg);
    addBoxCollider(x, z, 2.3, 0.9, id);
    interactables.push({
      id,
      kind: 'seat',
      name: 'Chinatown Park Bench',
      cnName: '公园长椅 (坐 zuò)',
      position: new THREE.Vector3(x, 0.6, z),
      radius: 2.6,
      vocabIds: ['zuo', 'zhan'],
      seatYaw: rotY,
      mesh: bg,
    });
  };
  buildBench(39.2, 23, -Math.PI / 2, 'bench-park-1');
  buildBench(39.2, 33, -Math.PI / 2, 'bench-park-2');
  buildBench(-13, 10.2, Math.PI, 'bench-maxwell-front');

  // ========================
  // 7. TOWERING SINGAPORE CBD SKYLINE + PINNACLE@DUXTON (ZERO EMPTY HORIZON!)
  // ========================
  const skyscraperSpecs: [number, number, number, number, number, string, string][] = [
    // [x, z, width, height, depth, baseColor, glassTint]
    // Pinnacle@Duxton inspired twin sky-bridged towers (South-East!)
    [108, 42, 18, 86, 18, '#334155', '#38bdf8'],
    [108, 70, 18, 86, 18, '#334155', '#38bdf8'],
    // Marina Bay / Raffles Place Glass CBD Towers (East & North-East!)
    [112, -18, 22, 96, 22, '#0f172a', '#0ea5e9'],
    [118, -58, 24, 112, 24, '#1e293b', '#38bdf8'],
    [82, -96, 22, 104, 22, '#0f172a', '#60a5fa'],
    [42, -104, 26, 92, 22, '#1e293b', '#93c5fd'],
    // North Chinatown Point / People's Park Complex Towers!
    [-10, -104, 34, 72, 22, '#78350f', '#fde68a'], // People's Park Complex homage!
    [-58, -102, 24, 88, 22, '#1e293b', '#38bdf8'],
    [-108, -68, 22, 94, 22, '#0f172a', '#38bdf8'],
    [-112, -18, 24, 78, 24, '#1e293b', '#60a5fa'],
    [-112, 34, 22, 84, 22, '#334155', '#38bdf8'],
    [-106, 86, 24, 74, 22, '#1e293b', '#93c5fd'],
    [-50, 96, 24, 82, 22, '#0f172a', '#38bdf8'],
    [8, 98, 26, 94, 22, '#1e293b', '#60a5fa'],
    [62, 98, 24, 88, 22, '#0f172a', '#38bdf8'],
  ];

  skyscraperSpecs.forEach(([sx, sz, w, h, d, base, tint]) => {
    const tex = makeSkyscraperTexture(base, tint);
    tex.repeat.set(1, Math.max(1, Math.round(h / 32)));
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      emissive: '#fef3c7',
      emissiveMap: tex,
      emissiveIntensity: 0.14,
      metalness: 0.72,
      roughness: 0.22,
    });
    skyscraperWindowMats.push(mat);

    const tower = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    tower.position.set(sx, h / 2, sz);
    scene.add(tower);

    // Architectural rooftop crown / helipad spire
    const crown = new THREE.Mesh(
      new THREE.BoxGeometry(w * 0.78, 3.5, d * 0.78),
      new THREE.MeshStandardMaterial({ color: '#0f172a', metalness: 0.8, roughness: 0.2 })
    );
    crown.position.set(sx, h + 1.75, sz);
    scene.add(crown);
  });

  // Iconic Pinnacle@Duxton Skybridge connecting the two SE towers!
  const skybridge = new THREE.Mesh(
    new THREE.BoxGeometry(8, 3.2, 28),
    new THREE.MeshStandardMaterial({ color: '#e2e8f0', metalness: 0.5, roughness: 0.3 })
  );
  skybridge.position.set(108, 66, 56);
  scene.add(skybridge);

  // ========================
  // 8. SWAYING GLOWING RED CHINATOWN LANTERN CANOPIES & ARCHWAY
  // ========================
  const lanternMaterial = new THREE.MeshStandardMaterial({
    color: '#ef4444',
    emissive: '#dc2626',
    emissiveIntensity: 0.9,
    roughness: 0.28,
  });
  const lanternGoldMat = new THREE.MeshStandardMaterial({
    color: '#fbbf24',
    emissive: '#f59e0b',
    emissiveIntensity: 0.38,
    metalness: 0.65,
  });

  const addLanternString = (x1: number, z1: number, x2: number, z2: number, height: number, count: number) => {
    const wire = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints([
        new THREE.Vector3(x1, height, z1),
        new THREE.Vector3(x2, height, z2),
      ]),
      new THREE.LineBasicMaterial({ color: '#292524' })
    );
    scene.add(wire);

    for (let i = 1; i <= count; i++) {
      const t = i / (count + 1);
      const lx = x1 + (x2 - x1) * t;
      const lz = z1 + (z2 - z1) * t;
      const sag = Math.sin(t * Math.PI) * 0.72;
      const lGroup = new THREE.Group();
      lGroup.position.set(lx, height - sag, lz);

      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.42, 12, 10), lanternMaterial);
      orb.scale.set(1.0, 0.85, 1.0);
      orb.position.y = -0.45;
      lGroup.add(orb);
      const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.1, 10), lanternGoldMat);
      cap.position.y = -0.1;
      lGroup.add(cap);
      const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.12, 0.45, 8), lanternGoldMat);
      tassel.position.y = -0.95;
      lGroup.add(tassel);
      scene.add(lGroup);
      swayingLanterns.push({ mesh: lGroup, phase: lx * 0.3 + lz * 0.2 + i });
    }

    const midLight = new THREE.PointLight('#f87171', 12, 24, 1.6);
    midLight.position.set((x1 + x2) / 2, height - 1.2, (z1 + z2) / 2);
    scene.add(midLight);
    nightLights.push(midLight);
  };

  addLanternString(-18, 9.5, -18, -5.5, 7.8, 5);
  addLanternString(18, 9.5, 18, -5.5, 7.8, 5);
  addLanternString(-36, 15, -20, 15, 8.0, 5);
  addLanternString(-36, -15, -20, -15, 8.0, 5);
  addLanternString(-36, -28, -20, -28, 8.0, 5);
  addLanternString(20, -16, 36, -16, 8.0, 5);

  // Interactive Hero Red Lantern Post
  const lpGroup = new THREE.Group();
  lpGroup.position.set(-20.5, 0, 12.2);
  const lpPole = new THREE.Mesh(
    new THREE.CylinderGeometry(0.12, 0.16, 4.8, 10),
    new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.7 })
  );
  lpPole.position.y = 2.4;
  lpGroup.add(lpPole);
  const heroL = new THREE.Mesh(new THREE.SphereGeometry(0.54, 14, 12), lanternMaterial);
  heroL.position.set(0, 3.6, 0.65);
  lpGroup.add(heroL);
  const lpGlow = new THREE.PointLight('#f87171', 14, 16);
  lpGlow.position.set(0, 3.6, 0.7);
  lpGroup.add(lpGlow);
  nightLights.push(lpGlow);
  scene.add(lpGroup);
  addBoxCollider(-20.5, 12.2, 0.8, 0.8, 'lantern-post');
  interactables.push({
    id: 'prop-lantern',
    kind: 'prop',
    name: 'Red Chinatown Lantern',
    cnName: '红灯笼 (灯笼)',
    position: new THREE.Vector3(-20.5, 2.2, 12.2),
    radius: 3.4,
    vocabIds: ['denglong', 'hong'],
    colorVocabId: 'hong',
    mesh: lpGroup,
  });

  // Grand Chinatown Heritage Archway (牛车水)
  const archGroup = new THREE.Group();
  archGroup.position.set(-28, 0, 10);
  for (const sx of [-7.8, 7.8]) {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.52, 8.8, 12), templeRed);
    col.position.set(sx, 4.4, 0);
    archGroup.add(col);
  }
  const archBeam = new THREE.Mesh(new THREE.BoxGeometry(17.4, 1.4, 1.3), templeRed);
  archBeam.position.set(0, 8.8, 0);
  archGroup.add(archBeam);
  const archRoof = new THREE.Mesh(new THREE.BoxGeometry(19.0, 0.72, 2.4), templeGold);
  archRoof.position.set(0, 9.8, 0);
  archGroup.add(archRoof);
  const archTex = createHawkerSignTexture('牛车水', 'CHINATOWN SINGAPORE', 'SG', '#7f1d1d', '#fde047');
  const archPlaque = new THREE.Mesh(
    new THREE.BoxGeometry(7.2, 1.55, 0.35),
    new THREE.MeshStandardMaterial({
      map: archTex,
      emissive: '#ffffff',
      emissiveMap: archTex,
      emissiveIntensity: 0.42,
    })
  );
  archPlaque.position.set(0, 8.8, 0.72);
  archGroup.add(archPlaque);
  scene.add(archGroup);
  addBoxCollider(-35.8, 10, 1.2, 1.2, 'arch-l');
  addBoxCollider(-20.2, 10, 1.2, 1.2, 'arch-r');

  // ========================
  // 9. 5 SCULPTED CLEARCOAT DRIVABLE SINGAPORE VEHICLES!
  // ========================
  const addDrivableCar = (opts: {
    id: string;
    x: number;
    z: number;
    heading: number;
    bodyColor: string;
    isTaxi: boolean;
    isSports?: boolean;
    plate: string;
    name: string;
    cnName: string;
    colorVocabId: string;
  }) => {
    const rig = createSculptedVehicle({
      bodyColor: opts.bodyColor,
      isTaxi: opts.isTaxi,
      plate: opts.plate,
    });
    rig.group.position.set(opts.x, 0, opts.z);
    rig.group.rotation.y = opts.heading;
    scene.add(rig.group);

    interactables.push({
      id: opts.id,
      kind: 'vehicle',
      name: opts.name,
      cnName: opts.cnName,
      position: new THREE.Vector3(opts.x, 1.2, opts.z),
      radius: 4.2,
      vocabIds: ['che', 'kaiche'],
      colorVocabId: opts.colorVocabId,
      mesh: rig.group,
      vehicleState: {
        rig,
        heading: opts.heading,
        speed: 0,
        steerAngle: 0,
        plate: opts.plate,
        colorHex: opts.bodyColor,
        isSports: opts.isSports,
      },
    });
  };

  addDrivableCar({
    id: 'car-blue-taxi',
    x: 10.5,
    z: 6.2,
    heading: -Math.PI / 2,
    bodyColor: '#1d4ed8',
    isTaxi: true,
    plate: 'SHC 8821A',
    name: 'ComfortDelGro Blue Taxi',
    cnName: '蓝色出租车 (车)',
    colorVocabId: 'lan',
  });

  addDrivableCar({
    id: 'car-yellow-taxi',
    x: -24.5,
    z: -16,
    heading: 0,
    bodyColor: '#eab308',
    isTaxi: true,
    plate: 'SHB 4018G',
    name: 'CityCab Yellow Taxi',
    cnName: '黄色出租车 (车)',
    colorVocabId: 'huang',
  });

  addDrivableCar({
    id: 'car-red-sports',
    x: 31.2,
    z: -18,
    heading: Math.PI,
    bodyColor: '#dc2626',
    isTaxi: false,
    isSports: true,
    plate: 'SGP 4000Z',
    name: 'Crimson Chinatown GT',
    cnName: '红色跑车 (车)',
    colorVocabId: 'hong',
  });

  addDrivableCar({
    id: 'car-emerald-sedan',
    x: 31.2,
    z: 24,
    heading: Math.PI,
    bodyColor: '#059669',
    isTaxi: false,
    plate: 'SNC 2026G',
    name: 'Emerald Executive Sedan',
    cnName: '绿色轿车 (车)',
    colorVocabId: 'lan',
  });

  // ========================
  // 10. LIVE AI TRAFFIC (SBS TRANSIT DOUBLE-DECKER BUS + CRUISING CABS!)
  // ========================
  const buildTrafficBus = (waypoints: THREE.Vector2[], baseSpeed: number) => {
    const g = new THREE.Group();
    const busGreen = new THREE.MeshPhysicalMaterial({
      color: '#16a34a',
      metalness: 0.3,
      roughness: 0.25,
      clearcoat: 0.8,
    });
    const glass = new THREE.MeshPhysicalMaterial({
      color: '#0f172a',
      metalness: 0.4,
      roughness: 0.1,
      clearcoat: 1,
    });

    const body = new THREE.Mesh(new THREE.BoxGeometry(2.45, 3.6, 8.6), busGreen);
    body.position.y = 2.25;
    body.castShadow = true;
    g.add(body);
    // Double-decker window bands
    for (const wy of [1.65, 3.05]) {
      const band = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.82, 7.6), glass);
      band.position.y = wy;
      g.add(band);
    }
    const route = new THREE.Mesh(
      new THREE.BoxGeometry(1.6, 0.42, 0.1),
      new THREE.MeshStandardMaterial({
        map: createHawkerSignTexture('80 · 牛车水', 'SBS TRANSIT', 'SG', '#14532d', '#fde047'),
        emissive: '#ffffff',
        emissiveIntensity: 0.35,
      })
    );
    route.position.set(0, 3.72, 4.34);
    g.add(route);

    const wheels: THREE.Mesh[] = [];
    const wg = new THREE.CylinderGeometry(0.45, 0.45, 0.3, 14);
    wg.rotateZ(Math.PI / 2);
    const wm = new THREE.MeshStandardMaterial({ color: '#18181b' });
    for (const [wx, wz] of [
      [-1.2, 2.7],
      [1.2, 2.7],
      [-1.2, -2.7],
      [1.2, -2.7],
    ]) {
      const wh = new THREE.Mesh(wg, wm);
      wh.position.set(wx, 0.45, wz);
      g.add(wh);
      wheels.push(wh);
    }

    g.position.set(waypoints[0].x, 0, waypoints[0].y);
    scene.add(g);
    trafficCars.push({ group: g, waypoints, currentWp: 1, speed: baseSpeed, baseSpeed, wheels });
  };

  buildTrafficBus(
    [
      new THREE.Vector2(-25, 53),
      new THREE.Vector2(25, 53),
      new THREE.Vector2(25, -55),
      new THREE.Vector2(-25, -55),
    ],
    6.4
  );

  // Live sculpted cruising Grab/Taxi sedan on Kadayanallur St!
  const cruisingCab = createSculptedVehicle({
    bodyColor: '#0284c7',
    isTaxi: true,
    plate: 'SHD 9912E',
  });
  cruisingCab.group.position.set(25, 0, -1.2);
  scene.add(cruisingCab.group);
  trafficCars.push({
    group: cruisingCab.group,
    waypoints: [
      new THREE.Vector2(25, -1.2),
      new THREE.Vector2(-25, -1.2),
      new THREE.Vector2(-25, -55),
      new THREE.Vector2(25, -55),
    ],
    currentWp: 1,
    speed: 7.5,
    baseSpeed: 7.5,
    wheels: cruisingCab.wheels,
  });

  // ========================
  // 11. 10 SCULPTED LIVING CHINATOWN LOCALS (STROLLING + HAWKERS + GUIDES!)
  // ========================
  const addLocalNpc = (opts: {
    id: string;
    x: number;
    z: number;
    yaw: number;
    name: string;
    cnName: string;
    jacketColor: string;
    shirtColor: string;
    pantsColor: string;
    hasApron?: boolean;
    hasSunglasses?: boolean;
    isMonkRobe?: boolean;
    vocabIds: string[];
    persona: string;
    patrolTo?: [number, number];
  }) => {
    const rig = createSculptedHuman({
      jacketColor: opts.jacketColor,
      shirtColor: opts.shirtColor,
      pantsColor: opts.pantsColor,
      hasApron: opts.hasApron,
      hasSunglasses: opts.hasSunglasses,
      isMonkRobe: opts.isMonkRobe,
    });
    rig.group.position.set(opts.x, 0, opts.z);
    rig.group.rotation.y = opts.yaw;
    scene.add(rig.group);

    if (!opts.patrolTo) {
      addBoxCollider(opts.x, opts.z, 0.75, 0.75, opts.id);
    }

    interactables.push({
      id: opts.id,
      kind: 'npc',
      name: opts.name,
      cnName: opts.cnName,
      position: new THREE.Vector3(opts.x, 1.7, opts.z),
      radius: 3.3,
      vocabIds: opts.vocabIds,
      persona: opts.persona,
      mesh: rig.group,
      npcState: {
        rig,
        baseYaw: opts.yaw,
        handshakeTimer: 0,
        greeted: false,
        patrol: opts.patrolTo
          ? {
              a: new THREE.Vector2(opts.x, opts.z),
              b: new THREE.Vector2(opts.patrolTo[0], opts.patrolTo[1]),
              t: 0,
              dir: 1,
              speed: 0.14,
            }
          : undefined,
      },
    });
  };

  addLocalNpc({
    id: 'npc-uncle-tan',
    x: 13.8,
    z: 9.8,
    yaw: Math.PI,
    name: 'Uncle Tan (Taxi Driver)',
    cnName: '陈师傅',
    jacketColor: '#1d4ed8',
    shirtColor: '#e0f2fe',
    pantsColor: '#1e293b',
    hasSunglasses: true,
    vocabIds: ['nihao', 'woshou', 'che'],
    persona: 'Veteran Singapore taxi driver Uncle Tan standing beside his ComfortDelGro cab.',
  });

  addLocalNpc({
    id: 'npc-uncle-lin',
    x: -11.5,
    z: 37.3,
    yaw: Math.PI,
    name: 'Uncle Lin (Chicken Rice)',
    cnName: '林叔叔',
    jacketColor: '#f8fafc',
    shirtColor: '#f8fafc',
    pantsColor: '#334155',
    hasApron: true,
    vocabIds: ['nihao', 'woshou', 'jifan'],
    persona: 'Friendly Maxwell Food Centre chicken rice uncle.',
  });

  addLocalNpc({
    id: 'npc-boss-ahseng',
    x: 0,
    z: 37.3,
    yaw: Math.PI,
    name: 'Boss Ah Seng (Noodles)',
    cnName: '阿成老板',
    jacketColor: '#dc2626',
    shirtColor: '#ffffff',
    pantsColor: '#1e293b',
    hasApron: true,
    vocabIds: ['nihao', 'woshou', 'mian'],
    persona: 'Energetic Maxwell noodle stall boss.',
  });

  addLocalNpc({
    id: 'npc-auntie-mei',
    x: 11.5,
    z: 37.3,
    yaw: Math.PI,
    name: 'Auntie Mei (Kopi Stall)',
    cnName: '美阿姨',
    jacketColor: '#be185d',
    shirtColor: '#fce7f3',
    pantsColor: '#1f2937',
    hasApron: true,
    vocabIds: ['nihao', 'woshou', 'kafei', 'cha'],
    persona: 'Warm Maxwell kopitiam auntie serving rich Nanyang kopi.',
  });

  addLocalNpc({
    id: 'npc-master-wu',
    x: 3.8,
    z: -12.6,
    yaw: 0,
    name: 'Master Wu (Temple Guide)',
    cnName: '吴师傅',
    jacketColor: '#d97706',
    shirtColor: '#fef3c7',
    pantsColor: '#78350f',
    isMonkRobe: true,
    vocabIds: ['nihao', 'woshou', 'miao'],
    persona: 'Serene guide at Buddha Tooth Relic Temple.',
  });

  addLocalNpc({
    id: 'npc-auntie-ling',
    x: -36.0,
    z: 16.0,
    yaw: Math.PI / 2,
    name: 'Auntie Ling (Tea House)',
    cnName: '玲姐',
    jacketColor: '#059669',
    shirtColor: '#ecfdf5',
    pantsColor: '#1c1917',
    vocabIds: ['nihao', 'woshou', 'cha'],
    persona: 'Graceful owner of Heritage Tea House on South Bridge Road.',
  });

  // Strolling Chinatown Locals (brings the sidewalk to life like GTA!)
  addLocalNpc({
    id: 'npc-kai',
    x: 38.5,
    z: 14,
    yaw: 0,
    name: 'Kai (Local Runner)',
    cnName: '阿凯',
    jacketColor: '#0ea5e9',
    shirtColor: '#ffffff',
    pantsColor: '#0f172a',
    vocabIds: ['nihao', 'woshou', 'pao', 'shu'],
    persona: 'Friendly Singaporean runner strolling by Duxton Plain Park.',
    patrolTo: [38.5, 42],
  });

  addLocalNpc({
    id: 'npc-xiaofang',
    x: -35.8,
    z: -12,
    yaw: Math.PI,
    name: 'Xiao Fang (Photographer)',
    cnName: '小芳',
    jacketColor: '#e11d48',
    shirtColor: '#fff1f2',
    pantsColor: '#27272a',
    vocabIds: ['nihao', 'woshou', 'denglong', 'hong'],
    persona: 'Street photographer shooting Chinatown shophouses and lanterns.',
    patrolTo: [-35.8, -36],
  });

  addLocalNpc({
    id: 'npc-wei',
    x: 35.8,
    z: -12,
    yaw: Math.PI,
    name: 'Wei Ming (Ann Siang Barista)',
    cnName: '伟明',
    jacketColor: '#4c1d95',
    shirtColor: '#ede9fe',
    pantsColor: '#18181b',
    hasSunglasses: true,
    vocabIds: ['nihao', 'woshou', 'kafei'],
    persona: 'Stylish coffee roaster hanging out along Ann Siang Hill.',
    patrolTo: [35.8, -34],
  });

  // ========================
  // 12. VINTAGE SINGAPORE STREET LAMPS
  // ========================
  const lampPoleMat = new THREE.MeshStandardMaterial({ color: '#18181b', metalness: 0.78, roughness: 0.28 });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: '#fef3c7',
    emissive: '#fde68a',
    emissiveIntensity: 1.0,
  });
  for (const [lx, lz] of [
    [-19, 9.2],
    [19, 9.2],
    [-19, -5.2],
    [19, -5.2],
    [-21, 28],
    [21, 28],
    [-21, -28],
    [21, -28],
    [35.5, 9.2],
    [-35.5, 9.2],
  ]) {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.14, 5.8, 10), lampPoleMat);
    pole.position.set(lx, 2.9, lz);
    pole.castShadow = true;
    scene.add(pole);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 10), lampBulbMat);
    bulb.position.set(lx, 5.9, lz);
    scene.add(bulb);
  }

  return {
    colliders,
    interactables,
    swayingLanterns,
    mapLandmarks,
    maxwellRoofGroup,
    ceilingFans,
    trafficCars,
    steamParticles,
    nightLights,
    beaconMaterials,
    lanternMaterial,
    skyscraperWindowMats,
  };
}
