import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { createSkyDome } from './models';
import { createPlateTexture } from './pbrTextures';
import {
  CHINATOWN_SPOTS,
  ChinatownSpot,
  getChinatownZone,
  gpsToLocalXZ,
  localXZToGps,
  SOUTH_BRIDGE_YAW,
} from './chinatownGps';
import {
  buildPhotorealisticSingapore,
  PolylineStrollerPath,
  PolylineTrafficPath,
  samplePolyline,
  SingaporeCityResult,
} from './singaporeWorld';

export type CameraMode = 'third-person' | 'gta-top';
export type TimeOfDay = 'day' | 'night';

export interface MovementLocks {
  canWalk: boolean;
  canRun: boolean;
  canDrive: boolean;
}

export interface LiveSpotInstance {
  spot: ChinatownSpot;
  position: THREE.Vector3;
  mesh?: THREE.Object3D;
  marker?: THREE.Mesh;
  mixer?: THREE.AnimationMixer;
  vehicleState?: {
    group: THREE.Group;
    heading: number;
    speed: number;
    wheels: THREE.Object3D[];
    headlights: THREE.SpotLight[];
  };
}

interface AmbientStroller {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  path: PolylineStrollerPath;
  dist: number;
  dir: 1 | -1;
}

interface AmbientTrafficVehicle {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  path: PolylineTrafficPath;
  dist: number;
}

export interface HudTelemetry {
  x: number;
  z: number;
  lat: number;
  lng: number;
  yaw: number;
  speedKmh: number;
  rpmRatio: number;
  isDriving: boolean;
  drivingVehicleName: string | null;
  drivingVehicleId: string | null;
  isSitting: boolean;
  cameraMode: CameraMode;
  timeOfDay: TimeOfDay;
  tilesLoaded: boolean;
  nearest: {
    id: string;
    kind: ChinatownSpot['kind'];
    name: string;
    cnName: string;
    vocabIds: string[];
    menuVocabIds?: string[];
    persona?: string;
    colorVocabId?: string;
    lat: number;
    lng: number;
    distance: number;
  } | null;
  vehicles: { id: string; lat: number; lng: number; color: string }[];
  zoneName: string;
  zoneCn: string;
}

export interface GameEngineCallbacks {
  onTelemetry: (t: HudTelemetry) => void;
  onInteractRequest: (spot: ChinatownSpot) => void;
  onBlockedAction: (action: 'walk' | 'run' | 'drive') => void;
}

const OUTFIT_PALETTES: { top: string; bottom: string; shoes: string }[] = [
  { top: '#27272a', bottom: '#1e3a5f', shoes: '#e4e4e7' },
  { top: '#dbeafe', bottom: '#1e293b', shoes: '#18181b' },
  { top: '#7f1d1d', bottom: '#292524', shoes: '#44403c' },
  { top: '#14532d', bottom: '#334155', shoes: '#f5f5f4' },
  { top: '#f8fafc', bottom: '#2563eb', shoes: '#e2e8f0' },
  { top: '#1e3a8a', bottom: '#78716c', shoes: '#27272a' },
  { top: '#a16207', bottom: '#1e293b', shoes: '#f8fafc' },
  { top: '#3f3f46', bottom: '#1d4ed8', shoes: '#d4d4d8' },
];

function sanitizeRootMotionClip(clip: THREE.AnimationClip): THREE.AnimationClip {
  const cloned = clip.clone();
  for (const track of cloned.tracks) {
    if (track.name.endsWith('Hips.position')) {
      const vals = track.values;
      for (let i = 0; i < vals.length; i += 3) {
        vals[i] = 0;
        vals[i + 2] = 0;
      }
    }
  }
  return cloned;
}

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private sunTarget = new THREE.Object3D();
  private skyDome: ReturnType<typeof createSkyDome>;
  private dayHdrTexture: THREE.Texture | null = null;
  private city: SingaporeCityResult;

  private dracoLoader: DRACOLoader;
  private gltfLoader: GLTFLoader;

  private playerRoot = new THREE.Group();
  private playerMixer: THREE.AnimationMixer | null = null;
  private idleAction: THREE.AnimationAction | null = null;
  private walkAction: THREE.AnimationAction | null = null;
  private runAction: THREE.AnimationAction | null = null;
  private activeLocoState: 'idle' | 'walk' | 'run' = 'idle';

  private playerPos: THREE.Vector3;
  private playerYaw = SOUTH_BRIDGE_YAW;
  private currentMoveSpeed = 0;

  private spots: LiveSpotInstance[] = [];
  private ambientMixers: THREE.AnimationMixer[] = [];
  private strollers: AmbientStroller[] = [];
  private trafficVehicles: AmbientTrafficVehicle[] = [];

  private isSitting = false;
  private activeVehicle: LiveSpotInstance | null = null;
  private cameraMode: CameraMode = 'third-person';
  private timeOfDay: TimeOfDay = 'day';
  private locks: MovementLocks = { canWalk: true, canRun: true, canDrive: true };
  private inputPaused = false;

  private camYawOffset = 0;
  private camPitchOffset = 0.0;
  private isDraggingCam = false;
  private lastDragX = 0;
  private lastDragY = 0;
  private cameraInitialized = false;

  private nearestSpot: LiveSpotInstance | null = null;
  private keys = new Set<string>();
  private lastBlockedNotice = 0;

  private rafId = 0;
  private clock = new THREE.Clock();
  private lastHudEmit = 0;
  private callbacks: GameEngineCallbacks;

  constructor(container: HTMLElement, callbacks: GameEngineCallbacks) {
    this.container = container;
    this.callbacks = callbacks;

    // Spawn on South Bridge Road granite/red-brick sidewalk right between Maxwell MRT & Buddha Tooth Relic Temple!
    this.playerPos = new THREE.Vector3(-9.5, 0.12, 4.5);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#9ec5e8');
    // GTA V warm tropical atmospheric aerial perspective haze
    this.scene.fog = new THREE.FogExp2('#cddbe8', 0.00105);

    this.skyDome = createSkyDome();
    this.skyDome.mesh.scale.setScalar(10);
    this.skyDome.mesh.visible = false;
    this.scene.add(this.skyDome.mesh);

    this.loadDaytimeHdriSky();

    this.camera = new THREE.PerspectiveCamera(
      48,
      container.clientWidth / container.clientHeight,
      0.25,
      2400
    );

    // GTA V Post-Processing Pipeline (RenderPass + Subtle High-Threshold Sunlit Bloom + ACES OutputPass!)
    this.composer = new EffectComposer(this.renderer);
    const renderPass = new RenderPass(this.scene, this.camera);
    this.composer.addPass(renderPass);
    this.bloomPass = new UnrealBloomPass(
      new THREE.Vector2(container.clientWidth, container.clientHeight),
      0.2,  // Subtle realistic sunlit bloom (never blurry!)
      0.42,
      0.88  // Only bright sky clouds, chrome & specular car highlights bloom
    );
    this.composer.addPass(this.bloomPass);
    this.composer.addPass(new OutputPass());

    // Bright equatorial Singapore sunlight + cool blue sky hemisphere fill
    this.hemiLight = new THREE.HemisphereLight('#e0f2fe', '#78716c', 0.95);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight('#fff8eb', 3.05);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(4096, 4096);
    this.sunLight.shadow.camera.near = 5;
    this.sunLight.shadow.camera.far = 280;
    const shadowHalf = 66;
    this.sunLight.shadow.camera.left = -shadowHalf;
    this.sunLight.shadow.camera.right = shadowHalf;
    this.sunLight.shadow.camera.top = shadowHalf;
    this.sunLight.shadow.camera.bottom = -shadowHalf;
    this.sunLight.shadow.bias = -0.00035;
    this.sunLight.shadow.normalBias = 0.02;
    this.scene.add(this.sunTarget);
    this.sunLight.target = this.sunTarget;
    this.scene.add(this.sunLight);
    this.updateSunShadowFollow();

    this.city = buildPhotorealisticSingapore(this.scene);

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('/draco/');
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);

    const pShadow = this.makeSoftShadow(1.05, 1.05, 0.56);
    pShadow.position.y = 0.015;
    this.playerRoot.add(pShadow);
    this.playerRoot.position.copy(this.playerPos);
    this.playerRoot.rotation.y = this.playerYaw;
    this.scene.add(this.playerRoot);

    this.initSpotAnchors();
    this.loadHumanAndVehicleAssets();

    window.addEventListener('resize', this.handleResize);
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);

    this.animate();
  }

  private loadDaytimeHdriSky() {
    const rgbe = new RGBELoader();
    rgbe.load(
      '/textures/sky_day.hdr',
      (hdrTex) => {
        hdrTex.mapping = THREE.EquirectangularReflectionMapping;

        // Render HDRI into a clean horizon-masked sky dome so lower-hemisphere European pine trees never show on the horizon!
        const pmrem = new THREE.PMREMGenerator(this.renderer);
        pmrem.compileEquirectangularShader();
        const envRT = pmrem.fromEquirectangular(hdrTex);
        this.scene.environment = envRT.texture;
        this.scene.environmentIntensity = 0.88;
        pmrem.dispose();

        // Build clean equirectangular sky dome blending HDRI clouds above horizon into warm tropical haze at horizon!
        const skyMat = new THREE.ShaderMaterial({
          side: THREE.BackSide,
          depthWrite: false,
          uniforms: {
            uHdr: { value: hdrTex },
            uHaze: { value: new THREE.Color('#cddbe8') },
          },
          vertexShader: `
            varying vec3 vDir;
            void main() {
              vDir = normalize(position);
              gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
            }
          `,
          fragmentShader: `
            uniform sampler2D uHdr;
            uniform vec3 uHaze;
            varying vec3 vDir;
            void main() {
              vec3 d = normalize(vDir);
              float u = atan(d.z, d.x) / (2.0 * 3.14159265) + 0.5;
              float clampedY = max(d.y, 0.27);
              float v = asin(clamp(clampedY, -1.0, 1.0)) / 3.14159265 + 0.5;
              vec3 hdrCol = texture2D(uHdr, vec2(u, v)).rgb;
              // Softly tone-compress raw HDR sky highlights & blend horizon cleanly into city haze
              hdrCol = hdrCol / (hdrCol + vec3(0.85)) * 1.65;
              float horizonFade = smoothstep(0.04, 0.28, d.y);
              vec3 finalCol = mix(uHaze, hdrCol, horizonFade);
              gl_FragColor = vec4(finalCol, 1.0);
            }
          `,
        });
        const hdrSkyMesh = new THREE.Mesh(new THREE.SphereGeometry(2100, 40, 24), skyMat);
        this.scene.add(hdrSkyMesh);
        this.dayHdrTexture = hdrTex;
      },
      undefined,
      () => {
        this.skyDome.mesh.visible = true;
      }
    );
  }

  private updateSunShadowFollow() {
    const snap = 2.0;
    const cx = Math.round(this.playerPos.x / snap) * snap;
    const cz = Math.round(this.playerPos.z / snap) * snap;
    this.sunTarget.position.set(cx, 0, cz);
    this.sunLight.position.set(cx + 64, 108, cz - 48);
  }

  private makeSoftShadow(w: number, d: number, opacity = 0.6): THREE.Mesh {
    const sc = document.createElement('canvas');
    sc.width = 128;
    sc.height = 128;
    const sctx = sc.getContext('2d')!;
    const grad = sctx.createRadialGradient(64, 64, 8, 64, 64, 60);
    grad.addColorStop(0, `rgba(0,0,0,${opacity})`);
    grad.addColorStop(0.65, `rgba(0,0,0,${opacity * 0.38})`);
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    sctx.fillStyle = grad;
    sctx.fillRect(0, 0, 128, 128);
    const tex = new THREE.CanvasTexture(sc);
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.04;
    return mesh;
  }

  private initSpotAnchors() {
    for (const spot of CHINATOWN_SPOTS) {
      const { x, z } = gpsToLocalXZ(spot.lat, spot.lng);
      const y = spot.kind === 'vehicle' ? 0.04 : 0.12;
      const pos = new THREE.Vector3(x, y, z);

      const color =
        spot.kind === 'stall'
          ? '#facc15'
          : spot.kind === 'vehicle'
            ? '#38bdf8'
            : spot.kind === 'npc'
              ? '#4ade80'
              : '#f97316';

      const ringGeo = new THREE.RingGeometry(0.65, 0.82, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const marker = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({
          color,
          transparent: true,
          opacity: spot.kind === 'vehicle' ? 0.0 : 0.42,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      marker.position.set(x, y + 0.025, z);
      this.scene.add(marker);

      this.spots.push({ spot, position: pos, marker });
    }
  }

  private applyCasualOutfit(humanRoot: THREE.Object3D, paletteIdx: number) {
    const pal = OUTFIT_PALETTES[paletteIdx % OUTFIT_PALETTES.length];
    let headBone: THREE.Object3D | null = null;

    humanRoot.traverse((obj: any) => {
      if (obj.name === 'Head') headBone = obj;
      if (!obj.isMesh) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.frustumCulled = false;

      if (obj.material) {
        const mName = (obj.material.name || '').toLowerCase();
        if (mName.includes('headwear') || mName.includes('beard')) {
          obj.visible = false;
          return;
        }
        if (mName.includes('outfit_top')) {
          obj.material = obj.material.clone();
          obj.material.color.set(pal.top);
        } else if (mName.includes('outfit_bottom')) {
          obj.material = obj.material.clone();
          obj.material.color.set(pal.bottom);
        } else if (mName.includes('footwear')) {
          obj.material = obj.material.clone();
          obj.material.color.set(pal.shoes);
        }
      }
    });

    // Attach natural short dark hair cap to Head bone so characters never look bald!
    void headBone;
  }

  private async loadHumanAndVehicleAssets() {
    const loadGltf = (url: string) =>
      new Promise<any>((resolve, reject) => this.gltfLoader.load(url, resolve, undefined, reject));

    try {
      const [maleGltf, femaleGltf, idleGltf, walkGltf, jogGltf, talkGltf] = await Promise.all([
        loadGltf('/models/player_male.glb'),
        loadGltf('/models/ped_female.glb'),
        loadGltf('/models/anims/m_idle.glb'),
        loadGltf('/models/anims/m_walk.glb'),
        loadGltf('/models/anims/m_jog.glb'),
        loadGltf('/models/anims/m_talk.glb'),
      ]);

      const clipMaleIdle = sanitizeRootMotionClip(idleGltf.animations[0]);
      const clipMaleWalk = sanitizeRootMotionClip(walkGltf.animations[0]);
      const clipMaleRun = sanitizeRootMotionClip(jogGltf.animations[0]);
      const clipMaleTalk = sanitizeRootMotionClip(talkGltf.animations[0]);

      const femAnims = femaleGltf.animations as THREE.AnimationClip[];
      const clipFemIdle = femAnims.find((a) => a.name === 'Idle') || femAnims[0];
      const clipFemWalk = femAnims.find((a) => a.name === 'Walking') || femAnims[0];

      const femTeeColors = ['#be123c', '#0369a1', '#f1f5f9', '#15803d', '#4338ca', '#c2410c'];
      const prepareFemaleClone = (idx: number) => {
        const clone = SkeletonUtils.clone(femaleGltf.scene);
        clone.updateMatrixWorld(true);
        const box = new THREE.Box3().setFromObject(clone);
        const rawH = Math.max(0.1, box.max.y - box.min.y);
        clone.scale.multiplyScalar(1.68 / rawH);
        clone.traverse((obj: any) => {
          if (!obj.isMesh) return;
          obj.castShadow = true;
          obj.receiveShadow = true;
          obj.frustumCulled = false;
          const mn = (obj.material?.name || '').toLowerCase();
          if (mn.includes('t-shirt')) {
            obj.material = obj.material.clone();
            obj.material.color.set(femTeeColors[idx % femTeeColors.length]);
          }
        });
        return clone;
      };

      // Player Character
      const playerModel = SkeletonUtils.clone(maleGltf.scene);
      playerModel.scale.setScalar(0.95);
      this.applyCasualOutfit(playerModel, 0);
      this.playerRoot.add(playerModel);

      this.playerMixer = new THREE.AnimationMixer(playerModel);
      this.idleAction = this.playerMixer.clipAction(clipMaleIdle);
      this.walkAction = this.playerMixer.clipAction(clipMaleWalk);
      this.runAction = this.playerMixer.clipAction(clipMaleRun);

      this.idleAction.play();
      this.walkAction.play();
      this.runAction.play();
      this.idleAction.setEffectiveWeight(1);
      this.walkAction.setEffectiveWeight(0);
      this.runAction.setEffectiveWeight(0);

      // Interactive Locals
      for (const inst of this.spots) {
        if (inst.spot.kind !== 'npc') continue;
        if (inst.spot.isFemaleNpc) {
          const clone = prepareFemaleClone(inst.spot.outfitIndex ?? 1);
          clone.position.copy(inst.position);
          clone.rotation.y = inst.spot.heading ?? 0;
          clone.add(this.makeSoftShadow(0.95, 0.95, 0.5));
          this.scene.add(clone);
          inst.mesh = clone;
          if (clipFemIdle) {
            const mx = new THREE.AnimationMixer(clone);
            mx.clipAction(clipFemIdle).play();
            this.ambientMixers.push(mx);
          }
        } else {
          const npcClone = SkeletonUtils.clone(maleGltf.scene);
          npcClone.scale.setScalar(0.94);
          this.applyCasualOutfit(npcClone, inst.spot.outfitIndex ?? 1);
          npcClone.position.copy(inst.position);
          npcClone.rotation.y = inst.spot.heading ?? 0;
          npcClone.add(this.makeSoftShadow(1.0, 1.0, 0.5));
          this.scene.add(npcClone);
          inst.mesh = npcClone;

          const mx = new THREE.AnimationMixer(npcClone);
          mx.clipAction(inst.spot.id === 'npc-uncle-tan' ? clipMaleTalk : clipMaleIdle).play();
          this.ambientMixers.push(mx);
        }
      }

      // Conversing Sidewalk Pairs
      this.city.chatPairs.forEach((pair, pIdx) => {
        const humanA = SkeletonUtils.clone(maleGltf.scene);
        humanA.scale.setScalar(0.94);
        this.applyCasualOutfit(humanA, pair.outfitA);
        humanA.position.set(pair.x, 0.12, pair.z);
        humanA.rotation.y = 0.6;
        humanA.add(this.makeSoftShadow(0.95, 0.95, 0.48));
        this.scene.add(humanA);
        const mxA = new THREE.AnimationMixer(humanA);
        mxA.clipAction(clipMaleTalk).play();
        this.ambientMixers.push(mxA);

        const humanB = prepareFemaleClone(pIdx + 1);
        humanB.position.set(pair.x + 0.65, 0.12, pair.z + 0.85);
        humanB.rotation.y = -2.4;
        humanB.add(this.makeSoftShadow(0.95, 0.95, 0.48));
        this.scene.add(humanB);
        if (clipFemIdle) {
          const mxB = new THREE.AnimationMixer(humanB);
          mxB.clipAction(clipFemIdle).play();
          this.ambientMixers.push(mxB);
        }
      });

      // Strolling Pedestrians along Curved Real Sidewalk Polylines!
      for (const sp of this.city.strollerPaths) {
        const g = new THREE.Group();
        let mx: THREE.AnimationMixer;
        if (sp.female) {
          const ped = prepareFemaleClone(sp.outfit);
          g.add(ped);
          mx = new THREE.AnimationMixer(ped);
          if (clipFemWalk) mx.clipAction(clipFemWalk).play();
        } else {
          const ped = SkeletonUtils.clone(maleGltf.scene);
          ped.scale.setScalar(0.94);
          this.applyCasualOutfit(ped, sp.outfit + 2);
          g.add(ped);
          mx = new THREE.AnimationMixer(ped);
          mx.clipAction(clipMaleWalk).play();
        }
        const sh = this.makeSoftShadow(0.95, 0.95, 0.46);
        sh.position.y = 0.015;
        g.add(sh);

        const smp = samplePolyline(sp.points, sp.cumLengths, sp.initialDist);
        g.position.set(smp.x, 0.12, smp.z);
        g.rotation.y = sp.dir > 0 ? smp.heading : smp.heading + Math.PI;
        this.scene.add(g);

        mx.update((sp.outfit * 0.43) % 2.0);
        this.ambientMixers.push(mx);

        this.strollers.push({
          group: g,
          mixer: mx,
          path: sp,
          dist: sp.initialDist,
          dir: sp.dir,
        });
      }
    } catch (err) {
      console.error('Human load error:', err);
    }

    // Load Clearcoat Vehicles & Spawn One-Way Curving Chinatown Traffic!
    try {
      const carGltf = await loadGltf('/models/car.glb');

      const buildCarInstance = (hexColor: string, isTaxi = false, plateText = 'SGP 8812A') => {
        const carGroup = new THREE.Group();
        const carModel = carGltf.scene.clone(true);
        carModel.rotation.y = Math.PI;
        carModel.scale.setScalar(1.0);

        const bodyColor = new THREE.Color(hexColor);
        const wheels: THREE.Object3D[] = [];

        carModel.traverse((obj: any) => {
          if (obj.isMesh) {
            obj.castShadow = true;
            obj.receiveShadow = true;
            const matName = (obj.material?.name || '').toLowerCase();
            if (matName.includes('body') || obj.name.toLowerCase().includes('body')) {
              obj.material = new THREE.MeshPhysicalMaterial({
                color: bodyColor,
                metalness: 0.58,
                roughness: 0.14,
                clearcoat: 1.0,
                clearcoatRoughness: 0.04,
                envMapIntensity: 1.35,
              });
            }
          }
          if (obj.name.toLowerCase().startsWith('wheel_')) {
            wheels.push(obj);
          }
        });

        carGroup.add(carModel);
        carGroup.add(this.makeSoftShadow(2.4, 4.8, 0.7));

        const pTex = createPlateTexture(plateText);
        const pMat = new THREE.MeshBasicMaterial({ map: pTex });
        const rearPlate = new THREE.Mesh(new THREE.PlaneGeometry(0.52, 0.13), pMat);
        rearPlate.position.set(0, 0.54, -2.26);
        rearPlate.rotation.y = Math.PI;
        carGroup.add(rearPlate);

        if (isTaxi) {
          const beacon = new THREE.Mesh(
            new THREE.BoxGeometry(0.42, 0.09, 0.16),
            new THREE.MeshStandardMaterial({
              color: '#f8fafc',
              emissive: '#38bdf8',
              emissiveIntensity: 0.55,
              roughness: 0.25,
            })
          );
          beacon.position.set(0, 1.19, 0.06);
          carGroup.add(beacon);
        }

        return { carGroup, wheels };
      };

      for (const inst of this.spots) {
        if (inst.spot.kind !== 'vehicle') continue;
        const { carGroup, wheels } = buildCarInstance(
          inst.spot.vehicleColor || '#0284c7',
          Boolean(inst.spot.isTaxi),
          inst.spot.plate || 'SHC 8821A'
        );
        carGroup.position.set(inst.position.x, 0.04, inst.position.z);
        carGroup.rotation.y = inst.spot.heading ?? 2.6;

        const headlights: THREE.SpotLight[] = [];
        for (const sx of [-0.7, 0.7]) {
          const spot = new THREE.SpotLight('#fef9c3', 0, 38, Math.PI / 5, 0.45, 1.2);
          spot.position.set(sx, 0.72, 2.2);
          const tgt = new THREE.Object3D();
          tgt.position.set(sx, 0.1, 18);
          carGroup.add(tgt);
          spot.target = tgt;
          carGroup.add(spot);
          headlights.push(spot);
        }

        this.scene.add(carGroup);
        inst.mesh = carGroup;
        inst.vehicleState = {
          group: carGroup,
          heading: inst.spot.heading ?? 2.6,
          speed: 0,
          wheels,
          headlights,
        };
      }

      const kindColorMap: Record<PolylineTrafficPath['kind'], { color: string; taxi: boolean }> = {
        taxi_blue: { color: '#0284c7', taxi: true },
        taxi_yellow: { color: '#eab308', taxi: true },
        taxi_red: { color: '#dc2626', taxi: true },
        sedan_white: { color: '#f8fafc', taxi: false },
        sedan_silver: { color: '#94a3b8', taxi: false },
        sedan_black: { color: '#18181b', taxi: false },
        sedan_navy: { color: '#1e3a8a', taxi: false },
      };

      this.city.trafficPaths.forEach((tp, idx) => {
        const spec = kindColorMap[tp.kind];
        const { carGroup, wheels } = buildCarInstance(spec.color, spec.taxi, `SGX ${3100 + idx * 77}A`);
        const smp = samplePolyline(tp.points, tp.cumLengths, tp.initialDist);
        carGroup.position.set(smp.x, 0.04, smp.z);
        carGroup.rotation.y = smp.heading;
        this.scene.add(carGroup);

        this.trafficVehicles.push({
          group: carGroup,
          wheels,
          path: tp,
          dist: tp.initialDist,
        });
      });
    } catch (err) {
      console.error('Vehicle load error:', err);
    }
  }

  public setLocks(locks: MovementLocks) {
    this.locks = locks;
  }

  public setInputPaused(paused: boolean) {
    this.inputPaused = paused;
    if (paused) this.keys.clear();
  }

  public toggleCameraMode() {
    this.cameraMode = this.cameraMode === 'third-person' ? 'gta-top' : 'third-person';
    this.camYawOffset = 0;
  }

  public toggleTimeOfDay() {
    this.timeOfDay = this.timeOfDay === 'day' ? 'night' : 'day';
    const isNight = this.timeOfDay === 'night';

    if (isNight) {
      this.skyDome.mesh.visible = true;
      this.skyDome.uniforms.uTopColor.value.set('#020617');
      this.skyDome.uniforms.uHorizonColor.value.set('#1e1b4b');
      this.skyDome.uniforms.uNightFactor.value = 1.0;
      this.scene.background = new THREE.Color('#050914');
      this.scene.environmentIntensity = 0.28;
      this.scene.fog = new THREE.FogExp2('#0a1020', 0.0018);
      this.hemiLight.color.set('#38bdf8');
      this.hemiLight.intensity = 0.55;
      this.sunLight.color.set('#93c5fd');
      this.sunLight.intensity = 0.55;
      this.city.lanternMaterial.emissiveIntensity = 2.4;
      for (const nl of this.city.nightLights) nl.intensity = 42;
      for (const m of this.city.skyscraperMaterials) m.emissiveIntensity = 0.65;
    } else {
      if (this.dayHdrTexture) {
        this.skyDome.mesh.visible = false;
        this.scene.background = this.dayHdrTexture;
        this.scene.backgroundIntensity = 0.98;
      } else {
        this.skyDome.mesh.visible = true;
      }
      this.scene.environmentIntensity = 0.88;
      this.scene.fog = new THREE.FogExp2('#cddbe8', 0.00105);
      this.hemiLight.color.set('#e0f2fe');
      this.hemiLight.intensity = 0.95;
      this.sunLight.color.set('#fff8eb');
      this.sunLight.intensity = 3.05;
      this.city.lanternMaterial.emissiveIntensity = 0.88;
      for (const nl of this.city.nightLights) nl.intensity = 20;
      for (const m of this.city.skyscraperMaterials) m.emissiveIntensity = 0.1;
    }

    for (const inst of this.spots) {
      if (inst.vehicleState) {
        for (const hl of inst.vehicleState.headlights) hl.intensity = isNight ? 38 : 0;
      }
    }
  }

  public getSpotById(id: string): ChinatownSpot | undefined {
    return this.spots.find((s) => s.spot.id === id)?.spot;
  }

  public playSuccessChime() {
    try {
      const ctx = new AudioContext();
      [523.25, 659.25, 783.99].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, ctx.currentTime + i * 0.075);
        gain.gain.setValueAtTime(0.08, ctx.currentTime + i * 0.075);
        gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.075 + 0.32);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(ctx.currentTime + i * 0.075);
        osc.stop(ctx.currentTime + i * 0.075 + 0.34);
      });
    } catch {
      // ignore
    }
  }

  public enterVehicle(vehicleId: string) {
    const inst = this.spots.find((s) => s.spot.id === vehicleId && s.vehicleState);
    if (!inst || !inst.vehicleState) return;
    this.isSitting = false;
    this.activeVehicle = inst;
    this.playerRoot.visible = false;
    this.camYawOffset = 0;
    this.playHorn();
  }

  public exitVehicle() {
    if (!this.activeVehicle?.vehicleState) return;
    const vs = this.activeVehicle.vehicleState;
    vs.speed = 0;
    const sideX = Math.cos(vs.heading) * 2.5;
    const sideZ = -Math.sin(vs.heading) * 2.5;
    this.playerPos.set(vs.group.position.x + sideX, 0.12, vs.group.position.z + sideZ);
    this.playerYaw = vs.heading;
    this.activeVehicle = null;
    this.playerRoot.visible = true;
    this.playerRoot.position.copy(this.playerPos);
  }

  public sitOnSpot() {
    if (this.activeVehicle) this.exitVehicle();
    this.isSitting = true;
  }

  public standUp() {
    this.isSitting = false;
  }

  public triggerHandshake(npcId?: string) {
    const npc = npcId
      ? this.spots.find((s) => s.spot.id === npcId)
      : this.nearestSpot?.spot.kind === 'npc'
        ? this.nearestSpot
        : null;
    if (npc?.mesh) {
      const dx = this.playerPos.x - npc.position.x;
      const dz = this.playerPos.z - npc.position.z;
      npc.mesh.rotation.y = Math.atan2(dx, dz);
    }
  }

  public performVoiceStep(run = false) {
    if (this.isSitting) this.isSitting = false;
    if (this.activeVehicle) return;
    const dist = run ? 5.0 : 2.8;
    const nx = this.playerPos.x + Math.sin(this.playerYaw) * dist;
    const nz = this.playerPos.z + Math.cos(this.playerYaw) * dist;
    if (!this.collidesPoint(nx, nz, 0.5)) {
      this.playerPos.set(nx, 0.12, nz);
    }
  }

  public teleportToGps(lat: number, lng: number, targetYaw?: number) {
    if (this.activeVehicle) this.exitVehicle();
    this.isSitting = false;
    const { x, z } = gpsToLocalXZ(lat, lng);
    this.playerPos.set(x, 0.12, z);
    if (typeof targetYaw === 'number') {
      this.playerYaw = targetYaw;
    }
    this.camYawOffset = 0;
    this.cameraInitialized = false;
  }

  public playHorn() {
    try {
      const ctx = new AudioContext();
      const now = ctx.currentTime;
      for (const freq of [392, 494]) {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, now);
        gain.gain.setValueAtTime(0.06, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now);
        osc.stop(now + 0.29);
      }
    } catch {
      // ignore
    }
  }

  private collidesPoint(x: number, z: number, pad: number): boolean {
    if (x < -1200 || x > 1200 || z < -1200 || z > 1200) return true;
    for (const c of this.city.colliders) {
      if (x > c.minX - pad && x < c.maxX + pad && z > c.minZ - pad && z < c.maxZ + pad) {
        return true;
      }
    }
    return false;
  }

  private handleMouseDown = (e: MouseEvent) => {
    if (this.cameraMode !== 'third-person') return;
    this.isDraggingCam = true;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
  };

  private handleMouseMove = (e: MouseEvent) => {
    if (!this.isDraggingCam) return;
    const dx = e.clientX - this.lastDragX;
    const dy = e.clientY - this.lastDragY;
    this.lastDragX = e.clientX;
    this.lastDragY = e.clientY;
    this.camYawOffset -= dx * 0.006;
    this.camPitchOffset = Math.max(-0.22, Math.min(0.42, this.camPitchOffset + dy * 0.004));
  };

  private handleMouseUp = () => {
    this.isDraggingCam = false;
  };

  private handleResize = () => {
    if (!this.container) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.composer.setSize(w, h);
    this.bloomPass.setSize(w, h);
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;
    if (code === 'KeyV') {
      this.toggleCameraMode();
      return;
    }
    if (code === 'KeyN') {
      this.toggleTimeOfDay();
      return;
    }
    if (this.inputPaused) return;

    if (code === 'KeyH' && this.activeVehicle) {
      this.playHorn();
      return;
    }
    if (code === 'KeyF') {
      if (this.activeVehicle) {
        this.exitVehicle();
        return;
      }
      const car = this.findNearestByKind('vehicle');
      if (car) {
        this.callbacks.onInteractRequest(car.spot);
        return;
      }
    }
    if (code === 'KeyC') {
      if (this.isSitting) {
        this.standUp();
        return;
      }
      const seat = this.findNearestByKind('seat');
      if (seat) {
        this.callbacks.onInteractRequest(seat.spot);
        return;
      }
    }
    if (code === 'KeyE') {
      if (this.activeVehicle) {
        this.exitVehicle();
        return;
      }
      if (this.nearestSpot) {
        this.callbacks.onInteractRequest(this.nearestSpot.spot);
        return;
      }
    }
    this.keys.add(code);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private findNearestByKind(kind: ChinatownSpot['kind']): LiveSpotInstance | null {
    let best: LiveSpotInstance | null = null;
    let bestDist = Infinity;
    for (const inst of this.spots) {
      if (inst.spot.kind !== kind) continue;
      const d = Math.hypot(
        inst.position.x - this.playerPos.x,
        inst.position.z - this.playerPos.z
      );
      if (d <= inst.spot.radius + 2.5 && d < bestDist) {
        bestDist = d;
        best = inst;
      }
    }
    return best;
  }

  private setLocoState(next: 'idle' | 'walk' | 'run') {
    if (this.activeLocoState === next) return;
    this.activeLocoState = next;
    if (!this.idleAction || !this.walkAction || !this.runAction) return;

    this.idleAction.setEffectiveWeight(next === 'idle' ? 1 : 0);
    this.walkAction.setEffectiveWeight(next === 'walk' ? 1 : 0);
    this.runAction.setEffectiveWeight(next === 'run' ? 1 : 0);
  }

  private updatePlayer(dt: number) {
    if (this.activeVehicle) return;

    const forward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const turn =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const wantsRun = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const wantsMove = forward !== 0 || turn !== 0;

    if (wantsMove && !this.locks.canWalk) {
      const now = performance.now();
      if (now - this.lastBlockedNotice > 1800) {
        this.lastBlockedNotice = now;
        this.callbacks.onBlockedAction('walk');
      }
      this.setLocoState('idle');
      this.playerMixer?.update(dt);
      return;
    }

    if (wantsMove && this.isSitting) this.isSitting = false;

    let targetSpeed = 0;
    if (forward !== 0) {
      if (wantsRun) {
        if (this.locks.canRun) targetSpeed = 8.8;
        else {
          targetSpeed = 4.4;
          const now = performance.now();
          if (now - this.lastBlockedNotice > 2200) {
            this.lastBlockedNotice = now;
            this.callbacks.onBlockedAction('run');
          }
        }
      } else {
        targetSpeed = 4.4;
      }
    }

    this.currentMoveSpeed += (targetSpeed - this.currentMoveSpeed) * Math.min(1, dt * 10);

    if (turn !== 0) this.playerYaw += turn * 2.4 * dt;
    if (Math.abs(forward) > 0.01 && this.currentMoveSpeed > 0.1) {
      this.camYawOffset *= Math.pow(0.25, dt);
      const dir = forward >= 0 ? 1 : -0.7;
      const nx = this.playerPos.x + Math.sin(this.playerYaw) * dir * this.currentMoveSpeed * dt;
      const nz = this.playerPos.z + Math.cos(this.playerYaw) * dir * this.currentMoveSpeed * dt;
      if (!this.collidesPoint(nx, this.playerPos.z, 0.45)) this.playerPos.x = nx;
      if (!this.collidesPoint(this.playerPos.x, nz, 0.45)) this.playerPos.z = nz;
    }

    if (this.currentMoveSpeed > 6.2) {
      this.setLocoState('run');
    } else if (this.currentMoveSpeed > 0.35) {
      this.setLocoState('walk');
    } else {
      this.setLocoState('idle');
    }

    this.playerRoot.position.copy(this.playerPos);
    this.playerRoot.rotation.y = this.playerYaw;
    this.playerMixer?.update(dt);
  }

  private updateVehicle(dt: number) {
    if (!this.activeVehicle?.vehicleState) return;
    const vs = this.activeVehicle.vehicleState;
    const maxSpd = this.activeVehicle.spot.isSports ? 32 : 24;
    const accelRate = this.activeVehicle.spot.isSports ? 20 : 16;

    const accel =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const steer =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const brake = this.keys.has('Space');

    if (accel > 0) vs.speed = Math.min(maxSpd, vs.speed + accelRate * dt);
    else if (accel < 0) vs.speed = Math.max(-12, vs.speed - 20 * dt);
    else {
      vs.speed *= Math.pow(0.3, dt);
      if (Math.abs(vs.speed) < 0.08) vs.speed = 0;
    }
    if (brake) vs.speed *= Math.pow(0.03, dt);

    if (Math.abs(vs.speed) > 0.25) {
      const dir = vs.speed >= 0 ? 1 : -1;
      vs.heading += steer * dir * 2.1 * Math.min(1, Math.abs(vs.speed) / 5.5) * dt;
    }

    const nx = vs.group.position.x + Math.sin(vs.heading) * vs.speed * dt;
    const nz = vs.group.position.z + Math.cos(vs.heading) * vs.speed * dt;
    if (!this.collidesPoint(nx, vs.group.position.z, 1.5)) vs.group.position.x = nx;
    else vs.speed *= -0.2;
    if (!this.collidesPoint(vs.group.position.x, nz, 1.5)) vs.group.position.z = nz;
    else vs.speed *= -0.2;

    vs.group.rotation.y = vs.heading;
    this.activeVehicle.position.copy(vs.group.position);
    this.playerPos.set(vs.group.position.x, 0.04, vs.group.position.z);
    this.playerYaw = vs.heading;

    for (const w of vs.wheels) w.rotation.x -= vs.speed * dt * 2.5;
  }

  private updateAmbient(dt: number, elapsed: number) {
    this.city.waterUniforms.uTime.value = elapsed;

    for (const mx of this.ambientMixers) {
      mx.update(dt);
    }

    for (const st of this.strollers) {
      st.dist += st.dir * st.path.speed * dt;
      if (st.dist > st.path.totalLength - 8) {
        st.dist = st.path.totalLength - 8;
        st.dir = -1;
      } else if (st.dist < 8) {
        st.dist = 8;
        st.dir = 1;
      }
      const smp = samplePolyline(st.path.points, st.path.cumLengths, st.dist);
      st.group.position.set(smp.x, 0.12, smp.z);
      st.group.rotation.y = st.dir > 0 ? smp.heading : smp.heading + Math.PI;
    }

    for (const tv of this.trafficVehicles) {
      const lookAhead = samplePolyline(tv.path.points, tv.path.cumLengths, tv.dist + 7.5);
      const distToPlayer = Math.hypot(lookAhead.x - this.playerPos.x, lookAhead.z - this.playerPos.z);
      const effSpeed = distToPlayer < 6.0 ? 0 : tv.path.speed;

      tv.dist = (tv.dist + effSpeed * dt) % tv.path.totalLength;
      const smp = samplePolyline(tv.path.points, tv.path.cumLengths, tv.dist);
      tv.group.position.set(smp.x, 0.04, smp.z);
      tv.group.rotation.y = smp.heading;
      for (const w of tv.wheels) {
        w.rotation.x -= effSpeed * dt * 2.2;
      }
    }

    for (const l of this.city.swayingLanterns) {
      l.mesh.rotation.z = Math.sin(elapsed * 1.7 + l.phase) * 0.06;
    }

    let best: LiveSpotInstance | null = null;
    let bestDist = Infinity;
    for (const inst of this.spots) {
      if (inst.marker) {
        const pulse = 1 + Math.sin(elapsed * 4.0 + inst.position.x) * 0.05;
        inst.marker.scale.setScalar(pulse);
        inst.marker.visible = inst !== this.activeVehicle && inst.spot.kind !== 'vehicle';
      }
      if (this.activeVehicle) continue;
      const d = Math.hypot(
        inst.position.x - this.playerPos.x,
        inst.position.z - this.playerPos.z
      );
      if (d <= inst.spot.radius && d < bestDist) {
        bestDist = d;
        best = inst;
      }
    }
    this.nearestSpot = best;
  }

  private updateCamera(dt: number) {
    const target = this.activeVehicle?.vehicleState
      ? this.activeVehicle.vehicleState.group.position
      : this.playerPos;
    const yaw =
      (this.activeVehicle?.vehicleState ? this.activeVehicle.vehicleState.heading : this.playerYaw) +
      this.camYawOffset;

    const speedRatio = this.activeVehicle?.vehicleState
      ? Math.min(1, Math.abs(this.activeVehicle.vehicleState.speed) / 30)
      : Math.min(1, this.currentMoveSpeed / 8.8);
    const targetFov = 48 + speedRatio * 11;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5);
      this.camera.updateProjectionMatrix();
    }

    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);

    const desiredPos = new THREE.Vector3();
    const lookTarget = new THREE.Vector3();

    if (this.cameraMode === 'third-person') {
      if (this.activeVehicle) {
        const dist = 6.2 + speedRatio * 1.5;
        const height = 2.04 + this.camPitchOffset * 2.5;
        desiredPos.set(
          target.x - fwdX * dist,
          Math.max(1.1, target.y + height),
          target.z - fwdZ * dist
        );
        lookTarget.set(
          target.x + fwdX * 9.0,
          target.y + 1.05,
          target.z + fwdZ * 9.0
        );
      } else {
        const dist = 3.45;
        const height = 1.62 + this.camPitchOffset * 2.4;
        const shoulder = 0.22;
        desiredPos.set(
          target.x - fwdX * dist + Math.cos(yaw) * shoulder,
          Math.max(1.05, target.y + height),
          target.z - fwdZ * dist - Math.sin(yaw) * shoulder
        );
        lookTarget.set(
          target.x + fwdX * 6.5,
          target.y + 1.46 - this.camPitchOffset * 1.4,
          target.z + fwdZ * 6.5
        );
      }
    } else {
      const h = this.activeVehicle ? 64 : 52;
      desiredPos.set(target.x - fwdX * 26, target.y + h, target.z - fwdZ * 26);
      lookTarget.set(target.x + fwdX * 8, target.y + 1.5, target.z + fwdZ * 8);
    }

    if (!this.cameraInitialized) {
      this.camera.position.copy(desiredPos);
      this.cameraInitialized = true;
    } else {
      this.camera.position.lerp(desiredPos, Math.min(1, dt * 8.5));
    }
    this.camera.lookAt(lookTarget);
    this.skyDome.mesh.position.copy(this.camera.position);
    this.updateSunShadowFollow();
  }

  private emitTelemetry(now: number) {
    if (now - this.lastHudEmit < 80) return;
    this.lastHudEmit = now;

    const gps = localXZToGps(this.playerPos.x, this.playerPos.z);
    const zone = getChinatownZone(gps.lat, gps.lng);
    const rawSpd = this.activeVehicle?.vehicleState
      ? Math.abs(this.activeVehicle.vehicleState.speed)
      : 0;

    const vehicles = this.spots
      .filter((s) => s.spot.kind === 'vehicle')
      .map((s) => {
        const vg = localXZToGps(s.position.x, s.position.z);
        return {
          id: s.spot.id,
          lat: vg.lat,
          lng: vg.lng,
          color: s.spot.vehicleColor || '#38bdf8',
        };
      });

    this.callbacks.onTelemetry({
      x: this.playerPos.x,
      z: this.playerPos.z,
      lat: gps.lat,
      lng: gps.lng,
      yaw: this.playerYaw,
      speedKmh: Math.round(rawSpd * 3.8),
      rpmRatio: Math.min(1, rawSpd / 32),
      isDriving: Boolean(this.activeVehicle),
      drivingVehicleName: this.activeVehicle?.spot.name ?? null,
      drivingVehicleId: this.activeVehicle?.spot.id ?? null,
      isSitting: this.isSitting,
      cameraMode: this.cameraMode,
      timeOfDay: this.timeOfDay,
      tilesLoaded: true,
      nearest: this.nearestSpot
        ? {
            id: this.nearestSpot.spot.id,
            kind: this.nearestSpot.spot.kind,
            name: this.nearestSpot.spot.name,
            cnName: this.nearestSpot.spot.cnName,
            vocabIds: this.nearestSpot.spot.vocabIds,
            menuVocabIds: this.nearestSpot.spot.menuVocabIds,
            persona: this.nearestSpot.spot.persona,
            colorVocabId: this.nearestSpot.spot.colorVocabId,
            lat: this.nearestSpot.spot.lat,
            lng: this.nearestSpot.spot.lng,
            distance: Math.hypot(
              this.nearestSpot.position.x - this.playerPos.x,
              this.nearestSpot.position.z - this.playerPos.z
            ),
          }
        : null,
      vehicles,
      zoneName: zone.en,
      zoneCn: zone.cn,
    });
  }

  private animate = () => {
    this.rafId = requestAnimationFrame(this.animate);
    const dt = Math.min(this.clock.getDelta(), 0.05);
    const elapsed = this.clock.elapsedTime;
    const now = performance.now();

    this.updatePlayer(dt);
    this.updateVehicle(dt);
    this.updateAmbient(dt, elapsed);
    this.updateCamera(dt);

    this.composer.render();
    this.emitTelemetry(now);
  };

  public dispose() {
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    this.renderer.domElement.removeEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.removeEventListener('mouseup', this.handleMouseUp);
    this.dracoLoader.dispose();
    this.composer.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
