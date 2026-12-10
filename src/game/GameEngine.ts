import { updatePlainBuildingsLod } from './plainBuildings';
import * as THREE from 'three';
import { setStreetSignsNight } from './streetSigns';
import { setLampHazeNight } from './lampHaze';
import { bootMark } from './boot';
// (side effect: faster three.js matrix and skeleton updates, same results)
import './perf/threeFast';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { initKtx, isBaking, ktxEnabled, ktxGlbUrl, ktxGltfPlugin, ktxIdle, recycleIdleKtxWorkers, releaseUploadedKtx, startTextureUpgrades, swapToBaked } from './ktx';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import type { PhotoMode } from './photoMode';
import { setSkylineFallback } from './skyline';
import { RenderPipeline, SUN_OFFSET, DAY_HAZE, DAY_FOG_DENSITY, TIER_SETTINGS } from './renderPipeline';
import { bakeLanternGlow, bakeNightLights, bakeWorldAO, nightParams, PPL_MAX, pplParams, pplSpots, roofOverhead, ssrParams, sunBox, waoParams } from './worldAO';
import { GI_BOXES, giParams, loadGiVolumes, setGiDay } from './giVolume';
import { BAKED_GI_ON, GiProbeSystem, pgParams } from './gi/giProbes';
import { setWalkinOpeningScale, walkinLampLights, withWalkinSkyGlow } from '../interiors/walkinLight';
import { hallLightsForBake } from './maxwellLight';
import { sgtDate, sunPosition } from './env/sunPosition';
import { decorLights, glowPoints, setStreetLanternsNight } from './streetLanterns';
import { setHeroObjectsNight } from './objects/switch';
import { setHallShaftsDay } from './hallShafts';
import { subscribeLiveWeather } from './env/liveWeather';
import { lampLights } from './ltaFurniture';
import { ffwLights } from './shophouses';
import { ccSpillLights } from './chinatownComplex';
import { updateObjectLods } from './objects/lod';
import { heroGroundFrame } from './ground/hero/frame';
import { heroTreesTick, heroTreesSetNight } from './trees/hero/system';
import { heroUnitCount, updateHeroUnits } from './facades/hero/place';
import { bakedTreesTick } from './trees/baked/system';
import { chunkInstancedMeshes, collectChunkableInstances, type InstanceSnapshot } from './instanceChunks';
import { installAuditHook } from './props/devHooks';
import { installHeroHook } from './people/hero/heroDev';
import { PropSystem } from './props/propSystem';
import { AdaptiveQuality, showQualityToast, type GfxSetting, type QualityState } from './adaptiveQuality';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { TilesRenderer } from '3d-tiles-renderer';
import { GoogleCloudAuthPlugin, GLTFExtensionsPlugin, ReorientationPlugin } from '3d-tiles-renderer/plugins';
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
import { progression } from './progression';
import { gameEvents } from './gameEvents';
import { ChaosSystem, type ChaosPerson } from './chaos';
import { releaseFollower, startFollower, updateFollower, type FollowState } from '../missions/follow';
import { Crowd, ShovePose } from './body/crowd';
import type { CarBox, RagdollWorld } from './body/ragdoll';
import { buildSedan, fleetEntry, heroTaxiCompile, heroTaxiNear, heroTaxiReady, setCarLamps, sgPlate } from './sedan';
import { driverDoorSpan as modelDoorSpan, driverSeatOrigin, getBodyMaterial, glassMaterial } from './carModels';
import { LORRY_CAB_Z } from './lorry';
import { buildSgBus, stopsAlongLane, CHINATOWN_ROUTES, type BusType } from './transit';
import { pedAspect, pedCrossingsFor, projectOnLane, stopPointsFor, vehicleAspect } from './trafficSignals';
import type { Attire } from './maxwellHall';
import { setMaxwellNight } from './maxwellHall';
import type { RbHd } from './peopleHd';
import { RB_POOL } from './crowdCatalog';
import { pickLook, PeopleLife, umbrellaWeather, measureWalkSpeed, easeYaw, buildStreetWalks, companionPath, loadRocketbox, hongleLook, teacherLook, type Look, type LookRole, type RbMakeOpts } from './peopleLook';
import { getFittedRoads } from './kerbFit';
import { startHeroCrowd, heroCrowdOn, type HeroCrowd } from './crowd/heroCrowd';
import { HeroTraffic, heroTrafficOn } from './traffic/heroTraffic';
import type { Obstacle } from './traffic/trafficSim';
import { carBakesSettled } from './carBakePool';
import { DriveController } from './drive/driveController';
import { OTHER_MASS, type CarPhysics, type Impact, type SolidKind } from './drive/carPhysics';
import { VehicleKnock, type KnockBox, type KnockHost } from './drive/vehicleKnock';
import { CrashDamage, type CrashHit, type CrashResult } from './drive/crashDamage';
import { CrashFx } from './drive/crashFx';
import { StreetDamage } from './drive/streetDamage';
import { clutterLayer } from './props/clutter';
import { CameraRig, showCamToast } from './camera/cameraRig';
import { addSightFadeTree, setSightLine } from './camera/sightFade';
import { cellsDebug, initWorldCells, registerRangeHidden, setCellUploader, tickWorldCells } from './worldCells';
import { capTextureSize, dropRestored, freeSubtree, freeSubtreeSteps, geometryBytesReleased, isUploaded, recycleIdleDracoWorkers, releasable, releaseAfterUpload, releaseGeometryAfterUpload, releaseSource, trackGeometryUploads, textureBytesReleased } from './gpuMemory';
import { makeCameraOccluder } from './camera/occluders';
import { ambientAudio } from './ambientAudio';
import { getLiveWeather } from './env/liveWeather';
import { setTouchDriving } from './drive/touchControls';
import { advanceShopGlass } from './facadeKit';
import { interiors } from '../interiors';
import { heroFood } from './food/hero';
import { registerHeroTables } from './food/hero/roomHook';
import type { RoomPeopleApi } from './shopRooms/types';
import { shopRooms } from './shopRooms/system';
import { heroShopfronts } from './shopfrontHero';
import { EntryDirector } from './vehicles/entry';
import { poseAtWheel } from './vehicles/seatPose';
import { JackedDrivers, type Reaction } from './vehicles/jackedDriver';
import { parkedRegistry, type ParkedEntry } from './vehicles/parkedRegistry';
import { BusSystem, type RideBus } from './bus/busRide';
import { installShaderGuard, samplerAudit } from './shaderGuard';
import { installAttributeGuard } from './attrGuard';
import { createParkedVehicle } from './vehicles';
import { buildMotorcycle } from './motorcycle';
import { COACH_HALF_LEN, COACH_HALF_WID } from './coach';
import { playMandarinPronunciation } from '../services/geminiClient';
import { FREE_RANGE, MX_CLOSE_RANGE, MX_PREBUILD_RANGE, MaxwellDressing } from './hawker/maxwellDressing';
import { MAXWELL_CENTER_X as MX_CX, MAXWELL_CENTER_Z as MX_CZ, MAXWELL_ROT_Y, maxwellLocalToWorldXZ } from './chinatownGps';

const BLOCKED_WORDS = {
  walk: { hanzi: '走', pinyin: 'zǒu', english: 'walk' },
  run: { hanzi: '跑', pinyin: 'pǎo', english: 'run' },
  drive: { hanzi: '车', pinyin: 'chē', english: 'car' },
  talk: { hanzi: '你好', pinyin: 'nǐ hǎo', english: 'hello' },
} as const;
type BlockedAction = keyof typeof BLOCKED_WORDS;
const MOVE_KEYS = new Set(['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

declare global {
  interface Window {
    /** Player head in CSS pixels, updated every frame for HUD anchoring. */
    __zbHead?: { x: number; y: number; visible: boolean };
  }
}

/** Body radius used for player-vs-person collision (each side). */
/** Maxwell's inside (camera to hall centre, m): rebuilt within BUILD, freed beyond FREE (updateMaxwellInside) */
const MX_INSIDE_BUILD = 170;
const MX_INSIDE_FREE = 230;
/** main-thread work a frame for Maxwell's rebuild (keeps every frame of it under ~8 ms) */
const MX_STEP_MS = 4;
const PERSON_R = 0.35;
const PLAYER_BODY_R = 0.35;
const PERSON_HIT = PERSON_R + PLAYER_BODY_R;
// The sun shadow camera's right and up axes (it looks from SUN_OFFSET down to its target, up = +y).
const _lightX = new THREE.Vector3(0, 1, 0).cross(SUN_OFFSET.clone().normalize()).normalize();
const _lightY = SUN_OFFSET.clone().normalize().cross(_lightX).normalize();
/** The sun shadow's normal offset in texels of its map (see applyQuality). */
const SHADOW_NORMAL_TEXELS = 0.85;
const _shadowFwd = new THREE.Vector3();
const BUMP_COOLDOWN_MS = 2500;
const SHAKE_MS = 1800;
const SHAKE_RANGE = 2.2;


// Tropical midday under a clear sky with fair-weather cumulus: the sun carries the scene and the sky is
// a blue fill a fifth as strong on open ground (levels and their source: renderPipeline.ts DAY_EXPOSURE,
// SKY_LIGHT). Shade is therefore deep and cool, and gets its warmth from light bounced off sunlit
// paving and painted walls (the GI volumes; the estimate in worldAO.ts elsewhere).
const DAY_SUN = 3.6;
const DAY_SUN_COLOR = '#fffaf2';
// d1a0ceb cut the open-sky fill to 1.0 / 0.1 (from main's 1.0 / 0.3 under an overcast HDRI); with the clear
// Kloofendal sky that crushed the shade to near black (scene audit, main vs combined): sky fill raised again
const DAY_ENV = 1.5;
const DAY_HEMI = 0.25;
const DAY_HEMI_SKY = '#dfe6f0';
const DAY_HEMI_GROUND = '#b49a7a';
/** The sun just after it has set (8 Dec, 19:12 SGT, 3 deg below the horizon): where the dusk sky glows. */
const _dusk = sunPosition(sgtDate(2026, 12, 8, 19, 12)).direction;
const DUSK_SUN_DIR = new THREE.Vector3(_dusk.x, _dusk.y, _dusk.z).normalize();

export type CameraMode = 'third-person' | 'gta-top';
export type TimeOfDay = 'day' | 'night';
/** The lighting state: dusk is the blue hour, with every night light already on (timeOfDay reads 'night'). */
export type LightState = 'day' | 'dusk' | 'night';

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
  /** A taken SG Bus: heavier, slower, long body (front/back collision probes). */
  bus?: { halfLen: number; halfWid: number };
}

interface AmbientStroller {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  path: PolylineStrollerPath;
  dist: number;
  dir: 1 | -1;
  /** performance.now() until which the stroller stands still (reacting, shaking hands, blocked). */
  pauseUntil: number;
  /** Lateral offset from the path (m) used to walk around the player, eased toward sideTarget. */
  side: number;
  sideTarget: number;
  blockedSince: number;
  person?: PersonEntity;
}

type PersonKind = 'npc' | 'stroller' | 'chat' | 'standing' | 'diner' | 'cook';

/** Every animated human in the world: collision, bump reactions and handshakes. */
interface PersonEntity {
  /** World-placed root (a direct scene child); position is live, so moving people work too. */
  obj: THREE.Object3D;
  name: string;
  kind: PersonKind;
  female: boolean;
  mixer: THREE.AnimationMixer;
  base: THREE.AnimationAction;
  clips: { idle: THREE.AnimationClip; talk: THREE.AnimationClip; walk?: THREE.AnimationClip };
  react: THREE.AnimationAction | null;
  reactUntil: number;
  lastBump: number;
  /** Free-standing: may take a small step back when pushed. */
  free: boolean;
  canTurn: boolean;
  homeYaw: number;
  homeX: number;
  homeZ: number;
  faceYaw: number | null;
  faceUntil: number;
  stepX: number;
  stepZ: number;
  shakeStart: number;
  shakeUntil: number;
  arm?: THREE.Object3D;
  fore?: THREE.Object3D;
  spot?: LiveSpotInstance;
  stroller?: AmbientStroller;
  /** Render LOD: the person's skinned meshes, whether they currently cast shadows, and unplayed mixer time. */
  lodMeshes?: THREE.Mesh[];
  lodShadow?: boolean;
  animAcc?: number;
  /** Knocked over / staggering (owned by ChaosSystem; ragdoll in body/ragdoll.ts). */
  knock?: ChaosPerson['knock'];
  /** A child: a car never knocks them down (it stops; they startle). */
  child?: boolean;
}

// People LOD (metres from the camera)
const PEOPLE_HIDE_DIST = 120;
const PEOPLE_FULL_ANIM_DIST = 30;
const PEOPLE_SHADOW_DIST = 38;
const PEOPLE_FAR_ANIM_STEP = 1 / 15;
// Car LOD: which car.glb meshes cast shadows, and which are cabin/brake detail hidden past CAR_DETAIL_DIST.
const CAR_SHADOW_MESH = /^(body|glass|tire(_\d)?)$/;
const CAR_DETAIL_MESH = /^(interior_dark|leather|carpet|trim|brake_?\d?|nuts(_\d)?)$/;
const CAR_DETAIL_DIST = 14;
/** Past this only the car's silhouette parts stay (shell, glass, wheels, lamps, chrome, bumpers). */
const CAR_SMALL_DIST = 32;
const CAR_FAR_KEEP = /^(body|glass|tire(_\d)?|wheel(_\d)?|rim_..|lights|lights_red|brakes|chrome|plastic_gray|grills|carbon_fibre_trim|carbon_fibre|metal|interior_light)$/;

function findArmBones(root: THREE.Object3D) {
  let arm: THREE.Object3D | undefined;
  let fore: THREE.Object3D | undefined;
  root.traverse((o: any) => {
    if (!o.isBone) return;
    if (o.name === 'RightArm') arm = o;
    if (o.name === 'RightForeArm') fore = o;
  });
  return { arm, fore };
}

function wrapAngle(a: number) {
  while (a > Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

interface AmbientTrafficVehicle {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  path: PolylineTrafficPath;
  dist: number;
  driver?: CarDriver;
  /** performance.now() until which the car drives on even with the player near its path. */
  ignorePlayerUntil?: number;
  /** Fleet taxi (ComfortDelGro, CityCab, ...). */
  taxi?: boolean;
  /** Current speed (m/s), eased toward the lane's target so queues form behind stopped buses. */
  v?: number;
  /** Stop line (s along the lane) it has committed to cross on amber. */
  passStop?: number;
  /** Reaction: when a stopped vehicle may pull away once it is free to. */
  goAt?: number;
  /** Since when it has stood still (deadlock fallback). */
  stillSince?: number;
  /** Pulling round a blockage in the next lane until then; lateral offset (m, + = its left). */
  overtakeUntil?: number;
  /** performance.now() since when it has been held up by someone lying in the road. */
  bodyWait?: number;
  side?: number;
  /** Crashed into: stopped until then; floors it away until then; its driver is out of the car. */
  holdUntil?: number;
  fleeUntil?: number;
  driverOut?: boolean;
  /** Left in the road (driver ran off, burnt out) since then: towed away once the player is far off. */
  abandonedAt?: number;
  crashT?: number;
  /** Cosmetic body pitch / roll (rad), eased from its acceleration and cornering. */
  bodyPitch?: number;
  bodyRoll?: number;
  /** The driver gets out at this time, to react this way. */
  outAt?: number;
  outReact?: Reaction;
}

/** Signal-controlled vehicle state shared by cars and buses. */
type SignalDriver = Pick<AmbientTrafficVehicle, 'passStop' | 'goAt' | 'stillSince'>;

/** Car half length for stop lines and queues (bumper to centre). */
const CAR_HALF = 2.4;
/** Stand-still gap in a queue (bumper to bumper, m) and the braking used to close up on it. */
const QUEUE_GAP = 2.3;
const QUEUE_DECEL = 3.0;
/** Comfortable braking to a stop line (m/s^2); harder than this on amber and the driver goes on. */
const STOP_DECEL = 2.2;
const AMBER_GO_DECEL = 3.0;
/** Stood still this long without a red light holding it: pull round whatever blocks the lane. */
const DEADLOCK_MS = 75000;

/**
 * Safe following speed: one that can still stop QUEUE_GAP behind the vehicle ahead should it brake
 * as hard as QUEUE_DECEL (so a leader braking for a light gently is followed gently).
 */
function followCap(gap: number, leadV: number) {
  if (gap === Infinity) return Infinity;
  const room = gap - QUEUE_GAP;
  return room <= 0 ? 0 : Math.sqrt(leadV * leadV + 2 * QUEUE_DECEL * room);
}

/**
 * A driver at rest pulls away only once there is room to (`room`: the speed the car ahead and the
 * light allow; 2.5 m/s is the car ahead a metre on), after a moment's reaction (0.5-1.3 s): a queue
 * moves off car by car.
 */
function reactionHold(st: SignalDriver, v: number, target: number, room: number, nowMs: number) {
  if (v < 0.15) {
    if (room < 2.5 || target < 0.3) {
      st.goAt = undefined;
      return 0;
    }
    st.goAt ??= nowMs + 500 + Math.random() * 800;
    if (nowMs < st.goAt) return 0;
  } else if (v > 0.5) st.goAt = undefined;
  return target;
}

/** SG Bus on the kerb lane: not enterable, solid, calls at the real LTA stops. */
interface TransitBus {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  path: PolylineTrafficPath;
  dist: number;
  v: number;
  halfLen: number;
  halfWid: number;
  type: BusType;
  /** Stop distance being served / last served, and when the dwell ends. */
  served: number;
  dwellUntil: number;
  /** Lateral pull toward the kerb at stops (m). */
  side: number;
  passStop?: number;
  goAt?: number;
}

/** A seated driver model. Pooled drivers hop between the nearest traffic cars; dedicated ones stay with a car. */
interface CarDriver {
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips: { idle: THREE.AnimationClip; walk: THREE.AnimationClip; talk: THREE.AnimationClip };
  female: boolean;
  car: AmbientTrafficVehicle | null;
  dedicated: boolean;
  current: THREE.AnimationAction;
  bones: Record<'thighL' | 'shinL' | 'thighR' | 'shinR' | 'armL' | 'foreL' | 'armR' | 'foreR', THREE.Object3D | undefined>;
}

const DRIVER_POOL = 6;
const DRIVER_DIST = 60;
/** How close (m, from the body) the player must be to take a vehicle with F / E. */
const VEHICLE_REACH = 2.4;
/** Right-hand drive: the driver sits on the car's right (local -x). */
const DRIVER_SEAT = new THREE.Vector3(-0.36, -0.5, -0.1);
const CARJACK_LINES: [string, string][] = [
  ['喂！我的车！', 'Hey! My car!'],
  ['哎呀！好啦好啦，你开吧！', 'Aiyah! OK lah, you drive!'],
  ['小心开车哦！', 'Drive carefully, ah!'],
  ['我的车啊！', 'My car!'],
];
const REFUSE_LINES: [string, string][] = [
  ['哈哈，你说什么？', 'Haha, what did you say?'],
  ['你的华语不行啦！', 'Your Mandarin cannot lah!'],
  ['再练习吧！拜拜！', 'Go practise more! Bye bye!'],
];

export interface HudTelemetry {
  x: number;
  z: number;
  lat: number;
  lng: number;
  yaw: number;
  speedKmh: number;
  /** on foot: the player's walk or run speed in game time (m/s); 0 in a vehicle */
  footMps?: number;
  rpmRatio: number;
  /** Gearbox display: 'R', 'N' or '1'..'6'. */
  gear?: string;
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
  /** Active police cars (world x/z) for flashing minimap blips. */
  police?: { x: number; z: number }[];
  /** Where the police are searching while you are out of sight (minimap circle). */
  policeSearch?: { x: number; z: number; r: number } | null;
  zoneName: string;
  zoneCn: string;
}

export interface GameEngineCallbacks {
  onTelemetry: (t: HudTelemetry) => void;
  onInteractRequest: (spot: ChinatownSpot) => void;
  onBlockedAction: (action: 'walk' | 'run' | 'drive') => void;
  /** Fired once per NPC the first time the player walks near them. */
  /** Return false if the UI is busy: the engine will offer this NPC again later. */
  onNpcFirstNear?: (spot: ChinatownSpot) => boolean | void;
  /** Fired when the player's car bumps into a pedestrian at speed (car stops dead). */
  onPedestrianHit?: () => void;
  /** Player pressed H next to someone. The engine waits for resolveHandshake(). */
  onHandshakeRequest?: (who: { name: string; kind: string; id?: string }) => void;
  /** Police caught the player: run the 对不起 quiz, then call engine.resolveBusted(ok). Return false if busy. */
  onBusted?: () => boolean;
  /** Nearest person you could shake hands with changed (null = nobody in reach). */
  onNearPersonChange?: (name: string | null) => void;
}

/** What syncMaterialMirrors copies from a split material to its clones (maps, flags and factors). */
const MIRROR_SCALARS = [
  'visible', 'opacity', 'transparent', 'alphaTest', 'depthWrite', 'depthTest', 'side', 'blending', 'toneMapped', 'fog',
  'vertexColors', 'flatShading', 'wireframe', 'polygonOffset', 'polygonOffsetFactor', 'polygonOffsetUnits', 'colorWrite',
  'map', 'alphaMap', 'emissiveMap', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'lightMap', 'bumpMap', 'envMap',
  'emissiveIntensity', 'roughness', 'metalness', 'envMapIntensity', 'aoMapIntensity', 'lightMapIntensity', 'bumpScale',
  'transmission', 'thickness', 'ior', 'clearcoat', 'clearcoatRoughness', 'sheen', 'sheenRoughness', 'iridescence', 'specularIntensity',
];
const MIRROR_COLORS = ['color', 'emissive', 'sheenColor', 'specularColor', 'attenuationColor'];

export class GameEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private composer: EffectComposer;
  private bloomPass: UnrealBloomPass;
  public pipeline: RenderPipeline;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  /** Per-frame callbacks added by opt-in hooks (empty in normal play). */
  private frameHooks: ((dt: number) => void)[] = [];
  private hemiLight: THREE.HemisphereLight;
  private sunLight: THREE.DirectionalLight;
  private sunTarget = new THREE.Object3D();
  private skyDome: ReturnType<typeof createSkyDome>;
  private dayHdrTexture: THREE.Texture | null = null;
  /** Path-traced photo mode (P): its module loads on first use; nothing exists until then. */
  private photo: PhotoMode | null = null;
  /** Enter photo mode after ~6 s without input (off by default; ?photoIdle turns it on). */
  public photoIdleAuto = new URLSearchParams(location.search).has('photoIdle');
  private lastInputAt = performance.now();
  private photoReq = 0;
  private city: SingaporeCityResult;
  private tiles: TilesRenderer | null = null;
  private tilesCalibrated = false;
  private tilesCalibStart = 0;
  private lastCalibAttempt = 0;
  private tilesLoadedFlag = false;
  /** loaded tile scenes, and those still to be tested against the clip mask (see cullClippedTiles) */
  private tileScenes = new Set<THREE.Object3D>();
  private tileCullQueue: THREE.Object3D[] = [];
  private tileMaskVersion = -1;
  private tileCullStats = { tested: 0, hidden: 0 };
  /** the photogrammetry is unlit and baked in daylight: shaded down with the night (toggleTimeOfDay) */
  private tileLum = { value: new THREE.Color(1, 1, 1) };
  private tileTriQueue: { mesh: THREE.Mesh; scene: THREE.Object3D; viaGroup: boolean }[] = [];
  private tileClipH: Float32Array | null = null;
  private tileRaycaster = new THREE.Raycaster();
  private cooks: THREE.Object3D[] = [];
  private life!: PeopleLife;
  private seatedDiners: { root: THREE.Object3D; heading: number; bones: { thighL?: THREE.Bone; shinL?: THREE.Bone; thighR?: THREE.Bone; shinR?: THREE.Bone }; thighDir?: THREE.Vector3; shinDir?: THREE.Vector3 }[] = [];

  private dracoLoader: DRACOLoader;
  private dracoRecycle = 0;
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
  private people: PersonEntity[] = [];
  /** the crowd director (switch heroCrowd) */
  private heroCrowd: HeroCrowd | null = null;
  /** Makes and releases the people inside real shop rooms (set once the avatars have loaded). */
  public roomPeople: RoomPeopleApi | null = null;
  private nearPerson: PersonEntity | null = null;
  private pendingShake: PersonEntity | null = null;
  /** Person the player is talking to (card / quiz open): kept ~0.9 m apart, facing each other. */
  private engaged: PersonEntity | null = null;
  private _res = { x: 0, z: 0 };
  private playerArm: { arm?: THREE.Object3D; fore?: THREE.Object3D } = {};
  private playerShakeStart = 0;
  private playerModel: THREE.Object3D | null = null;
  private lastFriction = -1e9;
  private frictionStart = -1e9;
  private frictionAction: BlockedAction = 'walk';
  private audioCtx: AudioContext | null = null;
  private headOut = { x: 0, y: 0, visible: false };
  private _head = new THREE.Vector3();
  /** Kind of the last person a handshake was resolved with (e.g. 'diner'). */
  public lastShakeKind: string | null = null;
  private playerShakeUntil = 0;
  private trafficVehicles: AmbientTrafficVehicle[] = [];
  private transitBuses: TransitBus[] = [];
  /** District traffic on the lane graph (opt-in ?heroTraffic=1): replaces the South Bridge Rd spine cars. */
  private heroTraffic: HeroTraffic | null = null;
  private readonly heroTrafficWanted = heroTrafficOn();
  private heroObstacles: Obstacle[] = [];
  private heroDriverCars = new WeakMap<THREE.Object3D, AmbientTrafficVehicle>();
  private busStopDists: { dist: number; code: string }[] | null = null;
  private carLods: { group: THREE.Object3D; detail: THREE.Object3D[]; small: THREE.Object3D[]; near: THREE.Object3D[]; far: THREE.Mesh[]; level: number }[] = [];
  /** The Rocketbox avatars police officers wear have loaded (see loadHumanAndVehicleAssets). */
  private policeRigReady = false;
  private makeHumanFn: ((female: boolean, variant: number, role?: LookRole, forced?: Look, mo?: RbMakeOpts) => { model: THREE.Object3D; mixer: THREE.AnimationMixer; clips: any }) | null = null;
  private driverPool: CarDriver[] = [];
  private driverSerial = 0;
  private lastDriverAssign = 0;
  /** Claimed traffic cars that still have their driver in the seat, by spot id. */
  private carjacks = new Map<string, { driver: CarDriver; tv: AmbientTrafficVehicle; name: string }>();
  private exitingDrivers: { d: CarDriver; t0: number; yaw: number; walking: boolean; angry?: boolean }[] = [];
  private tauntIdx = 0;

  private isSitting = false;
  private activeVehicle: LiveSpotInstance | null = null;
  private cameraMode: CameraMode = 'third-person';
  /** performance.now() when the title-screen camera drift started; null when off. */
  attractStart: number | null = null;
  private timeOfDay: TimeOfDay = 'day';
  // Locked until the UI says otherwise (speak 走 first). App.setLocks() opens these up.
  private locks: MovementLocks = { canWalk: false, canRun: false, canDrive: false };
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
  private metNpcIds = new Set<string>();
  private lastPedHit = 0;
  /** Since when (ms) a pedestrian has been holding the car up, and the last frame they did. */
  private pedHoldSince = 0;
  private pedHoldLast = -1e9;
  /** Knockdowns, wanted stars and police pursuits. */
  private chaos!: ChaosSystem;
  /** People on foot: avoidance, traffic braking corridors, car hit tests (body/crowd.ts). */
  private crowd = new Crowd({
    blocked: (x, z, pad) => this.city.isPointBlocked(x, z, pad),
    isRoad: (x, z) => this.isRoadAt(x, z),
    isDown: (p) => this.chaos.isDown(p as unknown as ChaosPerson),
  });
  private shovePose = new ShovePose();
  private lastShove = 0;
  private _pedOut = { down: false };
  private _bodyOut = { x: 0, y: 0, z: 0, vx: 0, vz: 0 };
  private _motion = { x: 0, z: 0, heading: 0, speed: 0, halfW: 0.95, halfL: 2.3, boxH: 0 };
  private camShakeStart = -1e9;
  private camShakeMs = 1;
  private camShakeAmp = 0;
  /** Progression perks: multipliers for run speed and car top speed. */
  public runSpeedMul = 1;
  public carSpeedMul = 1;
  /** Arcade car model (src/game/drive) and the chase / follow camera (src/game/camera). */
  private _drive: DriveController | null = null;
  private camRig!: CameraRig;
  private lastCamMouseAt = -1e9;
  /** Cars the player has crashed into: shoved, spun, then back to their lane. */
  private knock = new VehicleKnock();
  private props!: PropSystem;

  private rafId = 0;
  private frameNo = 0;
  private shopLod: ((x: number, z: number) => void) | null = null;
  public staticBatchInfo: { meshes: number; batches: number } | null = null;
  public instanceChunkInfo: { split: number; chunks: number } | null = null;
  /** Static shadow casters under ~1.2 m radius: switched off while driving. */
  private smallCasters: THREE.Mesh[] | null = null;
  private smallCastersOff = false;
  private smallCastersTier = false;

  /**
   * Maxwell hall's stalls, signs, menu boards and tables sit under the hall roof, which already shades
   * them: their own shadow-map draws (~120 per shadow frame) are invisible. Only the big structure casts.
   */
  private dropHallInteriorShadows() {
    const palms = this.scene.getObjectByName('maxwellPalms');
    let hall = palms?.parent ?? null;
    while (hall && hall.parent && hall.parent !== this.scene) hall = hall.parent;
    if (!hall) return;
    const sphere = new THREE.Sphere();
    hall.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.castShadow || (m as any).isInstancedMesh || m.name === 'maxwellPalms') return;
      if (!m.geometry.boundingSphere) m.geometry.computeBoundingSphere();
      sphere.copy(m.geometry.boundingSphere!).applyMatrix4(m.matrixWorld);
      if (sphere.radius < 2.5) m.castShadow = false;
    });
  }

  private collectSmallCasters(excluded: Set<THREE.Object3D>) {
    const out: THREE.Mesh[] = [];
    const sphere = new THREE.Sphere();
    const walk = (o: THREE.Object3D) => {
      if (excluded.has(o) || o.userData.noBatch) return;
      const m = o as THREE.Mesh;
      if (m.isMesh && m.castShadow && !(m as any).isSkinnedMesh) {
        const g = m.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        sphere.copy(g.boundingSphere!).applyMatrix4(m.matrixWorld);
        if (!(m as any).isInstancedMesh && sphere.radius < 1.2) out.push(m);
      }
      for (const c of o.children) walk(c);
    };
    for (const c of this.scene.children) walk(c);
    this.smallCasters = out;
  }
  /** Pixel-ratio cap for the current tier; adaptive resolution scales below it. */
  private basePixelRatio = 1;
  private resizeObs: ResizeObserver | null = null;
  private lastShadowX = NaN;
  private lastShadowZ = NaN;
  /** Adaptive graphics quality (F8 / ?gfx= / auto). */
  public quality!: AdaptiveQuality;
  private peopleHideDist = PEOPLE_HIDE_DIST;
  private peopleShadowDist = PEOPLE_SHADOW_DIST;

  /**
   * The sun's shadow map, made here before three would make it. three's own (r172) is an RGBA8 target
   * holding the depth packed into 32 bits, plus a 24-bit depth buffer that only sorts the casters
   * while the map is drawn: 128 MB at 4096 px. Here the target keeps the packed depth's two leading
   * bytes (RG8: three's shader writes the same four, the last two fall away, and its unpacking reads
   * them back as zero), and the caster sort uses a 16-bit depth buffer. Both are 16-bit depth over the
   * shadow camera's 5-280 m: steps of 4 mm, a twentieth of the shadow bias (9.6 cm), so no shadow
   * moves. Half the memory: 64 MB less at 4096 px, 16 MB at 2048.
   */
  private ensureSunShadowMap() {
    const sh = this.sunLight?.shadow;
    if (!sh || sh.map) return;
    const w = sh.mapSize.x, h = sh.mapSize.y;
    const max = this.renderer.capabilities.maxTextureSize;
    if (w > max || h > max) return; // three clamps these itself
    const depth = new THREE.DepthTexture(w, h, THREE.UnsignedShortType);
    const map = new THREE.WebGLRenderTarget(w, h, { format: THREE.RGFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, depthTexture: depth });
    map.texture.name = this.sunLight.name + '.shadowMap';
    (sh as any).map = map;
    sh.camera.updateProjectionMatrix();
  }

  private applyQuality = (s: QualityState) => {
    const t = TIER_SETTINGS[s.tier];
    this.pipeline.setQuality(s.tier);
    this.basePixelRatio = Math.min(window.devicePixelRatio, t.maxPixelRatio);
    const pr = this.basePixelRatio * s.scale;
    if (this.renderer.getPixelRatio() !== pr) {
      this.renderer.setPixelRatio(pr);
      this.pipeline.setPixelRatio(pr);
    }
    // On high, AO is the first thing to go while the resolution is scaled down.
    this.pipeline.setUnderPressure(s.scale < 1);
    const sh = this.sunLight.shadow;
    if (sh.mapSize.x !== t.shadowMapSize) {
      sh.mapSize.set(t.shadowMapSize, t.shadowMapSize);
      sh.map?.dispose();
      (sh as any).map = null;
    }
    this.ensureSunShadowMap();
    const cam = sh.camera;
    if (cam.right !== t.shadowHalf) {
      cam.left = cam.bottom = -t.shadowHalf;
      cam.right = cam.top = t.shadowHalf;
      cam.updateProjectionMatrix();
    }
    // Normal offset in step with the shadow map's texel (one texel is 3.2 cm on high, 5.7 cm on medium, 9 cm on
    // low): at a fixed 2 cm, a wall the sun grazes shadowed itself in a speckle of acne on every tier below
    // high and on high wherever the sun ran along a wall. 0.85 of a texel clears it without lifting shadows
    // off their casters (the depth bias stays at 9.6 cm).
    sh.normalBias = Math.max(0.02, ((2 * t.shadowHalf) / t.shadowMapSize) * SHADOW_NORMAL_TEXELS);
    this.perf.shadowEvery = t.shadowEvery;
    this.perf.tilesEvery = t.tilesEvery;
    this.smallCastersTier = t.smallCastersOff;
    const shop = this.scene.getObjectByName('shophouses');
    if (shop) shop.userData.lodScale = t.detailScale;
    this.applyPropShadows();
    this.renderer.shadowMap.needsUpdate = true;
    if (this.tiles) {
      this.tiles.errorTarget = t.tilesErrorTarget;
      this.tiles.setResolutionFromRenderer(this.camera, this.renderer);
      this.applyTileCacheBudget();
    }
    if (this.rbHd) this.rbHd.max = t.hdPeople;
    this.peopleHideDist = Math.min(PEOPLE_HIDE_DIST, t.peopleDistance);
    this.peopleShadowDist = Math.min(PEOPLE_SHADOW_DIST, t.shadowCasterDistance);
  };

  /** The tier's tile cache budget (docs/perf/BUDGETS.md); the cache evicts down to it as it next loads. */
  private applyTileCacheBudget() {
    const lru = (this.tiles as any)?.lruCache;
    if (!lru) return;
    const [lo, hi] = TIER_SETTINGS[this.quality.tier].tileCacheMB;
    lru.minBytesSize = lo * 1048576;
    lru.maxBytesSize = hi * 1048576;
  }

  /** Runtime performance knobs (also handy for A/B tests via window.__zb.perf). */
  public perf = { tilesEvery: 2, shadowEvery: 2 };
  private clock = new THREE.Clock();
  private lastHudEmit = 0;
  private callbacks: GameEngineCallbacks;

  constructor(container: HTMLElement, callbacks: GameEngineCallbacks) {
    bootMark('engine');
    this.container = container;
    this.callbacks = callbacks;

    // Spawn on South Bridge Road granite/red-brick sidewalk right between Maxwell MRT & Buddha Tooth Relic Temple!
    this.playerPos = new THREE.Vector3(-9.5, 0.12, 4.5);

    // No MSAA on the canvas: everything is drawn through the composer (FXAA / SMAA there), and a
    // multisampled Retina backbuffer costs fill rate and memory for nothing.
    this.renderer = new THREE.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
    trackGeometryUploads(this.renderer.getContext()); // which buffer holds which vertex array (gpuMemory.ts)
    // a shader that fails to compile draws nothing, silently: report it (see shaderGuard.ts)
    installShaderGuard(this.renderer, () => this.scene ?? null);
    installAttributeGuard(() => this.scene ?? null);
    (window as any).__zbSamplers = () => samplerAudit(this.renderer, this.scene ?? null);
    // The tier sets the real cap (adaptive quality); 1.25 until it is applied.
    this.basePixelRatio = Math.min(window.devicePixelRatio, 1.25);
    this.renderer.setPixelRatio(this.basePixelRatio);
    this.renderer.setSize(container.clientWidth, container.clientHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Tone curve and exposure are owned by RenderPipeline (Khronos PBR Neutral by default).
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.life = new PeopleLife(this.scene);
    this.scene.background = DAY_HAZE.clone();
    // Humid tropical aerial perspective: distant tiles fade to the same haze as the sky's horizon.
    this.scene.fog = new THREE.FogExp2(DAY_HAZE.clone(), DAY_FOG_DENSITY);

    this.skyDome = createSkyDome();
    this.skyDome.mesh.scale.setScalar(10);
    this.skyDome.mesh.visible = false;
    this.scene.add(this.skyDome.mesh);

    this.camera = new THREE.PerspectiveCamera(
      48,
      container.clientWidth / container.clientHeight,
      0.25,
      8000
    );
    this.camRig = new CameraRig(this.camera);

    // Photographic pipeline: HDRI IBL + photo sky, N8AO, bloom, ACES, SMAA, camera grade.
    bootMark('renderer');
    this.pipeline = new RenderPipeline(this.renderer, this.scene, this.camera, container.clientWidth, container.clientHeight);
    this.pipeline.ssrPass.flag = ssrParams;
    this.composer = this.pipeline.composer;
    this.bloomPass = this.pipeline.bloomPass;
    this.loadDaytimeHdriSky();

    // Bright equatorial Singapore sunlight + cool blue sky hemisphere fill
    this.hemiLight = new THREE.HemisphereLight(DAY_HEMI_SKY, DAY_HEMI_GROUND, DAY_HEMI);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(DAY_SUN_COLOR, DAY_SUN);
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

    // Graphics tier (auto by default): sets pixel ratio, post chain, shadow map, tile detail, LOD.
    bootMark('pipeline');
    this.quality = new AdaptiveQuality(this.renderer, this.applyQuality);
    // compressed textures at this tier's sizes (ktx.ts): before anything asks for a texture
    initKtx(this.renderer, this.quality.tier);
    // low tier: canvas atlases and photos at most 1024 px on the GPU (gpuMemory.capTextureSize)
    if (this.quality.tier === 'low') capTextureSize(this.renderer, 1024);
    this.quality.init();

    bootMark('quality');
    this.city = buildPhotorealisticSingapore(this.scene);
    interiors.attach(this.scene);
    heroFood.attach(this.scene); // opt-in close-up food (off unless ?herofood=1); builds nothing until a table places a setting
    registerHeroTables(); // with the switch on, the walk-in rooms' tables take the hero settings (interiors/room/tableHook.ts)
    (window as any).__heroFood = heroFood;
    shopRooms.attach(this.scene, this.renderer);
    heroShopfronts.attach(this.scene);
    // walking into a shop: muffle the street, a café murmur, and name the place
    const named = new Map<string, number>();
    interiors.onChange((e) => {
      ambientAudio.setIndoor(e.ambience ?? null);
      // only places with a counter: the story's office and server room have nothing to order
      const hasCounter = Boolean(e.id) && interiors.counters().some((c) => c.room === e.id);
      if (e.id && hasCounter && performance.now() - (named.get(e.id) ?? -1e9) > 90000 && named.set(e.id, performance.now())) gameEvents.emit({ type: 'notify', title: e.en ?? '', body: 'Walk up to the counter to order.', hanzi: e.cn ?? undefined });
    });
    bootMark('city started');
    this.playerPos.y = this.city.getWalkableFloorY(this.playerPos.x, this.playerPos.z);
    // Breakable / drive-through street props (src/game/props): registered once the city is built,
    // before static batching merges the loose meshes
    this.props = new PropSystem({
      scene: this.scene,
      city: this.city,
      camera: () => this.camera,
      renderer: this.renderer,
      floorY: (x, z) => this.city.getWalkableFloorY(x, z),
      survey: () => (window as any).__surveyTrees ?? null,
      trauma: (a) => this.camRig.addTrauma(a),
      sound: (strength) => ambientAudio.impact(strength, 0),
      vandalism: (pts) => this.chaos?.vandalism(pts),
    });
    this.city.readyPromise.then(() => this.props.init()).catch((err) => console.warn('props layer skipped', err));

    this.dracoLoader = new DRACOLoader();
    this.dracoLoader.setDecoderPath('/draco/');
    this.gltfLoader = new GLTFLoader();
    this.gltfLoader.setDRACOLoader(this.dracoLoader);
    this.gltfLoader.setMeshoptDecoder(MeshoptDecoder);
    this.dracoRecycle = window.setInterval(() => recycleIdleDracoWorkers(this.dracoLoader), 6000);

    const pShadow = this.makeSoftShadow(1.05, 1.05, 0.56);
    pShadow.position.y = 0.015;
    this.playerRoot.add(pShadow);
    this.playerRoot.position.copy(this.playerPos);
    this.playerRoot.rotation.y = this.playerYaw;
    this.scene.add(this.playerRoot);

    this.initSpotAnchors();
    this.loadHumanAndVehicleAssets();
    this.initGoogleTiles();
    this.scheduleStaticBatching();
    this.city.readyPromise.then(() => this.markLoaded('world')).catch(() => this.markLoaded('world'));

    window.addEventListener('resize', this.handleResize);
    // The container can get its size after the engine starts (layout still settling, no window
    // resize event): follow the element itself too.
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObs = new ResizeObserver(() => {
        const r = this.renderer.getSize(new THREE.Vector2());
        if (r.x !== container.clientWidth || r.y !== container.clientHeight) this.handleResize();
      });
      this.resizeObs.observe(container);
    }
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('blur', this.clearKeys);
    document.addEventListener('visibilitychange', this.clearKeys);
    this.renderer.domElement.addEventListener('mousedown', this.handleMouseDown);
    window.addEventListener('mousemove', this.handleMouseMove);
    window.addEventListener('mouseup', this.handleMouseUp);

    this.chaos = this.createChaos();
    this.createVehicleSystems();
    (window as any).__zb = this;
    // Hero person hook (people/hero/heroDev.ts): loads nothing until it is called
    installHeroHook(this.scene, (fn) => this.frameHooks.push(fn));
    // Collision audit hook (props/devHooks.ts): loads nothing until a test calls it
    installAuditHook({
      renderer: this.renderer,
      scene: this.scene,
      world: this.city,
      dynamic: () => [
        this.playerRoot,
        ...this.spots.flatMap((s) => (s.vehicleState ? [s.vehicleState.group] : [])),
        ...this.trafficVehicles.map((t) => t.group),
        ...this.transitBuses.map((b) => b.group),
        ...(this.chaos ? this.chaos.copGroups() : []),
      ],
    });
    (window as any).__interiors = interiors;
    bootMark('engine ready');
    this.animate();
  }

  private async initGoogleTiles() {
    try {
      const early = (window as any).__zbMapsCfg as Promise<any> | undefined;
      const cfg = await (early ?? Promise.reject()).catch(() => fetch('/api/maps-config').then((r) => r.json()));
      if (!cfg?.mapsApiKey) {
        console.warn('No Maps key: skipping Google 3D Tiles');
        setSkylineFallback(true); // plain massing skyline in place of the tiles
        this.markLoaded('tiles');
        return;
      }
      const tiles = new TilesRenderer();
      const auth = new GoogleCloudAuthPlugin({ apiToken: cfg.mapsApiKey, autoRefreshToken: true }) as any;
      // The download queue frees a slot as soon as a tile's response headers arrive, so without
      // this every queued tile's body streams at once and they share the bandwidth evenly: on a
      // slow connection the tiles the camera stands in finish last. Reading the body inside the
      // job keeps the queue's limit (and its nearest-first order) on the actual downloads.
      const authFetch = auth.fetchData.bind(auth);
      auth.fetchData = async (url: string, options: RequestInit) => {
        const res = await authFetch(url, options);
        // Refused (the shared daily cap on root loads, or a bad key): give the tiles ~8 s to come in
        // anyway, then play on with the procedural city (see dropGoogleTiles).
        if (res instanceof Response && (res.status === 403 || res.status === 429) && !this.tilesRefusedTimer) {
          this.tilesRefusedTimer = window.setTimeout(() => {
            if (this.tiles === tiles && !((tiles as any).stats?.loaded > 0)) this.dropGoogleTiles(`refused (${res.status})`);
          }, 8000);
        }
        if (!(res instanceof Response) || !res.ok) return res;
        const body = await res.arrayBuffer();
        return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
      };
      tiles.registerPlugin(auth);
      tiles.registerPlugin(new GLTFExtensionsPlugin({ dracoLoader: this.dracoLoader }) as any);
      tiles.registerPlugin(
        new ReorientationPlugin({
          lat: 1.28098 * THREE.MathUtils.DEG2RAD,
          lon: 103.84452 * THREE.MathUtils.DEG2RAD,
          height: 22,
          recenter: true,
        }) as any
      );
      // 6 px screen-space error: same tiles on screen around Chinatown as 3, but the traversal touches
      // half as many nodes (~4200 -> ~2000), halving tiles.update() CPU.
      tiles.errorTarget = TIER_SETTINGS[this.quality.tier].tilesErrorTarget;
      (tiles as any).loadSiblings = false;
      // Until the people and car models (on the same critical path) have downloaded, the tiles
      // download 6 at a time instead of 25, so on a slow connection they share the bandwidth
      // instead of starving them. loadHumanAndVehicleAssets() lifts the cap.
      const dq = (tiles as any).downloadQueue;
      if (dq && !this.modelsFetched) {
        this.tileJobsFull = dq.maxJobsPerOrigin ?? 25;
        dq.maxJobsPerOrigin = Math.min(6, this.tileJobsFull);
      }
      // A tile whose whole volume the clip mask discards is never drawn: count it as out of view, so
      // neither it nor its children (which lie inside it) are ever downloaded or parsed: about one
      // tile request in seven around the start street is such a cleared-ground or replaced-block tile.
      const baseViewError = (tiles as any).calculateTileViewError.bind(tiles);
      (tiles as any).calculateTileViewError = (tile: any, target: any) => {
        baseViewError(tile, target);
        if (target.inView && this.tileVolumeClipped(tile)) target.inView = false;
      };
      // Tiles are re-traversed only every other frame (see animate); keep loaded-but-offscreen tiles
      // displayable so turning the camera between traversals never shows holes.
      tiles.displayActiveTiles = true;
      tiles.setCamera(this.camera);
      tiles.setResolutionFromRenderer(this.camera, this.renderer);
      tiles.addEventListener('load-model', (e: any) => {
        e.scene.traverse((obj: any) => {
          if (!obj.isMesh) return;
          obj.castShadow = false;
          obj.receiveShadow = false;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          mats.forEach((m: THREE.Material) => {
            this.patchTileMaterial(m);
            // Photogrammetry facades are mostly seen at grazing angles: 4x anisotropic keeps them sharp.
            const map = (m as THREE.MeshStandardMaterial).map;
            if (map && map.anisotropy < 4) map.anisotropy = 4;
          });
        });
        this.tilesLoadedFlag = true;
      });
      // Tiles whose every pixel the clip mask discards cost draw calls for nothing: test each new tile
      // (a few per frame, see cullClippedTiles) and hide its meshes if the shader would drop them all.
      tiles.addEventListener('load-model', (e: any) => {
        // The parsed glTF result is kept on the tile as metadata, and its parser caches the tile's whole
        // binary (compressed meshes, photo bytes) for as long as the tile is loaded. Only the asset
        // block is ever read again (the Google attribution): keep that, let the rest go.
        const ed = e.tile?.engineData;
        if (ed?.metadata?.parser) ed.metadata = { asset: ed.metadata.asset };
        this.tileScenes.add(e.scene);
        this.tileCullQueue.push(e.scene);
        // Upload the new tile's textures ahead of its first draw (see uploadTileTextures).
        e.scene.traverse((o: any) => {
          for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
            if (m.map && m.map.image) {
              // the decoded photo is dead weight once on the GPU (a tile is never re-uploaded: it is
              // disposed and fetched again if it comes back into view)
              releaseAfterUpload(m.map);
              this.tileUploadQueue.push(m.map);
              m.map.addEventListener('dispose', this.onTileTexDispose);
            }
          }
        });
      });
      tiles.addEventListener('dispose-model', (e: any) => {
        this.tileScenes.delete(e.scene);
      });
      // The root tileset itself failed (refused, offline): no tiles this session.
      tiles.addEventListener('load-error', (e: any) => {
        if (!e.tile) this.dropGoogleTiles(String(e.error?.message ?? e.error ?? 'root tileset failed'));
      });
      // Fires whenever the queue for the current view drains: the street around the camera is in.
      tiles.addEventListener('tiles-load-end', () => {
        if (((tiles as any).stats?.loaded ?? 0) >= 150) this.markLoaded('tiles');
      });
      this.scene.add(tiles.group);
      this.tiles = tiles;
      this.applyTileCacheBudget();
      this.tilesCalibStart = performance.now();
    } catch (err) {
      console.error('Google 3D Tiles failed to start:', err);
      setSkylineFallback(true);
      this.markLoaded('tiles');
    }
  }

  /**
   * Google refused the tiles (the daily root-load cap shared with the live site, or a bad key): stop
   * asking, free the renderer and let the title screen go on with the procedural city. Deferred a
   * tick, since it can be called from inside tiles.update().
   */
  private tilesRefusedTimer = 0;
  private dropGoogleTiles(why: string) {
    const tiles = this.tiles;
    if (!tiles) return;
    this.tiles = null;
    window.clearTimeout(this.tilesRefusedTimer);
    console.warn(`Google 3D Tiles unavailable (${why}): playing with the procedural city`);
    this.markLoaded('tiles');
    window.setTimeout(() => {
      this.scene.remove(tiles.group);
      this.tileScenes.clear();
      this.tileCullQueue.length = 0;
      this.tileUploadQueue.length = 0;
      try {
        tiles.dispose();
      } catch {
        // a half-started renderer may throw on dispose: it is unreachable either way
      }
    }, 0);
  }

  /**
   * Clip-height map of the tile mask (see cullClippedTiles), or null while the mask is still the
   * empty placeholder. Rebuilt when the mask changes.
   */
  private tileClipMap(): { HM: Float32Array; R: number; mb: { minX: number; minZ: number; size: number } } | null {
    const city = this.city;
    if (!city) return null;
    const mask = city.maskTexture;
    if (mask.version < 2) return null; // version 1 is the empty placeholder mask
    if (mask.version !== this.tileClipVersion) {
      this.tileClipVersion = mask.version;
      this.tileClipH = null;
    }
    const R = mask.image.width;
    const mb = city.maskBounds;
    if (!this.tileClipH) {
      const data = mask.image.data as Uint8Array;
      const H = new Float32Array(R * R);
      for (let p = 0; p < R * R; p++) {
        const i = p * 4;
        const r = data[i] / 255, g = data[i + 1] / 255, b = data[i + 2] / 255, a = data[i + 3] / 255;
        let h = 0.25;
        if (a < 0.75) h = a > 0.25 ? Infinity : 52.0;
        if (g > 0.85) h = Math.max(h, 40.0);
        else if (g > 0.5) h = Math.max(h, 16.0);
        else if (g > 0.2) h = Math.max(h, 8.0);
        if (r > 0.75) h = Math.max(h, 3.2);
        else if (r > 0.25) h = Math.max(h, 6.0);
        if (b > 0.5) h = Math.max(h, 0.7);
        H[p] = h;
      }
      // 3x3 min filter (separable)
      const T = new Float32Array(R * R), M = new Float32Array(R * R);
      for (let y = 0; y < R; y++)
        for (let x = 0; x < R; x++) {
          const o = y * R;
          T[o + x] = Math.min(H[o + Math.max(0, x - 1)], H[o + x], H[o + Math.min(R - 1, x + 1)]);
        }
      for (let y = 0; y < R; y++)
        for (let x = 0; x < R; x++) M[y * R + x] = Math.min(T[Math.max(0, y - 1) * R + x], T[y * R + x], T[Math.min(R - 1, y + 1) * R + x]);
      this.tileClipH = M;
    }
    return { HM: this.tileClipH!, R, mb };
  }

  /**
   * True when the mask discards everything inside a tile's bounding volume: such a tile (and its
   * children, which lie inside it) is never drawn, so it is treated as out of view and never
   * downloaded. Cached per tile for the current mask and tiles-group height.
   */
  private tileVolumeClipped(tile: any): boolean {
    const cm = this.tileClipMap();
    const tiles = this.tiles;
    if (!cm || !tiles) return false;
    const gy = tiles.group.position.y;
    const c = tile.__zbClip;
    if (c && c.v === this.tileClipVersion && c.gy === gy) return c.clipped;
    const bv = tile.engineData?.boundingVolume;
    let clipped = false;
    if (bv) {
      const box = this._tvBox, m = this._tvMat, p = this._tvPt, wb = this._tvWorld;
      bv.getOBB(box, m);
      m.premultiply(tiles.group.matrixWorld);
      wb.makeEmpty();
      for (let i = 0; i < 8; i++) {
        p.set(i & 1 ? box.max.x : box.min.x, i & 2 ? box.max.y : box.min.y, i & 4 ? box.max.z : box.min.z).applyMatrix4(m);
        wb.expandByPoint(p);
      }
      const { HM, R, mb } = cm;
      const sx = R / mb.size;
      const h = wb.max.y;
      const px0 = Math.floor((wb.min.x - mb.minX) * sx), px1 = Math.floor((wb.max.x - mb.minX) * sx);
      const py0 = Math.floor((wb.min.z - mb.minZ) * sx), py1 = Math.floor((wb.max.z - mb.minZ) * sx);
      if (px0 >= 0 && py0 >= 0 && px1 < R && py1 < R && (px1 - px0 + 1) * (py1 - py0 + 1) <= 250000) {
        clipped = true;
        for (let py = py0; py <= py1 && clipped; py++) for (let px = px0; px <= px1; px++) if (!(h < HM[py * R + px])) { clipped = false; break; }
      }
    }
    tile.__zbClip = { v: this.tileClipVersion, gy, clipped };
    return clipped;
  }
  private tileClipVersion = -1;
  private _tvBox = new THREE.Box3();
  private _tvMat = new THREE.Matrix4();
  private _tvPt = new THREE.Vector3();
  private _tvWorld = new THREE.Box3();

  /**
   * The start view's tiles are in once every tile still loading for the view is a last refinement:
   * its screen-space error (which is what its parent, drawn meanwhile, is off by, halved) is within
   * 1.5x of the target. Downloads run coarse and high-error first, so the tail of the queue is fine
   * detail across the view, and the tile cache usually fills (refusing the rest) soon after; that
   * tail streams in behind the title instead of holding it.
   */
  private checkTilesGate() {
    const t = this.tiles as any;
    if (!t || (t.stats?.loaded ?? 0) < 150 || !this.loadMarks.world) return;
    let pending = 0;
    let worst = 0;
    for (const tile of t.loadingTiles as Set<any>) {
      if (!tile.traversal?.inFrustum) continue;
      pending++;
      const e = tile.traversal.error;
      if (!(e <= worst)) worst = e; // NaN / Infinity (tileset JSON levels) count as not ready
    }
    // On a slow connection the tiles are the last thing left: from then on the bound loosens by a
    // quarter of the target a second, to at most 4x (a pending tile's parent at most two levels
    // coarse). What is still pending keeps refining behind the title.
    const m = this.loadMarks;
    const restAt = m.people && m.cars && m.batched && m.warm ? Math.max(m.people, m.cars, m.batched, m.warm) : 0;
    const waited = restAt ? Math.max(0, performance.now() - this.loadT0 - restAt) / 1000 : 0;
    const k = Math.min(4, 1.5 + 0.25 * waited);
    if (pending && worst <= k * t.errorTarget) this.markLoaded('tiles');
  }

  /**
   * Hide tile meshes that the clip mask discards entirely.
   *
   * Per mask version a clip-height map is built: for every texel, the height below which the
   * patchTileMaterial rule discards a fragment there, then min-filtered over the 3x3 neighbourhood
   * (the mask is sampled with linear filtering). A fragment at height h over a texel is certainly
   * discarded when h is under that value.
   *  1. Cheap test: the mesh's world AABB top is under the clip height of every texel it covers.
   *  2. Otherwise, for meshes inside the mask that are not huge low-detail tiles, a triangle test
   *     (a time-budgeted queue): every vertex, edge midpoint and centroid of every triangle (more
   *     points on long triangles) is under the clip height of its texel. Tiles that only carry the
   *     cleared street ground and replaced blocks around the player fail test 1 on a single kept
   *     texel at their corner but pass this one.
   */
  /** Tile textures waiting for upload, oldest first. */
  private tileUploadQueue: THREE.Texture[] = [];
  /** Tile textures disposed while still queued: uploading those would leak a GPU texture. */
  private tileTexDead = new WeakSet<THREE.Texture>();
  private onTileTexDispose = (e: { target: THREE.Texture }) => {
    this.tileTexDead.add(e.target);
  };

  /**
   * A tile's textures go up to the GPU when it is first drawn, all in that frame: a burst of tiles
   * arriving together cost one frame tens of ms of texImage2D (and image decode where the image is
   * not an ImageBitmap). Parsing ends a frame or more before a tile is shown, so upload them here
   * instead, a few ms a frame; anything drawn before its turn still uploads on draw as before.
   */
  private uploadTileTextures() {
    const q = this.tileUploadQueue;
    if (!q.length) return;
    const props = this.renderer.properties;
    const t0 = performance.now();
    let i = 0;
    while (i < q.length && performance.now() - t0 < 2.5) {
      const t = q[i++];
      // skip textures already uploaded (drawn first) or whose tile has since been disposed
      t.removeEventListener('dispose', this.onTileTexDispose as any);
      if (this.tileTexDead.has(t) || (props.get(t) as any).__webglInit || !t.image) continue;
      this.renderer.initTexture(t);
    }
    q.splice(0, i);
  }

  private cullClippedTiles() {
    const city = this.city;
    const tiles = this.tiles;
    if (!city || !tiles) return;
    const mask = city.maskTexture;
    if (mask.version !== this.tileMaskVersion) {
      this.tileMaskVersion = mask.version;
      this.tileCullQueue = [...this.tileScenes];
      this.tileTriQueue = [];
      this.tileClipH = null;
    }
    const cm = this.tileClipMap();
    if (!cm) return; // version 1 is the empty placeholder mask
    const { R, mb } = cm;
    const HM = cm.HM;
    const sx = R / mb.size;
    // clip height under a world point (-1 outside the mask: the shader keeps everything there)
    const clipH = (x: number, z: number) => {
      const px = Math.floor((x - mb.minX) * sx), py = Math.floor((z - mb.minZ) * sx);
      if (px < 0 || py < 0 || px >= R || py >= R) return -1;
      return HM[py * R + px];
    };
    const groupMW = tiles.group.matrixWorld;
    const box = new THREE.Box3();
    const m4 = new THREE.Matrix4();
    const boxClipped = (bb: THREE.Box3) => {
      const h = bb.max.y;
      const px0 = Math.floor((bb.min.x - mb.minX) * sx), px1 = Math.floor((bb.max.x - mb.minX) * sx);
      const py0 = Math.floor((bb.min.z - mb.minZ) * sx), py1 = Math.floor((bb.max.z - mb.minZ) * sx);
      if (px0 < 0 || py0 < 0 || px1 >= R || py1 >= R) return false;
      if ((px1 - px0 + 1) * (py1 - py0 + 1) > 250000) return false;
      for (let py = py0; py <= py1; py++) for (let px = px0; px <= px1; px++) if (!(h < HM[py * R + px])) return false;
      return true;
    };
    for (let n = 0; n < 24 && this.tileCullQueue.length; n++) {
      const scene = this.tileCullQueue.pop()!;
      if (!this.tileScenes.has(scene)) continue;
      scene.updateMatrixWorld(true);
      // tile scenes may not be parented to the tiles group yet: resolve their world matrix through it
      const viaGroup = scene.parent !== tiles.group;
      scene.traverse((obj: any) => {
        if (!obj.isMesh || !obj.geometry) return;
        if (!obj.geometry.boundingBox) obj.geometry.computeBoundingBox();
        m4.copy(obj.matrixWorld);
        if (viaGroup) m4.premultiply(groupMW);
        box.copy(obj.geometry.boundingBox).applyMatrix4(m4);
        const hide = boxClipped(box);
        this.tileCullStats.tested++;
        if (hide) this.tileCullStats.hidden++;
        obj.visible = !hide;
        // inside the mask and not a giant far-LOD tile: worth the triangle test
        if (!hide && box.min.x > mb.minX && box.min.z > mb.minZ && box.max.x < mb.minX + mb.size && box.max.z < mb.minZ + mb.size && box.max.x - box.min.x < 400 && box.max.z - box.min.z < 400)
          this.tileTriQueue.push({ mesh: obj, scene, viaGroup });
      });
    }
    // triangle test, ~1.5 ms a frame
    const t0 = performance.now();
    const v = new THREE.Vector3();
    while (this.tileTriQueue.length && performance.now() - t0 < 1.5) {
      const { mesh, scene, viaGroup } = this.tileTriQueue.pop()!;
      if (!this.tileScenes.has(scene)) continue;
      m4.copy(mesh.matrixWorld);
      if (viaGroup) m4.premultiply(groupMW);
      const pos = mesh.geometry.attributes.position as THREE.BufferAttribute;
      const idx = mesh.geometry.index;
      const W = new Float32Array(pos.count * 3);
      let dead = true;
      for (let k = 0; k < pos.count; k++) {
        v.fromBufferAttribute(pos, k).applyMatrix4(m4);
        W[k * 3] = v.x; W[k * 3 + 1] = v.y; W[k * 3 + 2] = v.z;
        if (!(v.y < clipH(v.x, v.z))) { dead = false; break; }
      }
      if (dead) {
        const nT = idx ? idx.count / 3 : pos.count / 3;
        for (let t = 0; t < nT && dead; t++) {
          const a = idx ? idx.getX(t * 3) : t * 3, b = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, c = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
          const ax = W[a * 3], ay = W[a * 3 + 1], az = W[a * 3 + 2];
          const bx = W[b * 3], by = W[b * 3 + 1], bz = W[b * 3 + 2];
          const cx = W[c * 3], cy = W[c * 3 + 1], cz = W[c * 3 + 2];
          const e = Math.max(Math.hypot(bx - ax, bz - az), Math.hypot(cx - bx, cz - bz), Math.hypot(ax - cx, az - cz));
          const N = Math.max(2, Math.ceil(e / (mb.size / R))); // a sample per mask texel along the longest edge
          for (let i = 0; i <= N && dead; i++)
            for (let j = 0; j <= N - i; j++) {
              const u = i / N, w = j / N, q = 1 - u - w;
              const x = ax * q + bx * u + cx * w, y = ay * q + by * u + cy * w, z = az * q + bz * u + cz * w;
              if (!(y < clipH(x, z))) { dead = false; break; }
            }
        }
      }
      if (dead) {
        mesh.visible = false;
        this.tileCullStats.hidden++;
      }
    }
  }

  // Clip melted photogrammetry roads/cars and the sealed Maxwell roof, using the world-space mask.
  private patchTileMaterial(m: THREE.Material) {
    if ((m as any).__zbPatched) return;
    (m as any).__zbPatched = true;
    const mask = this.city.maskTexture;
    const mb = this.city.maskBounds;
    // GTA-ish grade on the photogrammetry so it sits with our lit street layer
    const anyM = m as any;
    if (anyM.color) anyM.color.multiplyScalar(1.0);
    m.onBeforeCompile = (shader) => {
      shader.uniforms.uZbMask = { value: mask };
      shader.uniforms.uZbMaskMin = { value: new THREE.Vector2(mb.minX, mb.minZ) };
      shader.uniforms.uZbMaskSize = { value: mb.size };
      shader.uniforms.uZbTileLum = this.tileLum;
      shader.vertexShader = shader.vertexShader
        .replace('#include <common>', '#include <common>\nvarying vec3 vZbWorld;')
        .replace(
          '#include <project_vertex>',
          '#include <project_vertex>\nvZbWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;'
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          '#include <common>',
          '#include <common>\nuniform sampler2D uZbMask;\nuniform vec2 uZbMaskMin;\nuniform float uZbMaskSize;\nuniform vec3 uZbTileLum;\nvarying vec3 vZbWorld;'
        )
        .replace('#include <opaque_fragment>', 'outgoingLight *= uZbTileLum;\n#include <opaque_fragment>')
        .replace(
          'void main() {',
          `void main() {
            {
              vec2 muv = (vZbWorld.xz - uZbMaskMin) / uZbMaskSize;
              if (muv.x > 0.0 && muv.x < 1.0 && muv.y > 0.0 && muv.y < 1.0) {
                vec4 mk = texture2D(uZbMask, muv);
                float h = vZbWorld.y;
                // A: replaced footprints (grey, ~0.5) clip at every height; cleared ground (black) only
                // below 52 m, so a tower overhanging its footprint pad keeps an intact crown
                if ((mk.g > 0.85 && h < 40.0) || (mk.g > 0.5 && h < 16.0) || (mk.g > 0.2 && h < 8.0) || (mk.r > 0.75 && h < 3.2) || (mk.r > 0.25 && h < 6.0) || (mk.b > 0.5 && h < 0.7) || (mk.a < 0.75 && (h < 52.0 || mk.a > 0.25)) || h < 0.25) discard;
              }
            }`
        );
    };
    m.customProgramCacheKey = () => 'zb-tile-mask';
    m.needsUpdate = true;
  }

  // Snap the photogrammetry street surface to y = 0 by raycasting known road points.
  private calibrateTiles(now: number) {
    if (!this.tiles || this.tilesCalibrated) return;
    if (now - this.lastCalibAttempt < 500) return;
    this.lastCalibAttempt = now;
    if (now - this.tilesCalibStart > 20000) {
      this.tilesCalibrated = true;
      return;
    }
    const pts: [number, number][] = [
      [1.1, 1.7],
      [-33.2, 46],
      [-60.3, 90.6],
      [this.playerPos.x + 3, this.playerPos.z + 3],
    ];
    const ys: number[] = [];
    const down = new THREE.Vector3(0, -1, 0);
    this.tiles.group.updateMatrixWorld(true);
    for (const [x, z] of pts) {
      this.tileRaycaster.set(new THREE.Vector3(x, 200, z), down);
      this.tileRaycaster.far = 400;
      const hits = this.tileRaycaster.intersectObject(this.tiles.group, true);
      // lowest plausible surface (skips awnings/trees above the road)
      const ok = hits.map((h) => h.point.y).filter((y) => Math.abs(y) < 60);
      if (ok.length) ys.push(Math.min(...ok));
    }
    if (ys.length < 2) return;
    ys.sort((a, b) => a - b);
    const med = ys[Math.floor(ys.length / 2)];
    // hits are post-offset, so shift by the residual
    this.tiles.group.position.y -= med;
  }

  private loadDaytimeHdriSky() {
    this.pipeline.loadDaySky(
      (env) => {
        this.dayHdrTexture = env;
        if (this.timeOfDay === 'day') this.scene.environmentIntensity = DAY_ENV;
      },
      () => {
        this.skyDome.mesh.visible = true;
      }
    );
  }

  private adaptAt = 0;
  private adaptNow = 1;
  private _pplD = new Float32Array(PPL_MAX);
  /**
   * People's contact shade (worldAO.ts PPL): the people nearest the camera, within 30 m (8 on the low tier), and the
   * player on foot. Seated diners get a wider disc (chair and legs).
   */
  private updatePeopleShade() {
    const c = this.camera.position;
    const cap = this.quality.tier === 'low' ? 12 : PPL_MAX;
    const D = this._pplD;
    let n = 0;
    const put = (x: number, y: number, z: number, r: number) => {
      const d = (x - c.x) * (x - c.x) + (z - c.z) * (z - c.z);
      if (d > 2500) return; // 50 m: a street-scale frame shows them
      let i = n;
      if (n === cap) {
        if (d >= D[cap - 1]) return;
        i = cap - 1;
      } else n++;
      // insertion into the sorted list
      while (i > 0 && D[i - 1] > d) {
        D[i] = D[i - 1];
        pplSpots[i].copy(pplSpots[i - 1]);
        i--;
      }
      D[i] = d;
      pplSpots[i].set(x, y, z, r);
    };
    for (const p of this.people) {
      const o = p.obj;
      if (!o.visible || o.parent === null) continue;
      put(o.position.x, o.position.y, o.position.z, p.kind === 'diner' ? 0.85 : 0.75);
    }
    if (!this.activeVehicle && this.playerRoot.visible) put(this.playerRoot.position.x, this.playerRoot.position.y, this.playerRoot.position.z, 0.75);
    pplParams.x = n;
    (window as any).__pplP = pplParams; // console: __pplP.y = 0 turns the contact shade off
  }

  private updateSunShadowFollow() {
    // The box sits ahead of the camera (little of it is wasted behind the viewer) and moves in whole
    // steps of the shadow map's own grid, measured in the light's view, so shadow edges never crawl.
    const sh = this.sunLight.shadow;
    const half = sh.camera.right;
    const fwd = this.camera.getWorldDirection(_shadowFwd);
    fwd.y = 0;
    const fl = fwd.length();
    const ahead = fl > 0.2 ? (half * 0.42) / fl : 0;
    const cx = this.playerPos.x + fwd.x * ahead;
    const cz = this.playerPos.z + fwd.z * ahead;
    const texel = (2 * half) / sh.mapSize.x;
    const step = texel * Math.max(1, Math.round(1.0 / texel)); // about a metre, a whole number of texels
    const a = cx * _lightX.x + cz * _lightX.z;
    const b = cx * _lightY.x + cz * _lightY.z; // ground point (y = 0) in the light's x/y axes
    const da = Math.round(a / step) * step - a;
    const db = Math.round(b / step) * step - b;
    const tx = cx + _lightX.x * da + _lightY.x * db;
    const ty = _lightY.y * db;
    const tz = cz + _lightX.z * da + _lightY.z * db;
    this.sunTarget.position.set(tx, ty, tz);
    this.sunLight.position.set(tx + SUN_OFFSET.x, ty + SUN_OFFSET.y, tz + SUN_OFFSET.z);
    // past the box the height field carries the building shadows (worldAO.ts FAR_SUN), once it is baked
    sunBox.set(tx, ty, tz, waoParams.x > 0 ? half : 0);
    // Eye adaptation: under a roof by day (a five-foot way, the hawker hall, a room) the exposure opens up over
    // about a second, as an eye or a camera does, so shade lit at a fifth of the street is still readable.
    {
      const now = performance.now();
      const dt = Math.min(0.2, (now - this.adaptAt) / 1000);
      this.adaptAt = now;
      const c = this.camera.position;
      // Metered (renderPipeline.ts MeterPass): the log-average luminance of the frame against the open street's
      // (0.11), compensated to the power 0.855 as a camera on average metering mostly does. Calibrated beside the
      // photographs: the open street stays at 1, the Maxwell hall (meter 0.06-0.14) at 0.9-1.6, which puts its
      // frame mean at the 2024-05-14 photos' (about 90 of 255, it was 140 with the old under-a-roof gain), and a
      // Pagoda St five-foot way (0.033) at 2.8, exposed for the shade as in the set7 photographs. Until the first
      // reading (or without async read-back) the roof estimate stands in.
      const lum = this.pipeline.meterPass.lum;
      // Out in the open street the eye stays near the street's exposure (a frame half in building shade is still
      // a sunlit street: opening up to 1.5x burnt the plaster out); under a roof it may open up to 3x.
      const roof = roofOverhead(c.x, c.y, c.z);
      const adaptCap = 1.15 + 1.85 * Math.min(1, roof);
      const target =
        this.timeOfDay !== 'day'
          ? 1
          : lum > 0
            ? Math.min(adaptCap, Math.max(0.8, Math.pow(0.11 / lum, 0.855)))
            : 1 + 1.8 * roof;
      this.adaptNow += (target - this.adaptNow) * (1 - Math.exp(-dt / 0.7));
      this.pipeline.setAdapt(this.adaptNow);
    }
  }

  /** One blob texture per opacity, shared by every person and car that casts that blob (they were one canvas each). */
  private softShadowTex = new Map<number, THREE.CanvasTexture>();
  private makeSoftShadow(w: number, d: number, opacity = 0.6): THREE.Mesh {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(w, d),
      new THREE.MeshBasicMaterial({ map: this.softShadowTexture(opacity), transparent: true, depthWrite: false })
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = 0.04;
    return mesh;
  }
  private softShadowTexture(opacity: number) {
    const hit = this.softShadowTex.get(opacity);
    if (hit) return hit;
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
    // the canvas stays: a disposed blob (a person or car leaving) uploads again from it
    const tex = new THREE.CanvasTexture(sc);
    this.softShadowTex.set(opacity, tex);
    return tex;
  }

  private initSpotAnchors() {
    for (const spot of CHINATOWN_SPOTS) {
      const { x, z } = gpsToLocalXZ(spot.lat, spot.lng);
      const y = spot.kind === 'vehicle' ? 0.04 : this.city.getWalkableFloorY(x, z);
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

  /** A loader for one GLB: its images come from their KTX2 copies where there are any (ktx.ts). */
  private gltfLoaderFor(url: string) {
    if (!ktxEnabled()) return this.gltfLoader;
    const l = new GLTFLoader();
    l.setDRACOLoader(this.dracoLoader);
    l.setMeshoptDecoder(MeshoptDecoder);
    // first, so it is asked before the loader's own WebP handling
    (l as unknown as { pluginCallbacks: unknown[] }).pluginCallbacks.unshift(ktxGltfPlugin(url));
    return l;
  }

  private async loadHumanAndVehicleAssets() {
    // The parser (and the file's whole binary it caches) is not needed once the scene is built.
    const loadGltf = (url: string) =>
      new Promise<any>((resolve, reject) => this.gltfLoaderFor(url).load(ktxGlbUrl(url), (g: any) => resolve(Object.assign(g, { parser: null })), undefined, reject));
    // Start the car downloads now, in parallel with the people, rather than after them.
    // Every car is one of the game's own bodies (carModels.ts): no imported car model is downloaded.
    const carPromise: Promise<any> = Promise.resolve(null);
    const carLodPromise: Promise<any> = Promise.resolve(null);
    // The pedestrian avatars (~10 MB) download and parse while the city builds, not after it.
    const rbPromise = loadRocketbox(loadGltf, { tier: this.quality?.tier }).catch((e) => {
      console.warn('Rocketbox avatars unavailable', e);
      return null;
    });
    Promise.allSettled([carPromise, carLodPromise, rbPromise]).then(() => this.modelsDownloaded());

    try {
      // The city builds in steps now: people and traffic spawn on its paths, so wait for all of it.
      await this.city.readyPromise.catch(() => {});

      // Everyone in the game, shop staff and hawkers included, is a Microsoft Rocketbox avatar (MIT),
      // converted with Mixamo-style bone names (peopleLook.ts RB_AVATARS).
      const rb = await rbPromise;
      if (!rb) throw new Error('Rocketbox avatars did not load');
      this.dbgLoadGltf = loadGltf;
      this.dbgRb = rb;
      this.rbHd = rb.hd;
      if (this.rbHd) this.rbHd.max = TIER_SETTINGS[this.quality.tier].hdPeople;
      this.policeRigReady = true;

      const makeHuman = (isFemale: boolean, variant: number, role: LookRole = 'ped', forced?: Look, mo?: RbMakeOpts) => {
        const v = Math.abs(Math.floor(variant));
        // Everyone but the player gets a Singapore look (peopleLook.ts). Story characters bring their own design.
        const look = forced ?? (isFemale || v !== 0 ? pickLook(isFemale, v, role) : null);
        const r = rb.make(isFemale, v, look, role, mo);
        return { model: r.model, mixer: new THREE.AnimationMixer(r.model), clips: r.clips, look, rocketbox: true, hip: r.hip, child: r.child };
      };

      // Player Character
      const player = makeHuman(false, 0);
      this.playerRoot.add(player.model);
      this.playerMixer = player.mixer;
      this.idleAction = this.playerMixer.clipAction(player.clips.idle);
      this.walkAction = this.playerMixer.clipAction(player.clips.walk);
      this.runAction = this.playerMixer.clipAction(player.clips.jog);
      this.idleAction.play();
      this.walkAction.play();
      this.runAction.play();
      this.idleAction.setEffectiveWeight(1);
      this.walkAction.setEffectiveWeight(0);
      this.runAction.setEffectiveWeight(0);
      this.playerArm = findArmBones(player.model);
      this.playerModel = player.model;

      const addPerson = (
        h: ReturnType<typeof makeHuman>,
        obj: THREE.Object3D,
        baseClip: THREE.AnimationClip,
        kind: PersonKind,
        female: boolean,
        name?: string,
        extra: Partial<PersonEntity> = {}
      ) => {
        const p: PersonEntity = {
          obj,
          name: name ?? (kind === 'cook' ? 'Hawker' : female ? 'Auntie' : 'Uncle'),
          kind,
          female,
          mixer: h.mixer,
          base: h.mixer.clipAction(baseClip),
          clips: { idle: h.clips.idle, talk: h.clips.talk, walk: h.clips.walk },
          react: null,
          reactUntil: 0,
          lastBump: -1e9,
          free: kind === 'npc',
          canTurn: kind !== 'diner' && kind !== 'cook',
          homeYaw: obj.rotation.y,
          homeX: obj.position.x,
          homeZ: obj.position.z,
          faceYaw: null,
          faceUntil: 0,
          stepX: 0,
          stepZ: 0,
          shakeStart: 0,
          shakeUntil: 0,
          ...findArmBones(h.model),
          child: h.child,
          ...extra,
        };
        if (h.model.userData.zbAge) obj.userData.zbAge = h.model.userData.zbAge;
        const lodMeshes: THREE.Mesh[] = [];
        h.model.traverse((o: any) => {
          if (o.isSkinnedMesh) lodMeshes.push(o);
        });
        p.lodMeshes = lodMeshes;
        p.lodShadow = true;
        p.animAcc = 0;
        // Hidden people skip the per-frame matrix pass over their ~70 bones (saves ~1 ms a frame).
        const rootUpdate = obj.updateMatrixWorld.bind(obj);
        obj.updateMatrixWorld = (force?: boolean) => {
          if (obj.visible) rootUpdate(force);
        };
        this.people.push(p);
        if (h.look) obj.userData.learnArchetype = h.look.archetype; // for the inspect layer (src/learn)
        if (h.look) {
          // Height and build vary for people on their feet in the open (not at counters or seats).
          if (kind === 'stroller' || kind === 'chat' || kind === 'npc' || (kind === 'standing' && h.look.height < 1)) {
            h.model.scale.set(h.look.build, h.look.height, h.look.build);
          }
          this.life.adopt(p, h.model, h.look, this.people.length * 13 + 5, kind === 'stroller');
        }
        return p;
      };

      const place = (h: ReturnType<typeof makeHuman>, clip: THREE.AnimationClip, x: number, y: number, z: number, heading: number, shadow = true) => {
        h.model.position.set(x, y, z);
        h.model.rotation.y = heading;
        if (shadow) {
          const sh = this.makeSoftShadow(0.95, 0.95, 0.5);
          sh.position.y = 0.03;
          h.model.add(sh);
        }
        this.scene.add(h.model);
        const act = h.mixer.clipAction(clip);
        act.play();
        h.mixer.update(Math.random() * 3);
        this.ambientMixers.push(h.mixer);
        return h.model;
      };

      // Keep people standing about on the footpath (raised kerb level), not in bus bays or on the carriageway.
      const onFootpath = (x: number, z: number) => {
        if (this.city.isPointBlocked(x, z, 0.4)) return false;
        for (const [dx, dz] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) if (this.city.getWalkableFloorY(x + dx, z + dz) < 0.08) return false;
        return true;
      };

      // Interactive Locals
      for (const inst of this.spots) {
        if (inst.spot.kind !== 'npc') continue;
        // The kerb-fitted streets (kerbFit.ts) are wider than the OSM ones the locals were placed
        // beside, and some now stood in the road: step them onto the nearest footpath.
        if (this.city.getWalkableFloorY(inst.position.x, inst.position.z) < 0.08) {
          search: for (let rr = 0.5; rr <= 8; rr += 0.5) {
            for (let k = 0; k < 16; k++) {
              const x = inst.position.x + Math.cos((k / 16) * Math.PI * 2) * rr, z = inst.position.z + Math.sin((k / 16) * Math.PI * 2) * rr;
              if (onFootpath(x, z)) {
                inst.position.set(x, this.city.getWalkableFloorY(x, z), z);
                inst.marker?.position.set(x, inst.marker.position.y, z);
                break search;
              }
            }
          }
        }
        const fem = Boolean(inst.spot.isFemaleNpc);
        const h = makeHuman(fem, (inst.spot.outfitIndex ?? 1) + 1, 'ped', inst.spot.look === 'hongle' ? hongleLook() : inst.spot.look === 'teacher' ? teacherLook() : undefined, { keepArchetype: true, at: { x: inst.position.x, z: inst.position.z } });
        const clip = inst.spot.id === 'npc-uncle-tan' ? h.clips.talk : h.clips.idle;
        inst.mesh = place(h, clip, inst.position.x, inst.position.y, inst.position.z, inst.spot.heading ?? 0);
        addPerson(h, inst.mesh, clip, 'npc', fem, inst.spot.name.replace(/\s*\(.*\)\s*$/, ''), { spot: inst });
      }

      // Staff and customers inside the walk-in interiors join the hawker lists below
      interiors.pushPeople(this.city);
      // Hawker cooks behind the Maxwell counters
      this.city.hawkerCooks.forEach((ck, i) => {
        const h = makeHuman(ck.female, ck.outfit + 3 + i, 'cook', undefined, { at: { x: ck.x, z: ck.z }, attire: (ck as { attire?: Attire }).attire });
        const clip = ck.female ? h.clips.talk : h.clips.cook;
        const m = place(h, clip, ck.x, ck.y, ck.z, ck.heading, false);
        this.cooks.push(m);
        addPerson(h, m, clip, 'cook', ck.female);
      });

      // Stall assistants and customers queueing at the counters
      this.city.hawkerStanding.forEach((st, i) => {
        const at = (st as { attire?: Attire }).attire;
        const dressed = Boolean(at && (at.apron || at.cap || at.headscarf || at.shirt));
        // stall and shop workers (an attire entry, even an empty one) keep their hands free of phones and bags
        const h = makeHuman(st.female, st.outfit + i, dressed ? 'cook' : 'ped', undefined, { at: { x: st.x, z: st.z }, attire: at });
        const clip = st.talk ? h.clips.talk : h.clips.idle;
        const m = place(h, clip, st.x, st.y, st.z, st.heading, !st.talk);
        addPerson(h, m, clip, 'standing', st.female);
      });

      // Seated diners at the hawker tables
      this.city.hawkerDiners.forEach((dn, i) => {
        const h = makeHuman(dn.female, dn.outfit + 5 + i, 'diner', undefined, { at: { x: dn.x, z: dn.z } });
        const root = place(h, h.clips.idle, dn.x, dn.y + 0.45 - h.hip, dn.z, dn.heading, false);
        const bones: any = {};
        root.traverse((o: any) => {
          if (!o.isBone) return;
          if (o.name === 'LeftUpLeg') bones.thighL = o;
          if (o.name === 'LeftLeg') bones.shinL = o;
          if (o.name === 'RightUpLeg') bones.thighR = o;
          if (o.name === 'RightLeg') bones.shinR = o;
        });
        const fit = h.rocketbox ? this.fitSeated(root, bones, dn.x, dn.y, dn.z, dn.heading) : null;
        this.seatedDiners.push({ root, heading: dn.heading, bones, ...fit });
        addPerson(h, root, h.clips.idle, 'diner', dn.female);
      });

      // People inside the real shop rooms (shopRooms/system.ts) come and go with distance: the same Rocketbox
      // bodies, seat fit, everyday activity and LOD as everyone else, made on demand and released again.
      this.roomPeople = {
        spawn: (s) => {
          const role: LookRole = s.role === 'diner' ? 'diner' : s.role === 'staff' ? 'cook' : 'ped';
          const v = Math.max(1, s.variant);
          // an older auntie or uncle: the crowd picker keeps to the archetype (elder, Chinese) and the work clothes go on top
          const h = s.elder
            ? makeHuman(s.female, v, s.role === 'diner' ? 'diner' : 'ped', { ...pickLook(s.female, v, 'ped'), archetype: s.female ? 'auntie' : 'uncle' }, { at: { x: s.x, z: s.z }, attire: s.attire as Attire | undefined, keepArchetype: true })
            : makeHuman(s.female, v, role, undefined, { at: { x: s.x, z: s.z }, attire: s.attire as Attire | undefined });
          if (s.role === 'staff') h.model.userData.zbStaff = true;
          // their arms are posed onto the real table by the room (shopRooms/roomPose.ts), not by the hawker-table layer
          if (s.tablePose) h.model.userData.zbTablePose = true;
          if (s.role === 'diner') {
            const root = place(h, h.clips.idle, s.x, s.y + 0.45 - h.hip, s.z, s.heading, false);
            const bones: { thighL?: THREE.Bone; shinL?: THREE.Bone; thighR?: THREE.Bone; shinR?: THREE.Bone } = {};
            root.traverse((o: any) => {
              if (!o.isBone) return;
              if (o.name === 'LeftUpLeg') bones.thighL = o;
              if (o.name === 'LeftLeg') bones.shinL = o;
              if (o.name === 'RightUpLeg') bones.thighR = o;
              if (o.name === 'RightLeg') bones.shinR = o;
            });
            // fitSeated seats people on a 0.49 m stool: a chair of another height is the same fit on a shifted floor
            const floor = s.y + ((s.seat ?? 0.49) - 0.49);
            const fit = h.rocketbox ? this.fitSeated(root, bones, s.x, floor, s.z, s.heading) : null;
            this.seatedDiners.push({ root, heading: s.heading, bones, ...fit });
            const person = addPerson(h, root, h.clips.idle, 'diner', s.female);
            return { root, mixer: h.mixer, person };
          }
          const clip = s.clip === 'cook' ? h.clips.cook : s.clip === 'idle' || s.clip === 'walk' ? h.clips.idle : s.talk ? h.clips.talk : h.clips.idle;
          const root = place(h, clip, s.x, s.y, s.z, s.heading, false);
          const person = addPerson(h, root, clip, s.role === 'staff' ? 'cook' : 'standing', s.female, s.name);
          return { root, mixer: h.mixer, person, clips: s.clip === 'walk' ? { idle: h.clips.idle, walk: h.clips.walk, walkSpeed: walkSpeed(h) } : undefined };
        },
        despawn: (r) => {
          const person = r.person as PersonEntity;
          this.people = this.people.filter((q) => q !== person);
          this.seatedDiners = this.seatedDiners.filter((d) => d.root !== r.root);
          this.ambientMixers = this.ambientMixers.filter((m) => m !== r.mixer);
          if (this.nearPerson === person) this.nearPerson = null;
          this.life.release(person);
          r.mixer.stopAllAction();
          r.mixer.uncacheRoot(r.root);
          r.root.removeFromParent();
          // bodies share geometry and materials; only the clone's bone texture is its own
          r.root.traverse((o: any) => {
            if (o.isSkinnedMesh) o.skeleton?.dispose();
          });
        },
      };

      // Conversing Sidewalk Pairs
      this.city.chatPairs.forEach((pair, pIdx) => {
        if (!onFootpath(pair.x, pair.z) || !onFootpath(pair.x + 0.65, pair.z + 0.85)) {
          search: for (let rr = 0.5; rr <= 10; rr += 0.5) {
            for (let k = 0; k < 16; k++) {
              const x = pair.x + Math.cos((k / 16) * Math.PI * 2) * rr, z = pair.z + Math.sin((k / 16) * Math.PI * 2) * rr;
              if (onFootpath(x, z) && onFootpath(x + 0.65, z + 0.85)) {
                pair = { ...pair, x, z };
                break search;
              }
            }
          }
        }
        const y = this.city.getWalkableFloorY(pair.x, pair.z);
        const a = makeHuman(false, pair.outfitA + pIdx, 'ped', undefined, { at: { x: pair.x, z: pair.z } });
        addPerson(a, place(a, a.clips.talk, pair.x, y, pair.z, 0.6), a.clips.talk, 'chat', false);
        const b = makeHuman(true, pair.outfitB + pIdx + 1, 'ped', undefined, { at: { x: pair.x, z: pair.z } });
        addPerson(b, place(b, b.clips.idle, pair.x + 0.65, y, pair.z + 0.85, -2.4), b.clips.idle, 'chat', true);
      });

      // Strolling Pedestrians along real sidewalk polylines, plus walkers (some in pairs) on Chinatown's
      // pedestrian malls and five-foot ways.
      // Ground speed of each walk clip (measured once on the first body that uses it).
      // (per body as well as per clip: legs differ, children's most of all)
      const nativeWalk = new Map<string, number>();
      const walkSpeed = (h: ReturnType<typeof makeHuman>) => {
        const key = `${h.clips.walk.uuid}|${h.model.userData.rocketbox ?? ''}`;
        let v = nativeWalk.get(key);
        if (v === undefined) {
          v = measureWalkSpeed(h.model, h.mixer, h.clips.walk);
          nativeWalk.set(key, v);
        }
        return v;
      };
      const walkers: PolylineStrollerPath[] = [...this.city.strollerPaths];
      // walkers beside the one before them (a friend, partner or child)
      const companions = new Set<PolylineStrollerPath>();
      try {
        // the kerb-fitted carriageways when the city has them (kerbFit.ts), so walkers keep to the footpath
        const roads = getFittedRoads() ?? (await (await fetch('/data/chinatown_real.json')).json()).roads;
        const blocked = (x: number, z: number) => this.city.isPointBlocked(x, z, 0.45) || Math.abs(this.city.getWalkableFloorY(x, z) - 0.12) > 0.3;
        const lines = buildStreetWalks(roads, blocked, { x: 0, z: 150 }, 270);
        lines.sort((a, b) => Number(!!b.mall) - Number(!!a.mall) || b.totalLength - a.totalLength);
        let n = 0;
        for (let i = 0; i < lines.length && n < (heroCrowdOn() ? 0 : 34); i++) {
          const w = lines[i];
          const reps = w.mall ? Math.min(3, 1 + Math.floor(w.totalLength / 45)) : w.totalLength > 110 ? 2 : 1;
          for (let k = 0; k < reps && n < 34; k++, n++) {
            const seed = 300 + n * 7;
            const female = (n * 5 + 1) % 3 !== 0;
            const base = { speed: 1.05 + ((n * 37) % 10) * 0.05, initialDist: 9 + ((n * 53 + k * 41) % Math.max(1, Math.floor(w.totalLength - 18))), dir: (n % 2 ? 1 : -1) as 1 | -1 };
            walkers.push({ ...w, ...base, female, outfit: seed });
            if (n % 5 === 1 || n % 5 === 3) {
              // A friend, partner or child alongside, same pace.
              const c: PolylineStrollerPath = { ...companionPath(w, 0.72), ...base, female: !female || n % 4 === 1, outfit: seed + 3 };
              companions.add(c);
              walkers.push(c);
            }
          }
        }
      } catch {
        // Offline OSM data: South Bridge Rd strollers only.
      }
      let prevLook: Look | null = null;
      for (const sp of walkers) {
        const g = new THREE.Group();
        const smp0 = samplePolyline(sp.points, sp.cumLengths, sp.initialDist);
        const at = { x: smp0.x, z: smp0.z };
        // Families: about half the companions of tourists, Malay walkers and others with children in the pool
        // are a child of theirs (the pool has no Chinese or Indian children).
        const lead = companions.has(sp) && prevLook?.body ? RB_POOL.find((b) => b.name === prevLook!.body) : undefined;
        const parentEth = lead && lead.age !== 'child' ? lead.eth : undefined;
        const kid = !!parentEth && (sp.outfit % 7) < 4 && (parentEth === 'white' || parentEth === 'malay' || parentEth === 'black');
        let h = makeHuman(sp.female, sp.outfit + 2, 'ped', undefined, kid ? { at, child: true, eth: parentEth } : { at });
        if (kid && !h.child) h = makeHuman(sp.female, sp.outfit + 2, 'ped', undefined, { at });
        prevLook = h.look;
        g.add(h.model);
        const native = walkSpeed(h);
        const walk = h.mixer.clipAction(h.clips.walk);
        walk.play();
        if (h.look) {
          // Elders amble, office workers stride; cadence matches ground speed so planted feet do not slide.
          const a = h.look.archetype;
          sp.speed *= a === 'uncle' || a === 'auntie' ? 0.8 : a === 'office' || a === 'officeF' ? 1.06 : a === 'tourist' || a === 'touristF' ? 0.88 : 1;
          walk.timeScale = sp.speed / (native * h.look.height);
        }
        const sh = this.makeSoftShadow(h.child ? 0.65 : 0.95, h.child ? 0.65 : 0.95, 0.46);
        sh.position.y = 0.015;
        g.add(sh);
        const smp = smp0;
        g.position.set(smp.x, 0.12, smp.z);
        g.rotation.y = sp.dir > 0 ? smp.heading : smp.heading + Math.PI;
        this.scene.add(g);
        h.mixer.update((sp.outfit * 0.43) % 2.0);
        this.ambientMixers.push(h.mixer);
        const st: AmbientStroller = { group: g, mixer: h.mixer, path: sp, dist: sp.initialDist, dir: sp.dir, pauseUntil: 0, side: 0, sideTarget: 0, blockedSince: 0 };
        st.person = addPerson(h, g, h.clips.walk, 'stroller', sp.female, undefined, { stroller: st });
        this.strollers.push(st);
      }

      // The crowd director (switch heroCrowd, crowd/heroCrowd.ts): density by street and hour, stops, queues,
      // groups, sitters; full bodies near, the instanced far crowd beyond.
      if (heroCrowdOn()) {
        try {
          this.heroCrowd = await startHeroCrowd({
            scene: this.scene,
            tier: this.quality.tier,
            night: () => this.timeOfDay === 'night',
            roads: [
              ...(getFittedRoads() ?? (await (await fetch('/data/chinatown_real.json')).json()).roads),
              // Maxwell Food Centre's aisles, along the stall fronts either side of the table runs (hall-local
              // x 4.25 and 10.75: between the stall counters at 3.5 and 11.5 and the stools)
              ...[-10.75, -4.25, 4.25, 10.75].map((lx) => ({ k: 'hall', n: 'Maxwell Food Centre', w: 1.5, p: [-32, -16, 0, 16, 32].map((lz) => { const w = maxwellLocalToWorldXZ(lx, lz); return [w.x, w.z] as [number, number]; }) })),
              // the Buddha Tooth Relic Temple forecourt: three lines across it, between the steps and the footpath
              ...(() => {
                const t = this.scene.getObjectByName('buddhaToothTemple');
                const fc = t?.userData.forecourt as { lines: number[]; halfW: number } | undefined;
                if (!t || !fc) return [];
                t.updateMatrixWorld(true);
                return fc.lines.map((lz) => {
                  const p = [-1, -0.5, 0, 0.5, 1].map((u) => { const v = new THREE.Vector3(u * fc.halfW, 0, lz).applyMatrix4(t.matrixWorld); return [v.x, v.z] as [number, number]; });
                  return { k: 'hall', n: 'Buddha Tooth Relic Temple', w: 3, p };
                });
              })(),
            ],
            blocked: (x, z, r) => this.city.isPointBlocked(x, z, r),
            floorY: (x, z) => this.city.getWalkableFloorY(x, z),
            player: () => (this.activeVehicle ? null : { x: this.playerPos.x, z: this.playerPos.z }),
            make: (female, v, role, look, mo) => makeHuman(female, v, role, look, mo),
            pickLook,
            softShadow: (w) => this.makeSoftShadow(w, w, 0.46),
            walkSpeed: (h) => walkSpeed(h as ReturnType<typeof makeHuman>),
            add: (h, root, clip, kind, female, extra) => addPerson(h as ReturnType<typeof makeHuman>, root, clip, kind, female, undefined, extra as Partial<PersonEntity>),
            seat: (root, x, y, z, heading) => {
              const bones: { thighL?: THREE.Bone; shinL?: THREE.Bone; thighR?: THREE.Bone; shinR?: THREE.Bone } = {};
              root.traverse((o: any) => {
                if (!o.isBone) return;
                if (o.name === 'LeftUpLeg') bones.thighL = o;
                if (o.name === 'LeftLeg') bones.shinL = o;
                if (o.name === 'RightUpLeg') bones.thighR = o;
                if (o.name === 'RightLeg') bones.shinR = o;
              });
              const fit = this.fitSeated(root, bones, x, y, z, heading);
              this.seatedDiners.push({ root, heading, bones, ...fit });
            },
            park: (person, root, mixer, readd) => {
              const p = person as PersonEntity;
              this.people = this.people.filter((q) => q !== p);
              if (this.nearPerson === p) this.nearPerson = null;
              if (this.engaged === p) this.engaged = null;
              this.life.release(p);
              if (!readd) {
                this.seatedDiners = this.seatedDiners.filter((d) => d.root !== root);
                this.ambientMixers = this.ambientMixers.filter((m) => m !== mixer);
              }
              root.removeFromParent();
            },
            unpark: (person, root, model, look, walking) => {
              const p = person as PersonEntity;
              this.scene.add(root);
              this.people.push(p);
              if (look) this.life.adopt(p, model, look as Look, this.people.length * 13 + 5, walking);
            },
          });
          (window as unknown as { __crowd?: HeroCrowd }).__crowd = this.heroCrowd;
        } catch (e) {
          console.error('heroCrowd', e);
        }
      }

      this.makeHumanFn = makeHuman;
      for (let i = 0; i < DRIVER_POOL; i++) this.driverPool.push(this.makeDriver());
    } catch (err) {
      console.error('Human load error:', err);
    }
    this.markLoaded('people');

    // Load Clearcoat Vehicles & Spawn One-Way Curving Chinatown Traffic!
    try {
      await this.city.readyPromise.catch(() => {});
      const [carGltf, carLodGltf] = await Promise.all([carPromise, carLodPromise]);
      await heroTaxiReady(); // opt-in hero taxi (?heroTaxi=1): resolves at once when the switch is off
      bootMark('car models parsed');
      // Far LOD: the simplified car merged into one body mesh, one vertex-coloured mesh for everything
      // else and one per wheel (so wheels still spin): ~6 draw calls instead of ~45 per distant car.
      const far = carLodGltf ? this.buildCarFarParts(carLodGltf.scene) : null;

      const buildCarInstance = (hexColor: string, isTaxi = false, plateText = 'SGP 8812A') => {
        const carGroup = new THREE.Group();
        const carModel = carGltf.scene.clone(true);
        carModel.rotation.y = Math.PI;
        carModel.scale.setScalar(1.0);

        const bodyColor = new THREE.Color(hexColor);
        const wheels: THREE.Object3D[] = [];

        // The car model is ~360k triangles. Only the shell casts shadows, and the cabin/brake detail
        // (≈80k triangles, only readable up close) is hidden beyond CAR_DETAIL_DIST.
        const detail: THREE.Object3D[] = [];
        const small: THREE.Object3D[] = [];
        const near: THREE.Object3D[] = [];
        let bodyMat: THREE.Material | null = null;
        carModel.traverse((obj: any) => {
          if (obj.isMesh) {
            near.push(obj);
            const nm = (obj.name || '').toLowerCase();
            obj.castShadow = CAR_SHADOW_MESH.test(nm);
            obj.receiveShadow = true;
            if (CAR_DETAIL_MESH.test(nm) || obj.parent?.name === 'steering_wheel') detail.push(obj);
            else if (!CAR_FAR_KEEP.test(nm)) small.push(obj);
            const matName = (obj.material?.name || '').toLowerCase();
            if (matName.includes('body') || obj.name.toLowerCase().includes('body')) {
              obj.material = bodyMat ??= new THREE.MeshPhysicalMaterial({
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

        const farMeshes: THREE.Mesh[] = [];
        if (far && bodyMat) {
          const mk = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D) => {
            const mesh = new THREE.Mesh(g, m);
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.visible = false;
            parent.add(mesh);
            farMeshes.push(mesh);
          };
          if (far.body) mk(far.body, bodyMat, carModel);
          if (far.rest) mk(far.rest, far.material, carModel);
          for (const w of far.wheels) {
            const node = carModel.getObjectByName(w.name);
            if (node) mk(w.geo, far.material, node);
          }
        }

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

        this.carLods.push({ group: carGroup, detail, small, near, far: farMeshes, level: 0 });
        return { carGroup, wheels };
      };

      const buildFleetCar = (opts: Parameters<typeof buildSedan>[0]) => this.buildFleetCar(opts);

      // The drivable cars were placed beside the old OSM lanes. With the carriageway fitted to the
      // LTA kerbs and the traffic lanes laid on it, some stood in a lane and the traffic drove
      // through them: pull each one in to the nearer kerb that leaves both lanes clear.
      {
        const lanes = [...new Set(this.city.trafficPaths.map((t) => t.points))];
        const laneDist = (x: number, z: number) => {
          let m = Infinity;
          for (const P of lanes)
            for (let i = 0; i < P.length - 1; i++) {
              const [ax, az] = P[i], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az;
              const t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1)));
              m = Math.min(m, Math.hypot(ax + dx * t - x, az + dz * t - z));
            }
          return m;
        };
        const road = (x: number, z: number) => this.city.getWalkableFloorY(x, z) < 0.08;
        for (const inst of this.spots) {
          if (inst.spot.kind !== 'vehicle' || !lanes.length) continue;
          const { x, z } = inst.position;
          if (laneDist(x, z) >= 2.4) continue;
          const h = inst.spot.heading ?? 2.6;
          let best: [number, number] | null = null, bestMove = Infinity;
          for (const sg of [1, -1]) {
            // local +x is the car's left (Singapore drives on the left)
            const nx = Math.cos(h) * sg, nz = -Math.sin(h) * sg;
            let d = 0;
            while (d < 14 && road(x + nx * d, z + nz * d)) d += 0.1;
            if (d >= 14) continue;
            const move = d - 1.25;
            const px = x + nx * move, pz = z + nz * move;
            if (laneDist(px, pz) < 2.4 || Math.abs(move) >= bestMove) continue;
            // the whole body on the carriageway, clear of anything standing
            if (!road(px + Math.sin(h) * 2.2, pz + Math.cos(h) * 2.2) || !road(px - Math.sin(h) * 2.2, pz - Math.cos(h) * 2.2)) continue;
            if (this.city.isPointBlocked(px, pz, 0.9)) continue;
            best = [px, pz];
            bestMove = Math.abs(move);
          }
          if (best) {
            inst.position.set(best[0], inst.position.y, best[1]);
            inst.marker?.position.set(best[0], inst.marker.position.y, best[1]);
          }
        }
      }

      for (const inst of this.spots) {
        if (inst.spot.kind !== 'vehicle') continue;
        // Taxi spots are the real fleet saloon (blue Comfort / yellow CityCab), private spots the
        // fleet body Singapore actually parks; only a spot still flagged isSports uses the GLB.
        const sp = inst.spot;
        const { carGroup, wheels } = sp.isTaxi && !sp.isSports
          ? buildFleetCar({ style: 'prius', livery: /yellow/i.test(sp.name) ? 'cdg_yellow' : 'cdg', plate: sp.plate || 'SHC 8821A', sign: 'TAXI' })
          : sp.carStyle && !sp.isSports
          ? buildFleetCar({ style: sp.carStyle, livery: 'private', color: sp.vehicleColor, plate: sp.plate || 'SHC 8821A', plateStyle: 'black' })
          : buildFleetCar({ style: 'premium', livery: 'private', color: inst.spot.vehicleColor || '#0284c7', plate: inst.spot.plate || 'SHC 8821A', plateStyle: 'black' });
        carGroup.position.set(inst.position.x, 0.04, inst.position.z);
        carGroup.rotation.y = inst.spot.heading ?? 2.6;

        const headlights: THREE.SpotLight[] = [];
        for (const sx of [-0.7, 0.7]) {
          const spot = new THREE.SpotLight('#fef9c3', 0, 38, Math.PI / 5, 0.45, 1.2);
          spot.visible = false; // only switched on at night: hidden lights cost nothing per pixel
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

      // Realistic Singapore mix: fleet taxis and muted saloons / SUVs, the odd exotic. (With hero
      // traffic on, the district simulation drives every road instead.)
      if (!this.heroTrafficWanted) this.city.trafficPaths.forEach((tp, idx) => {
        const fe = fleetEntry(idx);
        const built = fe.opts
          ? buildFleetCar(fe.opts)
          : { ...buildFleetCar({ style: 'premium', livery: 'private', color: fe.color ?? '#c1121f', plate: `SLX ${3100 + idx * 77}A`, plateStyle: 'black' }), taxi: false };
        const { carGroup, wheels } = built;
        // What the inspect layer (src/learn) names it: fleet kind, paint and taxi livery.
        carGroup.userData.learn = { type: fe.kind, color: fe.opts?.color ?? fe.color ?? null, livery: fe.opts?.livery, plate: fe.opts?.plate };
        const smp = samplePolyline(tp.points, tp.cumLengths, tp.initialDist);
        carGroup.position.set(smp.x, 0.04, smp.z);
        carGroup.rotation.y = smp.heading;
        carGroup.name ||= 'roadVehicle'; // memory reports list it by name (it was one of many unnamed Groups)
        this.scene.add(carGroup);

        this.trafficVehicles.push({
          group: carGroup,
          wheels,
          path: tp,
          dist: tp.initialDist,
          taxi: built.taxi,
        });
      });

      this.spawnBuses();
    } catch (err) {
      console.error('Vehicle load error:', err);
    }
    // Body textures bake in workers. They used to hold the cars' loaded mark (and the GPU warm-up behind it)
    // for 2 to 20 s; now they finish alongside the warm-up, which waits for them only at its end, so the
    // title still never shows a car without its paint.
    bootMark('cars placed');
    // A bake run (tools/textures/bake.mjs) also bakes the police livery, which only appears in play.
    if (isBaking()) getBodyMaterial('sedan', 'police', '#ffffff');
    this.carPaint = carBakesSettled().then(() => bootMark('car paint baked'));
    if (isBaking()) await this.carPaint;
    this.markLoaded('cars');
    if (this.heroTrafficWanted) await this.initHeroTraffic();
  }

  // ------------------------------------------------------------ loading / readiness
  private loadT0 = performance.now();
  private loadMarks: Record<'world' | 'people' | 'cars' | 'tiles' | 'batched' | 'warm', number> = {
    world: 0, people: 0, cars: 0, tiles: 0, batched: 0, warm: 0,
  };
  private warmStarted = false;

  private tileJobsFull = 0;
  private modelsFetched = false;
  /** The people and car models are in: the tiles get their full download concurrency back. */
  private modelsDownloaded() {
    this.modelsFetched = true;
    const dq = (this.tiles as any)?.downloadQueue;
    if (this.tileJobsFull && dq) dq.maxJobsPerOrigin = this.tileJobsFull;
    this.tileJobsFull = 0;
  }

  /** The car paint bakes (carBakePool.ts), settled. */
  private carPaint: Promise<unknown> = Promise.resolve();

  private markLoaded(k: keyof GameEngine['loadMarks']) {
    if (this.loadMarks[k]) return;
    bootMark('loaded ' + k);
    this.loadMarks[k] = Math.round(performance.now() - this.loadT0);
    const m = this.loadMarks;
    // Upload every texture and compile every shader behind the title screen, so nothing hitches or
    // pops the first time it comes into view after Start. It starts as soon as the world is built
    // (the main thread is mostly idle while car bakes and people models load) and finishes with
    // whatever the people and cars add. Static batching only merges geometry (same materials), so
    // it need not wait for that.
    if (!this.warmStarted && m.world) {
      this.warmStarted = true;
      this.warmUpGpu().finally(() => this.markLoaded('warm'));
    }
  }

  /**
   * Static city textures (canvas atlases, decoded photos) keep a page-side copy of their pixels that
   * three never needs again once they are on the GPU; in Safari that is over a gigabyte of the tab's
   * memory. Drop it (gpuMemory.ts) for every texture used only by the static city: anything a
   * person, vehicle, the player or the photo sky also uses, or that shares its canvas with another
   * texture, keeps its copy (they swap, repaint or clone).
   */
  /**
   * Sources drawn only by the static city: each with every texture that samples it. Anything a person,
   * vehicle, the player or the photo sky also uses, or whose canvas another source shares, is left out.
   */
  private staticTextureSources(forHalving = false) {
    const dynamicRoots = new Set<THREE.Object3D>([this.playerRoot]);
    if (this.tiles) dynamicRoots.add(this.tiles.group); // tile photos are released as they load
    for (const p of this.people) dynamicRoots.add(p.obj);
    for (const v of this.trafficVehicles) if ((v as any).group) dynamicRoots.add((v as any).group);
    for (const b of this.transitBuses) dynamicRoots.add(b.group);
    const isDynamicRoot = (o: THREE.Object3D) => {
      if (dynamicRoots.has(o)) return true;
      if (o.userData?.halfLen !== undefined || (o as any).vehicleState) return true;
      // two static buildings whose names happen to contain "park", "people" and "sky": their canvases are
      // painted once like the rest of the city's (the low tier's half-size pass leaves them as they were)
      const building = !forHalving && /^(peoples-park-complex|skyline-massing)$/.test(o.name || '');
      if (!building && /park|fleet|car|bus|taxi|lorry|van|police|vehicle|people|person|player|photo|sky/i.test(o.name || '')) return true;
      let skinned = false;
      o.traverse((c) => {
        if ((c as any).isSkinnedMesh) skinned = true;
      });
      return skinned;
    };
    const verdict = new Map<THREE.Texture, boolean>();
    const users = new Map<unknown, Set<THREE.Source>>();
    const visit = (o: THREE.Object3D, ok: boolean) => {
      const mats = (o as any).material ? [].concat((o as any).material) : [];
      for (const m of mats as any[]) {
        if (!m) continue;
        for (const k in m) {
          const t = m[k];
          if (!t || !t.isTexture) continue;
          verdict.set(t, (verdict.get(t) ?? true) && ok);
          const d = t.source?.data;
          if (d) {
            let set = users.get(d);
            if (!set) users.set(d, (set = new Set()));
            set.add(t.source);
          }
        }
      }
      for (const c of o.children) visit(c, ok);
    };
    for (const root of this.scene.children) visit(root, !isDynamicRoot(root));
    // Textures that share a source (clones with their own repeat or wrap) are uploaded separately
    // when their sampling differs: release a source only once every texture drawing from it is static
    // and already on the GPU, so none of them is left to upload from the missing pixels.
    const bySource = new Map<THREE.Source, THREE.Texture[]>();
    for (const t of verdict.keys()) {
      let list = bySource.get(t.source);
      if (!list) bySource.set(t.source, (list = []));
      list.push(t);
    }
    const out = new Map<THREE.Source, THREE.Texture[]>();
    for (const [src, list] of bySource) {
      if (list.some((t) => !verdict.get(t) || !releasable(t)) || (users.get(src.data)?.size ?? 0) > 1) continue;
      out.set(src, list);
    }
    return out;
  }

  private releaseStaticTextureCopies() {
    let now = 0, later = 0;
    for (const [src, list] of this.staticTextureSources()) {
      if (list.every((t) => isUploaded(this.renderer, t))) {
        releaseSource(src, list[0]);
        now++;
      } else if (list.length === 1) {
        releaseAfterUpload(list[0]);
        later++;
      }
    }
    this.swapBakedCanvases();
    const held = releaseUploadedKtx();
    console.info(`[mem] released ${now} texture copies (${later} after upload): ${(textureBytesReleased / 1048576).toFixed(0)} MB so far; compressed copies still held ${(held / 1048576).toFixed(0)} MB`);
  }

  /**
   * Street furniture (tables, stools, crates, bicycles) throws real shadows above the low tier: in sun, a
   * stool with no shadow floats. Its chunks are only drawn within 110 m. Called when the tier changes and
   * once the street is built.
   */
  private applyPropShadows() {
    const shop = this.scene?.getObjectByName('shophouses');
    if (!shop || !this.quality) return;
    const on = !TIER_SETTINGS[this.quality.tier].smallCastersOff;
    for (const c of shop.children) if (c.name === 'props') c.castShadow = on;
  }

  /**
   * Painted-once canvases that the bake has a KTX2 copy of (canvasBake.ts): each released canvas
   * texture in the scene becomes a compressed texture of that copy, in place. The bake key travels
   * with the released source (gpuMemory.releaseSource).
   */
  private bakeSwaps = { canvases: 0, textures: 0 };
  private swapBakedCanvases() {
    if (!ktxEnabled() || isBaking()) return;
    const bySrc = new Map<THREE.Source, THREE.Texture[]>();
    const seen = new Set<THREE.Texture>();
    this.scene.traverse((o) => {
      const mats = (o as THREE.Mesh).material;
      if (!mats) return;
      for (const m of ([] as THREE.Material[]).concat(mats)) {
        if (!m) continue;
        for (const k in m) {
          const t = (m as unknown as Record<string, THREE.Texture>)[k];
          if (!t || !t.isTexture || seen.has(t) || (t as { isCompressedTexture?: boolean }).isCompressedTexture) continue;
          seen.add(t);
          const d = t.source?.data as { zbBakeKey?: string | null } | null;
          if (!d || !d.zbBakeKey) continue;
          let l = bySrc.get(t.source);
          if (!l) bySrc.set(t.source, (l = []));
          l.push(t);
        }
      }
    });
    let n = 0, tn = 0;
    for (const [src, list] of bySrc) {
      const d = src.data as { zbBakeKey?: string | null };
      const url = `/baked/${d.zbBakeKey}.png`;
      d.zbBakeKey = null; // looked up once
      if (swapToBaked(list, url)) {
        n++;
        tn += list.length;
      }
    }
    this.bakeSwaps.canvases += n;
    this.bakeSwaps.textures += tn;
    if (n) console.info(`[mem] ${n} painted canvases (${tn} textures) take their baked KTX2 copies (${this.bakeSwaps.canvases} so far)`);
  }


  /**
   * Vertex and index arrays are read once, by the upload; after it the page's copy is dead weight
   * (half a gigabyte across the town, most of a gigabyte on high). Every mesh's arrays are dropped
   * after upload, wherever nothing changes them: not skinned or morphed, static usage, unchanged
   * between two sweeps, not marked `userData.keepArrays`, not a streamed Google tile. A reader that
   * still wants the vertices (a raycast, a clone, an edit, photo mode) gets them read back from the
   * GPU (gpuMemory.ts), so nothing can see missing data.
   */
  private geoVersions = new WeakMap<THREE.BufferGeometry, number>();
  private releaseStaticGeometry() {
    if ((window as unknown as { __zbKeepGeometry?: boolean }).__zbKeepGeometry || !this.loadMarks.batched) return;
    // arrays read back since the last sweep go again (edited ones, and ones read again and again, stay)
    dropRestored();
    const keep = new Set<THREE.BufferGeometry>();
    const candidates = new Map<THREE.BufferGeometry, boolean>();
    const tiles = this.tiles?.group;
    const walk = (o: THREE.Object3D) => {
      if (o === tiles) return;
      const m = o as THREE.Mesh;
      const g = m.geometry as THREE.BufferGeometry | undefined;
      if (g && g.isBufferGeometry) {
        if (!m.isMesh || (m as unknown as THREE.SkinnedMesh).isSkinnedMesh || m.morphTargetInfluences || o.userData.keepArrays) keep.add(g);
        else candidates.set(g, !!(m as unknown as THREE.BatchedMesh).isBatchedMesh || !!candidates.get(g));
      }
      for (const c of o.children) walk(c);
    };
    walk(this.scene);
    let n = 0, bytes = 0;
    for (const [g, batched] of candidates) {
      if (keep.has(g) || g.morphAttributes.position) continue;
      const attrs = Object.values(g.attributes) as THREE.BufferAttribute[];
      if (g.index) attrs.push(g.index);
      // plain static attributes only: per-instance and dynamic ones are rewritten during play
      if (!attrs.length || attrs.some((a) => !(a as unknown as { isBufferAttribute?: boolean }).isBufferAttribute || (a as unknown as { isInterleavedBufferAttribute?: boolean }).isInterleavedBufferAttribute || (a as unknown as { isInstancedBufferAttribute?: boolean }).isInstancedBufferAttribute || a.usage !== THREE.StaticDrawUsage)) continue;
      // unchanged since the last sweep (the first sweep only records)
      const ver = attrs.reduce((t, a) => t + a.version, 0) + attrs.length * 1e6;
      const was = this.geoVersions.get(g);
      this.geoVersions.set(g, ver);
      if (was !== ver) continue;
      const b = releaseGeometryAfterUpload(g, batched);
      if (b) {
        n++;
        bytes += b;
      }
    }
    if (n) console.info(`[mem] released the vertex arrays of ${n} geometries, ${(bytes / 1048576).toFixed(0)} MB (${(geometryBytesReleased / 1048576).toFixed(0)} MB so far)`);
  }

  /**
   * Bake the static city's sky visibility (worldAO.ts): five-foot ways, arcades and eaves in deep
   * shade, narrow streets darker low down. Everything that moves or streams is left out.
   */
  /** What the baked lighting leaves out: everything that moves or streams, and the sky. */
  private waoExclude(o: THREE.Object3D) {
    if (o === this.playerRoot || o === this.skyDome.mesh || (this.tiles && o === this.tiles.group)) return true;
    for (const inst of this.spots) if (inst.vehicleState && inst.vehicleState.group === o) return true;
    return /^(photoSky|sky|parkedFleet|crash|zbCrash|skid|tyre|propDebris|car|vehicle|bus|lorry|moto|police|taxi|traffic|ped|person|people|crowd|debris|hanzi|marker|streetLantern|streetSigns|bladeSign|roundSigns|aFrames|signBrackets|lampHaze)/i.test(o.name);
  }

  private bakeWorldAO() {
    try {
      const low = this.quality?.tier === 'low';
      const ms = bakeWorldAO(this.renderer, this.scene, {
        size: low ? 1024 : 2048,
        exclude: (o) => this.waoExclude(o),
      });
      waoParams.x = (window as any).__waoAmt ?? 1;
      waoParams.w = 0.55;
      const warm = new THREE.Color('#ffd3a4'), led = new THREE.Color('#fff0dc');
      const nms = bakeNightLights(
        this.renderer,
        [
          ...lampLights.map((l) => ({ x: l.x, z: l.z, h: l.h, color: l.warm ? warm : led, power: l.warm ? 0.8 : 0.95 })),
          ...ffwLights.map((l) => ({ x: l.x, z: l.z, h: l.h, color: led, power: l.power * 1.45, low: true })),
          // light thrown out of Chinatown Complex's open market floors onto its forecourt and front
          ...ccSpillLights.map((l) => ({ x: l.x, z: l.z, h: l.h, color: new THREE.Color(0.95, 0.97, 1.0), power: l.power })),
          // overhead LED curtains, garlands and shop lanterns: a faint warm-white cast with coloured specks
          ...decorLights.map((l) => ({ x: l.x, z: l.z, h: Math.min(l.h, 3), color: l.color, power: l.power })),
        ],
        low ? 1024 : 2048
      );
      (window as any).__nightMs = nms;
      // the lanterns' glow at their hanging height, for reflections in wet streets
      if (glowPoints.length) {
        nightParams.w = glowPoints.reduce((a, l) => a + l.h, 0) / glowPoints.length;
        bakeLanternGlow(this.renderer, glowPoints, low ? 1024 : 2048);
      }
      (window as any).__nightP = nightParams;
      (window as any).__giP = giParams;
      if (!this.giStarted) {
        this.giStarted = true;
        if (this.timeOfDay !== 'night') for (const nl of this.city.nightLights) nl.intensity = 5;
        // Wet pavers and roads after rain (live NEA weather, ?weather=rain, or ?wet=0..1 for look-dev)
        const wetQ = /[?&]wet=([\d.]+)/.exec(location.search);
        if (wetQ) nightParams.z = Math.min(1, Number(wetQ[1]));
        else subscribeLiveWeather((w) => (nightParams.z = w.rainAmount));
        if (/[?&]bakegi=/.test(location.search)) {
          // Probe bake (gi/giProbeBake.ts, scripts/bake-gi.mjs): wait for the late landmarks, then trace each zone.
          window.setTimeout(() => void this.bakeGiProbes(), 14000);
        } else if (/[?&]bakegi/.test(location.search)) {
          // Offline bake (dev): wait for the late landmarks, then trace each box (puppeteer collects the PNGs).
          window.setTimeout(() => void this.bakeGiVolumes(), 14000);
        } else if (!/[?&]nogi/.test(location.search)) {
          void loadGiVolumes(this.renderer, low).then((n) => ((window as any).__giLoaded = n));
        }
      }
      (window as any).__waoMs = ms;
      (window as any).__waoP = waoParams; // live tuning from the console: x strength, y warm bounce, z bounce floor
    } catch (err) {
      console.warn('world AO bake skipped', err);
    }
  }

  private giStarted = false;
  /** Baked probe GI (gi/giProbes.ts), opt-in with ?gi=baked; null when off. */
  private giProbes: GiProbeSystem | null = null;
  private giOpenAt = 0;
  private updateBakedGi(dt: number) {
    if (!this.giProbes || this.giProbes.tier !== this.quality.tier) {
      this.giProbes = new GiProbeSystem(this.renderer, this.quality.tier);
      (window as any).__giProbes = this.giProbes;
      (window as any).__pgP = pgParams; // console: __pgP.y = 0 compares without, __pgP.z = 1 shows probe light only
    }
    this.giProbes.setLightState(this.lightState);
    this.giProbes.update(this.camera.position, Math.min(dt, 0.25));
    // walk-in rooms inside a baked zone: the probes carry the daylight through their wells and doors
    const now = performance.now();
    if (now - this.giOpenAt > 1000) {
      this.giOpenAt = now;
      const g = this.giProbes;
      setWalkinOpeningScale((x, z) => g.covers(x, z), 1 - pgParams.y);
    }
  }
  /**
   * ?bakegi=kaya,sbr3:40-80&gistates=day,night&gispp=64&gibounces=4: path-trace the listed GI zones
   * (gi/giZones.ts; ":i0-i1" bakes only that stretch of probes along the zone). Each zone is visited
   * (the player is moved there so rooms and detail build), then baked once per light state. Results
   * land on window.__giOut as base64 .bin files; window.__giDone is set at the end (scripts/bake-gi.mjs).
   */
  private async bakeGiProbes(query = location.search) {
    const q = new URLSearchParams(query);
    (window as any).__giRebake = (qs: string) => this.bakeGiProbes(qs); // dev: bake again without a reload
    (window as any).__giDone = false;
    const log = (s: string) => console.log('[gibake] ' + s);
    const W = window as any;
    W.__giOut = {};
    W.__giStats = [];
    try {
      const [{ bakeZoneProbes }, { GI_ZONES }, { encodeGrid }] = await Promise.all([
        import('./gi/giProbeBake'),
        import('./gi/giZones'),
        import('./gi/giFormat'),
      ]);
      const states = (q.get('gistates') ?? 'day,night').split(',') as ('day' | 'night')[];
      const spp = Number(q.get('gispp') ?? 64), bounces = Number(q.get('gibounces') ?? 4), dspp = Number(q.get('gidepth') ?? 4);
      const tile = Number(q.get('gitile') ?? 8);
      for (const item of (q.get('bakegi') ?? '').split(',').filter(Boolean)) {
        const [id, range] = item.split(':');
        const zone = GI_ZONES.find((z) => z.id === id);
        if (!zone) { log(`unknown zone ${id}`); continue; }
        const clip = range ? (range.split('-').map(Number) as [number, number]) : undefined;
        // go there: lazy rooms, LOD and detail build round the player
        const i0 = clip ? clip[0] : 0, i1 = clip ? clip[1] : zone.len / zone.step;
        const um = ((i0 + i1) / 2) * zone.step, vm = zone.wid / 2;
        this.playerPos.set(zone.ox + zone.ux * um - zone.uz * vm, 0.12, zone.oz + zone.uz * um + zone.ux * vm);
        await new Promise((r) => setTimeout(r, Number(q.get('giwait') ?? 12000)));
        for (const state of states) {
          this.setTimeOfDay(state);
          await new Promise((r) => setTimeout(r, 2500));
          const night = state === 'night';
          const warm = new THREE.Color('#ffd3a4'), led = new THREE.Color('#fff0dc');
          const { grid, stats } = await withWalkinSkyGlow(night, () => bakeZoneProbes(
            {
              renderer: this.renderer,
              scene: this.scene,
              sun: this.sunLight,
              envIntensity: this.scene.environmentIntensity ?? DAY_ENV,
              night,
              // also the hall's daylight shafts and the stalls' steam (fake volumetrics: solid to a tracer)
              exclude: (o) => this.waoExclude(o) || /^(hallShaft|steam|smoke|haze)/i.test(o.name),
              log,
              addLights: (target, c, radius) => {
                let n = 0;
                const near = (x: number, y: number, z: number) => Math.hypot(x - c.x, y - c.y, z - c.z) < radius;
                // the room lamps the walk-in shader draws (they are no scene lights)
                const lamps = walkinLampLights(night, c, radius);
                if (lamps.length) target.add(...lamps);
                n += lamps.length / 2;
                // the Maxwell hall's tube rows, stall tubes and lightboxes (shader-only in the game)
                const hall = hallLightsForBake(night, c, radius);
                if (hall.length) target.add(...hall);
                n += hall.length / 2;
                if (!night) return n;
                // street lamps and five-foot-way tubes, which the game draws as light pools (worldAO.ts):
                // the pool's irradiance straight below is pi * power, so a lamp of pi * power * h^2 candela
                for (const l of lampLights) {
                  if (!near(l.x, l.h, l.z)) continue;
                  const s = new THREE.SpotLight(l.warm ? warm : led, Math.PI * (l.warm ? 0.8 : 0.95) * l.h * l.h, 0, 1.2, 0.8, 2);
                  s.position.set(l.x, l.h, l.z);
                  s.target.position.set(l.x, 0, l.z);
                  target.add(s, s.target);
                  n++;
                }
                for (const l of ffwLights) {
                  if (!near(l.x, l.h, l.z)) continue;
                  const p = new THREE.PointLight(led, Math.PI * l.power * 1.45 * l.h * l.h * 0.5, 0, 2);
                  p.position.set(l.x, l.h, l.z);
                  target.add(p);
                  n++;
                }
                return n;
              },
            },
            zone,
            { spp, bounces, clip, depthSpp: dspp, tile }
          ));
          const bin = new Uint8Array(encodeGrid(grid));
          let s = '';
          for (let i = 0; i < bin.length; i += 0x8000) s += String.fromCharCode(...bin.subarray(i, i + 0x8000));
          W.__giOut[`${zone.id}_${state}`] = btoa(s);
          W.__giStats.push(stats);
        }
      }
    } catch (err) {
      log('failed: ' + String((err as Error)?.stack ?? err));
      W.__giError = String(err);
    }
    W.__giDone = true;
  }
  /** ?bakegi: path-trace the irradiance volumes (giBake.ts); results land on window.__giBake. */
  private async bakeGiVolumes() {
    const { bakeGI } = await import('./giBake');
    const out: Record<string, unknown> = {};
    const log = (s: string) => console.log('[gibake] ' + s);
    for (const b of GI_BOXES) {
      if ((window as any).__giOnly && (window as any).__giOnly !== b.name) continue;
      try {
        out[b.name] = await bakeGI(
          {
            renderer: this.renderer,
            scene: this.scene,
            sun: this.sunLight,
            hemi: this.hemiLight,
            envIntensity: DAY_ENV,
            exclude: (o) => this.waoExclude(o),
            log,
          },
          b
        );
      } catch (err) {
        log(`${b.name} failed: ${String(err)}`);
        out[b.name] = { error: String(err) };
      }
    }
    (window as any).__giBake = out;
  }

  /** Programs compiled: frames may be drawn (still under the title's curtain). */
  private gpuReady = false;
  /** One frame while the curtain is still down: the first draw's buffer uploads and shadow and
   * post-processing programs overlap the wait for the car bakes instead of following it. */
  private drawOnce = false;
  /** textures already queued for upload by a warm pass (weak: a freed part of the world takes its textures with it) */
  private warmSeen = new WeakSet<THREE.Texture>();

  private async warmUpGpu() {
    try {
      this.applyPropShadows();
      // the city's texture files are in (or 8 s have passed): the first frame shows them, not blanks
      await ktxIdle();
      this.updateMaxwellDressing(0, true);
      const world = await this.warmPass();
      this.drawOnce = true;
      await world.uploads;
      this.gpuReady = true;
      this.bakeWorldAO();
      while (!(this.loadMarks.people && this.loadMarks.cars)) await new Promise((r) => setTimeout(r, 50));
      // The first police car (livery bake + programs) behind the title, not at the first chase.
      this.chaos.prewarm();
      // Crash damage variants of the car paint and glass (dents, smashed lamps, cracked windows).
      this.crash.prewarm(this.scene, getBodyMaterial('sedan', 'private', '#c8ccd2'), glassMaterial());
      // People and cars: their programs gate the title, their textures do not (whatever the start
      // view shows is uploaded by drawing it; the rest follows behind the title).
      (await this.warmPass()).uploads.catch(() => {});
      // the car paint (baking alongside, see the cars above): in before the title lets go, or 10 s at most
      await Promise.race([this.carPaint, new Promise((r) => setTimeout(r, 10000))]);
      // and the hero taxi's near and mid levels (the taxi at the spawn is one of them), so they are not built in
      // the first seconds of play; never past 23 s from the page's start (the title's Start comes by 25 s)
      await Promise.race([heroTaxiNear().then(() => heroTaxiCompile(this.renderer, this.scene, this.camera)).then(() => bootMark('hero taxi near levels')), new Promise((r) => setTimeout(r, Math.max(0, 23000 - performance.now())))]);
      // The city's canvas atlases and photos are on the GPU now: hand back the page's copies (and again
      // later, for whatever is built behind the title or streams in after it).
      this.releaseStaticTextureCopies();
      // playable: the textures' full-size copies follow their previews now
      startTextureUpgrades();
      for (const ms of [15000, 60000, 180000]) window.setTimeout(() => this.releaseStaticTextureCopies(), ms);
      // vertex arrays: two sweeps to see what is static, then every half minute for what arrives later
      for (const ms of [4000, 10000, 20000]) window.setTimeout(() => this.releaseStaticGeometry(), ms);
      window.setInterval(() => {
        this.releaseStaticGeometry();
        // canvases painted since (rebuilt interiors, Maxwell's inside) leave the page and take their
        // baked copies too
        this.releaseStaticTextureCopies();
        // the texture transcoders' WebAssembly heaps go once loading has been quiet for an interval
        recycleIdleKtxWorkers();
      }, 30000);
      // landmarks and civic buildings that finish loading behind the title join the sky-visibility field
      window.setTimeout(() => this.bakeWorldAO(), 12000);
      // street detail out of its draw range leaves the GPU and the page (worldCells.ts), once the
      // sky-visibility bakes above have read the whole city
      const cellsOn = initWorldCells();
      setCellUploader((m) => this.uploadGeometryNow(m));
      window.setTimeout(() => void cellsOn.then((on) => on && registerRangeHidden(this.scene)), 25000);
      (window as any).__zbCells = cellsDebug;
      // From now on, whatever joins the scene (police, rigs that load late, debris) has its
      // programs built as it is added, not in the middle of the frame that first shows it.
      this.watchSceneAdds();
      // The night variants (headlights change the light count, so every lit program differs) and
      // the night-only bloom chain compile in the background, a few at a time, so the first N is
      // a plain switch.
      void this.warmOtherTimeOfDay();
    } catch (err) {
      console.warn('GPU warm-up skipped', err);
    }
    this.gpuReady = true;
  }

  // ------------------------------------------------------------ program warm-up
  /**
   * The scene is drawn into the post-processing chain's linear buffers, never straight to the
   * screen, so programs must be compiled with a render target bound: compiled against the screen
   * they get tone mapping and sRGB output baked in and the frame never uses them.
   */
  private warmTarget: THREE.WebGLRenderTarget | null = null;
  /** Program variants already compiled (material or depth key + object shape). */
  private warmVariants = new Set<string>();
  private warmDepthMats = new Map<string, THREE.MeshDepthMaterial>();

  /** The car headlight spots toggleTimeOfDay switches (their count is part of every lit program). */
  private nightLamps(): THREE.SpotLight[] {
    const out: THREE.SpotLight[] = [];
    for (const inst of this.spots) if (inst.vehicleState) out.push(...inst.vehicleState.headlights);
    return out;
  }

  /**
   * One stand-in per program variant `root` can draw with. renderer.compile() takes only the first
   * object of each material, so the instanced, skinned or vertex-coloured users of a shared
   * material, and every shadow caster's depth pass, used to compile on first sight mid-play.
   * Stand-ins are prototype copies of the real objects (Object.create): nothing in the scene moves.
   * They come in layers in which each material appears once (compile() skips repeats).
   */
  private collectVariants(root: THREE.Object3D): THREE.Object3D[][] {
    const layers: THREE.Object3D[][] = [];
    const used: Set<THREE.Material>[] = [];
    const seen = this.warmVariants;
    const put = (o: THREE.Object3D, m: THREE.Material) => {
      const p = Object.create(o);
      p.children = [];
      p.parent = null;
      p.material = m;
      let k = 0;
      while (used[k]?.has(m)) k++;
      (layers[k] ||= []).push(p);
      (used[k] ||= new Set()).add(m);
    };
    const tilesGroup = this.tiles?.group;
    const walk = (o: THREE.Object3D, inTiles: boolean) => {
      const tiles = inTiles || o === tilesGroup;
      const mo = o as any;
      if ((mo.isMesh || mo.isPoints || mo.isLine || mo.isSprite) && mo.material) {
        const g = mo.geometry as THREE.BufferGeometry | undefined;
        const a = (g?.attributes ?? {}) as Record<string, THREE.BufferAttribute>;
        const shape = [
          mo.isInstancedMesh ? 'i' + (mo.instanceColor ? 'c' : '') + (mo.morphTexture ? 'm' : '') : '',
          mo.isSkinnedMesh ? 's' : '',
          mo.isBatchedMesh ? 'b' : '',
          mo.isPoints ? 'p' : mo.isLine ? 'l' : mo.isSprite ? 'S' : '',
          a.color ? 'c' + a.color.itemSize : '',
          a.uv1 ? 'u1' : '',
          a.uv2 ? 'u2' : '',
          a.uv3 ? 'u3' : '',
          a.tangent ? 't' : '',
          a.normal ? '' : 'N',
          g ? Object.keys(g.morphAttributes).join('+') : '',
        ].join('');
        for (const m of (Array.isArray(mo.material) ? mo.material : [mo.material]) as THREE.Material[]) {
          // Google tiles bring a material each but share a handful of programs.
          const id = (tiles ? 't' + m.type + m.customProgramCacheKey() + (('map' in m && m.map) ? 1 : 0) : m.uuid) + '|' + shape;
          if (!seen.has(id)) {
            seen.add(id);
            put(o, m);
          }
          if (mo.castShadow && mo.isMesh && !tiles) {
            const d = this.shadowDepthMaterial(mo, m, shape);
            if (d && !seen.has(d.key)) {
              seen.add(d.key);
              put(o, d.mat);
            }
          }
        }
      }
      for (const c of o.children) walk(c, tiles);
    };
    walk(root, false);
    return layers;
  }

  /** The depth material the sun's shadow pass will draw `o` with (WebGLShadowMap.getDepthMaterial). */
  private shadowDepthMaterial(o: any, m: any, shape: string): { key: string; mat: THREE.Material } | null {
    if (o.customDepthMaterial) return { key: 'D' + o.customDepthMaterial.uuid + '|' + shape, mat: o.customDepthMaterial };
    const side = m.shadowSide !== null && m.shadowSide !== undefined ? m.shadowSide : m.side === THREE.FrontSide ? THREE.BackSide : m.side === THREE.BackSide ? THREE.FrontSide : THREE.DoubleSide;
    const tex = (t: THREE.Texture | null | undefined) => (t ? `${t.channel}${t.colorSpace}${t.matrixAutoUpdate ? 1 : 0}` : '-');
    const disp = m.displacementMap && m.displacementScale !== 0;
    const key = ['d', side, tex(m.map), tex(m.alphaMap), m.alphaTest > 0 ? 1 : 0, disp ? tex(m.displacementMap) : '-', shape].join('|');
    let d = this.warmDepthMats.get(key);
    if (!d) {
      d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
      d.side = side;
      d.map = m.map ?? null;
      d.alphaMap = m.alphaMap ?? null;
      d.alphaTest = m.alphaTest ?? 0;
      if (disp) {
        d.displacementMap = m.displacementMap;
        d.displacementScale = m.displacementScale;
      }
      this.warmDepthMats.set(key, d);
    }
    return { key, mat: d };
  }

  /** Compile stand-in layers against the post buffers; `night` = with the headlights counted. */
  private compileLayers(layers: THREE.Object3D[][], night: boolean) {
    const r = this.renderer;
    const prev = r.getRenderTarget();
    this.warmTarget ??= new THREE.WebGLRenderTarget(1, 1);
    const lamps = this.nightLamps();
    const was = lamps.map((l) => l.visible);
    for (const l of lamps) l.visible = night;
    r.setRenderTarget(this.warmTarget);
    try {
      for (const layer of layers) {
        const holder = new THREE.Object3D();
        (holder as any).children = layer;
        r.compile(holder, this.camera, this.scene);
      }
    } finally {
      r.setRenderTarget(prev);
      lamps.forEach((l, i) => (l.visible = was[i]));
    }
  }

  /** Resolves once every program handed to the driver has finished compiling (or after `maxMs`). */
  private async programsReady(maxMs = 20000) {
    const t0 = performance.now();
    const progs = (this.renderer.info.programs ?? []) as any[];
    while (performance.now() - t0 < maxMs && !progs.every((p) => !p.isReady || p.isReady())) {
      await new Promise((r) => setTimeout(r, 10));
    }
  }

  /** Compile every program variant `root` can draw with, now, for the current time of day. */
  private warmObject(root: THREE.Object3D) {
    if (root !== this.tiles?.group) this.splitTwoPassMaterials(root);
    addSightFadeTree(root, (o) => o === this.tiles?.group);
    const layers = this.collectVariants(root);
    if (!layers.length) return;
    this.compileLayers(layers, this.timeOfDay === 'night');
    this.pendingAlt.push(root);
  }

  /** Roots whose other-time-of-day variants still need compiling. */
  private pendingAlt: THREE.Object3D[] = [];
  private altSeen = new Set<string>();

  /**
   * Background pass: the variants for the time of day not shown (night: headlights on), a slice
   * of about 4 ms a frame, plus the night-only bloom chain. Keeps running for roots added later.
   */
  private async warmOtherTimeOfDay() {
    const next = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
    // The background compile is only worth it where the driver compiles off the main thread.
    const parallel = this.renderer.extensions.has('KHR_parallel_shader_compile');
    this.pendingAlt.unshift(this.scene);
    let bloomDone = false;
    // low: the variants are collected at the same moments as on the other tiers (the walk is the
    // costly part), but only compiled once the other time of day is asked for
    const held: { chunk: THREE.Object3D[]; top: THREE.Object3D }[] = [];
    for (;;) {
      await next();
      this.primePrograms();
      const lean = this.quality.tier === 'low' && !this.altWanted;
      if (!bloomDone && this.loadMarks.warm) {
        bloomDone = true;
        this.pipeline.warmIdlePasses(this.quality.tier === 'low');
      }
      if (!lean && held.length) {
        const t0 = performance.now();
        // a stand-in whose original has left the scene since (a freed Maxwell inside) is dropped
        const top = (o: THREE.Object3D) => {
          while (o.parent) o = o.parent;
          return o;
        };
        do {
          const h = held.shift()!;
          const chunk = h.chunk.filter((p) => top(Object.getPrototypeOf(p) as THREE.Object3D) === h.top);
          if (chunk.length) this.compileLayers([chunk], this.timeOfDay !== 'night');
        } while (held.length && performance.now() - t0 < 4);
        if (!parallel) await this.programsReady(2000);
        continue;
      }
      const root = this.pendingAlt.shift();
      if (!root) {
        if (!lean && !this.altReady) {
          // everything queued so far is compiled: a switch asked for meanwhile goes through now
          this.altReady = true;
          if (this.queuedLight) {
            const want = this.queuedLight;
            this.queuedLight = null;
            await this.programsReady(4000);
            // and their tables read ahead (primePrograms), a few ms a frame, so the switch frame has none to do
            for (let k = 0; k < 60 && this.unprimed() > 0; k++) {
              await next();
              this.primePrograms();
            }
            this.setTimeOfDay(want);
          }
        }
        await new Promise((r) => setTimeout(r, 500));
        continue;
      }
      // Variants are tracked per time of day: swap the seen-set while collecting.
      const daySeen = this.warmVariants;
      this.warmVariants = this.altSeen;
      let layers: THREE.Object3D[][];
      try {
        layers = this.collectVariants(root);
      } finally {
        this.altSeen = this.warmVariants;
        this.warmVariants = daySeen;
      }
      const chunks: THREE.Object3D[][] = [];
      for (const layer of layers) for (let i = 0; i < layer.length; i += 24) chunks.push(layer.slice(i, i + 24));
      if (lean) {
        let t: THREE.Object3D = root;
        while (t.parent) t = t.parent;
        for (const chunk of chunks) held.push({ chunk, top: t });
        continue;
      }
      for (let i = 0; i < chunks.length; ) {
        const t0 = performance.now();
        // Compiled for whichever time of day is not showing at the moment of the slice.
        do this.compileLayers([chunks[i++]], this.timeOfDay !== 'night');
        while (i < chunks.length && performance.now() - t0 < 4);
        if (!parallel) await this.programsReady(2000);
        await next();
        this.primePrograms();
      }
    }
  }

  private primed = new WeakSet<object>();
  private unprimed() {
    let n = 0;
    for (const p of (this.renderer.info.programs ?? []) as object[]) if (!this.primed.has(p)) n++;
    return n;
  }
  /**
   * A program's first use reads back its uniform and attribute tables, a synchronous round trip
   * to the GPU process each (the first night frame spent ~350 ms on that for the ~100 night
   * programs). Do it ahead, for programs the driver has finished, a few ms a frame.
   */
  private primePrograms() {
    // Without KHR_parallel_shader_compile there is no telling whether the driver is done, and
    // reading the tables of an unfinished program waits for it: leave those to the first draw.
    if (!this.renderer.extensions.has('KHR_parallel_shader_compile')) return;
    const t0 = performance.now();
    for (const p of (this.renderer.info.programs ?? []) as any[]) {
      if (this.primed.has(p)) continue;
      if (p.isReady && !p.isReady()) continue;
      this.primed.add(p);
      try {
        p.getUniforms();
        p.getAttributes();
      } catch {
        /* reported on draw as usual */
      }
      if (performance.now() - t0 > 3) return;
    }
  }

  /** After the warm-up: compile what is added to the scene as it is added. */
  /**
   * A material drawn by meshes that need different shader variants (instanced, batched, skinned, with
   * or without instance colours) makes three re-derive its program parameters at every switch, many
   * times a frame. Each variant beyond the most common gets its own clone (same maps, hooks and
   * userData). syncMaterialMirrors() copies every later change to the original onto the clone, once
   * a frame, so night lighting, fades and colour changes still reach every mesh.
   */
  private materialMirrors: { src: THREE.Material; dst: THREE.Material; ver: number; side?: boolean }[] = [];
  private splitMaterialVariants(root: THREE.Object3D) {
    const kind = (o: any) => (o.isInstancedMesh ? (o.instanceColor ? 'ic' : 'i') : o.isBatchedMesh ? 'b' : o.isSkinnedMesh ? 's' : 'p');
    const users = new Map<THREE.Material, Map<string, THREE.Mesh[]>>();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.material || Array.isArray(m.material) || o === this.tiles?.group) return;
      let by = users.get(m.material);
      if (!by) users.set(m.material, (by = new Map()));
      const k = kind(m);
      let list = by.get(k);
      if (!list) by.set(k, (list = []));
      list.push(m);
    });
    for (const [mat, by] of users) {
      if (by.size < 2 || (mat as any).isShaderMaterial) continue;
      const groups = [...by.values()].sort((a, b) => b.length - a.length);
      for (const list of groups.slice(1)) {
        const c = mat.clone();
        c.onBeforeCompile = mat.onBeforeCompile;
        c.customProgramCacheKey = mat.customProgramCacheKey;
        c.userData = mat.userData;
        (c as any).defines = (mat as any).defines; // same object: a define switched later reaches both
        for (const m of list) m.material = c;
        this.materialMirrors.push({ src: mat, dst: c, ver: mat.version });
      }
    }
    if (this.materialMirrors.length) console.info(`[gpu] ${this.materialMirrors.length} material variant clones`);
  }

  /**
   * three draws a transparent double-sided material in two passes, back faces then front, and flips
   * the material's side with needsUpdate for each: two program re-derivations per mesh per frame
   * (glass panes, frit, skylights, bus glass, hair fringes: ~90 a frame). For glass the back-then-front
   * order makes no visible difference (day and night stills match), so it draws in one pass
   * (forceSinglePass). Long-hair fringes (userData.zbKeepTwoPass) do need it: in one pass a fringe card
   * can cover the face from the side. Those two passes become geometry groups with a back-face and a
   * front-face clone, drawn in the same order without the flips; the clones follow the original
   * through syncMaterialMirrors, and photo mode reads the original from userData.zbTwoPass.
   * ?twopass=single|split forces one way for all of them (A/B stills).
   */
  private twoPassPairs = new Map<THREE.Material, THREE.Material[]>();
  /** Which see-through materials went which way (debug probes). */
  public twoPassReport = { single: [] as string[], split: [] as string[] };
  private splitTwoPassMaterials(root: THREE.Object3D) {
    const pairs = this.twoPassPairs;
    const before = pairs.size;
    // every mesh using each candidate material
    const users = new Map<THREE.Material, THREE.Mesh[]>();
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.material || Array.isArray(m.material) || o === this.tiles?.group) return;
      const mat = m.material;
      if (!mat.transparent || mat.side !== THREE.DoubleSide || mat.forceSinglePass || (mat as any).isShaderMaterial) return;
      let list = users.get(mat);
      if (!list) users.set(mat, (list = []));
      list.push(m);
    });
    const mode = new URLSearchParams(location.search).get('twopass');
    let flat = 0;
    for (const [mat, list] of users) {
      if (pairs.has(mat) || mode === 'split' || (mat.userData.zbKeepTwoPass && mode !== 'single')) continue;
      mat.forceSinglePass = true;
      this.twoPassReport.single.push(`${mat.name || mat.type} (${list.map((m) => m.name || m.parent?.name).slice(0, 3).join(', ')})`);
      flat++;
    }
    for (const [mat, list] of users)
      if (!mat.forceSinglePass && !pairs.has(mat)) this.twoPassReport.split.push(`${mat.name || mat.type} (${list.map((m) => m.name || m.parent?.name).slice(0, 3).join(', ')})`);
    if (flat) console.info(`[gpu] ${flat} see-through double-sided materials drawn in one pass`);
    root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.material || Array.isArray(m.material) || o === this.tiles?.group) return;
      const mat = m.material;
      if (!mat.transparent || mat.side !== THREE.DoubleSide || mat.forceSinglePass || (mat as any).isShaderMaterial) return;
      const g = m.geometry;
      if (g.groups.length && !g.userData.zbTwoPass) return;
      let pair = pairs.get(mat);
      if (!pair) {
        pair = [THREE.BackSide, THREE.FrontSide].map((side) => {
          const c = mat.clone();
          c.side = side;
          c.onBeforeCompile = mat.onBeforeCompile;
          c.customProgramCacheKey = mat.customProgramCacheKey;
          c.userData = mat.userData;
          (c as any).defines = (mat as any).defines;
          this.materialMirrors.push({ src: mat, dst: c, ver: mat.version, side: true });
          return c;
        });
        pairs.set(mat, pair);
      }
      if (!g.userData.zbTwoPass) {
        g.addGroup(0, Infinity, 0);
        g.addGroup(0, Infinity, 1);
        g.userData.zbTwoPass = true;
      }
      m.userData.zbTwoPass = mat;
      m.material = pair;
    });
    if (pairs.size > before) console.info(`[gpu] ${pairs.size} two-pass materials split into back and front groups`);
  }

  /** Once a frame: whatever changed on a split material since last frame, onto its clones. */
  private syncMaterialMirrors() {
    for (const mm of this.materialMirrors) {
      const s = mm.src as any, d = mm.dst as any;
      for (const k of MIRROR_SCALARS) if (k in s && d[k] !== s[k] && (k !== 'side' || !mm.side)) d[k] = s[k];
      for (const k of MIRROR_COLORS) if (s[k]?.isColor && !d[k].equals(s[k])) d[k].copy(s[k]);
      if (s.version !== mm.ver) {
        mm.ver = s.version;
        d.needsUpdate = true;
      }
    }
  }

  private watchSceneAdds() {
    const scene = this.scene as any;
    const add = scene.add.bind(scene);
    scene.add = (...objs: THREE.Object3D[]) => {
      add(...objs);
      for (const o of objs) {
        try {
          this.warmObject(o);
        } catch {
          /* never let a warm-up break an add */
        }
      }
      return scene;
    };
  }

  /**
   * Compile every program variant in the scene (hidden ones too); resolves once compiled, with the
   * upload of the textures not yet sent (spread over frames) still running.
   */
  private async warmPass(): Promise<{ uploads: Promise<void> }> {
    // Poles, posts and signs between the camera and the player dither out (camera/sightFade.ts):
    // hooked before anything compiles, so the warm-up builds the programs that will be used.
    this.splitMaterialVariants(this.scene);
    this.splitTwoPassMaterials(this.scene);
    addSightFadeTree(this.scene, (o) => o === this.tiles?.group);
    // With KHR_parallel_shader_compile the driver compiles them off the main thread.
    const layers = this.collectVariants(this.scene);
    this.compileLayers(layers, this.timeOfDay === 'night');
    await this.programsReady();
    const seen = this.warmSeen;
    const list: THREE.Texture[] = [];
    // Google tiles are left out: they upload as they are drawn, and stream in and out anyway.
    const tilesGroup = this.tiles?.group;
    const walk = (o: any) => {
      if (o === tilesGroup) return;
      for (const c of o.children) walk(c);
      if (!o.material) return;
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'emissiveMap', 'aoMap', 'alphaMap', 'bumpMap']) {
          const t = m[k] as THREE.Texture | undefined;
          if (t && !seen.has(t) && (t as any).image) {
            seen.add(t);
            list.push(t);
          }
        }
      }
    };
    walk(this.scene);
    // Spread uploads over frames (about 12 ms of them a frame) so the title screen stays smooth;
    // while nothing is drawn yet (curtain down), in 30 ms slices between other tasks instead.
    const uploads = (async () => {
      for (let i = 0; i < list.length; ) {
        const held = (window as any).__zbHoldRender && !this.gpuReady;
        const t0 = performance.now();
        do this.renderer.initTexture(list[i++]);
        while (i < list.length && performance.now() - t0 < (held ? 30 : 12));
        await new Promise((r) => (held ? setTimeout(r, 0) : requestAnimationFrame(r)));
      }
    })();
    return { uploads };
  }

  /**
   * Real loading state for the title screen: the city art, people, cars, the Google tiles around
   * the camera, and the GPU warm-up. `ready` means Start shows a complete street.
   */
  public getLoadState() {
    const m = this.loadMarks;
    const t: any = this.tiles;
    const s: any = t?.stats ?? {};
    const tilesFrac = m.tiles ? 1 : t ? Math.min(0.95, (t.loadProgress ?? 0) * Math.min(1, (s.loaded ?? 0) / 150)) : 0;
    // Weighted by how long each part usually takes, so the bar moves at a steady pace: the city
    // build is the bulk of the CPU time, the tiles of the network time.
    const parts: [number, number][] = [
      [0.4, m.world ? 1 : Math.min(0.97, this.city?.buildStage?.frac ?? 0)],
      [0.05, m.people ? 1 : 0],
      [0.07, m.cars ? 1 : 0],
      [0.03, m.batched ? 1 : 0],
      [0.1, m.warm ? 1 : this.gpuReady ? 0.5 : 0],
      [0.35, tilesFrac],
    ];
    const progress = parts.reduce((a, [w, f]) => a + w * f, 0);
    const bs = this.city?.buildStage;
    const label = !m.world
      ? bs?.label || 'Building Chinatown'
      : !m.people
        ? 'Bringing people onto the street'
        : !m.cars
          ? 'Parking the taxis'
          : !m.tiles
            ? `Streaming 3D Chinatown · ${s.loaded ?? 0} tiles`
            : !m.warm
              ? 'Warming up the renderer'
              : 'Chinatown is ready';
    return { ready: Boolean(m.world && m.people && m.cars && m.batched && m.tiles && m.warm), progress, label, marks: { ...m } };
  }

  public isReady() {
    return this.getLoadState().ready;
  }

  /**
   * Maxwell's close-up dressing (hawker/maxwellDressing.ts). Nothing of it is made in one frame:
   * from MX_PREBUILD_RANGE (well before the doors) it is built a few milliseconds a frame, its
   * programs are compiled a few at a time (the driver compiles them in the background), its
   * textures are uploaded one or two a frame, and its reflection probe is rendered one cube face a
   * frame with only the hall in the scene. Only then does it join the scene; its zones swap in as
   * the camera comes within reach of them. Freed beyond FREE_RANGE.
   * `window.__mxPerf` records the longest single step of each stage (ms).
   */
  private mxDressing: MaxwellDressing | null = null;
  private mxStage: Generator<string, void, unknown> | null = null;
  private mxProbeTod = '';
  private updateMaxwellDressing(t: number, early = false) {
    const lod = this.city?.maxwellStallLod;
    // Not held back by the GPU warm-up: on a slow machine the warm-up takes minutes, and a player in the hall
    // meanwhile saw the far stand-ins (and a dressing built early kept its first zones). Called from the
    // warm-up too (early), so a start near the hall compiles the dressing's programs in the same warm pass.
    void early;
    if (!lod) return;
    const c = this.camera.position;
    const d = Math.hypot(c.x - MX_CX, c.z - MX_CZ);
    const perf = ((window as any).__mxPerf ??= { stages: {} as Record<string, number> });
    if (!this.mxDressing && d < MX_PREBUILD_RANGE) {
      try {
        this.mxDressing = new MaxwellDressing(this.quality.tier, lod, true);
        this.mxStage = this.mxPrepare(this.mxDressing);
        (window as any).__mxDressing = this.mxDressing;
      } catch (e) {
        console.warn('Maxwell dressing failed', e);
        this.mxDressing = null;
      }
    } else if (this.mxDressing && d > FREE_RANGE) {
      this.mxStage = null;
      this.mxDressing.dispose();
      this.mxDressing = null;
      if (this.city.hallSteam) this.city.hallSteam.mesh.visible = true;
    }
    if (!this.mxDressing) return;
    // Arriving in the hall before the stepped build is through (a start or a teleport into it): finish it
    // now. One long frame, but the stand-in kit is never seen close up ("better nothing than balls").
    if (this.mxStage && !this.mxDressing.root.parent && d < MX_CLOSE_RANGE) {
      const t0 = performance.now();
      this.mxDressing.rush = true;
      try {
        while (!this.mxStage.next().done);
      } catch (e) {
        console.warn('Maxwell dressing step failed', e);
      }
      this.mxStage = null;
      perf.rushMs = Math.round(performance.now() - t0);
      if (!this.mxDressing.root.parent) this.scene.add(this.mxDressing.root);
    }
    // the night hall must not reflect the daylight: a new probe when the time of day changes
    if (!this.mxStage && this.timeOfDay !== this.mxProbeTod) {
      this.mxProbeTod = this.timeOfDay;
      this.mxStage = this.mxProbeSteps(this.mxDressing);
    }
    if (this.mxStage) {
      const t0 = performance.now();
      let r: IteratorResult<string, void>;
      try {
        r = this.mxStage.next();
      } catch (e) {
        console.warn('Maxwell dressing step failed', e);
        r = { done: true, value: undefined };
      }
      const k = r.done ? 'end' : r.value;
      perf.stages[k] = Math.max(perf.stages[k] ?? 0, Math.round(performance.now() - t0));
      if (r.done) this.mxStage = null;
    }
    if (this.mxDressing.root.parent) this.mxDressing.update(c, t);
  }

  /** Is (x, z) under the Maxwell hall's roof (hall-local |x| < 15.5, |z| < 36)? */
  private mxInside(x: number, z: number): boolean {
    const dx = x - MX_CX, dz = z - MX_CZ;
    const c = Math.cos(MAXWELL_ROT_Y), s = Math.sin(MAXWELL_ROT_Y);
    // world = centre + R(ry) local, so local = R(-ry) world
    const lx = dx * c - dz * s, lz = dx * s + dz * c;
    return Math.abs(lx) < 15.5 && Math.abs(lz) < 36;
  }

  /** Build, compile, upload, probe, then join the scene: one short step per frame. */
  private *mxPrepare(dr: MaxwellDressing): Generator<string, void, unknown> {
    const t0 = performance.now();
    while (!dr.step(4)) yield 'build';
    (window as any).__mxPerf.buildMs = dr.info().buildMs;
    // programs: the same variants warmObject would compile on scene.add, a few per frame
    const root = dr.root;
    this.splitTwoPassMaterials(root);
    addSightFadeTree(root);
    const layers = this.collectVariants(root);
    const night = this.timeOfDay === 'night';
    for (const layer of layers) for (let i = 0; i < layer.length; i += 6) {
      this.compileLayers([layer.slice(i, i + 6)], night);
      yield 'compile';
    }
    this.pendingAlt.push(root);
    // textures: one upload per frame
    const texs = new Set<THREE.Texture>();
    root.traverse((o) => {
      const m = (o as THREE.Mesh).material;
      for (const mm of (Array.isArray(m) ? m : m ? [m] : []) as any[]) for (const v of Object.values(mm)) if ((v as THREE.Texture)?.isTexture) texs.add(v as THREE.Texture);
    });
    for (const tx of texs) {
      this.renderer.initTexture(tx);
      yield 'upload';
    }
    // wait for the driver to finish the programs (KHR_parallel_shader_compile), without blocking a frame
    const progs = (this.renderer.info.programs ?? []) as any[];
    // (by time, not frames: while loading, a few hundred programs can take the driver well over 240 frames)
    const tp = performance.now();
    while (!dr.rush && performance.now() - tp < 20000 && !progs.every((p) => !p.isReady || p.isReady())) yield 'programs';
    this.mxProbeTod = this.timeOfDay;
    yield* this.mxProbeSteps(dr);
    // in: the stand-in's zones swap for the dressing as the camera reaches them
    this.scene.add(root); // nothing left to compile (the variants are marked seen)
    if (this.city.hallSteam) this.city.hallSteam.mesh.visible = false; // the dressing's own steam takes over
    (window as any).__mxPerf.readyMs = Math.round(performance.now() - t0);
    yield 'added';
  }

  /** The hall's reflection probe, one face a frame, with only the hall and its dressing drawn. */
  private *mxProbeSteps(dr: MaxwellDressing): Generator<string, void, unknown> {
    const hidden: THREE.Object3D[] = [];
    const hall = this.city.maxwellStallLod;
    const keep = new Set<THREE.Object3D>([dr.root]);
    for (let o: THREE.Object3D | null = hall ?? null; o && o !== this.scene; o = o.parent) keep.add(o);
    if (this.skyDome) keep.add(this.skyDome.mesh);
    let lent = false;
    const isolate = (on: boolean) => {
      if (on) {
        // the dressing draws for the probe even before it joins the scene (the plain add: no warm-up)
        if (!dr.root.parent) (THREE.Object3D.prototype.add.call(this.scene, dr.root), (lent = true));
        for (const o of this.scene.children) if (o.visible && !keep.has(o) && !(o as THREE.Light).isLight) (o.visible = false), hidden.push(o);
      } else {
        for (const o of hidden.splice(0)) o.visible = true;
        if (lent) (THREE.Object3D.prototype.remove.call(this.scene, dr.root), (lent = false));
      }
    };
    const t0 = performance.now();
    for (const s of dr.probeSteps(this.renderer, this.scene, this.timeOfDay, isolate)) yield 'probe-' + s;
    (window as any).__mxPerf.probeMs = Math.round(performance.now() - t0);
  }

  /**
   * Maxwell's inside (stalls, signs, menu boards, tables, stools, table food: maxwellHall.ts 'inside')
   * is resident only while the camera is within MX_INSIDE_BUILD of the hall. Beyond MX_INSIDE_FREE it
   * is freed outright (geometry, materials, textures: gpuMemory.freeSubtree), and rebuilt from code
   * on the way back. The shell (roof, columns, floor, entrance sign) always stays: it is what is
   * seen from across town. The game starts at the hall, so the first build is the city's own.
   */
  private mxInsideStats = { frees: 0, builds: 0, lastBuildMs: 0, frames: 0, maxStepMs: 0, phaseMax: {} as Record<string, number> };
  private mxInsideGone = false;
  /** a free in progress (gpuMemory.freeSubtreeSteps) */
  private mxFree: Generator<void, { geometries: number; materials: number; textures: number }, void> | null = null;
  /** a rebuild in progress: built a few steps a frame, then compiled and uploaded, then shown */
  private mxBuild: {
    steps: Generator<string, THREE.Group, void>;
    label: string;
    phase: 'build' | 'compile' | 'programs' | 'upload';
    g: THREE.Group | null;
    layers: THREE.Object3D[][];
    textures: THREE.Texture[];
    meshes: THREE.Mesh[];
    t0: number;
  } | null = null;
  private updateMaxwellInside() {
    if (!this.city || !this.gpuReady || !this.loadMarks.batched) return;
    if (this.mxBuild) return this.stepMaxwellBuild();
    const c = this.camera.position;
    const d = Math.hypot(c.x - MX_CX, c.z - MX_CZ);
    const inside = this.mxInsideGone ? null : this.city.maxwellInside;
    if (this.mxFree) {
      // a free in progress: a few hundred disposals a frame (the inside left the scene at its start)
      const t0 = performance.now();
      let r: IteratorResult<void, { geometries: number; materials: number; textures: number }>;
      do r = this.mxFree.next();
      while (!r.done && performance.now() - t0 < MX_STEP_MS);
      if (r.done) {
        this.mxFree = null;
        this.mxInsideGone = true;
        const f = r.value;
        console.info(`[mem] Maxwell's inside freed (${f.geometries} geometries, ${f.materials} materials, ${f.textures} textures)`);
      }
      return;
    }
    if (inside && d > MX_INSIDE_FREE && !this.mxDressing) {
      this.mxFree = freeSubtreeSteps(inside, this.scene);
      this.mxInsideStats.frees++;
    } else if (!inside && d < MX_INSIDE_BUILD) {
      const steps = this.city.rebuildMaxwellInside();
      if (!steps) return;
      this.mxBuild = { steps, label: 'start', phase: 'build', g: null, layers: [], textures: [], meshes: [], t0: performance.now() };
      this.mxInsideStats.frames = 0;
      this.mxInsideStats.maxStepMs = 0;
      this.mxInsideStats.phaseMax = {};
      this.stepMaxwellBuild();
    }
  }

  /**
   * One frame's share of the rebuild (MX_STEP_MS of main-thread work): build steps, then the programs
   * (compiled a layer at a time, finished off the main thread where the driver can), then the textures
   * and vertex buffers, and only then is the new inside shown, whole. Nothing stands in meanwhile: the
   * hall's shell and the steam stay as they are.
   */
  private stepMaxwellBuild() {
    const b = this.mxBuild!;
    const t0 = performance.now();
    const phase = b.phase;
    const left = () => MX_STEP_MS - (performance.now() - t0);
    this.mxInsideStats.frames++;
    try {
      if (b.phase === 'build') {
        do {
          const s0 = performance.now();
          const r = b.steps.next();
          const sd = Math.round((performance.now() - s0) * 10) / 10;
          // the longest single step after each label (what to split further)
          const pm = this.mxInsideStats.phaseMax;
          if (sd > (pm['step:' + b.label] ?? 0)) pm['step:' + b.label] = sd;
          if (!r.done) b.label = r.value;
          if (r.done) {
            b.g = r.value;
            b.g.updateMatrixWorld(true);
            this.splitTwoPassMaterials(b.g);
            addSightFadeTree(b.g, () => false);
            // compiled a few variants at a time: a layer holds every material once (hundreds)
            b.layers = this.collectVariants(b.g).flatMap((l) => Array.from({ length: Math.ceil(l.length / 12) }, (_, i) => l.slice(i * 12, i * 12 + 12)));
            b.phase = 'compile';
            break;
          }
        } while (left() > 0);
      } else if (b.phase === 'compile') {
        while (b.layers.length && left() > 0) this.compileLayers([b.layers.shift()!], this.timeOfDay === 'night');
        if (!b.layers.length) b.phase = 'programs';
      } else if (b.phase === 'programs') {
        const progs = (this.renderer.info.programs ?? []) as { isReady?: () => boolean }[];
        if (progs.every((p) => !p.isReady || p.isReady()) || performance.now() - b.t0 > 20000) {
          const tex = new Set<THREE.Texture>();
          b.g!.traverse((o) => {
            const m = o as THREE.Mesh;
            if (!m.isMesh) return;
            if (m.visible) b.meshes.push(m);
            for (const mat of ([] as THREE.Material[]).concat(m.material ?? [])) for (const k in mat) {
              const t = (mat as unknown as Record<string, THREE.Texture>)[k];
              if (t && t.isTexture && !(t as THREE.Texture & { isRenderTargetTexture?: boolean }).isRenderTargetTexture && (t as any).image) tex.add(t);
            }
          });
          b.textures = [...tex];
          b.phase = 'upload';
        }
      } else if (b.phase === 'upload') {
        while (b.textures.length && left() > 0) this.renderer.initTexture(b.textures.shift()!);
        while (!b.textures.length && b.meshes.length && left() > 0) {
          const batch: THREE.Mesh[] = [];
          let bytes = 0;
          while (b.meshes.length && bytes < 3 << 20) {
            const m = b.meshes.shift()!;
            batch.push(m);
            for (const a of Object.values(m.geometry.attributes)) bytes += (a as THREE.BufferAttribute).count * (a as THREE.BufferAttribute).itemSize * 4;
          }
          this.uploadGeometryNow(batch);
        }
        if (!b.textures.length && !b.meshes.length) {
          const g = b.g!;
          g.visible = true;
          this.mxInsideGone = false;
          this.mxBuild = null;
          this.pendingAlt.push(g);
          this.dropHallInteriorShadows();
          this.mxInsideStats.builds++;
          this.mxInsideStats.lastBuildMs = Math.round(performance.now() - b.t0);
          console.info(`[mem] Maxwell's inside rebuilt over ${this.mxInsideStats.frames} frames (${this.mxInsideStats.lastBuildMs} ms, longest step ${this.mxInsideStats.maxStepMs} ms)`);
        }
      }
    } catch (e) {
      console.warn('Maxwell rebuild failed', e);
      this.mxBuild = null;
    }
    const dt = Math.round((performance.now() - t0) * 10) / 10;
    if (dt > this.mxInsideStats.maxStepMs) this.mxInsideStats.maxStepMs = dt;
    const pm = this.mxInsideStats.phaseMax;
    if (dt > (pm[phase] ?? 0)) pm[phase] = dt;
  }

  /**
   * Put `meshes`' vertex buffers on the GPU now, without drawing them anywhere visible: they are drawn
   * once into a 1 px target with one plain material (three uploads every attribute of a geometry it
   * draws, whatever the program reads). Spreads the upload of something about to be shown over frames
   * of our choosing instead of the frame that first shows it. Their own programs are not touched.
   */
  private uploadHolder: THREE.Scene | null = null;
  private uploadMat = new THREE.MeshBasicMaterial();
  public uploadGeometryNow(meshes: THREE.Object3D[]) {
    if (!meshes.length) return;
    const r = this.renderer;
    const h = (this.uploadHolder ??= (() => {
      const s = new THREE.Scene();
      s.matrixWorldAutoUpdate = false;
      s.overrideMaterial = this.uploadMat;
      return s;
    })());
    this.warmTarget ??= new THREE.WebGLRenderTarget(1, 1);
    const saved = meshes.map((m) => [m.visible, m.frustumCulled, m.layers.mask] as const);
    const kids = h.children;
    (h as any).children = meshes;
    const prev = r.getRenderTarget(), auto = r.shadowMap.autoUpdate, need = r.shadowMap.needsUpdate;
    try {
      for (const m of meshes) {
        m.visible = true;
        m.frustumCulled = false;
        m.layers.mask = this.camera.layers.mask;
      }
      r.shadowMap.autoUpdate = false;
      r.setRenderTarget(this.warmTarget);
      r.render(h, this.camera);
    } finally {
      (h as any).children = kids;
      r.setRenderTarget(prev);
      r.shadowMap.autoUpdate = auto;
      r.shadowMap.needsUpdate = need;
      meshes.forEach((m, i) => {
        m.visible = saved[i][0];
        m.frustumCulled = saved[i][1];
        m.layers.mask = saved[i][2];
      });
    }
  }

  /**
   * The world art is built from thousands of small primitives (railings, lamp posts, bollards,
   * signs, trees), each its own draw call. Once the world is built, meshes that have stayed put
   * are merged per material and per 64 m ground cell: same pixels, a fraction of the draw calls.
   * Anything animated (lanterns, fans, boats, steam), skinned, instanced, transparent, mirrored,
   * or owned by the engine (cars, people, markers, tiles, shophouses) is left alone.
   */
  private scheduleStaticBatching() {
    const snap = new Map<THREE.Mesh, THREE.Matrix4>();
    let instSnaps: InstanceSnapshot[] = [];
    const instExcluded = () => {
      const s = new Set<THREE.Object3D>(this.people.map((p) => p.obj));
      this.carLods.forEach((c) => s.add(c.group));
      if (this.tiles) s.add(this.tiles.group);
      s.add(this.playerRoot);
      return s;
    };
    const collect = () => {
      const excluded = new Set<THREE.Object3D>();
      const ex = (o: THREE.Object3D | null | undefined) => o && excluded.add(o);
      this.city.swayingLanterns.forEach((l) => ex(l.mesh));
      this.city.ceilingFans.forEach(ex);
      this.city.riverBoats.forEach((b) => ex(b.group));
      ex(this.city.hallSteam?.mesh);
      ex(this.city.maxwellStallLod); // its zones swap with the close-up dressing (hawker/maxwellDressing.ts)
      ex(this.city.maxwellInside); // freed and rebuilt by distance (updateMaxwellInside)
      this.carLods.forEach((c) => ex(c.group));
      const out: THREE.Mesh[] = [];
      for (const top of this.scene.children) {
        if (top.name === 'shophouses' || top === this.tiles?.group || top === this.playerRoot) continue;
        // Loose top-level meshes (shrub belts, lawn strips, kerb pieces...) batch too, unless something
        // tagged them (userData) or hooks their rendering.
        const tm = top as THREE.Mesh;
        if (!(top as any).isGroup && !(tm.isMesh && !Object.keys(tm.userData).length && tm.onBeforeRender === THREE.Object3D.prototype.onBeforeRender)) continue;
        // Skinned rigs (people, drivers) mean the whole group moves; instanced meshes, points,
        // lines and sprites are only skipped themselves (Maxwell's palms used to keep its ~680
        // stall meshes out of batching).
        let dynamic = false;
        top.traverse((o: any) => {
          if (o.isSkinnedMesh || o.isBone) dynamic = true;
        });
        if (dynamic) continue;
        const walk = (o: THREE.Object3D) => {
          // userData.noBatch: objects that switch their own parts (the hero landmarks' levels of detail)
          if (excluded.has(o) || !o.visible || o.userData.noBatch) return;
          const m = o as THREE.Mesh;
          if (m.isMesh && !(m as any).isInstancedMesh && !Array.isArray(m.material) && m.frustumCulled && m.renderOrder === 0 && !m.morphTargetInfluences) {
            const mat = m.material as THREE.Material;
            const g = m.geometry;
            if (!mat.transparent && g.attributes.position && g.attributes.position.count < 40000 && !g.morphAttributes.position) out.push(m);
          }
          for (const c of o.children) walk(c);
        };
        walk(top);
      }
      return out;
    };
    // Snapshot every candidate's matrix, then batch only those that have not moved since: anything
    // animated has moved within a second (it is redrawn every frame).
    this.city.readyPromise
      .then(() => new Promise((r) => setTimeout(r, 300)))
      .then(() => {
        this.scene.updateMatrixWorld();
        for (const m of collect()) snap.set(m, m.matrixWorld.clone());
        instSnaps = collectChunkableInstances(this.scene, instExcluded());
        return new Promise((r) => setTimeout(r, 1000));
      })
      .then(() => {
        const run = () => {
          try {
            // matrices as of now (no frame may have been drawn since the snapshot)
            this.scene.updateMatrixWorld();
            this.batchStaticMeshes(collect().filter((m) => snap.get(m)?.equals(m.matrixWorld)));
          } catch (err) {
            console.warn('static batching skipped', err);
          }
          try {
            // World-spanning instanced trees/bins/bollards -> per-cell chunks the cameras can cull.
            this.instanceChunkInfo = chunkInstancedMeshes(instSnaps);
            this.collectSmallCasters(instExcluded());
            this.dropHallInteriorShadows();
          } catch (err) {
            console.warn('instance chunking skipped', err);
          }
          instSnaps = [];
          this.markLoaded('batched');
        };
        const ric = (window as any).requestIdleCallback;
        if (ric) ric(run, { timeout: 400 });
        else run();
      })
      .catch(() => this.markLoaded('batched'));
  }

  private batchStaticMeshes(meshes: THREE.Mesh[]) {
    // 120 m cells: few enough batches to keep draw calls low, small enough to still frustum-cull.
    const CELL = 120;
    const buckets = new Map<string, THREE.Mesh[]>();
    const c = new THREE.Vector3();
    for (const m of meshes) {
      if (m.matrixWorld.determinant() < 0) continue;
      const g = m.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      c.copy(g.boundingSphere!.center).applyMatrix4(m.matrixWorld);
      const attrs = Object.keys(g.attributes).sort().map((k) => k + g.attributes[k].itemSize + (g.attributes[k].normalized ? 'n' : '')).join(',');
      const key = [(m.material as THREE.Material).uuid, attrs, m.castShadow ? 1 : 0, m.receiveShadow ? 1 : 0, Math.floor(c.x / CELL), Math.floor(c.z / CELL)].join('|');
      let l = buckets.get(key);
      if (!l) buckets.set(key, (l = []));
      l.push(m);
    }
    const group = new THREE.Group();
    group.name = 'static-batches';
    let removed = 0;
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      const indexed = list.every((m) => m.geometry.index);
      const geos = list.map((m) => {
        const g = (indexed ? m.geometry.clone() : m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone());
        g.morphAttributes = {};
        for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv' && k !== 'color') g.deleteAttribute(k);
        g.clearGroups();
        g.applyMatrix4(m.matrixWorld);
        return g;
      });
      const merged = mergeGeometries(geos);
      geos.forEach((g) => g.dispose());
      if (!merged) continue;
      merged.computeBoundingSphere();
      const mm = new THREE.Mesh(merged, list[0].material);
      mm.castShadow = list[0].castShadow;
      mm.receiveShadow = list[0].receiveShadow;
      mm.matrixAutoUpdate = false;
      group.add(mm);
      for (const m of list) {
        m.removeFromParent();
        removed++;
      }
    }
    this.scene.add(group);
    // The merged-away originals were drawn during warm-up: until their geometry is disposed, the GPU
    // keeps their buffers and three's binding-state cache keeps their arrays (~100 MB of page memory).
    // Dispose each one nothing left in the scene still draws.
    const inUse = new Set<THREE.BufferGeometry>();
    this.scene.traverse((o) => {
      const g = (o as THREE.Mesh).geometry;
      if (g) inUse.add(g);
    });
    let freed = 0;
    for (const list of buckets.values()) {
      if (list.length < 2) continue;
      for (const m of list) {
        if (m.parent || inUse.has(m.geometry)) continue;
        inUse.add(m.geometry); // once
        m.geometry.dispose();
        freed++;
      }
    }
    if (freed) console.info(`[mem] disposed ${freed} geometries merged into static batches`);
    this.staticBatchInfo = { meshes: removed, batches: group.children.length };
    this.markLoaded('batched');
  }

  /** Merges car_lod.glb (same node tree as car.glb, simplified meshes) into the far-LOD parts. */
  private buildCarFarParts(root: THREE.Object3D) {
    root.updateMatrixWorld(true);
    const WHEEL = /^wheel_(rr|rl|fl|fr)$/;
    const rest: THREE.BufferGeometry[] = [];
    const body: THREE.BufferGeometry[] = [];
    const wheelParts = new Map<string, { node: THREE.Object3D; geos: THREE.BufferGeometry[] }>();
    const inv = new THREE.Matrix4();
    root.traverse((o: any) => {
      if (!o.isMesh) return;
      const nm = (o.name || '').toLowerCase();
      let wheel: THREE.Object3D | null = null;
      let skip = CAR_DETAIL_MESH.test(nm);
      for (let a = o.parent; a && a !== root; a = a.parent) {
        if (a.name === 'steering_wheel') skip = true;
        if (WHEEL.test(a.name)) wheel = a;
      }
      if (skip) return;
      const src = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', src.getAttribute('position'));
      g.setAttribute('normal', src.getAttribute('normal'));
      const mat = o.material as THREE.MeshStandardMaterial;
      const isBody = (mat.name || '').toLowerCase().includes('body') || nm.includes('body');
      if (!isBody) {
        const n = g.getAttribute('position').count;
        const col = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) col.set([mat.color.r, mat.color.g, mat.color.b], i * 3);
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      }
      if (wheel) {
        inv.copy(wheel.matrixWorld).invert();
        g.applyMatrix4(inv.multiply(o.matrixWorld));
        if (!wheelParts.has(wheel.name)) wheelParts.set(wheel.name, { node: wheel, geos: [] });
        wheelParts.get(wheel.name)!.geos.push(g);
      } else {
        g.applyMatrix4(o.matrixWorld);
        (isBody ? body : rest).push(g);
      }
    });
    const merge = (l: THREE.BufferGeometry[]) => {
      const g = l.length ? mergeGeometries(l) : null;
      g?.computeBoundingSphere();
      return g;
    };
    return {
      body: merge(body),
      rest: merge(rest),
      wheels: [...wheelParts.entries()].map(([name, w]) => ({ name, geo: merge(w.geos)! })).filter((w) => w.geo),
      // car.glb's materials are all plain colours with the same metalness/roughness
      material: new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.2, roughness: 0.8 }),
    };
  }

  // ---------------------------------------------------------------- hero traffic (opt-in)

  private async initHeroTraffic() {
    try {
      const tier = (this.quality?.tier ?? 'medium') as 'low' | 'medium' | 'high';
      this.heroTraffic = await HeroTraffic.create(this.scene, tier, this.timeOfDay === 'night', this.camera.position);
      // riders and drivers for the level-0 vehicles, on top of the spine's pool
      const extra = Math.min(12, this.heroTraffic.cfg.motoRiders + Math.round(this.heroTraffic.cfg.pool / 2));
      if (this.makeHumanFn) for (let i = 0; i < extra; i++) this.driverPool.push(this.makeDriver());
    } catch (e) {
      console.error('[heroTraffic] failed', e);
      this.heroTraffic = null;
    }
  }

  private updateHeroTraffic() {
    const ht = this.heroTraffic;
    if (!ht) return;
    // what the simulated drivers must not hit: the player (on foot or driving) and the engine's buses
    const obs = this.heroObstacles;
    obs.length = 0;
    const m = this.vehicleMotion();
    if (m) obs.push({ x: m.x, z: m.z, yaw: m.heading, v: Math.max(0, m.speed), hl: m.halfL, hw: m.halfW });
    else obs.push({ x: this.playerPos.x, z: this.playerPos.z, yaw: 0, v: 0, hl: 0.5, hw: 0.5 });
    for (const b of this.transitBuses) obs.push({ x: b.group.position.x, z: b.group.position.z, yaw: b.group.rotation.y, v: b.v, hl: b.halfLen, hw: b.halfWid });
    for (const inst of this.spots) {
      const vs = inst.vehicleState;
      if (!vs || inst === this.activeVehicle || !vs.group.visible) continue;
      obs.push({ x: vs.group.position.x, z: vs.group.position.z, yaw: vs.group.rotation.y, v: 0, hl: 2.3, hw: 0.95 });
    }
    ht.setNight(this.timeOfDay === 'night');
    ht.update(this.camera, obs, (x, z, yaw, hl, hw) => {
      const d = this.crowd.pedAhead(x, z, yaw, hl, hw, 13, this._pedOut);
      return d === Infinity ? Infinity : Math.sqrt(2 * 5 * Math.max(0, d - 1.6));
    });
  }

  /** Level-0 hero vehicles as driver seats (the pooled drivers and riders sit in them). */
  private heroDriverSeats(): AmbientTrafficVehicle[] {
    if (!this.heroTraffic) return [];
    return this.heroTraffic.nearGroups().map((g) => {
      let tv = this.heroDriverCars.get(g);
      if (!tv) this.heroDriverCars.set(g, (tv = { group: g, wheels: [], path: null as unknown as PolylineTrafficPath, dist: 0 }));
      return tv;
    });
  }

  // ---------------------------------------------------------------- SG Bus public transport

  /**
   * Four SG Bus services on the kerb (left) lane of South Bridge Rd: Yutong E12 / BYD-style
   * single-deckers and a double-decker, spaced round the loop with the first one about to pull
   * into LTA stop 05049 (Maxwell Stn Exit 2) near the start.
   */
  private spawnBuses() {
    const lane = this.city.trafficPaths[0];
    if (!lane) return;
    const total = lane.totalLength;
    const near05049 = stopsAlongLane(lane.points, lane.cumLengths, [{ x: -14.3, z: 3.4, code: '05049' }])[0]?.dist ?? 300;
    const types: BusType[] = ['single', 'double', 'single', 'single'];
    const plates = ['SG3093A', 'SG5847E', 'SG3112B', 'SG6034T'];
    types.forEach((type, i) => {
      const route = CHINATOWN_ROUTES[i % CHINATOWN_ROUTES.length];
      const b = buildSgBus(type, route, plates[i]);
      b.group.userData.learn = { bus: route.no, dest: route.dest, double: type === 'double', plate: plates[i] };
      b.group.add(this.makeSoftShadow(3.2, b.halfLen * 2 + 0.6, 0.75));
      const dist = (((near05049 - 70 - (i * total) / types.length) % total) + total) % total;
      const path: PolylineTrafficPath = { ...lane, speed: 8.5, initialDist: dist };
      const smp = samplePolyline(path.points, path.cumLengths, dist);
      b.group.position.set(smp.x, 0.04, smp.z);
      b.group.rotation.y = smp.heading;
      b.group.name ||= 'transitBus';
      this.scene.add(b.group);
      this.transitBuses.push({ group: b.group, wheels: b.wheels, path, dist, v: path.speed, halfLen: b.halfLen, halfWid: b.halfWid, type, served: -1, dwellUntil: 0, side: 0 });
    });
  }

  /**
   * Speed cap (m/s) for the next signalised stop line ahead in the lane: the comfortable braking
   * curve to the line at red, and at amber when there is room to stop (else the driver goes on).
   * Infinity when the way is clear. The stop points are precomputed per lane (trafficSignals.ts).
   */
  private signalCap(path: PolylineTrafficPath, dist: number, v: number, halfLen: number, st: SignalDriver, nowMs: number) {
    const stops = stopPointsFor(path.points, path.cumLengths);
    if (!stops.length) return Infinity;
    const total = path.totalLength;
    const front = dist + halfLen;
    let ahead = Infinity, sp = stops[0];
    for (const q of stops) {
      // front bumper to 0.8 m short of the line; just over it (stopped a touch late) counts as at it
      let a = (((q.s - 0.8 - front) % total) + total) % total;
      if (a > total - 2.5) a -= total;
      if (a < ahead) {
        ahead = a;
        sp = q;
      }
    }
    if (ahead > 80) return Infinity;
    if (st.passStop === sp.s) return Infinity;
    st.passStop = undefined;
    const asp = vehicleAspect(sp.off, sp.grp, nowMs / 1000);
    if (asp === 'green') return Infinity;
    const d = Math.max(0, ahead);
    const need = (v * v) / (2 * Math.max(0.05, d));
    // amber: stop if it can be done comfortably; red: only a car that cannot stop any more runs it
    if (need > (asp === 'amber' ? AMBER_GO_DECEL : 7)) {
      st.passStop = sp.s;
      return Infinity;
    }
    return Math.sqrt(2 * STOP_DECEL * d);
  }

  private laneSideCache = new WeakMap<object, number>();
  /** Lateral offset (m, + = drivers' left) from a lane to the next lane over, for pulling round. */
  private nextLaneSide(path: PolylineTrafficPath) {
    let s = this.laneSideCache.get(path.points);
    if (s === undefined) {
      s = 0;
      const mid = samplePolyline(path.points, path.cumLengths, path.totalLength / 2);
      for (const tp of this.city.trafficPaths) {
        if (tp.points === path.points) continue;
        const p = projectOnLane(tp.points, tp.cumLengths, mid.x, mid.z);
        // the other lane's lateral of this lane's midpoint is minus this lane's to the other one
        if (p.d < 8) s = -p.lat;
      }
      if (s === 0) s = -3.3;
      this.laneSideCache.set(path.points, s);
    }
    return s;
  }

  /** Speed of the vehicle ahead found by the last laneGap call. */
  private leadV = 0;
  /** Free road (m) ahead of a vehicle in its lane: nearest car or bus in front, bumper to bumper. */
  private laneGap(points: [number, number][], total: number, dist: number, halfLen: number, self: object) {
    let gap = Infinity;
    this.leadV = 0;
    const check = (o: object, p: [number, number][], d: number, hl: number, v: number) => {
      if (o === self || p !== points) return;
      const ahead = (((d - dist) % total) + total) % total;
      if (ahead > 80) return;
      if (ahead - hl - halfLen < gap) {
        gap = ahead - hl - halfLen;
        this.leadV = v;
      }
    };
    // (a car pulling round a blockage in the next lane is out of this one)
    for (const tv of this.trafficVehicles) if (Math.abs(tv.side ?? 0) < 1.5) check(tv, tv.path.points, tv.dist, CAR_HALF, tv.v ?? 0);
    for (const b of this.transitBuses) check(b, b.path.points, b.dist, b.halfLen, b.v);
    return gap;
  }

  private updateBuses(dt: number, nowMs: number) {
    if (!this.transitBuses.length) return;
    if (!this.busStopDists && this.city.busStops.length) {
      const lane = this.transitBuses[0].path;
      this.busStopDists = stopsAlongLane(lane.points, lane.cumLengths, this.city.busStops);
    }
    const stops = this.busStopDists ?? [];
    for (const b of this.transitBuses) {
      const total = b.path.totalLength;
      let target = b.path.speed;
      let pull = 0;
      // Next stop: the bus halts with its front door at the shelter (with the player on board, only
      // when someone rang the bell; held while they get on or off).
      const skip = this.busSys.skipStops(b);
      if (this.busSys.holds(b)) b.dwellUntil = Math.max(b.dwellUntil, nowMs + 1200);
      for (const st of skip ? [] : stops) {
        const stopAt = st.dist + b.halfLen - 3.2;
        const ahead = (((stopAt - b.dist) % total) + total) % total;
        if (st.dist === b.served && (ahead < 4 || ahead > total - 60)) {
          if (nowMs < b.dwellUntil) {
            target = 0;
            pull = 1;
          } else if (ahead > total - 25) pull = 1; // pulling out
          continue;
        }
        if (ahead > 60) continue;
        pull = Math.max(pull, ahead < 35 ? 1 : 0);
        if (ahead < 0.35) {
          b.served = st.dist;
          b.dwellUntil = nowMs + 7000;
          target = 0;
        } else target = Math.min(target, Math.max(0.7, Math.sqrt(2 * 1.4 * ahead)));
        break;
      }
      // Queue behind traffic, stop at red lights and for the player.
      let gap = this.laneGap(b.path.points, total, b.dist, b.halfLen, b);
      if (this.heroTraffic) {
        const h = this.heroTraffic.sim.gapAhead(b.group.position.x, b.group.position.z, b.group.rotation.y, b.halfLen, b.halfWid);
        if (h.gap < gap) {
          gap = h.gap;
          this.leadV = h.lv;
        }
      }
      const fol = followCap(gap + QUEUE_GAP - 2.5, this.leadV);
      const sig = this.signalCap(b.path, b.dist, b.v, b.halfLen, b, nowMs);
      target = Math.min(target, fol, sig);
      const look = samplePolyline(b.path.points, b.path.cumLengths, b.dist + b.halfLen + 3.5);
      const pv = this.activeVehicle?.vehicleState?.group.position ?? this.playerPos;
      if (Math.hypot(look.x - pv.x, look.z - pv.z) < 4.5 && !this.busSys.isRiding(b)) target = 0;
      if (this.busSys.holds(b)) target = 0;
      const ped = this.pedCap(b.group, b.halfLen, b.halfWid);
      target = Math.min(target, ped);
      target = reactionHold(b, b.v, target, Math.min(fol, sig, ped), nowMs);
      const dv = target - b.v;
      b.v = Math.max(0, b.v + Math.max(-6 * dt, Math.min(1.3 * dt, dv)));
      b.dist = (b.dist + b.v * dt) % total;
      b.side += Math.max(-0.6 * dt, Math.min(0.6 * dt, pull * 1.0 - b.side));
      // Pose from the two axles' points on the lane (a chord), not the segment under the centre: the
      // heading then turns smoothly through the polyline's corners instead of snapping at each vertex
      // (from inside, a snap jerks the whole street past the windows).
      const fa = samplePolyline(b.path.points, b.path.cumLengths, b.dist + 2.6);
      const ra = samplePolyline(b.path.points, b.path.cumLengths, b.dist - 2.6);
      const heading = Math.atan2(fa.x - ra.x, fa.z - ra.z);
      // Kerbside pull-in: local +x is the bus's left (Singapore drives on the left).
      b.group.position.set((fa.x + ra.x) / 2 + Math.cos(heading) * b.side, 0.04, (fa.z + ra.z) / 2 - Math.sin(heading) * b.side);
      b.group.rotation.y = heading;
      this.knock.apply(b.group);
      for (const w of b.wheels) w.rotation.x -= b.v * dt * 2;
    }
  }

  /** Oriented-box hit test against the buses. */
  private busAt(x: number, z: number, pad: number): boolean {
    for (const b of this.transitBuses) {
      const g = b.group;
      const dx = x - g.position.x;
      const dz = z - g.position.z;
      if (dx * dx + dz * dz > (b.halfLen + 3) ** 2) continue;
      const h = g.rotation.y;
      const lx = dx * Math.cos(h) - dz * Math.sin(h);
      const lz = dx * Math.sin(h) + dz * Math.cos(h);
      if (Math.abs(lx) < b.halfWid + pad && Math.abs(lz) < b.halfLen + pad) return true;
    }
    return false;
  }

  /**
   * GTA-style: any passing taxi or car within reach can be taken. It stops, leaves the
   * traffic loop and becomes a drivable vehicle spot.
   */
  /** GTA-style: take an SG Bus. It leaves the route and becomes a drivable (heavy) vehicle with a driver to pull out. */
  private claimBus(forceIdx?: number, noDriver = false): LiveSpotInstance | null {
    let best = -1;
    let bestD = Infinity;
    this.transitBuses.forEach((b, i) => {
      const g = b.group;
      const dx = this.playerPos.x - g.position.x, dz = this.playerPos.z - g.position.z;
      const h = g.rotation.y;
      const lx = dx * Math.cos(h) - dz * Math.sin(h);
      const lz = dx * Math.sin(h) + dz * Math.cos(h);
      // Distance from the bus's box
      const ex = Math.max(0, Math.abs(lx) - b.halfWid), ez = Math.max(0, Math.abs(lz) - b.halfLen);
      const d = Math.hypot(ex, ez);
      if (d < 2.6 && d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (forceIdx !== undefined) best = forceIdx;
    if (best < 0 || !this.transitBuses[best]) return null;
    const b = this.transitBuses.splice(best, 1)[0];
    const id = `bus-${Math.round(performance.now())}`;
    const g = b.group;
    // Bus captain in the right-hand seat behind the windscreen: the one already sitting there
    // (bus/busRide.ts crews), else a new one. None when the player has just pulled them out.
    let driverName: string | undefined;
    const captain = noDriver ? null : this.busSys.releaseCaptain(b);
    g.userData.zbNoCaptain = true;
    if (!noDriver && (captain || this.makeHumanFn)) {
      const d = captain ? this.driverFrom(captain) : this.makeDriver();
      d.dedicated = true;
      if (!captain) {
        g.add(d.model);
        d.model.position.set(-b.halfWid + 0.75, 0.19, b.halfLen - 1.28);
      }
      d.model.visible = true;
      driverName = 'Bus Captain 巴士司机';
      this.carjacks.set(id, { driver: d, tv: { group: g, wheels: b.wheels, path: b.path, dist: b.dist } as AmbientTrafficVehicle, name: driverName });
    }
    // Front-right driver's door (a glazed panel) for the entry sequence.
    g.userData.zbDoorInfo ??= {
      halfW: b.halfWid,
      mat: new THREE.MeshStandardMaterial({ color: '#7fbf2a', roughness: 0.4 }),
      y0: 0.45,
      y1: 1.4,
      roof: 2.35,
      hingeZ: b.halfLen - 0.45,
      len: 1.0,
      seat: new THREE.Vector3(-b.halfWid + 0.75, 0.55, b.halfLen - 1.3),
    };
    const inst: LiveSpotInstance = {
      spot: {
        id,
        kind: 'vehicle',
        name: 'SG Bus',
        cnName: '巴士',
        lat: 0,
        lng: 0,
        heading: g.rotation.y,
        radius: b.halfLen + 1.5,
        vocabIds: ['che'],
        ...(driverName ? { occupied: true, driverName } : {}),
      } as ChinatownSpot,
      position: g.position.clone(),
      mesh: g,
      vehicleState: { group: g, heading: g.rotation.y, speed: 0, wheels: b.wheels, headlights: [] },
      bus: { halfLen: b.halfLen, halfWid: b.halfWid },
    };
    this.spots.push(inst);
    return inst;
  }

  private claimTrafficCar(forceIdx?: number): LiveSpotInstance | null {
    let best = -1;
    let bestD = 4.6;
    this.trafficVehicles.forEach((tv, i) => {
      const d = Math.hypot(tv.group.position.x - this.playerPos.x, tv.group.position.z - this.playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    });
    if (forceIdx !== undefined) best = forceIdx;
    if (best < 0 || !this.trafficVehicles[best]) return null;
    const tv = this.trafficVehicles.splice(best, 1)[0];
    const isTaxi = tv.taxi ?? tv.path.kind.startsWith('taxi');
    const id = `traffic-car-${Math.round(performance.now())}`;
    const driver = tv.driver;
    let driverName: string | undefined;
    if (driver) {
      driverName = (isTaxi ? 'Taxi ' : '') + (driver.female ? 'Auntie' : 'Uncle');
      if (!driver.dedicated) {
        // Keep this driver with the car; the pool gets a fresh one.
        driver.dedicated = true;
        this.driverPool.splice(this.driverPool.indexOf(driver), 1);
        if (this.makeHumanFn) this.driverPool.push(this.makeDriver());
      }
      this.carjacks.set(id, { driver, tv, name: driverName });
    }
    const inst: LiveSpotInstance = {
      spot: {
        id,
        kind: 'vehicle',
        name: isTaxi ? 'Taxi' : tv.group.userData.fleetStyle === 'lorry' ? 'Lorry' : 'Car',
        cnName: isTaxi ? '德士' : tv.group.userData.fleetStyle === 'lorry' ? '罗里' : '车',
        lat: 0,
        lng: 0,
        heading: tv.group.rotation.y,
        radius: 3,
        vocabIds: ['che'],
        isTaxi,
        ...(driver ? { occupied: true, driverName } : {}),
      } as ChinatownSpot,
      position: tv.group.position.clone(),
      mesh: tv.group,
      vehicleState: { group: tv.group, heading: tv.group.rotation.y, speed: 0, wheels: tv.wheels, headlights: [] },
    };
    this.spots.push(inst);
    return inst;
  }

  /** Player's distance (m) to a vehicle body, measured from its footprint box (half width hw, half length hl). */
  private vehicleBoxDist(g: THREE.Object3D, hw: number, hl: number) {
    const dx = this.playerPos.x - g.position.x, dz = this.playerPos.z - g.position.z;
    const h = g.rotation.y;
    const lx = dx * Math.cos(h) - dz * Math.sin(h);
    const lz = dx * Math.sin(h) + dz * Math.cos(h);
    return Math.hypot(Math.max(0, Math.abs(lx) - hw), Math.max(0, Math.abs(lz) - hl));
  }

  /**
   * The vehicle the player could take right now, of any kind: parked/claimed cars, passing traffic
   * (taxis, private cars), SG Buses and police cars. Within VEHICLE_REACH m of the body.
   */
  private vehicleCandidate(): { kind: 'spot' | 'traffic' | 'bus' | 'cop' | 'parked'; i: number; d: number; group: THREE.Object3D; inst?: LiveSpotInstance } | null {
    if (this.activeVehicle || this.entry || this.busSys?.riding) return null;
    let best: { kind: 'spot' | 'traffic' | 'bus' | 'cop' | 'parked'; i: number; d: number; group: THREE.Object3D; inst?: LiveSpotInstance } | null = null;
    const consider = (kind: 'spot' | 'traffic' | 'bus' | 'cop' | 'parked', i: number, g: THREE.Object3D, hw: number, hl: number, inst?: LiveSpotInstance, speed = 0) => {
      if (!g.visible && kind !== 'spot') return;
      const d = this.vehicleBoxDist(g, hw, hl);
      // Map-placed parked cars win ties with traffic queued alongside them (not cars the player abandoned).
      const score = kind === 'spot' && inst && !/^(traffic-car|bus|police-car)-/.test(inst.spot.id) ? d - 1 : d;
      // Moving vehicles get extra reach (about half a second of travel) so a running grab still lands.
      if (d <= VEHICLE_REACH + Math.min(3, speed * 0.5) && (!best || score < best.d)) best = { kind, i, d: score, group: g, inst };
    };
    this.spots.forEach((inst, i) => {
      if (inst.spot.kind !== 'vehicle' || !inst.vehicleState) return;
      consider('spot', i, inst.vehicleState.group, inst.bus ? inst.bus.halfWid : 0.95, inst.bus ? inst.bus.halfLen : (inst.vehicleState.group.userData.halfLen as number | undefined) ?? 2.3, inst);
    });
    this.trafficVehicles.forEach((tv, i) => consider('traffic', i, tv.group, 0.95, (tv.group.userData.halfLen as number | undefined) ?? 2.3, undefined, tv.v ?? 0));
    this.transitBuses.forEach((b, i) => consider('bus', i, b.group, b.halfWid, b.halfLen, undefined, b.v ?? 0));
    if (this.chaos) this.chaos.copGroups().forEach((g, i) => consider('cop', i, g, 0.95, 2.4, undefined, 4));
    // The instanced kerbside fleet: cars, vans, lorries, scooters, coaches (one stand-in transform each).
    const parked = this.parkedNear();
    parked.forEach((pe, i) => {
      const proxy = (this._parkedProxies[i] ??= new THREE.Object3D());
      proxy.position.set(pe.spot.x, pe.spot.y, pe.spot.z);
      proxy.rotation.set(0, pe.spot.yaw, 0);
      proxy.userData.parked = pe;
      consider('parked', i, proxy, pe.halfWid, pe.halfLen);
    });
    return best;
  }
  private _parkedProxies: THREE.Object3D[] = [];
  private aoInterior = false;
  private aoStreet: { r: number; i: number } | null = null;

  /** The vehicle the prompt last offered, so F right after it showed still lands if the car rolled on. */
  private lastPrompted: { group: THREE.Object3D; t: number } | null = null;

  /** Re-find a vehicle (by its group) in whichever list it is in now. */
  private candidateForGroup(g: THREE.Object3D) {
    if (this.activeVehicle || this.entry || this.busSys?.riding) return null;
    const pe = g.userData.parked as ParkedEntry | undefined;
    if (pe) return pe.taken ? null : { kind: 'parked' as const, i: 0, d: 0, group: g };
    const si = this.spots.findIndex((s) => s.vehicleState?.group === g);
    if (si >= 0) return { kind: 'spot' as const, i: si, d: 0, group: g, inst: this.spots[si] };
    const ti = this.trafficVehicles.findIndex((tv) => tv.group === g);
    if (ti >= 0) return { kind: 'traffic' as const, i: ti, d: 0, group: g };
    const bi = this.transitBuses.findIndex((b) => b.group === g);
    if (bi >= 0) return { kind: 'bus' as const, i: bi, d: 0, group: g };
    const ci = this.chaos ? this.chaos.copGroups().indexOf(g) : -1;
    if (ci >= 0) return { kind: 'cop' as const, i: ci, d: 0, group: g };
    return null;
  }

  /** What the on-screen vehicle prompt should say (null = nothing in reach / not on foot). */
  public vehiclePrompt(): { verb: string; cn: string; what: string; occupied: boolean; kind: string; dist?: number; key?: string; alt?: { key: string; verb: string; cn: string } } | null {
    if (this.inputPaused || this.isSitting) return null;
    const ride = this.busSys?.prompt();
    if (ride) return { verb: ride.verb, cn: ride.cn, what: 'SG Bus', occupied: false, kind: 'bus-ride', key: ride.key, alt: ride.alt, dist: 0 };
    if (this.busSys?.riding) return null;
    const c = this.vehicleCandidate();
    if (!c) return null;
    this.lastPrompted = { group: c.group, t: performance.now() };
    if (c.kind === 'parked') {
      const pe = c.group.userData.parked as ParkedEntry;
      const k = pe.spot.kind;
      const what = k === 'motorcycle' ? 'Scooter' : k === 'coach' ? 'Coach' : k === 'lorry' ? 'Lorry' : k === 'van' ? 'Van' : 'Car';
      return { verb: k === 'motorcycle' ? 'Get on' : 'Get in', cn: '上车', what, occupied: false, kind: k === 'coach' ? 'bus' : k === 'motorcycle' ? 'bike' : 'car', dist: Math.max(0, c.d) };
    }
    if (c.kind === 'bus') {
      // SG Bus: F pulls the captain out and drives (GTA's driver key), G rides it while it stands at a stop.
      const b = this.transitBuses[c.i];
      const canRide = b.v < 0.6;
      return { verb: 'Pull out the bus captain', cn: '抢巴士', what: 'Bus Captain', occupied: true, kind: 'bus', dist: Math.max(0, c.d), key: 'F', ...(canRide ? { alt: { key: 'G', verb: 'Ride the bus', cn: '上车' } } : {}) };
    }
    if (c.inst?.bus) return { verb: 'Drive the bus', cn: '开巴士', what: 'Bus', occupied: false, kind: 'bus', dist: Math.max(0, c.d) };
    if (c.kind === 'cop') return { verb: 'Pull out the officer', cn: '抢警车', what: 'Police car', occupied: true, kind: 'police', dist: Math.max(0, c.d) };
    let occupied: boolean;
    let taxi: boolean;
    if (c.kind === 'traffic') {
      const tv = this.trafficVehicles[c.i];
      occupied = Boolean(tv.driver);
      taxi = tv.taxi ?? tv.path.kind.startsWith('taxi');
    } else {
      const sp = c.inst!.spot as ChinatownSpot & { occupied?: boolean; isTaxi?: boolean };
      occupied = Boolean(sp.occupied);
      taxi = Boolean(sp.isTaxi) || /taxi/i.test(sp.name) || /taxi/i.test(sp.id);
    }
    const dist = this.vehicleBoxDist(c.group, 0.95, 2.3);
    if (occupied) return { verb: taxi ? 'Pull out the taxi uncle' : 'Pull out the driver', cn: '抢车', what: taxi ? 'Taxi' : 'Car', occupied, kind: taxi ? 'taxi' : 'car', dist };
    return { verb: 'Get in', cn: '上车', what: taxi ? 'Taxi' : 'Car', occupied, kind: taxi ? 'taxi' : 'car', dist };
  }

  /** F / E on foot: take whichever vehicle the prompt is showing (claims traffic, buses and police cars). */
  private claimNearestVehicle(): LiveSpotInstance | null {
    let c = this.vehicleCandidate();
    const lp = this.lastPrompted;
    if (!c && lp && performance.now() - lp.t < 1200) {
      // The prompt was showing a moment ago: take that vehicle even if it has just rolled out of reach.
      const g = lp.group;
      if (Math.hypot(g.position.x - this.playerPos.x, g.position.z - this.playerPos.z) < 14) c = this.candidateForGroup(g);
    }
    this.lastPrompted = null;
    if (!c) return null;
    if (c.kind === 'parked') return this.claimParked(c.group.userData.parked as ParkedEntry);
    if (c.kind === 'spot') return c.inst ?? null;
    if (c.kind === 'traffic') return this.claimTrafficCar(c.i);
    if (c.kind === 'bus') return this.claimBus(c.i);
    return this.claimCop(c.group);
  }

  /** GTA-style: steal a police car. The officer at the wheel gets pulled out; that earns a star. */
  private claimCop(group: THREE.Object3D): LiveSpotInstance | null {
    const got = this.chaos?.releaseCop(group);
    if (!got) return null;
    const g = got.group;
    const id = `police-car-${Math.round(performance.now())}`;
    let driverName: string | undefined;
    if (this.makeHumanFn) {
      const d = this.makeDriver();
      d.dedicated = true;
      driverName = '警察 Officer';
      this.attachDriver(d, { group: g, wheels: got.wheels } as unknown as AmbientTrafficVehicle);
      this.carjacks.set(id, { driver: d, tv: { group: g, wheels: got.wheels } as unknown as AmbientTrafficVehicle, name: driverName });
    }
    if (!g.userData.zbDoorInfo) {
      // Police body: door proxy in its white paint, sized from the wheel track.
      let wx = 0.83;
      for (const w of got.wheels) wx = Math.max(wx, Math.abs(w.position.x));
      g.userData.zbDoorInfo = { halfW: wx + 0.12, mat: new THREE.MeshStandardMaterial({ color: '#f4f6f8', roughness: 0.3, metalness: 0.1 }), y0: 0.3, y1: 0.92, roof: 1.38, seat: driverSeatOrigin('sedan') };
    }
    this.chaos.addStars(1, 'You stole a police car!');
    const inst: LiveSpotInstance = {
      spot: {
        id,
        kind: 'vehicle',
        name: 'Police Car',
        cnName: '警车',
        lat: 0,
        lng: 0,
        heading: g.rotation.y,
        radius: 3,
        vocabIds: ['che'],
        ...(driverName ? { occupied: true, driverName } : {}),
      } as ChinatownSpot,
      position: g.position.clone(),
      mesh: g as THREE.Group,
      vehicleState: { group: g as THREE.Group, heading: g.rotation.y, speed: 0, wheels: got.wheels, headlights: [] },
    };
    this.spots.push(inst);
    return inst;
  }

  /** Front door span (hinge z, length) on the driver's side, from the model's front axle when it doesn't say. */
  private driverDoorSpan(g: THREE.Object3D) {
    const info = g.userData.zbDoorInfo as { hingeZ?: number; len?: number } | undefined;
    if (info?.hingeZ !== undefined) return { hingeZ: info.hingeZ, len: info.len ?? 1.15 };
    let frontAxle = -Infinity;
    for (const w of g.children) if (w.userData.front === true) frontAxle = Math.max(frontAxle, w.position.z);
    // Lofted bodies: the front door runs from just behind the front wheel arch back to the B-pillar.
    if (Number.isFinite(frontAxle)) return { hingeZ: frontAxle - 0.5, len: 1.15 };
    return { hingeZ: 0.55, len: 1.15 };
  }

  // ---------------------------------------------------------------- traffic drivers & carjacking

  private makeDriver(): CarDriver {
    const female = this.driverSerial % 3 === 1;
    const h = this.makeHumanFn!(female, 40 + this.driverSerial * 5);
    this.driverSerial++;
    const bones: CarDriver['bones'] = { thighL: undefined, shinL: undefined, thighR: undefined, shinR: undefined, armL: undefined, foreL: undefined, armR: undefined, foreR: undefined };
    const names: Record<string, keyof CarDriver['bones']> = {
      LeftUpLeg: 'thighL', LeftLeg: 'shinL', RightUpLeg: 'thighR', RightLeg: 'shinR',
      LeftArm: 'armL', LeftForeArm: 'foreL', RightArm: 'armR', RightForeArm: 'foreR',
    };
    h.model.traverse((o: any) => {
      if (o.isBone && names[o.name]) bones[names[o.name]] = o;
      if (o.isMesh) o.castShadow = false; // inside the car body
    });
    const current = h.mixer.clipAction(h.clips.idle);
    current.play();
    h.mixer.update(Math.random() * 2);
    h.model.visible = false;
    return { model: h.model, mixer: h.mixer, clips: h.clips, female, car: null, dedicated: false, current, bones };
  }

  private attachDriver(d: CarDriver, tv: AmbientTrafficVehicle) {
    d.car = tv;
    tv.driver = d;
    tv.group.add(d.model);
    d.model.position.copy((tv.group.userData.zbDoorInfo?.seat as THREE.Vector3 | undefined) ?? DRIVER_SEAT);
    d.model.rotation.set(0, 0, 0);
    d.model.visible = true;
  }

  private detachDriver(d: CarDriver) {
    if (d.car && d.car.driver === d) d.car.driver = undefined;
    d.car = null;
    d.model.removeFromParent();
    d.model.visible = false;
  }

  private playDriverClip(d: CarDriver, clip: THREE.AnimationClip) {
    const next = d.mixer.clipAction(clip);
    if (next === d.current) return;
    next.reset().play();
    d.current.crossFadeTo(next, 0.3, false);
    d.current = next;
  }

  private _drvFwd = new THREE.Vector3();
  private _drvA = new THREE.Vector3();
  private _drvB = new THREE.Vector3();

  /** Seated at the wheel on top of the mixer: hands closed on the rim, feet on the pedals (vehicles/seatPose.ts). */
  private poseDriver(d: CarDriver, _yaw: number) {
    if (d.car) poseAtWheel(d.model, d.car.group, 1);
    else if (d.model.parent) poseAtWheel(d.model, d.model.parent, 1);
  }

  private updateDrivers(dt: number, nowMs: number) {
    // Give the pooled drivers to the nearest traffic cars (a few times a second).
    if (nowMs - this.lastDriverAssign > 300 && this.driverPool.length) {
      this.lastDriverAssign = nowMs;
      const cp = this.camera.position;
      const near = [...this.trafficVehicles, ...this.heroDriverSeats()]
        .filter((tv) => !tv.driver?.dedicated && !tv.driverOut && Math.hypot(tv.group.position.x - cp.x, tv.group.position.z - cp.z) < DRIVER_DIST)
        .sort((a, b) => Math.hypot(a.group.position.x - cp.x, a.group.position.z - cp.z) - Math.hypot(b.group.position.x - cp.x, b.group.position.z - cp.z))
        .slice(0, this.driverPool.length);
      for (const d of this.driverPool) if (d.car && !near.includes(d.car)) this.detachDriver(d);
      for (const tv of near) {
        if (tv.driver) continue;
        const free = this.driverPool.find((d) => !d.car);
        if (free) this.attachDriver(free, tv);
      }
    }
    for (const d of this.driverPool) {
      if (!d.car) continue;
      d.mixer.update(dt);
      this.poseDriver(d, d.car.group.rotation.y);
    }
    for (const { driver: d, tv } of this.carjacks.values()) {
      d.mixer.update(dt);
      this.poseDriver(d, tv.group.rotation.y);
    }
    for (const tv of this.trafficVehicles) {
      const d = tv.driver;
      if (d?.dedicated && !this.carjacksHas(d)) {
        d.mixer.update(dt);
        this.poseDriver(d, tv.group.rotation.y);
      }
    }
    // Drivers who have been asked out: grumble at the player, then walk off and fade.
    for (let i = this.exitingDrivers.length - 1; i >= 0; i--) {
      const e = this.exitingDrivers[i];
      const t = (nowMs - e.t0) / 1000;
      const m = e.d.model;
      if (!e.walking) {
        e.yaw = Math.atan2(this.playerPos.x - m.position.x, this.playerPos.z - m.position.z);
        m.rotation.y = e.yaw;
        if (t > 2.6) {
          e.walking = true;
          e.yaw += Math.PI * 0.8;
          this.playDriverClip(e.d, e.d.clips.walk);
        }
      } else {
        m.rotation.y = e.yaw;
        const nx = m.position.x + Math.sin(e.yaw) * 1.25 * dt;
        const nz = m.position.z + Math.cos(e.yaw) * 1.25 * dt;
        if (this.canMoveTo(m.position.x, m.position.z, nx, nz, 0.3)) {
          m.position.set(nx, this.floorY(nx, nz), nz);
        } else {
          e.yaw += 1.2; // turn away from walls
        }
      }
      e.d.mixer.update(dt);
      if (t > 5) {
        const k = Math.max(0, 1 - (t - 5));
        m.traverse((o: any) => {
          if (!o.isMesh) return;
          o.material.transparent = true;
          o.material.opacity = k;
        });
      }
      if (t > 6) {
        m.removeFromParent();
        this.exitingDrivers.splice(i, 1);
      }
    }
  }

  private carjacksHas(d: CarDriver) {
    for (const c of this.carjacks.values()) if (c.driver === d) return true;
    return false;
  }

  /** The player took an occupied car: the driver steps out on the street side, grumbles and walks off. */
  private ejectDriver(inst: LiveSpotInstance) {
    const cj = this.carjacks.get(inst.spot.id);
    if (!cj) return;
    this.carjacks.delete(inst.spot.id);
    const spot = inst.spot as ChinatownSpot & { occupied?: boolean };
    spot.occupied = false;
    const d = cj.driver;
    const g = cj.tv.group;
    const h = g.rotation.y;
    this.detachDriver(d);
    // Street side = the car's right (right-hand drive), a step clear of the door.
    let x = g.position.x - Math.cos(h) * 1.5;
    let z = g.position.z + Math.sin(h) * 1.5;
    if (this.collidesPoint(x, z, 0.3)) {
      x = g.position.x + Math.cos(h) * 1.5;
      z = g.position.z - Math.sin(h) * 1.5;
    }
    d.model.position.set(x, this.floorY(x, z), z);
    d.model.rotation.set(0, Math.atan2(this.playerPos.x - x, this.playerPos.z - z), 0);
    d.model.visible = true;
    d.model.traverse((o: any) => {
      if (o.isMesh) o.material = o.material.clone(); // own materials, so the fade-out touches only this driver
    });
    this.scene.add(d.model);
    d.mixer.stopAllAction();
    d.current = d.mixer.clipAction(d.clips.talk);
    d.current.reset().play();
    this.exitingDrivers.push({ d, t0: performance.now(), yaw: d.model.rotation.y, walking: false });
    const [text, english] = CARJACK_LINES[this.tauntIdx++ % CARJACK_LINES.length];
    gameEvents.emit({ type: 'taunt', speaker: cj.name, text, english });
  }

  /** Wrong answer on an occupied car: the driver laughs and drives back into traffic. */
  public refuseCarjack(vehicleId: string) {
    const idx = this.spots.findIndex((s) => s.spot.id === vehicleId);
    const cj = this.carjacks.get(vehicleId);
    if (idx < 0 || !cj || this.spots[idx] === this.activeVehicle) return false;
    const inst = this.spots[idx];
    this.spots.splice(idx, 1);
    if (this.nearestSpot === inst) this.nearestSpot = null;
    this.carjacks.delete(vehicleId);
    const d = cj.driver;
    this.playDriverClip(d, d.clips.talk);
    setTimeout(() => this.playDriverClip(d, d.clips.idle), 2500);
    cj.tv.ignorePlayerUntil = performance.now() + 4000;
    this.trafficVehicles.push(cj.tv);
    const [text, english] = REFUSE_LINES[this.tauntIdx++ % REFUSE_LINES.length];
    gameEvents.emit({ type: 'taunt', speaker: cj.name, text, english });
    return true;
  }

  /** Dev/testing: claim the nearest occupied traffic car, then take it ('enter') or get refused ('refuse'). */
  /** A fleet vehicle (saloon, taxi, van, lorry...) with its driver's door described for the entry sequence. */
  private buildFleetCar(opts: Parameters<typeof buildSedan>[0]) {
    const p = buildSedan(opts);
    // Driver's door per body: cab-over lorries and vans have it above / ahead of the front wheel.
    const lorry = (opts.style as string) === 'lorry';
    const span = modelDoorSpan(lorry ? 'cab' : (opts.style as Parameters<typeof modelDoorSpan>[0]));
    if (lorry) span.hingeZ += LORRY_CAB_Z;
    p.group.userData.fleetStyle = opts.style;
    const di = p.group.userData.zbDoorInfo as Record<string, unknown> | undefined;
    if (di) {
      Object.assign(di, span);
      // Cab-over seats sit high and forward, just behind the door.
      if (lorry || opts.style === 'van') di.seat = new THREE.Vector3(-0.38, lorry ? -0.05 : -0.3, span.hingeZ - 0.75);
    }
    p.group.add(this.makeSoftShadow(2.3, 4.9, 0.7));
    this.carLods.push({ group: p.group, detail: p.detail, small: p.small, near: p.near, far: p.far, level: 0 });
    return { carGroup: p.group, wheels: p.wheels, taxi: p.taxi };
  }

  /** Dev/testing: rebuild the nearest traffic vehicle as the given fleet style (e.g. 'hatch', 'lorry'). */
  public debugTrafficStyle(style: string) {
    const cp = this.playerPos;
    const tv = [...this.trafficVehicles]
      .filter((t) => !t.taxi)
      .sort((a, b) => Math.hypot(a.group.position.x - cp.x, a.group.position.z - cp.z) - Math.hypot(b.group.position.x - cp.x, b.group.position.z - cp.z))[0];
    if (!tv) return 'no traffic';
    const d = tv.driver;
    if (d) this.detachDriver(d);
    const old = tv.group;
    const built = this.buildFleetCar({ style, livery: 'private', plate: 'SGX 1234A', color: '#c8ccd2' } as Parameters<typeof buildSedan>[0]);
    built.carGroup.position.copy(old.position);
    built.carGroup.rotation.y = old.rotation.y;
    this.scene.add(built.carGroup);
    old.removeFromParent();
    this.carLods = this.carLods.filter((l) => l.group !== old);
    tv.group = built.carGroup;
    tv.wheels = built.wheels;
    if (d) this.attachDriver(d, tv);
    return style;
  }

  public debugCarjack(mode: 'enter' | 'refuse' | 'claim' = 'enter') {
    if (this.activeVehicle) this.exitVehicle(true);
    const cp = this.playerPos;
    const tv = [...this.trafficVehicles]
      .filter((t) => t.driver)
      .sort((a, b) => Math.hypot(a.group.position.x - cp.x, a.group.position.z - cp.z) - Math.hypot(b.group.position.x - cp.x, b.group.position.z - cp.z))[0];
    if (!tv) return { error: 'no car with a driver within ' + DRIVER_DIST + ' m' };
    const h = tv.group.rotation.y;
    const x = tv.group.position.x + Math.cos(h) * 2.4;
    const z = tv.group.position.z - Math.sin(h) * 2.4;
    this.playerPos.set(x, this.floorY(x, z), z);
    this.playerYaw = h - Math.PI / 2;
    this.cameraInitialized = false;
    const inst = this.claimTrafficCar();
    if (!inst) return { error: 'claim failed' };
    const before = { id: inst.spot.id, occupied: (inst.spot as any).occupied, driverName: (inst.spot as any).driverName };
    if (mode === 'enter') {
      this.locks = { ...this.locks, canDrive: true };
      this.enterVehicle(inst.spot.id);
    } else if (mode === 'refuse') {
      this.refuseCarjack(inst.spot.id);
    }
    return { ...before, mode, driving: Boolean(this.activeVehicle), exiting: this.exitingDrivers.length, backInTraffic: this.trafficVehicles.includes(tv) };
  }

  // ---------------------------------------------------------------- chaos: knockdowns + police

  private _civCars: THREE.Object3D[] = [];
  private _civFrame = -1;

  private createChaos() {
    return new ChaosSystem({
      scene: this.scene,
      camera: this.camera,
      people: () => this.people as unknown as ChaosPerson[],
      blocked: (x, z, pad) => this.city.isPointBlocked(x, z, pad),
      player: () => {
        const vs = this.activeVehicle?.vehicleState;
        return vs
          ? { x: vs.group.position.x, z: vs.group.position.z, driving: true, speed: vs.speed, heading: vs.heading }
          : { x: this.playerPos.x, z: this.playerPos.z, driving: false, speed: this.currentMoveSpeed, heading: this.playerYaw };
      },
      civilianCars: () => {
        if (this._civFrame !== this.frameNo) {
          this._civFrame = this.frameNo;
          this._civCars.length = 0;
          for (const tv of this.trafficVehicles) this._civCars.push(tv.group);
          for (const inst of this.spots) if (inst.vehicleState && inst !== this.activeVehicle && inst.vehicleState.group.visible) this._civCars.push(inst.vehicleState.group);
        }
        return this._civCars;
      },
      playerCar: () => this.activeVehicle?.vehicleState?.group ?? null,
      // Officers are Rocketbox bodies in SPF uniform: none until the avatars are in (chaos.ts asks again later).
      makeHuman: (female, variant) => (this.policeRigReady ? this.makeHumanFn?.(female, variant, 'police') ?? null : null),
      audio: () => {
        try {
          if (!this.audioCtx) this.audioCtx = new AudioContext();
          if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => undefined);
          return this.audioCtx;
        } catch {
          return null;
        }
      },
      startReact: (p, ms, which) => this.startReact(p as unknown as PersonEntity, ms, which),
      aimArm: (p, upper, lower, k) => {
        if (!p.arm) return;
        p.arm.updateWorldMatrix(true, true);
        this.aimBoneBlend(p.arm, upper, k);
        this.aimBoneBlend(p.fore, lower, k);
      },
      shake: (amp, ms) => this.shakeCamera(amp, ms),
      inputPaused: () => this.inputPaused,
      onBusted: () => this.callbacks.onBusted?.() ?? false,
      confiscate: (pavement) => this.impoundCar(pavement),
      floorY: (x, z) => this.floorY(x, z),
      carBoxes: (x, z, out) => this.carBoxesNear(x, z, out),
      playerBody: () => {
        if (this.activeVehicle) return null;
        const b = this._bodyOut;
        b.x = this.playerPos.x;
        b.y = this.playerPos.y;
        b.z = this.playerPos.z;
        b.vx = Math.sin(this.playerYaw) * this.currentMoveSpeed;
        b.vz = Math.cos(this.playerYaw) * this.currentMoveSpeed;
        return b;
      },
    });
  }

  /**
   * The player's vehicle as a moving box (null on foot): position, heading, signed speed (m/s) and size.
   * Read-only view of the vehicle state for pedestrian hits; one shared object, no allocation.
   */
  public vehicleMotion() {
    const inst = this.activeVehicle;
    const vs = inst?.vehicleState;
    if (!inst || !vs) return null;
    const m = this._motion;
    m.x = vs.group.position.x;
    m.z = vs.group.position.z;
    m.heading = vs.heading;
    m.speed = vs.speed;
    m.halfW = inst.bus ? inst.bus.halfWid : 0.95;
    m.halfL = inst.bus ? inst.bus.halfLen : (vs.group.userData.halfLen as number | undefined) ?? 2.3;
    m.boxH = inst.bus ? 3.1 : vs.group.userData.fleetStyle === 'lorry' ? 2.6 : 0;
    return m;
  }

  private _heroNear: import('./traffic/trafficSim').Vehicle[] = [];
  /** Vehicles within reach of a body (player's car moving, traffic moving, parked and buses), for ragdoll collisions. */
  private carBoxesNear(x: number, z: number, out: CarBox[]) {
    let n = 0;
    const m = this.vehicleMotion();
    if (m) n = this.pushCarBox(out, n, x, z, m.x, m.z, m.heading, m.speed, m.halfW, m.halfL, m.boxH);
    for (const tv of this.trafficVehicles) {
      const g = tv.group;
      n = this.pushCarBox(out, n, x, z, g.position.x, g.position.z, g.rotation.y, tv.v ?? 0, 0.95, (g.userData.halfLen as number | undefined) ?? 2.3, g.userData.fleetStyle === 'lorry' ? 2.6 : 0);
    }
    for (const inst of this.spots) {
      const vs = inst.vehicleState;
      if (!vs || inst === this.activeVehicle || !vs.group.visible) continue;
      n = this.pushCarBox(out, n, x, z, vs.group.position.x, vs.group.position.z, vs.group.rotation.y, 0, 0.95, 2.3, 0);
    }
    for (const b of this.transitBuses) n = this.pushCarBox(out, n, x, z, b.group.position.x, b.group.position.z, b.group.rotation.y, b.v, b.halfWid, b.halfLen, 3.1);
    if (this.heroTraffic)
      for (const v of this.heroTraffic.sim.near(x, z, 12, this._heroNear))
        n = this.pushCarBox(out, n, x, z, v.x, v.z, v.yaw, v.mode === 'drive' ? v.v : 0, v.wid / 2 + 0.05, v.len / 2, v.kind === 'lorry' ? 2.6 : 0);
    return n;
  }

  private pushCarBox(out: CarBox[], n: number, x: number, z: number, cx: number, cz: number, heading: number, v: number, halfW: number, halfL: number, boxH: number) {
    if (n >= out.length) return n;
    const r = halfL + 5;
    if ((cx - x) * (cx - x) + (cz - z) * (cz - z) > r * r) return n;
    const b = out[n];
    b.x = cx;
    b.z = cz;
    b.heading = heading;
    b.vx = Math.sin(heading) * v;
    b.vz = Math.cos(heading) * v;
    b.halfW = halfW;
    b.halfL = halfL;
    b.boxH = boxH;
    return n + 1;
  }

  /** Speed cap (m/s) so a vehicle stops short of people in its path, and of anyone lying in the road. */
  private pedCap(g: THREE.Object3D, halfL: number, halfW: number) {
    const d = this.crowd.pedAhead(g.position.x, g.position.z, g.rotation.y, halfL, halfW, 13, this._pedOut);
    if (d === Infinity) return Infinity;
    return Math.sqrt(2 * 5 * Math.max(0, d - 1.6));
  }

  /** Q on foot: a two-handed shove at whoever is right in front. */
  private shoveAction() {
    const now = performance.now();
    if (now - this.lastShove < 650 || !this.locks.canWalk || !this.playerModel) return;
    this.lastShove = now;
    this.shovePose.bind(this.playerModel);
    this.shovePose.trigger(now);
    const fx = Math.sin(this.playerYaw), fz = Math.cos(this.playerYaw);
    let best: PersonEntity | null = null;
    let bd = 1.4;
    for (const p of this.people) {
      if (p.kind === 'diner' || p.kind === 'cook' || this.chaos.isDown(p as unknown as ChaosPerson)) continue;
      const dx = p.obj.position.x - this.playerPos.x, dz = p.obj.position.z - this.playerPos.z;
      const d = Math.hypot(dx, dz);
      if (d < bd && d > 1e-3 && (dx * fx + dz * fz) / d > 0.45) {
        bd = d;
        best = p;
      }
    }
    if (!best) return;
    const dx = best.obj.position.x - this.playerPos.x, dz = best.obj.position.z - this.playerPos.z;
    const d = Math.hypot(dx, dz) || 1;
    const sp = this.currentMoveSpeed;
    if (this.chaos.shove(best as unknown as ChaosPerson, this.playerPos.x, this.playerPos.z, dx / d, dz / d, Math.max(5.5, sp + 2.6), sp > 6 ? 0.55 : 0.12)) {
      best.lastBump = now;
      if (this.engaged === best) this.engaged = null;
      this.shakeCamera(0.05, 160);
      progression.bumpedPerson(best.name);
    }
  }

  public shakeCamera(amp: number, ms: number) {
    this.camRig.addTrauma(Math.min(0.8, amp * 2.2 * Math.min(1.5, ms / 400)));
    this.camShakeStart = performance.now();
    this.camShakeMs = Math.max(1, ms);
    this.camShakeAmp = amp;
  }

  /** Failed the police quiz: out of the car, car towed (parked cars back to their bay), player on the pavement. */
  private impoundCar(pavement: (x: number, z: number) => { x: number; z: number }) {
    const inst = this.activeVehicle;
    if (inst?.vehicleState) {
      const vs = inst.vehicleState;
      this.exitVehicle(true);
      if (inst.spot.lat && inst.spot.lng) {
        const { x, z } = gpsToLocalXZ(inst.spot.lat, inst.spot.lng);
        vs.heading = inst.spot.heading ?? 2.6;
        vs.group.position.set(x, 0.04, z);
        vs.group.rotation.y = vs.heading;
        inst.position.set(x, 0.04, z);
      } else {
        // A borrowed traffic car is towed away for good: its dented copy and crash state go with it.
        this.crash.repair(vs.group);
        this.knock.release(vs.group);
        const i = this.spots.indexOf(inst);
        if (i >= 0) this.spots.splice(i, 1);
        if (this.nearestSpot === inst) this.nearestSpot = null;
        vs.group.visible = false;
        vs.group.position.set(9999, -50, 9999);
      }
    }
    const p = pavement(this.playerPos.x, this.playerPos.z);
    this.playerPos.set(p.x, this.floorY(p.x, p.z), p.z);
    this.playerRoot.position.copy(this.playerPos);
    this.currentMoveSpeed = 0;
    this.cameraInitialized = false;
  }

  /** The UI's police quiz finished (true = 对不起 accepted). */
  public resolveBusted(ok: boolean) {
    this.chaos.resolveBusted(ok);
  }

  /** Dev: knock over the nearest pedestrian as if hit by a car at ~45 km/h. */
  public debugKnockdown() {
    let best: PersonEntity | null = null;
    // the nearest walker; after a rampage the street close by may have emptied (everyone fled), so any
    // distance will do, and the caller goes to them
    let bd = Infinity;
    for (const p of this.people) {
      if (p.knock || p.child || p.kind === 'diner' || p.kind === 'cook' || p.kind === 'standing' || this.chaos.isDown(p as unknown as ChaosPerson)) continue;
      const d = Math.hypot(p.obj.position.x - this.playerPos.x, p.obj.position.z - this.playerPos.z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    if (!best) return { error: 'nobody about' };
    const h = Math.atan2(best.obj.position.x - this.playerPos.x, best.obj.position.z - this.playerPos.z);
    const cx = best.obj.position.x - Math.sin(h) * 2.4;
    const cz = best.obj.position.z - Math.cos(h) * 2.4;
    this.chaos.knockdown(best, cx, cz, h, 12.5);
    return { name: best.name, kind: best.kind, dist: +bd.toFixed(1) };
  }

  /** Dev: set the wanted level (0..5); police respond as in play. */
  public debugWanted(n: number) {
    return this.chaos.debugWanted(n);
  }

  /** Dev: get busted right now (opens the 对不起 police quiz). */
  public debugBusted() {
    this.chaos.debugBusted();
    return 'busted';
  }

  public debugChaos() {
    return this.chaos.debugState();
  }

  public setLocks(locks: MovementLocks) {
    this.locks = locks;
  }

  /** Dev/testing: people near a point, nearest first. */
  public debugPeopleNear(x = this.playerPos.x, z = this.playerPos.z, n = 5) {
    return this.people
      .map((p) => ({ name: p.name, kind: p.kind, x: p.obj.position.x, z: p.obj.position.z, d: Math.hypot(p.obj.position.x - x, p.obj.position.z - z) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n);
  }

  public debugPlayer() {
    return { x: this.playerPos.x, z: this.playerPos.z, yaw: this.playerYaw };
  }

  /** Dev/testing: stand the player a given distance from a person, facing them. */
  public debugPlaceNearPerson(index = 0, dist = 2, kind?: string) {
    const list = kind ? this.people.filter((p) => p.kind === kind) : this.people;
    const p = list[index];
    if (!p) return null;
    const yaw = p.obj.rotation.y;
    let best: { x: number; z: number; yaw: number } | null = null;
    for (let i = 0; i < 16; i++) {
      const a = yaw + (i * Math.PI) / 8;
      const x = p.obj.position.x + Math.sin(a) * dist;
      const z = p.obj.position.z + Math.cos(a) * dist;
      if (this.collidesPoint(x, z, 0.45)) continue;
      // also make sure the straight line to the person is clear of buildings
      const mx = (x + p.obj.position.x) / 2, mz = (z + p.obj.position.z) / 2;
      if (this.city.isPointBlocked(mx, mz, 0.3)) continue;
      best = { x, z, yaw: Math.atan2(p.obj.position.x - x, p.obj.position.z - z) };
      break;
    }
    if (!best) return null;
    if (this.activeVehicle) this.exitVehicle(true);
    this.playerPos.set(best.x, this.floorY(best.x, best.z), best.z);
    this.playerYaw = best.yaw;
    this.camYawOffset = 0;
    this.cameraInitialized = false;
    return { name: p.name, kind: p.kind, px: p.obj.position.x, pz: p.obj.position.z, ...best };
  }

  public setInputPaused(paused: boolean) {
    // Held keys are dropped only when a card actually opens or closes. The UI re-asserts the current state
    // whenever its mission / lesson / order bookkeeping ticks over; clearing then silently let go of a held
    // W mid-drive (the car stopped dead and, until the key was pressed again, seemed stuck).
    if (paused === this.inputPaused) return;
    this.inputPaused = paused;
    this.keys.clear();
  }

  /** V: near -> far -> hood -> cinematic -> top-down in a car; near -> far -> top-down on foot. */
  public toggleCameraMode() {
    this.cameraMode = this.camRig.cycle(Boolean(this.activeVehicle)) === 'top' ? 'gta-top' : 'third-person';
    this.camYawOffset = 0;
    showCamToast(this.camRig.modeLabel);
  }

  /** Graphics tier: 'high' (AO 16 samples), 'medium' (AO 8 samples, default), 'low' (no AO / SMAA). */
  public setGraphicsQuality(q: GfxSetting) {
    this.quality.setSetting(q);
  }

  /** Re-tint the fog in place: a new fog object makes every fogged material look up its program again. */
  private setFog(color: THREE.ColorRepresentation, density: number) {
    const f = this.scene.fog;
    if (f && (f as THREE.FogExp2).isFogExp2) {
      f.color.set(color);
      (f as THREE.FogExp2).density = density;
    } else this.scene.fog = new THREE.FogExp2(new THREE.Color(color), density);
  }

  /** Sky, ambient light, fog and exposure of the night, or of dusk (the blue hour) when `this.dusk` is set. */
  private applyNightAmbient() {
    const d = this.dusk;
    const u = this.skyDome.uniforms;
    this.skyDome.mesh.visible = true;
    if (d) {
      // Blue hour, a quarter of an hour after sunset: the sky is still the main light, a deep saturated blue
      // overhead paling to peach where the sun went down; lamps, signs and rooms are on and already
      // outshine it on the ground beneath them.
      u.uTopColor.value.set('#2a4f96');
      u.uHorizonColor.value.set('#8496bd');
      u.uHorizonSun.value.set('#ffab6e');
      u.uSunDir.value.copy(DUSK_SUN_DIR);
      u.uSunColor.value.set('#ff9c52');
      u.uNightFactor.value = 0.0;
      u.uDusk.value = 1.0;
      this.scene.background = new THREE.Color('#5a6f9c');
      this.scene.environmentIntensity = 0.9;
      this.setFog('#6c7ea6', 0.0013);
      this.hemiLight.color.set('#8fa6d8');
      this.hemiLight.groundColor.set('#5b5048');
      this.hemiLight.intensity = 0.35;
      this.sunLight.intensity = 0;
      this.tileLum.value.setRGB(0.42, 0.47, 0.6);
    } else {
      // City night: a deep blue-grey zenith over a warm, light-polluted horizon (never saturated navy).
      // (night photos over Chinatown: the zenith never goes black through the haze and light pollution)
      u.uTopColor.value.set('#1b212e');
      u.uHorizonColor.value.set('#3b3a40');
      u.uNightFactor.value = 1.0;
      u.uDusk.value = 0.0;
      this.scene.background = new THREE.Color('#121826');
      // the environment is still the daytime sky: at night it only tinted everything blue
      this.scene.environmentIntensity = 0.1;
      this.setFog('#26272d', 0.0018);
      // No moonlit blue: every dated night photograph of these streets (set7: 2014-02-14 22:37, 2009-01-03 20:17,
      // 2012-10-17 20:19, 2014-02-15 23:17) shows the ground and walls in warm lamp and shop light with a near-black
      // sky, and no cool cast in the shadows. The sky's share is a dim, neutral-warm glow of the light-polluted haze.
      this.hemiLight.color.set('#7f7a74');
      this.hemiLight.groundColor.set(DAY_HEMI_GROUND);
      this.hemiLight.intensity = 0.5;
      this.sunLight.color.set('#b4b8c2');
      this.sunLight.intensity = 0.22;
      // the scanned towers keep their sunlit daytime photo: at night they stood out like floodlit
      // white walls over the dark streets
      this.tileLum.value.setRGB(0.2, 0.21, 0.26);
    }
    this.pipeline.setNight(true, d);
  }

  private dusk = false;
  /** 'day', 'dusk' (blue hour: night lights on under a still-bright sky) or 'night'. */
  get lightState(): LightState {
    return this.timeOfDay === 'day' ? 'day' : this.dusk ? 'dusk' : 'night';
  }
  /**
   * Low tier: the other time of day's programs (about a hundred: the headlights change every lit
   * program) and the night-only bloom chain are not built ahead of time. The first switch builds them
   * off the main thread and then switches, a moment later, without a stall. The queued switch is the
   * light state asked for last (day, dusk or night), or null.
   */
  private altWanted = false;
  private altReady = false;
  private queuedLight: LightState | null = null;
  private altPending() {
    return this.quality.tier === 'low' && !this.altReady;
  }
  public setTimeOfDay(to: LightState) {
    if (this.altPending() && (to !== 'day') !== (this.timeOfDay === 'night')) {
      this.altWanted = true;
      this.queuedLight = to;
      return;
    }
    if (to === this.lightState) return;
    const wasNight = this.timeOfDay === 'night';
    heroTreesSetNight(to !== 'day');
    this.dusk = to === 'dusk';
    if ((to !== 'day') !== wasNight) {
      const d = this.dusk;
      this.applyTimeOfDayToggle();
      this.dusk = d;
      if (d) this.applyNightAmbient();
    } else if (wasNight) this.applyNightAmbient();
  }
  /** N: day -> dusk -> night -> day. */
  public cycleTimeOfDay() {
    this.setTimeOfDay(this.lightState === 'day' ? 'dusk' : this.lightState === 'dusk' ? 'night' : 'day');
  }

  /** Day <-> night (scripts and the phone's switch); dusk is reached through setTimeOfDay or the N key. */
  public toggleTimeOfDay() {
    if (this.altPending()) {
      // a second press before the first has gone through cancels it
      this.altWanted = true;
      this.queuedLight = this.queuedLight ? null : this.timeOfDay === 'day' ? 'night' : 'day';
      return;
    }
    this.applyTimeOfDayToggle();
  }
  private applyTimeOfDayToggle() {
    this.timeOfDay = this.timeOfDay === 'day' ? 'night' : 'day';
    this.dusk = false;
    const isNight = this.timeOfDay === 'night';

    if (isNight) {
      this.applyNightAmbient();
      this.city.lanternMaterial.emissiveIntensity = 2.4;
      nightParams.x = 1;
      setGiDay(false);
      setStreetLanternsNight(true);
      setHeroObjectsNight(true);
      setStreetSignsNight(true);
      setLampHazeNight(this.scene, true);
      setHallShaftsDay(false);
      setMaxwellNight(true);
      for (const nl of this.city.nightLights) nl.intensity = 42;
      setCarLamps(true);
      for (const m of this.city.skyscraperMaterials) m.emissiveIntensity = 0.65;
      // the scanned towers keep their sunlit daytime photo: at night they stood out like floodlit
      // white walls over the dark streets
    } else {
      this.skyDome.mesh.visible = !this.dayHdrTexture;
      this.scene.background = DAY_HAZE.clone();
      this.pipeline.setNight(false);
      this.scene.environmentIntensity = DAY_ENV;
      this.setFog(DAY_HAZE, DAY_FOG_DENSITY);
      this.hemiLight.color.set(DAY_HEMI_SKY);
      this.hemiLight.groundColor.set(DAY_HEMI_GROUND);
      this.hemiLight.intensity = DAY_HEMI;
      this.sunLight.color.set(DAY_SUN_COLOR);
      this.sunLight.intensity = DAY_SUN;
      this.city.lanternMaterial.emissiveIntensity = 0.88;
      nightParams.x = 0;
      setGiDay(true);
      setStreetLanternsNight(false);
      setHeroObjectsNight(false);
      setStreetSignsNight(false);
      setLampHazeNight(this.scene, false);
      setHallShaftsDay(true);
      setMaxwellNight(false);
      for (const nl of this.city.nightLights) nl.intensity = 5; // a hint of the pendants by day; the GI bake lights the hall
      setCarLamps(false);
      for (const m of this.city.skyscraperMaterials) m.emissiveIntensity = 0.1;
      this.tileLum.value.setRGB(1, 1, 1);
    }

    for (const inst of this.spots) {
      if (inst.vehicleState) {
        for (const hl of inst.vehicleState.headlights) {
          hl.intensity = isNight ? 38 : 0;
          hl.visible = isNight;
        }
      }
    }
  }

  public getSpotById(id: string): ChinatownSpot | undefined {
    return this.spots.find((s) => s.spot.id === id)?.spot;
  }

  public playSuccessChime() {
    try {
      const ctx = this.sfxCtx();
      if (!ctx) return;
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

  // ---------------------------------------------------------------- GTA-style vehicle entry (vehicles/entry.ts)

  /** Getting in / out (null otherwise): the door, the walk round, the pull-out, the climb. */
  get entry() {
    return this.entryDir?.seq ?? null;
  }
  /** Jacked drivers still on screen (ragdoll, getting up, reacting). */
  get tossed() {
    return this.jack ? this.jack.state() : [];
  }
  private entryDir!: EntryDirector;
  private jack!: JackedDrivers;
  private busSys!: BusSystem;
  /** F while moving: brake to a stop first, then get out (GTA). */
  private exitWhenStopped = false;
  private lastSpoken = 0;
  private _parkedNear: ParkedEntry[] = [];
  private parkedSerial = 0;
  private jackWorld: RagdollWorld = {
    floorY: (x, z) => this.floorY(x, z),
    blocked: (x, z, pad) => this.city.isPointBlocked(x, z, pad),
    cars: (x, z, out) => this.carBoxesNear(x, z, out),
    playerBody: () => null,
  };

  /** Shouts are voiced through the usual TTS path (never under automation: tests stay silent). */
  private speakLine(text: string) {
    const now = performance.now();
    if (navigator.webdriver || now - this.lastSpoken < 2500) return;
    this.lastSpoken = now;
    void playMandarinPronunciation(text)?.catch?.(() => undefined);
  }

  /** A speech bubble over anyone, also people riding inside a vehicle (the bubble follows a scene child). */
  private bubbleOver(o: THREE.Object3D, text: string, ms: number) {
    if (!this.chaos) return;
    if (o.parent === this.scene) {
      this.chaos.bubble(o, text, ms);
      return;
    }
    const a = new THREE.Object3D();
    o.getWorldPosition(a.position);
    this.scene.add(a);
    this.chaos.bubble(a, text, ms);
    setTimeout(() => a.removeFromParent(), ms + 500);
  }

  private createVehicleSystems() {
    this.crashFx = new CrashFx(this.scene, (x, z) => this.floorY(x, z));
    this.street = new StreetDamage(this.scene, { fx: this.crashFx });
    clutterLayer.init({
      scene: this.scene,
      floorY: (x, z) => this.floorY(x, z),
      burst: (x, y, z, vx, vz, n, color) => this.crashFx.bitsBurst(x, y, z, vx, vz, n, color),
      sound: (k) => ambientAudio.impact(k, 0),
      vandalism: (pts) => this.chaos?.vandalism(pts),
      panic: (x, z) => this.panicNear(x, z),
    });
    (window as unknown as { __zbClutter?: unknown }).__zbClutter = clutterLayer;
    this.crash = new CrashDamage({
      fx: this.crashFx,
      doorFor: (g, side) => {
        if ((g.userData.halfLen as number | undefined) !== undefined && (g.userData.halfLen as number) > 3.5) return null;
        return this.entryDir ? this.entryDir.sideDoorFor(g, side) : null;
      },
      onExplode: (g, x, z) => this.onVehicleExplode(g, x, z),
      onGlass: () => undefined,
    });
    const w = window as unknown as Record<string, unknown>;
    w.__zbCrashStats = () => ({ list: this.crash.stats(), fx: this.crashFx.active, knock: this.knock.count, timeScale: this.crashTimeScale(performance.now()) });
    w.__zbCrashRepair = () => {
      this.crash.repairAll();
      this.crashFx.clear();
    };
    this.jack = new JackedDrivers({
      scene: this.scene,
      world: this.jackWorld,
      player: () => ({ x: this.playerPos.x, z: this.playerPos.z, driving: Boolean(this.activeVehicle) }),
      blocked: (x, z, pad) => this.city.isPointBlocked(x, z, pad),
      floorY: (x, z) => this.floorY(x, z),
      bubble: (f, text, ms) => this.bubbleOver(f, text, ms),
      addStars: (n, why) => this.chaos?.addStars(n, why),
      speak: (text) => this.speakLine(text),
      thud: (vol) => {
        this.playThunk();
        this.shakeCamera(0.06 * vol, 200);
      },
    });
    const host = {
      scene: this.scene,
      playerPos: this.playerPos,
      playerRoot: this.playerRoot,
      playerModel: () => this.playerModel ?? null,
      getYaw: () => this.playerYaw,
      setYaw: (y: number) => {
        this.playerYaw = y;
      },
      setLoco: (s: 'idle' | 'walk' | 'run', speed?: number) => this.setLocoState(s, speed),
      mixerUpdate: (dt: number) => {
        this.updateLocoBlend(dt);
        this.playerMixer?.update(dt);
      },
      floorY: (x: number, z: number) => this.floorY(x, z),
      blocked: (x: number, z: number, pad: number) => this.city.isPointBlocked(x, z, pad),
      audio: () => this.sfxCtx(),
    };
    this.entryDir = new EntryDirector({
      ...host,
      shake: (amp, ms) => this.shakeCamera(amp, ms),
      lodNear: (g) => this.carLods.find((l) => l.group === g)?.near ?? null,
      doorSpan: (g) => this.driverDoorSpan(g),
      defaultSeat: DRIVER_SEAT,
      onYank: (d, name, vel, bus) => this.jack.begin(d, name, vel, { bus }),
      onDone: (dir) => {
        if (dir === 'in') this.camYawOffset = 0;
      },
      yell: (text, english) => {
        gameEvents.emit({ type: 'taunt', speaker: 'You', text, english });
        this.bubbleOver(this.playerRoot, text, 1200);
      },
    });
    this.busSys = new BusSystem({
      ...host,
      camera: this.camera,
      buses: () => this.transitBuses,
      stops: () => this.busStopDists ?? [],
      keys: this.keys,
      camOffsets: () => ({ yaw: this.camYawOffset, pitch: this.camPitchOffset }),
      // bus captains wear a plain uniform shirt (the attire system's uniform bodies), not street or office clothes
      makeHuman: (female, variant, uniform) => (uniform ? this.makeHumanFn?.(female, variant, 'cook', undefined, { attire: { shirt: uniform } }) : this.makeHumanFn?.(female, variant)) ?? null,
      jack: this.jack,
      bubble: (f, text, ms) => this.bubbleOver(f, text, ms),
      speak: (text) => this.speakLine(text),
      notify: (title, body, hanzi) => gameEvents.emit({ type: 'notify', title, body, hanzi }),
      taunt: (speaker, text, english) => gameEvents.emit({ type: 'taunt', speaker, text, english }),
      takeBus: (b) => this.takeRiddenBus(b),
      onRideEnd: () => {
        this.camRig.beginBlend(900);
        this.cameraInitialized = true;
      },
    });
  }

  /** The player hauled the captain out from inside: the bus is theirs, already in the seat. */
  private takeRiddenBus(b: RideBus) {
    const i = this.transitBuses.findIndex((t) => t.group === b.group);
    if (i < 0) return;
    const inst = this.claimBus(i, true);
    if (!inst) return;
    this.activeVehicle = inst;
    inst.vehicleState!.speed = 0;
    const plan = { hw: inst.bus!.halfWid, hl: inst.bus!.halfLen };
    this.entryDir.seated = { inst, seatL: new THREE.Vector3(-plan.hw + 0.75, 0.19, plan.hl - 1.28), style: 'bus-wheel' };
    this.camYawOffset = 0;
    this.camRig.beginBlend(1200);
    if (this.chaos.policeNear(this.playerPos.x, this.playerPos.z, 60)) this.chaos.addStars(1, 'You hijacked a bus in front of the police!');
  }

  /** A CarDriver wrapper for a rigged person already seated in a vehicle (bus captains). */
  private driverFrom(h: { model: THREE.Object3D; mixer: THREE.AnimationMixer; clips: CarDriver['clips'] }): CarDriver {
    const bones: CarDriver['bones'] = { thighL: undefined, shinL: undefined, thighR: undefined, shinR: undefined, armL: undefined, foreL: undefined, armR: undefined, foreR: undefined };
    const names: Record<string, keyof CarDriver['bones']> = {
      LeftUpLeg: 'thighL', LeftLeg: 'shinL', RightUpLeg: 'thighR', RightLeg: 'shinR',
      LeftArm: 'armL', LeftForeArm: 'foreL', RightArm: 'armR', RightForeArm: 'foreR',
    };
    h.model.traverse((o: any) => {
      if (o.isBone && names[o.name]) bones[names[o.name]] = o;
    });
    return { model: h.model, mixer: h.mixer, clips: h.clips, female: false, car: null, dedicated: true, current: h.mixer.clipAction(h.clips.idle), bones };
  }

  private startEntry(inst: LiveSpotInstance) {
    const cj = this.carjacks.get(inst.spot.id);
    let driver: CarDriver | null = null;
    let driverName = 'Driver';
    if (cj && this.chaos.policeNear(this.playerPos.x, this.playerPos.z, 60)) {
      this.chaos.addStars(1, 'You stole a car in front of the police!');
    }
    if (cj) {
      // The driver stays in the seat until the player hauls them out.
      this.carjacks.delete(inst.spot.id);
      (inst.spot as ChinatownSpot & { occupied?: boolean }).occupied = false;
      driver = cj.driver;
      driverName = cj.name;
      if (driver.car && driver.car.driver === driver) driver.car.driver = undefined;
      driver.car = null;
      driver.model.visible = true;
    }
    this.activeVehicle = inst;
    this.exitWhenStopped = false;
    this.camYawOffset = 0;
    this.entryDir.startIn(inst, driver, driverName);
  }

  private finishEntry() {
    this.entryDir.finish();
  }

  /** Entry, jacked drivers and the seated player, once a frame (before the camera). */
  private updateEntry(dt: number, now: number) {
    this.entryDir.update(dt, now);
    this.jack.update(dt, now);
    this.busSys.update(dt, now);
    if (this.activeVehicle && !this.entryDir.seq) this.entryDir.updateSeated(dt);
  }

  /** After the mixers: seat poses, the reach for the handle and the driver's collar, ragdolls, fists. */
  private applyEntryPoses(now: number) {
    this.entryDir.applyPoses(now);
    this.jack.applyPoses(now);
    this.busSys.applyPoses(now, this.frameDt);
    for (const x of this.exitingDrivers) {
      if (!x.angry || x.walking || !x.d.bones.armR) continue;
      const t = (now - x.t0) / 1000;
      const k = Math.max(0, Math.min(1, t / 0.25, (2.5 - t) / 0.3));
      if (k <= 0) continue;
      const yaw = x.d.model.rotation.y;
      const fx = Math.sin(yaw), fz = Math.cos(yaw);
      const shake = Math.sin(now / 55) * 0.25;
      x.d.bones.armR.updateWorldMatrix(true, true);
      this.aimBoneBlend(x.d.bones.armR, this._entryV.set(fx * 0.35, 0.85, fz * 0.35).normalize(), k);
      this.aimBoneBlend(x.d.bones.foreR, this._entryV.set(fx * 0.25 + shake * 0.3, 1, fz * 0.25).normalize(), k);
    }
  }
  private _entryV = new THREE.Vector3();

  // ---------------------------------------------------------------- the kerbside parked fleet

  /** Untaken parked vehicles near the player (instanced street dressing, vehicles/parkedRegistry.ts). */
  private parkedNear() {
    return parkedRegistry.near(this.playerPos.x, this.playerPos.z, 9, this._parkedNear);
  }

  /** Swap a parked vehicle out of the instanced street for a real, drivable one in the same bay. */
  private claimParked(pe: ParkedEntry): LiveSpotInstance | null {
    const s = pe.spot;
    let group: THREE.Group;
    let wheels: THREE.Object3D[] = [];
    let bus: LiveSpotInstance['bus'];
    let name = 'Car', cn = '车';
    if (s.kind === 'motorcycle') {
      group = buildMotorcycle(s.colour, { topBox: s.topBox ?? true, parked: true }).group;
      group.userData.fleetStyle = 'motorcycle';
      name = 'Scooter';
      cn = '摩托车';
    } else if (s.kind === 'coach') {
      group = createParkedVehicle('coach', s.colour, { seed: s.seed }).group;
      bus = { halfLen: COACH_HALF_LEN, halfWid: COACH_HALF_WID };
      group.userData.zbNoCaptain = true;
      name = 'Coach';
      cn = '旅游巴士';
    } else {
      const lorry = s.kind === 'lorry';
      const seed = s.seed ?? 1;
      const built = this.buildFleetCar({
        style: s.kind, livery: 'private', color: s.colour, plateStyle: 'black',
        plate: sgPlate(seed, lorry ? (['GBA', 'GBB', 'XD', 'YN'] as const)[seed % 4] : undefined),
        lorryBody: s.lorryBody, cargo: s.cargo,
      } as Parameters<typeof buildSedan>[0]);
      group = built.carGroup as THREE.Group;
      wheels = built.wheels;
      name = lorry ? 'Lorry' : s.kind === 'van' ? 'Van' : 'Car';
      cn = lorry ? '罗里' : s.kind === 'van' ? '货车' : '车';
    }
    group.userData.halfLen = pe.halfLen;
    group.userData.halfWid = pe.halfWid;
    group.position.set(s.x, s.y, s.z);
    group.rotation.y = s.yaw;
    this.scene.add(group);
    parkedRegistry.take(pe);
    const id = `parked-${s.kind}-${++this.parkedSerial}`;
    const inst: LiveSpotInstance = {
      spot: { id, kind: 'vehicle', name, cnName: cn, lat: 0, lng: 0, heading: s.yaw, radius: pe.halfLen + 1, vocabIds: ['che'] } as ChinatownSpot,
      position: group.position.clone(),
      mesh: group,
      vehicleState: { group, heading: s.yaw, speed: 0, wheels, headlights: [] },
      ...(bus ? { bus } : {}),
    };
    this.spots.push(inst);
    return inst;
  }

  /** Dev / tests: the bus ride system and the kerbside fleet. */
  public get busDebug() {
    return this.busSys;
  }
  public get parkedAll() {
    return parkedRegistry.all();
  }

  public enterVehicle(vehicleId: string) {
    // GTA-style: any vehicle can be taken at any time (no language gate on driving).
    this.locks = { ...this.locks, canDrive: true };
    const inst = this.spots.find((s) => s.spot.id === vehicleId && s.vehicleState);
    if (!inst || !inst.vehicleState || this.busSys.riding) return;
    if (this.entry) this.finishEntry();
    this.isSitting = false;
    this.startEntry(inst);
  }

  /** F / E at the wheel: moving, brake to a stop first (GTA); pressed again while braking, out now. */
  private requestExit() {
    const vs = this.activeVehicle?.vehicleState;
    if (vs && Math.abs(vs.speed) > 2.5 && !this.exitWhenStopped) {
      this.exitWhenStopped = true;
      return;
    }
    this.exitVehicle();
  }

  /**
   * Out of the vehicle: the door opens, the player climbs out and shuts it (vehicles/entry.ts); a
   * teleport meanwhile cuts it short. `instant` (impound, teleports): straight onto the street.
   */
  public exitVehicle(instant = false) {
    if (this.entry) this.finishEntry();
    const inst = this.activeVehicle;
    if (!inst?.vehicleState) return;
    const vs = inst.vehicleState;
    this.exitWhenStopped = false;
    vs.speed = 0;
    this.activeVehicle = null;
    this.drive.detach();
    this.playerRoot.visible = true;
    this.entryDir.startOut(inst);
    if (instant) this.entryDir.finish();
    else this.camRig.beginBlend(1000);
  }

  public sitOnSpot() {
    if (!this.locks.canWalk) return;
    if (this.activeVehicle) this.exitVehicle(true);
    this.isSitting = true;
  }

  public standUp() {
    this.isSitting = false;
  }

  public triggerHandshake(npcId?: string) {
    if (npcId) this.engageWith(npcId);
    if (!npcId) {
      // Voice "握手": shake hands with whoever is nearest, no quiz.
      const p = this.findShakeable();
      if (p) {
        this.pendingShake = p;
        this.resolveHandshake(true);
        return;
      }
    }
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
    if (!this.locks.canWalk || (run && !this.locks.canRun)) {
      const a = this.locks.canWalk ? 'run' : 'walk';
      this.blockedFeedback(a);
      this.callbacks.onBlockedAction(a);
      return;
    }
    if (this.isSitting) this.isSitting = false;
    if (this.activeVehicle) return;
    const dist = run ? 5.0 : 2.8;
    const nx = this.playerPos.x + Math.sin(this.playerYaw) * dist;
    const nz = this.playerPos.z + Math.cos(this.playerYaw) * dist;
    if (!this.collidesPoint(nx, nz, 0.5)) {
      this.playerPos.set(nx, this.floorY(nx, nz), nz);
    }
  }

  public teleportToGps(lat: number, lng: number, targetYaw?: number) {
    if (!this.locks.canWalk) {
      this.blockedFeedback('walk');
      this.callbacks.onBlockedAction('walk');
      return;
    }
    if (this.activeVehicle) this.exitVehicle(true);
    this.isSitting = false;
    const { x, z } = gpsToLocalXZ(lat, lng);
    this.playerPos.set(x, this.floorY(x, z), z);
    if (typeof targetYaw === 'number') {
      this.playerYaw = targetYaw;
    }
    this.camYawOffset = 0;
    this.cameraInitialized = false;
  }

  /** The engine's shared AudioContext (one for the whole session: never one per sound). */
  private sfxCtx(): AudioContext | null {
    try {
      if (!this.audioCtx) this.audioCtx = new AudioContext();
      if (this.audioCtx.state === 'suspended') this.audioCtx.resume().catch(() => undefined);
      return this.audioCtx;
    } catch {
      return null;
    }
  }

  private horn: { stop: () => void; until: number } | null = null;

  /**
   * Car horn: two detuned reed tones (about 415 / 520 Hz, like a dual electric horn) through a body
   * resonance, sounding while H is held (or for `ms` when the game honks for you).
   */
  public playHorn(ms = 320) {
    const ctx = this.sfxCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    if (this.horn) {
      this.horn.until = Math.max(this.horn.until, performance.now() + ms);
      return;
    }
    try {
      const out = ctx.createGain();
      out.gain.setValueAtTime(0.0001, now);
      out.gain.exponentialRampToValueAtTime(0.075, now + 0.012);
      const body = ctx.createBiquadFilter();
      body.type = 'bandpass';
      body.frequency.value = 1100;
      body.Q.value = 0.7;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 3200;
      body.connect(lp).connect(out).connect(ctx.destination);
      const oscs = [415, 521].map((f, i) => {
        const o = ctx.createOscillator();
        o.type = 'square';
        o.frequency.value = f;
        o.detune.value = i ? -6 : 4;
        o.connect(body);
        o.start(now);
        return o;
      });
      const h = {
        until: performance.now() + ms,
        stop: () => {
          const t = ctx.currentTime;
          out.gain.cancelScheduledValues(t);
          out.gain.setValueAtTime(Math.max(0.0001, out.gain.value), t);
          out.gain.exponentialRampToValueAtTime(0.0001, t + 0.06);
          for (const o of oscs) o.stop(t + 0.08);
        },
      };
      this.horn = h;
      const tick = () => {
        if (this.horn !== h) return;
        if (performance.now() >= h.until) {
          h.stop();
          this.horn = null;
        } else setTimeout(tick, 30);
      };
      setTimeout(tick, 30);
    } catch {
      // ignore
    }
  }

  /** H released: let go of the horn (a tap still sounds briefly). */
  private releaseHorn() {
    if (this.horn) this.horn.until = Math.min(this.horn.until, performance.now() + 60);
  }


  /** Is (x, z) inside a civilian car (parked or traffic, not the player's)? */
  private carBodyAt(x: number, z: number, pad: number): boolean {
    const hit = (g: THREE.Object3D) => {
      const dx = x - g.position.x;
      const dz = z - g.position.z;
      if (dx * dx + dz * dz > 16) return false;
      const h = g.rotation.y;
      const lx = dx * Math.cos(h) - dz * Math.sin(h);
      const lz = dx * Math.sin(h) + dz * Math.cos(h);
      return Math.abs(lx) < 1.0 + pad && Math.abs(lz) < 2.3 + pad;
    };
    for (const inst of this.spots) if (inst.vehicleState && inst !== this.activeVehicle && hit(inst.vehicleState.group)) return true;
    for (const tv of this.trafficVehicles) if (hit(tv.group)) return true;
    if (this.heroTraffic?.hitAt(x, z, pad)) return true;
    return this.busAt(x, z, pad);
  }

  private collidesPoint(x: number, z: number, pad: number): boolean {
    if (x < -600 || x > 600 || z < -600 || z > 600) return true;
    if (this.city.isPointBlocked(x, z, pad)) return true;
    // Parked and moving cars are solid (oriented box ~2.0 x 4.6 m)
    const hitCar = (g: THREE.Object3D) => {
      const dx = x - g.position.x;
      const dz = z - g.position.z;
      const hl = (g.userData.halfLen as number | undefined) ?? 2.3;
      const hw = (g.userData.halfWid as number | undefined) ?? 1.0;
      if (dx * dx + dz * dz > (hl + 1.7) ** 2) return false;
      const h = g.rotation.y;
      const lx = dx * Math.cos(h) - dz * Math.sin(h);
      const lz = dx * Math.sin(h) + dz * Math.cos(h);
      return Math.abs(lx) < hw + pad && Math.abs(lz) < hl + pad;
    };
    for (const inst of this.spots) {
      if (inst.vehicleState && inst !== this.activeVehicle && hitCar(inst.vehicleState.group)) return true;
    }
    for (const tv of this.trafficVehicles) if (hitCar(tv.group)) return true;
    if (this.heroTraffic?.hitAt(x, z, pad)) return true;
    if (this.busAt(x, z, pad)) return true;
    if (this.chaos) for (const g of this.chaos.copGroups()) if (hitCar(g)) return true;
    // People are solid for the player (pad < 1). Cars use their own pedestrian check.
    if (pad < 1 && this.personAt(x, z, PERSON_HIT - 0.01)) return true;
    return false;
  }

  private personOtherThan(skip: PersonEntity, x: number, z: number): boolean {
    for (const p of this.people) {
      if (p === skip) continue;
      const dx = x - p.obj.position.x;
      const dz = z - p.obj.position.z;
      if (dx * dx + dz * dz < PERSON_HIT * PERSON_HIT) return true;
    }
    return false;
  }

  /** Face-to-face with a spot NPC (or the nearest person) while a card/quiz is open. */
  public engageWith(spotId?: string | null) {
    const p = spotId ? this.people.find((q) => q.spot?.spot.id === spotId) : this.findShakeable();
    this.engaged = p ?? null;
  }

  public disengage() {
    if (!this.pendingShake) this.engaged = null;
  }

  /** World position of the nearest person of a kind (mission blips), or null. */
  public nearestPersonXZ(kind: string): { x: number; z: number } | null {
    let best: PersonEntity | null = null;
    let bd = Infinity;
    for (const p of this.people) {
      if (p.kind !== kind) continue;
      const d = Math.hypot(p.obj.position.x - this.playerPos.x, p.obj.position.z - this.playerPos.z);
      if (d < bd) {
        bd = d;
        best = p;
      }
    }
    return best ? { x: best.obj.position.x, z: best.obj.position.z } : null;
  }

  /** World position of a spot (NPC/vehicle/stall); vehicles report where the car is now. */
  public spotXZ(id: string): { x: number; z: number } | null {
    const inst = this.spots.find((s) => s.spot.id === id);
    if (!inst) return interiors.spotXZ(id);
    const g = inst.vehicleState?.group;
    return g ? { x: g.position.x, z: g.position.z } : { x: inst.position.x, z: inst.position.z };
  }

  /** Nearest parked vehicle spot id to the player. */
  public nearestVehicleId(): string | null {
    let best: string | null = null;
    let bd = Infinity;
    for (const inst of this.spots) {
      if (!inst.vehicleState) continue;
      const g = inst.vehicleState.group;
      const d = Math.hypot(g.position.x - this.playerPos.x, g.position.z - this.playerPos.z);
      if (d < bd) {
        bd = d;
        best = inst.spot.id;
      }
    }
    return best;
  }

  /** First person whose body circle overlaps (x, z) within dist. */
  private personAt(x: number, z: number, dist: number): PersonEntity | null {
    const d2 = dist * dist;
    for (const p of this.people) {
      const dx = x - p.obj.position.x;
      const dz = z - p.obj.position.z;
      if (dx * dx + dz * dz < d2) return p;
    }
    return null;
  }

  /**
   * Push a point out of every person's body circle (a few iterations handle crowds).
   * Gives smooth sliding around people instead of snagging on axis-separated checks.
   */
  private resolvePeople(x: number, z: number): { x: number; z: number } {
    const out = this._res;
    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const p of this.people) {
        const dx = x - p.obj.position.x;
        const dz = z - p.obj.position.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= PERSON_HIT * PERSON_HIT) continue;
        const d = Math.sqrt(d2);
        const nx = d > 1e-4 ? dx / d : Math.sin(this.playerYaw + Math.PI);
        const nz = d > 1e-4 ? dz / d : Math.cos(this.playerYaw + Math.PI);
        x = p.obj.position.x + nx * PERSON_HIT;
        z = p.obj.position.z + nz * PERSON_HIT;
        moved = true;
      }
      if (!moved) break;
    }
    out.x = x;
    out.z = z;
    return out;
  }

  // Never trap the player: if already overlapping something, allow moving out
  private canMoveTo(fromX: number, fromZ: number, x: number, z: number, pad: number): boolean {
    if (!this.collidesPoint(x, z, pad)) return true;
    if (!this.collidesPoint(fromX, fromZ, pad)) return false;
    // Already overlapping something (spawned or shoved into it): only moves that do not go deeper,
    // so you can step out but never walk on through the wall.
    return this.overlapDepth(x, z, pad) <= this.overlapDepth(fromX, fromZ, pad);
  }

  /** 0..3: how far into solid geometry a point is (tested at the full pad, two thirds, a third, none). */
  private overlapDepth(x: number, z: number, pad: number) {
    let d = 0;
    for (const k of [1, 0.6, 0.25, 0]) if (this.collidesPoint(x, z, pad * k)) d++;
    return d;
  }

  private floorY(x: number, z: number): number {
    return this.city.getWalkableFloorY(x, z);
  }

  private handleMouseDown = (e: MouseEvent) => {
    this.lastInputAt = performance.now();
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
    this.lastCamMouseAt = performance.now();
    this.camPitchOffset = Math.max(-0.22, Math.min(0.42, this.camPitchOffset + dy * 0.004));
  };

  /**
   * Touch look: turn the camera by a finger drag of (dx, dy) CSS pixels (same sense and limits as a mouse
   * drag, a little quicker since a thumb travels less). Call it from pointermove with the movement since
   * the last event; the camera recentres behind the player or the car about a second after the last call.
   */
  public cameraLookBy(dx: number, dy: number) {
    if (this.cameraMode !== 'third-person') return;
    this.camYawOffset -= dx * 0.0075;
    this.camPitchOffset = Math.max(-0.22, Math.min(0.42, this.camPitchOffset + dy * 0.005));
    this.lastCamMouseAt = performance.now();
    this.lastInputAt = this.lastCamMouseAt;
  }

  private handleMouseUp = () => {
    this.isDraggingCam = false;
  };


  private handleResize = () => {
    if (!this.container) return;
    const w = this.container.clientWidth;
    const h = this.container.clientHeight;
    if (w <= 0 || h <= 0) return;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
    this.pipeline.setSize(w, h);
    // The tiles' screen-space error uses the drawing-buffer size: a canvas that started at 0 x 0
    // (window still opening) would otherwise never request a tile.
    this.tiles?.setResolutionFromRenderer(this.camera, this.renderer);
  };

  /** Forget every held key (window blur, tab hidden, a card opening or closing). */
  public clearKeys = () => {
    this.keys.clear();
  };

  /** Self-heal a lost Shift keyup: any key event without the Shift modifier means Shift is up. */
  private syncShift(e: KeyboardEvent) {
    if (!e.shiftKey) {
      this.keys.delete('ShiftLeft');
      this.keys.delete('ShiftRight');
    }
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.syncShift(e);
    const tag = (e.target as HTMLElement)?.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;

    const code = e.code;
    this.lastInputAt = performance.now();
    if (MOVE_KEYS.has(code)) this.photoReq++; // cancels a photo still loading
    if (this.photo?.active) {
      // P / Esc close photo mode; a movement key closes it and moves straight away.
      if (code === 'KeyP' || code === 'Escape' || !MOVE_KEYS.has(code)) {
        if (code === 'KeyP' || code === 'Escape') this.photo.exit();
        return;
      }
      this.photo.exit();
    } else if (code === 'KeyP' && !e.repeat && !this.inputPaused && !this.entry) {
      this.photoMode(true);
      return;
    }
    if (code === 'KeyV') {
      this.toggleCameraMode();
      return;
    }
    if (code === 'KeyN') {
      this.cycleTimeOfDay();
      return;
    }
    if (code === 'F8') {
      showQualityToast(this.quality.cycle());
      return;
    }
    if (this.inputPaused) {
      // Cards freeze movement, but trying a locked move still gets the physical "nope".
      if (MOVE_KEYS.has(code) && !this.locks.canWalk) this.blockedFeedback('walk');
      else if ((code === 'ShiftLeft' || code === 'ShiftRight') && this.locks.canWalk && !this.locks.canRun) this.blockedFeedback('run');
      return;
    }

    if (this.busSys.riding) {
      // On the bus: E sit / stand, G ring the bell, F get off at an open door or pull the captain out.
      if (this.busSys.handleKey(code)) return;
      if (code === 'KeyE' || code === 'KeyF' || code === 'KeyX' || code === 'KeyC') return;
    }
    if (code === 'KeyG' && !e.repeat && !this.activeVehicle && !this.entry) {
      // GTA's passenger key: ride an SG Bus standing at a stop.
      const c = this.vehicleCandidate();
      const b = c?.kind === 'bus' ? this.transitBuses[c.i] : null;
      if (b && b.v < 0.6 && this.busSys.board(b)) {
        this.isSitting = false;
        return;
      }
    }
    if (this.entry && (code === 'KeyF' || code === 'Escape')) {
      this.finishEntry();
      return;
    }
    if (code === 'KeyH' && this.activeVehicle) {
      // Held: the horn sounds until H is released (key repeat just keeps it going; 6 s at most).
      this.playHorn(e.repeat ? 250 : 6000);
      return;
    }
    if (code === 'KeyH') {
      this.requestHandshake();
      return;
    }
    if (code === 'KeyF') {
      if (this.activeVehicle) {
        this.requestExit();
        return;
      }
      const car = this.claimNearestVehicle();
      if (car) {
        this.callbacks.onInteractRequest(car.spot);
        return;
      }
    }
    if (code === 'KeyX' && !e.repeat && !this.activeVehicle && !this.entry && !this.isSitting) {
      this.shoveAction();
      return;
    }
    if (code === 'KeyC' && this.activeVehicle) {
      this.keys.add(code); // held: look behind
      return;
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
        this.requestExit();
        return;
      }
      // E talks to the person / stall / seat you are standing at, even with a car in reach (a taxi
      // queued at Uncle Tan's bus stop must not swallow "talk"); otherwise E gets you into the car.
      const talk = this.nearestSpot && ['npc', 'stall', 'seat'].includes(this.nearestSpot.spot.kind) ? this.nearestSpot : null;
      if (talk) {
        this.callbacks.onInteractRequest(talk.spot);
        return;
      }
      const carE = this.claimNearestVehicle();
      if (carE) {
        this.callbacks.onInteractRequest(carE.spot);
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
    this.syncShift(e);
    if (e.code === 'KeyH') this.releaseHorn();
    this.keys.delete(e.code);
  };

  private findNearestByKind(kind: ChinatownSpot['kind']): LiveSpotInstance | null {
    let best: LiveSpotInstance | null = null;
    let bestDist = Infinity;
    for (const inst of this.spots) {
      if (inst.spot.kind !== kind) continue;
      // Vehicles move: measure from where the car is now, not where it spawned.
      const src = inst.vehicleState ? inst.vehicleState.group.position : inst.position;
      const d = Math.hypot(src.x - this.playerPos.x, src.z - this.playerPos.z);
      const reach = inst.vehicleState ? 4.2 : inst.spot.radius + 2.5;
      if (d <= reach && d < bestDist) {
        bestDist = d;
        best = inst;
      }
    }
    return best;
  }

  private setLocoState(next: 'idle' | 'walk' | 'run', speed?: number) {
    this.activeLocoState = next;
    // Ground speed for the cadence: on foot the movement code's own; elsewhere (the bus aisle) as given.
    this.locoSpeed = speed ?? (next === 'idle' ? 0 : next === 'walk' ? 1.5 : 3);
  }

  /** Clip weights now (idle, walk, jog): eased toward the state's, never switched in one frame. */
  private locoW = [1, 0, 0];
  private locoSpeed = 0;
  private nativeWalk = 0;
  private nativeJog = 0;

  /**
   * Crossfade idle / walk / jog and match their cadence to the ground speed, so feet do not slide and the
   * body never pops from one clip to the next (GTA-style blend: ~0.2 s, walk and jog kept in step).
   */
  private updateLocoBlend(dt: number) {
    const idle = this.idleAction, walk = this.walkAction, run = this.runAction;
    if (!idle || !walk || !run) return;
    if (!this.nativeWalk && this.playerModel && this.playerMixer) {
      // ground speed of the two cycles (planted foot), measured once on the player's own body
      const t = [idle.time, walk.time, run.time];
      // each cycle alone (the others weighed out), then everything back as it was
      idle.setEffectiveWeight(0);
      run.setEffectiveWeight(0);
      this.nativeWalk = measureWalkSpeed(this.playerModel, this.playerMixer, walk.getClip());
      const jog = measureWalkSpeed(this.playerModel, this.playerMixer, run.getClip(), 9);
      this.nativeJog = jog > this.nativeWalk * 1.3 ? jog : this.nativeWalk * 2.2;
      for (const a of [idle, walk, run]) a.play();
      idle.time = t[0];
      walk.time = t[1];
      run.time = t[2];
    }
    const v = this.locoSpeed;
    const vw = this.nativeWalk || 1.4, vj = this.nativeJog || 3.2;
    // target weights by speed: walk up to a brisk walk, then blend into the jog
    let tw = [1, 0, 0];
    if (this.activeLocoState !== 'idle' && v > 0.05) {
      const toWalk = Math.min(1, v / Math.max(0.3, vw * 0.45));
      const toJog = Math.max(0, Math.min(1, (v - vw * 1.15) / Math.max(0.3, vj * 0.85 - vw * 1.15)));
      tw = [1 - toWalk, toWalk * (1 - toJog), toWalk * toJog];
    }
    const k = 1 - Math.exp(-dt / 0.11);
    const w = this.locoW;
    for (let i = 0; i < 3; i++) w[i] += (tw[i] - w[i]) * k;
    const sum = w[0] + w[1] + w[2] || 1;
    idle.setEffectiveWeight(w[0] / sum);
    walk.setEffectiveWeight(w[1] / sum);
    run.setEffectiveWeight(w[2] / sum);
    // cadence follows ground speed (within what still reads as a walk / a jog)
    const sw = v > 0.05 ? Math.max(0.75, Math.min(1.6, v / vw)) : 1;
    const sj = v > 0.05 ? Math.max(0.8, Math.min(1.55, v / vj)) : 1;
    walk.timeScale = sw;
    run.timeScale = sj;
    // walk and jog in step: the lighter one follows the heavier one's phase
    if (w[1] > 0.02 && w[2] > 0.02) {
      const a = w[1] >= w[2] ? walk : run, b = a === walk ? run : walk;
      const ph = a.time / a.getClip().duration;
      b.time = ph * b.getClip().duration;
    }
  }

  // Fixed-step player movement with render interpolation: the walk is simulated at 60 Hz whatever the
  // frame rate, and the model and camera follow a blend of the last two steps, so uneven frames (Safari,
  // a slow frame, a 120 Hz screen) never show as a stutter in the character or the view.
  private static readonly STEP = 1 / 60;
  private simAcc = 0;
  private simPrev = new THREE.Vector3();
  private simPrevYaw = 0;
  private simEnd = new THREE.Vector3(Infinity, 0, 0);
  private simEndYaw = 0;
  private yawRate = 0;
  /** Where the player is drawn this frame (between the last two steps); the camera follows this. */
  private playerDraw = new THREE.Vector3();
  private playerDrawYaw = 0;

  private updatePlayer(dt: number) {
    if (this.activeVehicle || this.entry || this.busSys.riding) {
      this.simEnd.set(Infinity, 0, 0);
      return;
    }
    const H = GameEngine.STEP;
    // moved by something else since the last step (teleport, getting out of a car, off the bus): no blend
    if (this.simEnd.distanceToSquared(this.playerPos) > 1e-8 || Math.abs(this.simEndYaw - this.playerYaw) > 1e-6) {
      this.simPrev.copy(this.playerPos);
      this.simPrevYaw = this.playerYaw;
      if (this.simEnd.x === Infinity || this.simEnd.distanceToSquared(this.playerPos) > 4) this.simAcc = 0;
    }
    this.simAcc += dt;
    let n = 0;
    while (this.simAcc >= H && n < 6) {
      this.simPrev.copy(this.playerPos);
      this.simPrevYaw = this.playerYaw;
      this.stepPlayer(H);
      this.simAcc -= H;
      n++;
    }
    if (n === 6) this.simAcc = 0;
    this.simEnd.copy(this.playerPos);
    this.simEndYaw = this.playerYaw;
    const a = Math.min(1, this.simAcc / H);
    this.playerDraw.lerpVectors(this.simPrev, this.playerPos, a);
    let dy = this.playerYaw - this.simPrevYaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    this.playerDrawYaw = this.simPrevYaw + dy * a;
    this.playerRoot.position.copy(this.playerDraw);
    this.playerRoot.rotation.y = this.playerDrawYaw;
    this.locoSpeed = this.currentMoveSpeed;
    this.updateLocoBlend(dt);
    this.playerMixer?.update(dt);
    this.applyFrictionPose();
  }

  /** Where the player stands as drawn this frame (on foot: between fixed steps; otherwise playerPos). */
  private footDraw() {
    return this.simEnd.x !== Infinity ? this.playerDraw : this.playerPos;
  }

  /** Which way the last wall slide turned (+1 / -1, 0 = none): kept so the slide does not flip-flop. */
  private slideSide = 0;

  /**
   * Blocked: slide along the obstacle instead of stopping or stair-stepping. The move is turned away
   * from the wall a little at a time (5 degree steps, shortened by the cosine) until it is free, trying
   * last step's side first. The old axis-by-axis fallback moved the full step on one axis and nothing on
   * the other, so walking along a slanted wall or a kerb island alternated between a full step and half
   * a step every frame: a visible judder, worst at a sprint.
   */
  private slideAlong(px: number, pz: number, mx: number, mz: number) {
    const sides = this.slideSide < 0 ? [-1, 1] : [1, -1];
    for (let deg = 5; deg <= 80; deg += 5) {
      const a = (deg * Math.PI) / 180, c = Math.cos(a), sn = Math.sin(a);
      for (const sd of sides) {
        const x = px + (mx * c - mz * sn * sd) * c;
        const z = pz + (mx * sn * sd + mz * c) * c;
        if (this.canMoveTo(px, pz, x, z, 0.45)) {
          this.playerPos.x = x;
          this.playerPos.z = z;
          this.slideSide = sd;
          return;
        }
      }
    }
    // a corner: the axis-by-axis fallback
    this.slideSide = 0;
    if (this.canMoveTo(px, pz, px + mx, pz, 0.45)) this.playerPos.x = px + mx;
    if (this.canMoveTo(this.playerPos.x, pz, this.playerPos.x, pz + mz, 0.45)) this.playerPos.z = pz + mz;
  }

  /** One fixed step of walking: input, speed, turning, collision, the floor. */
  private stepPlayer(dt: number) {

    const forward =
      (this.keys.has('KeyW') || this.keys.has('ArrowUp') ? 1 : 0) -
      (this.keys.has('KeyS') || this.keys.has('ArrowDown') ? 1 : 0);
    const turn =
      (this.keys.has('KeyA') || this.keys.has('ArrowLeft') ? 1 : 0) -
      (this.keys.has('KeyD') || this.keys.has('ArrowRight') ? 1 : 0);
    const wantsRun = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
    const wantsMove = forward !== 0 || turn !== 0;

    if (wantsMove && !this.locks.canWalk) {
      this.blockedFeedback('walk');
      const now = performance.now();
      if (now - this.lastBlockedNotice > 1800) {
        this.lastBlockedNotice = now;
        this.callbacks.onBlockedAction('walk');
      }
      this.setLocoState('idle');
      this.currentMoveSpeed = 0;
      this.yawRate = 0;
      return;
    }

    if (wantsMove && this.isSitting) this.isSitting = false;

    let targetSpeed = 0;
    if (forward !== 0) {
      if (wantsRun) {
        if (this.locks.canRun) targetSpeed = 8.8 * this.runSpeedMul;
        else {
          targetSpeed = 4.4;
          this.blockedFeedback('run');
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

    // turning eases in and out (~80 ms) instead of starting and stopping dead
    this.yawRate += (turn * 2.4 - this.yawRate) * (1 - Math.exp(-dt / 0.08));
    if (Math.abs(this.yawRate) < 1e-3 && turn === 0) this.yawRate = 0;
    this.playerYaw += this.yawRate * dt;
    if (Math.abs(forward) > 0.01 && this.currentMoveSpeed > 0.1) {
      this.camYawOffset *= Math.pow(0.25, dt);
      const dir = forward >= 0 ? 1 : -0.7;
      const nx = this.playerPos.x + Math.sin(this.playerYaw) * dir * this.currentMoveSpeed * dt;
      const nz = this.playerPos.z + Math.cos(this.playerYaw) * dir * this.currentMoveSpeed * dt;
      const px = this.playerPos.x, pz = this.playerPos.z;
      // Walking into someone: they react (cooldown per person).
      const now0 = performance.now();
      const bumped = this.personAt(nx, nz, PERSON_HIT);
      if (bumped) {
        const tx = bumped.obj.position.x - px;
        const tz = bumped.obj.position.z - pz;
        const tl = Math.hypot(tx, tz) || 1;
        const mx = nx - px, mz = nz - pz;
        const ml = Math.hypot(mx, mz) || 1;
        if ((tx * mx + tz * mz) / (tl * ml) > 0.35) {
          // Sprinting into someone shoves them (stagger, sometimes a fall); walking just nudges them aside.
          if (this.currentMoveSpeed > 6.2 && now0 - bumped.lastBump > 900) {
            bumped.lastBump = now0;
            if (this.chaos.shove(bumped as unknown as ChaosPerson, px, pz, mx / ml, mz / ml, this.currentMoveSpeed, 0.4)) {
              this.currentMoveSpeed *= 0.45;
              this.shakeCamera(0.06, 180);
              progression.bumpedPerson(bumped.name);
            }
          } else if (this.currentMoveSpeed <= 6.2) this.bumpPerson(bumped);
        }
      }
      // Slide around people, then check buildings and cars.
      const r = this.resolvePeople(nx, nz);
      if (this.canMoveTo(px, pz, r.x, r.z, 0.45)) {
        this.playerPos.x = r.x;
        this.playerPos.z = r.z;
        this.slideSide = 0;
      } else this.slideAlong(px, pz, r.x - px, r.z - pz);
    }
    // Someone walked into us (strollers): ease the player out if there is room.
    {
      const r = this.resolvePeople(this.playerPos.x, this.playerPos.z);
      if ((r.x !== this.playerPos.x || r.z !== this.playerPos.z) && !this.city.isPointBlocked(r.x, r.z, 0.45)) {
        // a sidestep at walking pace, not a jump to the clear spot in one step
        const dx = r.x - this.playerPos.x, dz = r.z - this.playerPos.z;
        const d = Math.hypot(dx, dz), cap = 2.6 * dt;
        const k = d > cap ? cap / d : 1;
        this.playerPos.x += dx * k;
        this.playerPos.z += dz * k;
      }
    }

    if (this.currentMoveSpeed > 6.2) {
      this.setLocoState('run');
    } else if (this.currentMoveSpeed > 0.35) {
      this.setLocoState('walk');
    } else {
      this.setLocoState('idle');
    }

    const fy = this.floorY(this.playerPos.x, this.playerPos.z);
    this.playerPos.y += (fy - this.playerPos.y) * Math.min(1, dt * 14);
  }

  /**
   * A locked action was attempted: ~0.4 s lean-and-wobble, small camera shake, a dull thunk,
   * and a 'blocked' event for the HUD. Throttled to once per 0.6 s while the key is held.
   */
  public blockedFeedback(action: BlockedAction) {
    const now = performance.now();
    if (now - this.lastFriction < 600) return;
    this.lastFriction = now;
    this.frictionStart = now;
    this.frictionAction = action;
    this.playThunk();
    gameEvents.emit({ type: 'blocked', action, ...BLOCKED_WORDS[action] });
  }

  private frictionT(now: number) {
    return (now - this.frictionStart) / 400;
  }

  private applyFrictionPose() {
    const m = this.playerModel;
    if (!m) return;
    const t = this.frictionT(performance.now());
    if (t >= 0 && t < 1) {
      const env = Math.sin(t * Math.PI);
      // Lean forward like walking into an invisible wall, with a "stuck" wobble.
      m.rotation.x = env * (this.frictionAction === 'run' ? 0.26 : 0.18);
      m.position.x = Math.sin(t * Math.PI * 6) * 0.035 * (1 - t);
      m.position.z = env * 0.05;
    } else if (m.rotation.x !== 0 || m.position.x !== 0 || m.position.z !== 0) {
      m.rotation.x = 0;
      m.position.x = 0;
      m.position.z = 0;
    }
  }

  private playThunk() {
    try {
      if (!this.audioCtx) this.audioCtx = new AudioContext();
      const ctx = this.audioCtx;
      if (ctx.state === 'suspended') ctx.resume().catch(() => undefined);
      const now = ctx.currentTime;
      // low "thud"
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.setValueAtTime(140, now);
      o.frequency.exponentialRampToValueAtTime(55, now + 0.14);
      g.gain.setValueAtTime(0.18, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      o.connect(g);
      g.connect(ctx.destination);
      o.start(now);
      o.stop(now + 0.19);
      // short dull buzz
      const b = ctx.createOscillator();
      const bg = ctx.createGain();
      b.type = 'square';
      b.frequency.setValueAtTime(82, now);
      bg.gain.setValueAtTime(0.025, now);
      bg.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      b.connect(bg);
      bg.connect(ctx.destination);
      b.start(now);
      b.stop(now + 0.13);
    } catch {
      // audio unavailable
    }
  }

  private _sightB = new THREE.Vector3();
  /** The see-through capsule (camera/sightFade.ts): from the lens to the player's chest, or the car. */
  private updateSightLine() {
    const cam = this.camera.position;
    if (this.dbgCam || this.photo?.active || this.cameraMode !== 'third-person') {
      setSightLine(cam, null);
      return;
    }
    const veh = this.entry ? null : this.activeVehicle?.vehicleState?.group;
    if (veh) {
      // the line ends at the car's own tail (its body is not to be cut), the radius a car's width
      const b = this._sightB.set(veh.position.x, veh.position.y + 1.0, veh.position.z);
      const dx = cam.x - b.x, dy = cam.y - b.y, dz = cam.z - b.z;
      const l = Math.hypot(dx, dy, dz) || 1;
      const back = Math.min(l - 0.2, (this._drive?.tel.halfLen ?? 2.3) + 0.7);
      b.set(b.x + (dx / l) * back, b.y + (dy / l) * back, b.z + (dz / l) * back);
      setSightLine(cam, b, this.activeVehicle?.bus ? 1.2 : 0.8, this.camRig.driveMode === 'hood' ? 0 : 0.6);
      return;
    }
    const p = this.playerRoot.position;
    const r = this.busSys.ride;
    const seated = r && (r.state === 'seated' || r.state === 'sitting');
    // inside a bus the capsule is thinner (a pole beside the line stays) and the lens ball smaller
    setSightLine(cam, this._sightB.set(p.x, p.y + (seated ? 0.95 : 1.25), p.z), r ? 0.32 : 0.45, r ? 0.4 : 0.55);
  }

  /** Project the player's head to CSS pixels for HUD anchoring (no React state, no allocation). */
  private _cssSize = new THREE.Vector2();
  private writeHeadScreen() {
    const src = this.activeVehicle?.vehicleState ? this.activeVehicle.vehicleState.group.position : this.footDraw();
    const v = this._head.set(src.x, src.y + (this.activeVehicle ? 1.7 : 1.9), src.z).project(this.camera);
    // The canvas's CSS size as last set (reading clientWidth here forced a layout of the HUD React
    // had just changed, up to ~20 ms a frame).
    const el = this.renderer.getSize(this._cssSize);
    const o = this.headOut;
    o.x = ((v.x + 1) / 2) * el.x;
    o.y = ((1 - v.y) / 2) * el.y;
    o.visible = v.z > -1 && v.z < 1 && v.x > -1.1 && v.x < 1.1 && v.y > -1.1 && v.y < 1.1;
    window.__zbHead = o;
  }

  /** The arcade car model, created on first use (it adds the skid-mark and smoke meshes to the scene). */
  private get drive(): DriveController {
    if (!this._drive) {
      this._drive = new DriveController({
        scene: this.scene,
        solidAt: this.driveSolidAt,
        floorY: (x, z) => this.floorY(x, z),
        onImpact: (imp, carSpeed) => this.onCarImpact(imp, carSpeed),
        onVehicleContact: (imp) => this.shoveHitVehicle(imp),
        massAt: (x, z) => this.crashBodyAt(x, z, 0.3)?.mass,
      });
    }
    return this._drive;
  }

  // ---------------------------------------------------------------- crashes (drive/crashDamage.ts, drive/crashFx.ts)

  private crashFx!: CrashFx;
  /** Chips in walls and columns, smashed shopfronts (drive/streetDamage.ts). */
  private street!: StreetDamage;
  private panicAt = 0;
  private crash!: CrashDamage;
  /** performance.now() of the last huge hit (hit-stop + slow motion), 0 = none running. */
  private hitStopAt = 0;
  private lastHitStop = -1e9;
  private _crashRes: CrashResult = { dv: 0, glass: 0, lamps: 0, bumper: false, door: false, wrecked: false };
  private _crashRes2: CrashResult = { dv: 0, glass: 0, lamps: 0, bumper: false, door: false, wrecked: false };
  private _crashHit: CrashHit = { px: 0, pz: 0, nx: 0, nz: 0, dv: 0, vx: 0, vz: 0, tall: false };
  private _handling = { pull: 0, power: 1 };
  private _bodyAt: { g: THREE.Object3D | null; mass: number; hl: number; hw: number; kind: 'traffic' | 'spot' | 'bus' | 'cop'; tv: AmbientTrafficVehicle | null } = { g: null, mass: 0, hl: 0, hw: 0, kind: 'traffic', tv: null };
  private _parkedAhead: ParkedEntry[] = [];
  private _crashV = new THREE.Vector3();
  private _crashV3 = new THREE.Color();
  private crunchAt = 0;
  private scrapeSpark = 0;
  private scrapeScuffAt = 0;
  private crashSerial = 0;
  private busHornAt = 0;
  private wreckNote: { g: THREE.Object3D | null; dead: boolean; fire: boolean } = { g: null, dead: false, fire: false };

  /** Time scale for hit-stop and slow motion after a huge crash: a 70 ms freeze, then 0.22x easing back over 0.9 s. */
  private crashTimeScale(now: number) {
    if (!this.hitStopAt) return 1;
    const t = now - this.hitStopAt;
    if (t < 70) return 0.04;
    if (t < 970) {
      const k = (t - 70) / 900;
      return 0.22 + 0.78 * k * k;
    }
    this.hitStopAt = 0;
    return 1;
  }

  /** Mass (kg) of a vehicle by what it is. */
  private vehicleMass(g: THREE.Object3D, hl: number) {
    const fs = g.userData.fleetStyle as string | undefined;
    if (hl > 4) return hl > 5.8 ? 13000 : 12000;
    if (fs === 'lorry') return 3600;
    if (fs === 'van' || fs === 'mpv') return 2100;
    if (fs === 'suv') return 1900;
    if (fs === 'motorcycle' || hl < 1.4) return 260;
    return 1450;
  }

  /** The vehicle (other than the player's) whose box contains (x, z), with its mass: reused object, or null. */
  private crashBodyAt(x: number, z: number, pad: number) {
    const o = this._bodyAt;
    const inBox = (g: THREE.Object3D, hw: number, hl: number) => {
      const dx = x - g.position.x, dz = z - g.position.z;
      const h = g.rotation.y, c = Math.cos(h), sn = Math.sin(h);
      return Math.abs(dx * c - dz * sn) < hw + pad && Math.abs(dx * sn + dz * c) < hl + pad;
    };
    for (const b of this.transitBuses) {
      if (!inBox(b.group, b.halfWid, b.halfLen)) continue;
      o.g = b.group; o.hl = b.halfLen; o.hw = b.halfWid; o.kind = 'bus'; o.tv = null;
      o.mass = b.type === 'double' ? 18000 : 12000;
      return o;
    }
    for (const g of this._nearCops) {
      if (!inBox(g, 0.98, 2.3)) continue;
      o.g = g; o.hl = 2.3; o.hw = 0.98; o.kind = 'cop'; o.tv = null; o.mass = 1650;
      return o;
    }
    for (const g of this._nearCars) {
      const hl = (g.userData.halfLen as number | undefined) ?? 2.3;
      const hw = (g.userData.halfWid as number | undefined) ?? (hl > 4 ? 1.25 : 0.98);
      if (!inBox(g, hw, hl)) continue;
      let tv: AmbientTrafficVehicle | null = null;
      for (const t of this.trafficVehicles) if (t.group === g) { tv = t; break; }
      o.g = g; o.hl = hl; o.hw = hw; o.kind = tv ? 'traffic' : 'spot'; o.tv = tv;
      o.mass = this.vehicleMass(g, hl);
      return o;
    }
    return null;
  }

  /** Feel a crash of the player's car: damage to both vehicles, camera, sound, slow motion, the other driver, the police. */
  private onCarImpact(imp: Impact, carSpeed: number) {
    const inst = this.activeVehicle, vs = inst?.vehicleState, drive = this._drive;
    if (!inst || !vs || !drive?.spec || !drive.car) return;
    const mP = drive.spec.mass;
    const dvP = imp.j / mP;
    const cs = drive.car.s;
    const other = imp.kind >= 2 ? this.crashBodyAt(imp.x - imp.nx * 0.25, imp.z - imp.nz * 0.25, 0.35) : null;
    const h = this._crashHit;
    h.px = imp.x; h.pz = imp.z; h.nx = imp.nx; h.nz = imp.nz; h.dv = dvP; h.vx = cs.vx; h.vz = cs.vz;
    h.tall = imp.kind === 1 || imp.kind === 4 || (other ? other.mass > 3000 : false);
    h.tough = 0.5;
    const r1 = this.crash.hit(vs.group, h, Boolean(inst.bus), this._crashRes);
    let glass = r1 ? r1.glass + r1.lamps * 8 : 0;
    if (other?.g) {
      const g = other.g;
      const dvO = imp.j / (Number.isFinite(imp.m2) ? imp.m2 : other.mass);
      const kv = this.knock.velocity(g);
      h.nx = -imp.nx; h.nz = -imp.nz; h.dv = dvO; h.vx = kv ? kv.vx : 0; h.vz = kv ? kv.vz : 0; h.tall = false; h.tough = 1;
      const r2 = this.crash.hit(g, h, other.kind === 'bus' || other.mass > 3000, this._crashRes2);
      if (r2) glass += r2.glass + r2.lamps * 8;
      this.crashReact(g, dvO);
    }
    if (dvP > 1.4 || imp.strength > 2.5) {
      // shake by how hard the car was knocked, and a jolt the way it went
      this.camRig.addTrauma(Math.min(0.95, 0.05 + dvP * 0.055 + imp.strength * 0.012 + (imp.slide > 6 ? 0.04 : 0)));
      const kick = Math.min(4, dvP * 0.32);
      this.camRig.kick(imp.nx * kick, Math.min(1.4, dvP * 0.1), imp.nz * kick);
      ambientAudio.crash(dvP, imp.strength, glass);
    } else ambientAudio.impact(imp.strength, imp.slide);
    const now = performance.now();
    if (((imp.strength > 17 && imp.kind >= 2) || dvP > 12) && now - this.lastHitStop > 6000) {
      this.hitStopAt = now;
      this.lastHitStop = now;
    }
    if (imp.kind === 1) this.wallDamage(imp, cs.vx, cs.vz);
    // police and road rage (chaos.ts rules)
    if (imp.kind === 3 && (imp.strength > 2.5 || carSpeed > 5)) this.chaos.ram('police', carSpeed);
    else if (imp.kind === 2 || imp.kind === 4) this.chaos.ram('car', carSpeed);
  }

  /** Hit a wall or a column (the world, not a vehicle): chips, dust and flakes; people near it scatter. */
  private wallDamage(imp: Impact, vx: number, vz: number) {
    const surf = this.city.carSurfaceAt(imp.x - imp.nx * 0.12, imp.z - imp.nz * 0.12);
    if (surf && /prop|soft/.test(surf.src)) return;
    const vc = this.activeVehicle?.spot.vehicleColor;
    this.street.wallHit(imp.x, imp.z, imp.nx, imp.nz, imp.strength, imp.slide, surf?.small ?? false, vx, vz, vc ? this._crashV3.set(vc).getHex() : undefined);
    if (imp.strength > 6) this.panicNear(imp.x, imp.z);
  }

  private panicNear(x: number, z: number) {
    const now = performance.now();
    if (now - this.panicAt < 1500) return;
    this.panicAt = now;
    const g = this.activeVehicle?.vehicleState?.group.position;
    this.chaos.panic(x, z, g?.x ?? x, g?.z ?? z);
  }

  /**
   * GTA shopfronts: driven into at speed, a shophouse's glass front (the wall behind its five-foot way,
   * never a column) gives way. The glass bursts, the car ploughs about a car-length's nose into the shop
   * and is dragged to a stop there; the back of the shop is still a wall.
   */
  private shopfrontAhead(car: CarPhysics, dt: number, pg: THREE.Object3D) {
    const s = car.s, sp = car.spec;
    const city = this.city;
    const fx = Math.sin(s.h), fz = Math.cos(s.h);
    const v = car.speed;
    // inside a smashed shop: crumpling through the stock and fittings drags the car to a stop
    if (city.inCarHole(s.x + fx * sp.halfLen * 0.5, s.z + fz * sp.halfLen * 0.5)) car.scaleVelocity(Math.exp(-dt * 4.2));
    if (v < 6 || s.vLong < 5) return;
    const look = sp.halfLen + 0.12 + v * dt * 1.6;
    const px = s.x + fx * look, pz = s.z + fz * look;
    if (city.inCarHole(px, pz)) return;
    const surf = city.carSurfaceAt(px, pz);
    if (!surf || !surf.poly || surf.small || surf.src !== 'shophouse') return;
    // the wall's outward normal: the free directions round the point
    let nx = 0, nz = 0;
    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2, dx = Math.sin(a), dz = Math.cos(a);
      if (!city.isCarBlocked(px + dx * 0.7, pz + dz * 0.7, 0)) { nx += dx; nz += dz; }
    }
    const nl = Math.hypot(nx, nz);
    if (nl < 1e-3) return;
    nx /= nl; nz /= nl;
    // head-on enough (within ~55 degrees of square to the wall)
    if (-(fx * nx + fz * nz) < 0.57) return;
    // a shopfront has the five-foot way's columns out in front of it (a side or back wall does not)
    let front = false;
    const tx = nz, tz = -nx;
    for (let k = -4; k <= 4 && !front; k++)
      for (const out of [1.6, 1.9, 2.2]) {
        const q = city.carSurfaceAt(px + nx * out + tx * k, pz + nz * out + tz * k);
        if (q && q.small && q.src === 'shophouse') { front = true; break; }
      }
    if (!front) return;
    city.addCarHole(px, pz, nx, nz, 1.7, sp.halfWid + 0.45);
    this.street.shopSmash(px, pz, nx, nz, v, s.vx, s.vz, sp.halfWid + 1.15, this.floorY(px + nx * 0.8, pz + nz * 0.8));
    // the hit: the car loses a good part of its speed and takes a frontal knock
    const dv = v * 0.38;
    const h = this._crashHit;
    // Plate glass, its frame and whatever stood behind it mark a car more than the speed it loses suggests:
    // the nose is pushed in, the lamps go, the windscreen crazes (the engine is spared: tough 0.3).
    h.px = px; h.pz = pz; h.nx = nx; h.nz = nz; h.dv = Math.max(8.6, v * 0.66); h.vx = s.vx; h.vz = s.vz; h.tall = true; h.tough = 0.3;
    const r = this.crash.hit(pg, h, false, this._crashRes);
    car.scaleVelocity(0.62);
    ambientAudio.crash(dv, v, 70 + (r ? r.glass : 0));
    this.camRig.addTrauma(Math.min(0.7, 0.2 + v * 0.025));
    this.chaos.vandalism(3);
    this.panicNear(px, pz);
    // people in and round the shop back away, flinch and shout (the animation layer's call, once it is merged in)
    (this as unknown as { reactToImpact?: (x: number, z: number, r?: number) => void }).reactToImpact?.(px, pz, 8);
  }

  /** After the drive step: scraping sparks and sound, the wreck's state for the player. */
  private crashAfterDrive(dt: number, pg: THREE.Object3D) {
    const drive = this._drive;
    if (!drive) return;
    const tel = drive.tel;
    const now = performance.now();
    if (tel.scrape > 2.5) {
      const lvl = Math.min(1, (tel.scrape - 2) / 10);
      ambientAudio.setScrape(lvl);
      this.scrapeSpark += dt * 80 * lvl;
      if (this.scrapeSpark >= 1) {
        const n = Math.min(12, this.scrapeSpark | 0);
        this.scrapeSpark -= n;
        this.crashFx.sparkBurst(tel.scrapeX, 0.42, tel.scrapeZ, tel.scrapeTx, tel.scrapeTz, tel.scrape * 0.8, n);
      }
      if (now - this.scrapeScuffAt > 220) {
        this.scrapeScuffAt = now;
        this.crash.scuff(pg, tel.scrapeX, tel.scrapeZ, lvl);
        if (tel.scrapeKind >= 2) {
          const o = this.crashBodyAt(tel.scrapeX, tel.scrapeZ, 0.4);
          if (o?.g) this.crash.scuff(o.g, tel.scrapeX, tel.scrapeZ, lvl);
        }
      }
    } else {
      ambientAudio.setScrape(0);
      this.scrapeSpark = 0;
    }
    // the player's own car: dead engine, fire, explosion
    const n = this.wreckNote;
    if (n.g !== pg) {
      n.g = pg;
      n.dead = n.fire = false;
    }
    if (this.crash.exploded(pg)) {
      this.exitVehicle(true);
      return;
    }
    if (!n.fire && this.crash.burning(pg)) {
      n.fire = true;
      gameEvents.emit({ type: 'banner', text: '着火了！', sub: 'Fire! Get out · 快下车 kuài xià chē', tone: 'fail' });
    } else if (!n.dead && this.crash.wrecked(pg)) {
      n.dead = true;
      gameEvents.emit({ type: 'notify', title: 'Engine wrecked · 车坏了 chē huài le', body: 'The engine is barely running. 下车 xià chē: get out and find another car.', hanzi: '坏' });
    }
  }

  /** Kerbside parked car about to be hit: swap the instanced one for a real car so it can be shoved and dented. */
  private claimParkedAhead(x: number, z: number, vx: number, vz: number, hl: number, hw: number) {
    const sp = Math.hypot(vx, vz);
    const ux = vx / sp, uz = vz / sp;
    const look = hl + sp * 0.2 + 1.2;
    const list = parkedRegistry.near(x + ux * look * 0.5, z + uz * look * 0.5, look * 0.5 + 6, this._parkedAhead);
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      if (e.taken) continue;
      const dx = e.spot.x - x, dz = e.spot.z - z;
      const along = dx * ux + dz * uz;
      const lat = Math.abs(dx * uz - dz * ux);
      const reach = Math.max(e.halfLen, e.halfWid);
      if (along < -hl || along > look + reach) continue;
      if (lat > hw + reach + 0.4) continue;
      this.claimParked(e);
    }
  }

  /** Someone was hit: brake and honk, get out and have a go at the player, floor it, or run for it. */
  private crashReact(g: THREE.Object3D, dv: number) {
    const now = performance.now();
    const pp = this.playerPos;
    const dist = Math.hypot(g.position.x - pp.x, g.position.z - pp.z);
    let tv: AmbientTrafficVehicle | null = null;
    for (const t of this.trafficVehicles) if (t.group === g) { tv = t; break; }
    if (!tv) {
      for (const b of this.transitBuses) {
        if (b.group !== g || dv < 0.25 || now - this.busHornAt < 4000) continue;
        this.busHornAt = now;
        ambientAudio.victimHorn(true, dist);
      }
      return;
    }
    if (tv.driverOut || tv.outAt !== undefined || now - (tv.crashT ?? -1e9) < 5000) return;
    tv.crashT = now;
    const wrecked = this.crash.wrecked(g);
    if (dv < 2.2 && !wrecked) {
      ambientAudio.victimHorn(false, dist);
      tv.holdUntil = now + 1800;
      return;
    }
    if (wrecked || dv > 11) {
      // a bad one: shaken, they get out and run
      tv.outAt = now + 900;
      tv.outReact = 'flee';
      tv.holdUntil = Infinity;
      return;
    }
    const pick = this.crashSerial++ % 5;
    if (pick === 3) {
      // floors it, leaning on the horn
      ambientAudio.victimHorn(true, dist);
      tv.fleeUntil = now + 9000;
      tv.ignorePlayerUntil = now + 9000;
      return;
    }
    ambientAudio.victimHorn(pick === 1, dist);
    tv.holdUntil = Infinity;
    tv.outAt = now + 1300;
    tv.outReact = pick === 4 ? 'phone' : 'fist';
  }

  /** The driver of a crashed car climbs out (reusing the jacked-driver reactions in vehicles/jackedDriver.ts). */
  private victimOut(tv: AmbientTrafficVehicle, reaction: Reaction) {
    tv.outAt = undefined;
    const d = tv.driver;
    const g = tv.group;
    if (reaction === 'flee') {
      tv.abandonedAt = performance.now();
      this.knock.stay(g, true);
    }
    if (!d || !this.makeHumanFn || this.jack.count > 3) {
      if (reaction !== 'flee') tv.holdUntil = performance.now() + 1500;
      else tv.driverOut = true;
      return;
    }
    if (!d.dedicated) {
      // the pool gets a fresh driver; this one is in the scene on their own for a while
      d.dedicated = true;
      const i = this.driverPool.indexOf(d);
      if (i >= 0) this.driverPool.splice(i, 1);
      this.driverPool.push(this.makeDriver());
    }
    this.detachDriver(d);
    tv.driverOut = true;
    tv.holdUntil = Infinity;
    this.knock.stay(g, true);
    const info = g.userData.zbDoorInfo as { hingeZ?: number; halfW?: number } | undefined;
    const doorAt = (out: THREE.Vector3) => {
      g.updateMatrixWorld(true);
      return out.set(-((info?.halfW ?? 0.92) + 0.55), 0, (info?.hingeZ ?? 0.5) - 0.45).applyMatrix4(g.matrixWorld);
    };
    const p = doorAt(this._crashV);
    const m = d.model;
    this.scene.add(m);
    m.position.set(p.x, this.floorY(p.x, p.z), p.z);
    m.rotation.set(0, Math.atan2(this.playerPos.x - p.x, this.playerPos.z - p.z), 0);
    m.visible = true;
    const name = (tv.taxi ? 'Taxi ' : '') + (d.female ? 'Auntie' : 'Uncle');
    const home = () => {
      if (!this.trafficVehicles.includes(tv) || this.crash.exploded(g)) return null;
      const q = doorAt(this._crashV);
      return { x: q.x, z: q.z };
    };
    const done = reaction === 'flee' ? null : () => {
      tv.driverOut = false;
      tv.holdUntil = performance.now() + 700;
      this.knock.stay(g, false);
      m.removeFromParent();
      this.attachDriver(d, tv);
      d.mixer.stopAllAction();
      d.current = d.mixer.clipAction(d.clips.idle);
      d.current.reset().play();
      m.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) o.castShadow = false;
      });
    };
    this.jack.confront(d, name, reaction, home, done);
  }

  /** A car left wrecked in the road is towed (repaired, back in its lane) once the player is well away. */
  private maybeTow(tv: AmbientTrafficVehicle, nowMs: number) {
    if (nowMs - (tv.abandonedAt ?? nowMs) < 45000) return;
    const g = tv.group;
    if (Math.hypot(g.position.x - this.playerPos.x, g.position.z - this.playerPos.z) < 80 || this.crash.burning(g)) return;
    this.crash.repair(g);
    this.knock.release(g);
    tv.abandonedAt = undefined;
    tv.driverOut = false;
    tv.holdUntil = 0;
    tv.crashT = undefined;
  }

  /** A vehicle blew up: boom, shake, everything near shoved away; its driver bails; the player is thrown out of theirs. */
  private onVehicleExplode(g: THREE.Object3D, x: number, z: number) {
    const pp = this.playerPos;
    const dist = Math.hypot(x - pp.x, z - pp.z);
    ambientAudio.explosion(dist);
    this.camRig.addTrauma(Math.max(0, Math.min(1, 1.2 - dist * 0.03)));
    if (dist < 30) this.camRig.kick((pp.x - x) / (dist + 1) * 3, 1.5, (pp.z - z) / (dist + 1) * 3);
    const now = performance.now();
    if (dist < 25 && now - this.lastHitStop > 3000) {
      this.hitStopAt = now;
      this.lastHitStop = now;
    }
    const R = 9;
    const shove = (o: THREE.Object3D, mass: number, hl: number, hw: number, free: boolean) => {
      if (o === g) return;
      const dx = o.position.x - x, dz = o.position.z - z;
      const d = Math.hypot(dx, dz);
      if (d > R || d < 1e-3) return;
      const J = 26000 * (1 - d / R) * Math.min(1, mass / 1500);
      this.knock.hit(o, mass, hl, hw, o.position.x - (dx / d) * hl * 0.5, o.position.z - (dz / d) * hl * 0.5, (dx / d) * J, (dz / d) * J, free);
    };
    for (const t of this.trafficVehicles) shove(t.group, this.vehicleMass(t.group, (t.group.userData.halfLen as number | undefined) ?? 2.3), (t.group.userData.halfLen as number | undefined) ?? 2.3, 0.95, false);
    for (const inst of this.spots) {
      const vs = inst.vehicleState;
      if (!vs || inst === this.activeVehicle || !vs.group.visible) continue;
      const hl = (vs.group.userData.halfLen as number | undefined) ?? 2.3;
      shove(vs.group, this.vehicleMass(vs.group, hl), hl, 0.95, true);
    }
    const drive = this._drive;
    const pv = this.activeVehicle?.vehicleState;
    if (pv && drive?.car && pv.group !== g) {
      const dx = pv.group.position.x - x, dz = pv.group.position.z - z;
      const d = Math.hypot(dx, dz);
      if (d < R && d > 1e-3) {
        const k = (9 * (1 - d / R)) / d;
        drive.car.s.vx += dx * k;
        drive.car.s.vz += dz * k;
      }
    }
    for (const t of this.trafficVehicles) {
      if (t.group !== g) continue;
      t.abandonedAt = now;
      t.holdUntil = Infinity;
      if (t.driver && !t.driverOut) this.victimOut(t, 'flee');
      else t.driverOut = true;
      this.knock.stay(g, true);
    }
    if (pv && pv.group === g) {
      gameEvents.emit({ type: 'banner', text: '爆炸！', sub: 'Your car blew up · bàozhà', tone: 'fail' });
    }
  }

  /** Dev / tests: set the nearest traffic car on fire (it blows up a few seconds later), or blow it up now. */
  public debugCarFire(now = false) {
    const pp = this.playerPos;
    let best: AmbientTrafficVehicle | null = null;
    let bd = Infinity;
    for (const t of this.trafficVehicles) {
      const d = Math.hypot(t.group.position.x - pp.x, t.group.position.z - pp.z);
      if (d < bd) { bd = d; best = t; }
    }
    if (!best) return null;
    if (now) this.crash.explodeNow(best.group);
    else this.crash.ignite(best.group);
    return { dist: Math.round(bd), engine: this.crash.engine(best.group), fire: this.crash.burning(best.group) };
  }

  // ---------------------------------------------------------------- knocked vehicles running into others (pile-ups)

  private knockHost: KnockHost = {
    blocked: (x, z) => this.city.isPointBlocked(x, z, 0),
    boxesNear: (x, z, out) => this.knockBoxes(x, z, out),
    onContact: (a, b, px, pz, nx, nz, j, closing) => this.knockContact(a, b, px, pz, nx, nz, j, closing),
  };

  private pushBox(out: KnockBox[], n: number, x: number, z: number, g: THREE.Object3D, hl: number, hw: number, mass: number, vx: number, vz: number, kind: KnockBox['kind']) {
    if (n >= out.length) return n;
    const dx = g.position.x - x, dz = g.position.z - z;
    if (dx * dx + dz * dz > (hl + 10) * (hl + 10)) return n;
    const b = out[n];
    b.g = g; b.x = g.position.x; b.z = g.position.z; b.h = g.rotation.y; b.hl = hl; b.hw = hw; b.mass = mass; b.vx = vx; b.vz = vz; b.kind = kind;
    return n + 1;
  }

  private knockBoxes(x: number, z: number, out: KnockBox[]) {
    let n = 0;
    const pv = this.activeVehicle?.vehicleState, drive = this._drive;
    if (pv && drive?.car && drive.spec) {
      const bus = this.activeVehicle!.bus;
      n = this.pushBox(out, n, x, z, pv.group, bus ? bus.halfLen : drive.spec.halfLen, bus ? bus.halfWid : drive.spec.halfWid, drive.spec.mass, drive.car.s.vx, drive.car.s.vz, 'player');
    }
    for (const t of this.trafficVehicles) {
      const g = t.group, hl = (g.userData.halfLen as number | undefined) ?? 2.3, v = t.v ?? 0;
      n = this.pushBox(out, n, x, z, g, hl, 0.95, this.vehicleMass(g, hl), Math.sin(g.rotation.y) * v, Math.cos(g.rotation.y) * v, 'lane');
    }
    for (const inst of this.spots) {
      const vs = inst.vehicleState;
      if (!vs || inst === this.activeVehicle || !vs.group.visible) continue;
      const g = vs.group, hl = (g.userData.halfLen as number | undefined) ?? 2.3;
      n = this.pushBox(out, n, x, z, g, hl, (g.userData.halfWid as number | undefined) ?? 0.95, this.vehicleMass(g, hl), 0, 0, 'free');
    }
    for (const b of this.transitBuses) n = this.pushBox(out, n, x, z, b.group, b.halfLen, b.halfWid, b.type === 'double' ? 18000 : 12000, Math.sin(b.group.rotation.y) * b.v, Math.cos(b.group.rotation.y) * b.v, 'lane');
    if (this.chaos) for (const c of this.chaos.copGroups()) n = this.pushBox(out, n, x, z, c, 2.3, 0.98, 1650, 0, 0, 'cop');
    return n;
  }

  private knockContact(a: THREE.Object3D, b: KnockBox, px: number, pz: number, nx: number, nz: number, j: number, closing: number) {
    const mA = this.knock.mass(a) || 1450;
    const dvA = j / mA, dvB = j / b.mass;
    const h = this._crashHit;
    const va = this.knock.velocity(a);
    h.px = px; h.pz = pz; h.nx = nx; h.nz = nz; h.dv = dvA; h.vx = va ? va.vx : 0; h.vz = va ? va.vz : 0; h.tall = b.mass > 3000; h.tough = 1;
    const r1 = this.crash.hit(a, h, mA > 3000, this._crashRes);
    let glass = r1 ? r1.glass + r1.lamps * 8 : 0;
    if (b.g) {
      h.nx = -nx; h.nz = -nz; h.dv = dvB; h.tall = mA > 3000; h.tough = b.kind === 'player' ? 0.5 : 1;
      const r2 = this.crash.hit(b.g, h, b.mass > 3000, this._crashRes2);
      if (r2) glass += r2.glass + r2.lamps * 8;
    }
    if (b.kind === 'player' && this._drive?.car && this._drive.spec) {
      // shunted by a car the player sent flying
      const m = this._drive.spec.mass;
      this._drive.car.s.vx -= (j * nx) / m;
      this._drive.car.s.vz -= (j * nz) / m;
      this.camRig.addTrauma(Math.min(0.6, dvB * 0.06));
    } else if (b.kind === 'cop' && b.g) this.chaos.shoveCop(b.g, (-j * nx) / b.mass, (-j * nz) / b.mass, px, pz);
    const pp = this.playerPos;
    const dist = Math.hypot(px - pp.x, pz - pp.z);
    const dv = Math.max(dvA, dvB);
    if (dv > 1.2) {
      ambientAudio.crash(dv, closing, glass, 0, !this.activeVehicle, dist);
      if (dist < 25 && b.kind !== 'player') this.camRig.addTrauma(Math.min(0.35, dv * 0.03 * (1 - dist / 25)));
    }
    this.crashReact(a, dvA);
    if (b.g && b.kind !== 'player') this.crashReact(b.g, dvB);
  }


  /** Pass a crash impulse on to the vehicle that was hit (traffic, parked, bus or police). */
  private shoveHitVehicle(imp: Impact) {
    if (imp.j <= 0) return;
    // The contact point sits inside the other body; step a little further in to be sure.
    const px = imp.x - imp.nx * 0.15, pz = imp.z - imp.nz * 0.15;
    let jx = -imp.j * imp.nx, jz = -imp.j * imp.nz;
    // Leaning on a car with the engine (a slow push, not a crash): it is shoved along at a crawl, as in
    // GTA, so a car boxed in by queuing traffic can always shunt its way out. The crash impulse alone is
    // tiny at walking pace and the other car's brakes and lane-keeping would soak it straight up.
    const car = this._drive?.car;
    if (car && imp.strength < 2.5 && car.s.throttleOut > 0.2) {
      const dir = car.s.gear === -1 ? -1 : 1;
      const fx = Math.sin(car.s.h) * dir, fz = Math.cos(car.s.h) * dir;
      if (-(fx * imp.nx + fz * imp.nz) > 0.35) {
        const m2 = Number.isFinite(imp.m2) ? imp.m2 : OTHER_MASS[2];
        const want = 1.1 * Math.min(1, 2200 / m2);
        const g = this.crashBodyAt(px, pz, 0.35)?.g;
        const kv = g ? this.knock.velocity(g) : null;
        const have = kv ? -(kv.vx * imp.nx + kv.vz * imp.nz) : 0;
        if (have < want) {
          const jp = m2 * (want - have) * 0.5;
          jx -= jp * imp.nx;
          jz -= jp * imp.nz;
        }
      }
    }
    const inBox = (g: THREE.Object3D, hw: number, hl: number) => {
      const dx = px - g.position.x, dz = pz - g.position.z;
      const h = g.rotation.y;
      return Math.abs(dx * Math.cos(h) - dz * Math.sin(h)) < hw + 0.3 && Math.abs(dx * Math.sin(h) + dz * Math.cos(h)) < hl + 0.3;
    };
    if (imp.kind === 3) {
      for (const g of this._nearCops) if (inBox(g, 0.98, 2.3)) { this.chaos.shoveCop(g, jx / OTHER_MASS[3], jz / OTHER_MASS[3], px, pz); return; }
      return;
    }
    if (imp.kind === 4) {
      for (const b of this.transitBuses) if (inBox(b.group, b.halfWid, b.halfLen)) { this.knock.hit(b.group, Number.isFinite(imp.m2) ? imp.m2 : OTHER_MASS[4], b.halfLen, b.halfWid, px, pz, jx, jz, false); return; }
    }
    for (const g of this._nearCars) {
      const hl = (g.userData.halfLen as number | undefined) ?? 2.3;
      if (!inBox(g, hl > 4 ? 1.25 : 0.98, hl)) continue;
      const tv = this.trafficVehicles.find((t) => t.group === g);
      const mass = Number.isFinite(imp.m2) ? imp.m2 : hl > 4 ? OTHER_MASS[4] : hl > 2.7 ? 3500 : OTHER_MASS[2];
      const spot = tv ? undefined : this.spots.find((s) => s.vehicleState?.group === g);
      this.knock.hit(g, mass, hl, hl > 4 ? 1.25 : 0.98, px, pz, jx, jz, !tv, spot?.vehicleState);
      return;
    }
  }

  /** Vehicles near the player's car, gathered once a frame for the car's collision samples. */
  private _nearCars: THREE.Object3D[] = [];
  private _nearCops: THREE.Object3D[] = [];
  private gatherNearCars(x: number, z: number, r: number) {
    const near = this._nearCars, cops = this._nearCops;
    near.length = 0;
    cops.length = 0;
    const r2 = r * r;
    const take = (g: THREE.Object3D, into: THREE.Object3D[]) => {
      const dx = g.position.x - x, dz = g.position.z - z;
      if (dx * dx + dz * dz < r2) into.push(g);
    };
    for (const inst of this.spots) {
      if (!inst.vehicleState || inst === this.activeVehicle) continue;
      // An abandoned bus keeps its own size for the box test.
      if (inst.bus) inst.vehicleState.group.userData.halfLen ??= inst.bus.halfLen;
      take(inst.vehicleState.group, near);
    }
    for (const tv of this.trafficVehicles) take(tv.group, near);
    this.heroTraffic?.proxiesNear(x, z, r, near);
    if (this.chaos) for (const g of this.chaos.copGroups()) take(g, cops);
  }

  /** Collision query for the player's car body samples: 1 world, 2 car, 3 police, 4 bus. */
  private driveSolidAt = (x: number, z: number): SolidKind => {
    if (x < -600 || x > 600 || z < -600 || z > 600) return 1;
    // the car skips drive-through beds and breakable props; the props layer decides those (GTA rules)
    if (this.city.isCarBlocked(x, z, 0.1)) return 1;
    if (this.props.carSolidAt(x, z)) return 1;
    const inBox = (g: THREE.Object3D) => {
      const dx = x - g.position.x, dz = z - g.position.z;
      const h = g.rotation.y;
      const lx = dx * Math.cos(h) - dz * Math.sin(h);
      const lz = dx * Math.sin(h) + dz * Math.cos(h);
      const hl = (g.userData.halfLen as number | undefined) ?? 2.3;
      return Math.abs(lx) < ((g.userData.halfWid as number | undefined) ?? (hl > 4 ? 1.25 : 0.98)) && Math.abs(lz) < hl;
    };
    for (const g of this._nearCars) if (inBox(g)) return 2;
    for (const g of this._nearCops) if (inBox(g)) return 3;
    if (this.busAt(x, z, 0)) return 4;
    return 0;
  };

  /** ?wet: drive as on a soaked road (tests). */
  public wetTest = new URLSearchParams(location.search).has('wet');

  private updateVehicle(dt: number) {
    advanceShopGlass(dt);
    this.street.update();
    setTouchDriving(Boolean(this.activeVehicle?.vehicleState) && !this.entry && !this.inputPaused);
    if (this.knock.count) this.knock.update(dt, this.knockHost);
    this.crash.update(dt);
    this.crashFx.setViewport(this.renderer.domElement.height, this.camera.fov);
    this.crashFx.setNight(this.timeOfDay === 'night');
    this.crashFx.update(dt);
    this.props.update(dt, this.playerPos.x, this.playerPos.z);
    clutterLayer.update(dt, this.playerPos.x, this.playerPos.z);
    if (!this.activeVehicle?.vehicleState || this.entry) {
      ambientAudio.setScrape(0);
      this.props.softFrame(null, dt);
      if (this._drive) {
        if (this._drive.active && !this.activeVehicle) this._drive.detach();
        this._drive.idle(dt);
      }
      return;
    }
    const inst = this.activeVehicle;
    const vs = inst.vehicleState!;
    const bus = inst.bus;
    const drive = this.drive;
    drive.attach({ id: inst.spot.id, group: vs.group, wheels: vs.wheels, isSports: inst.spot.isSports, isTaxi: Boolean(inst.spot.isTaxi), bus }, vs.heading);
    if (drive.car) drive.car.perf = 1 + (this.carSpeedMul - 1) * 0.4;

    // Pedestrians: a slow nudge stops the car; faster, a physical hit (stagger, or a ragdoll; chaos.ts).
    if (Math.abs(vs.speed) > 0.5) {
      const sgn = Math.sign(vs.speed);
      const m = this.vehicleMotion()!;
      const hitP = this.crowd.carHit<PersonEntity>(m.x, m.z, m.heading, vs.speed, m.halfW, m.halfL, dt, (p) =>
        p.kind === 'diner' || p.kind === 'cook' || this.chaos.isSimulating(p as unknown as ChaosPerson));
      if (hitP) {
        if (Math.abs(vs.speed) > 2.2 && !hitP.child) {
          this.chaos.knockdown(hitP, m.x, m.z, vs.heading, vs.speed, m.halfW, m.halfL);
          // A 70 kg body barely slows a 1.3 t car: a thump, not a wall.
          const k = bus ? 0.97 : 0.9;
          vs.speed *= k;
          drive.car?.scaleVelocity(k);
          this.camRig.addTrauma(0.2);
          if (this.engaged === hitP) this.engaged = null;
        } else {
          const now = performance.now();
          // A slow nudge stops the car and the person staggers aside. Someone who cannot step aside (lying in
          // the road after a knock-down, or held up against something) must not pin the car for good: the
          // car may then creep at walking pace, pushing past, in either direction.
          if (now - this.pedHoldLast > 400) this.pedHoldSince = now; // a new hold-up (not the same one going on)
          this.pedHoldLast = now;
          const held = now - this.pedHoldSince > 1200 || this.chaos.isDown(hitP as unknown as ChaosPerson);
          if (!held) {
            vs.speed = 0;
            drive.car?.scaleVelocity(0);
          } else if (drive.car && drive.car.speed > 1.2) {
            drive.car.scaleVelocity(1.2 / drive.car.speed);
            vs.speed = Math.sign(vs.speed) * 1.2;
          }
          this.chaos.nudge(hitP, m.x, m.z, vs.heading);
          if (now - this.lastPedHit > 2500) {
            this.lastPedHit = now;
            this.playHorn();
          }
          if (!held) return;
        }
      }
    }

    // Kerbside parked cars are instanced street dressing (immovable): one about to be hit becomes a real car
    // first, so it is shoved, spun and dented like any other.
    if (drive.car && drive.car.speed > 2.5) this.claimParkedAhead(drive.car.s.x, drive.car.s.z, drive.car.s.vx, drive.car.s.vz, bus ? bus.halfLen : drive.spec?.halfLen ?? 2.3, bus ? bus.halfWid : drive.spec?.halfWid ?? 0.95);
    this.gatherNearCars(vs.group.position.x, vs.group.position.z, (bus ? bus.halfLen : 2.6) + 4.5);
    if (drive.car) {
      this.props.setCar(drive.car);
      // crash damage: a pull to one side, less power, a dead engine
      const hd = this.crash.handling(vs.group, this._handling);
      drive.car.dmgSteer = hd.pull;
      drive.car.dmgPower = hd.power;
    }
    if (drive.car && !bus) this.shopfrontAhead(drive.car, dt, vs.group);
    // rain (live Singapore weather, ?weather=rain, or the ?wet test switch): less grip, spray off the tyres
    drive.wetness = this.wetTest ? 1 : Math.min(1, getLiveWeather().rainAmount * 1.3);
    drive.lights.setNight(this.timeOfDay === 'night');
    drive.update(dt, this.keys, vs, this.exitWhenStopped);
    ambientAudio.engineFrame(drive.tel);
    // broken shop glass crunches under the tyres
    if (drive.car && drive.car.speed > 0.8 && performance.now() - this.crunchAt > 90 + 600 / (1 + drive.car.speed) && this.street.onGlass(drive.car.s.x, drive.car.s.z)) {
      this.crunchAt = performance.now();
      ambientAudio.glassCrunch(drive.car.speed / 8);
    }
    this.crashAfterDrive(dt, vs.group);
    if (!this.activeVehicle) return;
    // props the car went through this step: knocked over, and the speed they cost; then foliage drag
    this.props.afterDrive(drive.car);
    if (drive.car) {
      // five-foot-way racks, tables, pots and bicycles in the way go flying (props/clutter.ts)
      const c = drive.car, cs = c.s;
      const k = clutterLayer.carSweep(cs.x, cs.z, cs.h, c.spec.halfLen, c.spec.halfWid, cs.vx, cs.vz);
      if (k < 1) c.scaleVelocity(k);
    }
    this.props.softFrame(drive.car, dt);
    if (this.exitWhenStopped && Math.abs(vs.speed) < 0.8) {
      this.exitVehicle();
      return;
    }

    this.activeVehicle.position.copy(vs.group.position);
    this.playerPos.set(vs.group.position.x, 0.04, vs.group.position.z);
    this.playerYaw = vs.heading;
  }

  private _frustum = new THREE.Frustum();
  private _projView = new THREE.Matrix4();
  private _lodSphere = new THREE.Sphere(new THREE.Vector3(), 2.6);

  /**
   * People are the heaviest part of the scene (skinned, ~170 of them). Hide those off-screen or far away,
   * drop shadows beyond PEOPLE_SHADOW_DIST, and tick far mixers at 15 Hz. Uses last frame's camera,
   * which the generous sphere radius absorbs.
   */
  private updatePeopleLod(dt: number) {
    const cam = this.camera;
    this._projView.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    this._frustum.setFromProjectionMatrix(this._projView);
    const cp = cam.position;
    const sphere = this._lodSphere;
    const now = performance.now();
    // From a moving car pedestrians read only up close: draw (and shadow) them over a shorter range.
    const drive = this.activeVehicle ? 0.6 : 1;
    const hideDist = this.peopleHideDist * drive;
    const shadowDist = this.peopleShadowDist * drive;
    // diagnostics (frame-match judging without the people, crowd/heroCrowd.ts): nobody drawn within this many metres
    const hideAll = (window as unknown as { __zbHidePeople?: number }).__zbHidePeople ?? 0;
    for (const p of this.people) {
      const o = p.obj;
      const dx = o.position.x - cp.x, dy = o.position.y - cp.y, dz = o.position.z - cp.z;
      const d = Math.sqrt(dx * dx + dy * dy + dz * dz);
      const engaged = p === this.engaged || p === this.nearPerson || p.shakeUntil > now;
      let vis = engaged;
      if (!vis && d < hideDist) {
        sphere.center.set(o.position.x, o.position.y + 0.9, o.position.z);
        vis = this._frustum.intersectsSphere(sphere);
      }
      if (vis && hideAll && Math.hypot(dx, dz) < hideAll) vis = false;
      if (o.visible !== vis) o.visible = vis;
      p.animAcc = (p.animAcc ?? 0) + dt;
      if (!vis) continue;
      const shadow = d < shadowDist;
      if (shadow !== p.lodShadow && p.lodMeshes) {
        for (const m of p.lodMeshes) m.castShadow = shadow;
        p.lodShadow = shadow;
      }
      if (engaged || d < PEOPLE_FULL_ANIM_DIST || p.animAcc >= PEOPLE_FAR_ANIM_STEP) {
        // Long-hidden people catch up at most a couple of seconds (loops look the same).
        p.mixer.update(Math.min(p.animAcc, 2));
        p.animAcc = 0;
      }
    }
    for (const c of this.carLods) {
      const g = c.group.position;
      const d2 = (g.x - cp.x) ** 2 + (g.z - cp.z) ** 2;
      // 0 = everything, 1 = no cabin detail, 2 = no cabin and no small parts
      const level = d2 < CAR_DETAIL_DIST * CAR_DETAIL_DIST ? 0 : d2 < CAR_SMALL_DIST * CAR_SMALL_DIST ? 1 : 2;
      if (level !== c.level) {
        if (c.far.length) {
          // Past CAR_DETAIL_DIST the merged low-poly car replaces the full model.
          for (const m of c.near) m.visible = level === 0;
          for (const m of c.far) m.visible = level > 0;
        } else {
          for (const m of c.detail) m.visible = level === 0;
          for (const m of c.small) m.visible = level < 2;
        }
        c.level = level;
      }
    }
  }

  private isRoadAt = (x: number, z: number) => this.city.getWalkableFloorY(x, z) < 0.08;
  private strollerWaits(st: AmbientStroller, nowMs: number) {
    const xs = pedCrossingsFor(st.path.points, st.path.cumLengths, this.isRoadAt);
    for (const c of xs) {
      const toKerb = st.dir > 0 ? c.s0 - st.dist : st.dist - c.s1;
      if (toKerb < 0.25 || toKerb > 1.4) continue;
      if (pedAspect(c.off, c.grp, nowMs / 1000) === 'walk') return false;
      st.pauseUntil = nowMs + 200;
      if (st.person && !st.person.react) this.startReact(st.person, 900, 'idle');
      else if (st.person?.react) st.person.reactUntil = Math.max(st.person.reactUntil, nowMs + 600);
      return true;
    }
    return false;
  }

  private updateAmbient(dt: number, elapsed: number) {
    this.city.waterUniforms.uTime.value = elapsed;

    umbrellaWeather.rain = this.wetTest ? 1 : getLiveWeather().rainAmount;
    umbrellaWeather.sunny = this.timeOfDay !== 'night';
    this.heroCrowd?.update(dt, this.camera, { nearDist: this.peopleHideDist, driving: !!this.activeVehicle });
    this.updatePeopleLod(dt);

    const nowMs = performance.now();
    for (const st of this.strollers) {
      if (nowMs < st.pauseUntil) continue;
      // Mid-sidestep: finish moving sideways before walking on.
      if (st.sideTarget !== 0 && Math.abs(st.sideTarget - st.side) > 0.05) {
        const ds = st.sideTarget - st.side;
        st.side += Math.max(-dt * 1.1, Math.min(dt * 1.1, ds));
        const cur = samplePolyline(st.path.points, st.path.cumLengths, st.dist);
        st.group.position.set(cur.x + Math.cos(cur.heading) * st.side, 0.12, cur.z - Math.sin(cur.heading) * st.side);
        continue;
      }
      // Don't walk into the player: wait a moment (standing idle), then step around them.
      {
        const ahead = samplePolyline(st.path.points, st.path.cumLengths, st.dist + st.dir * 0.9);
        const ax = ahead.x + Math.cos(ahead.heading) * st.side;
        const az = ahead.z - Math.sin(ahead.heading) * st.side;
        const lw = this.learnHold?.walk; // the teacher's class: walkers turn back rather than cross the set
        if (lw && Math.hypot(ax - lw.x, az - lw.z) < lw.r && Math.hypot(ax - lw.x, az - lw.z) < Math.hypot(st.group.position.x - lw.x, st.group.position.z - lw.z)) {
          st.dir = st.dir > 0 ? -1 : 1;
          continue;
        }
        const dPlayer = Math.hypot(ax - this.playerPos.x, az - this.playerPos.z);
        if (!this.activeVehicle && dPlayer < PERSON_HIT + 0.05) {
          if (!st.blockedSince) st.blockedSince = nowMs;
          if (nowMs - st.blockedSince < 900) {
            st.pauseUntil = nowMs + 120;
            if (st.person && (!st.person.react || st.person.react.getClip() === st.person.clips.idle)) this.startReact(st.person, 400, 'idle');
            continue;
          }
          // Pick the side away from the player that is not inside a building; else turn back.
          const cur = samplePolyline(st.path.points, st.path.cumLengths, st.dist);
          const px = Math.cos(cur.heading), pz = -Math.sin(cur.heading);
          const rel = (this.playerPos.x - cur.x) * px + (this.playerPos.z - cur.z) * pz;
          const pref = rel > st.side ? -1 : 1;
          let chosen: number | null = null;
          for (const sgn of [pref, -pref]) {
            const t = Math.max(-1.6, Math.min(1.6, rel + sgn * (PERSON_HIT + 0.35)));
            if (!this.city.isPointBlocked(cur.x + px * t, cur.z + pz * t, 0.3)) {
              chosen = t;
              break;
            }
          }
          if (chosen === null) st.dir = st.dir > 0 ? -1 : 1;
          else st.sideTarget = chosen;
          st.blockedSince = 0;
          continue;
        }
        st.blockedSince = 0;
        if (st.person?.react && st.person.react.getClip() === st.person.clips.idle && nowMs >= st.person.shakeUntil) {
          st.person.reactUntil = 0;
        }
      }
      // At a signalised crossing: wait at the kerb for the green man (start only on the steady one).
      if (this.strollerWaits(st, nowMs)) continue;
      st.dist += st.dir * st.path.speed * dt;
      if (st.dist > st.path.totalLength - 8) {
        st.dist = st.path.totalLength - 8;
        st.dir = -1;
      } else if (st.dist < 8) {
        st.dist = 8;
        st.dir = 1;
      }
      const smp = samplePolyline(st.path.points, st.path.cumLengths, st.dist);
      // Drift back onto the path once the player is well clear.
      if (st.sideTarget !== 0 && Math.hypot(smp.x - this.playerPos.x, smp.z - this.playerPos.z) > 2.6) st.sideTarget = 0;
      const ds = st.sideTarget - st.side;
      st.side += Math.max(-dt * 0.9, Math.min(dt * 0.9, ds));
      const ox = smp.x + Math.cos(smp.heading) * st.side;
      const oz = smp.z - Math.sin(smp.heading) * st.side;
      st.group.position.set(ox, 0.12, oz);
      st.group.rotation.y = easeYaw(st.group.rotation.y, st.dir > 0 ? smp.heading : smp.heading + Math.PI, dt);
    }

    for (const tv of this.trafficVehicles) {
      const lookAhead = samplePolyline(tv.path.points, tv.path.cumLengths, tv.dist + 7.5);
      const distToPlayer = Math.hypot(lookAhead.x - this.playerPos.x, lookAhead.z - this.playerPos.z);
      // Brake for a player ahead in the lane, or right alongside (about to open the door).
      const alongside = !this.activeVehicle && this.vehicleBoxDist(tv.group, 0.95, 2.3) < 1.4;
      let target = (distToPlayer < 6.0 || alongside) && !((tv.ignorePlayerUntil ?? 0) > nowMs) ? 0 : tv.path.speed;
      if (this.learnHold && Math.hypot(lookAhead.x - this.learnHold.x, lookAhead.z - this.learnHold.z) < this.learnHold.r) target = 0; // the teacher's class: traffic waits
      const overtaking = (tv.overtakeUntil ?? 0) > nowMs;
      // Follow the vehicle ahead (queues at red lights, behind buses at stops).
      const gap = overtaking ? Infinity : this.laneGap(tv.path.points, tv.path.totalLength, tv.dist, CAR_HALF, tv);
      const fol = followCap(gap, this.leadV);
      // Stop at red (and at amber when there is room to), at the surveyed stop lines.
      const cur = tv.v ?? target;
      const sig = this.signalCap(tv.path, tv.dist, cur, CAR_HALF, tv, nowMs);
      // People in the lane (crossing, or lying in the road): brake; held up by a body, pull round it.
      const ped = this.pedCap(tv.group, CAR_HALF, 0.95);
      if (ped < 0.3 && this._pedOut.down && cur < 0.3) {
        tv.bodyWait ??= nowMs;
        if (nowMs - tv.bodyWait > 2500 && !overtaking) {
          tv.overtakeUntil = nowMs + 9000;
          tv.bodyWait = undefined;
        }
      } else if (ped === Infinity) tv.bodyWait = undefined;
      target = Math.min(target, fol, sig, ped);
      target = reactionHold(tv, cur, target, Math.min(fol, sig, ped), nowMs);
      if (this.knock.stunned(tv.group)) target = 0; // just been hit: stops, then pulls back into the lane
      else if ((tv.fleeUntil ?? 0) > nowMs) target = Math.min(fol, ped, tv.path.speed * 1.8); // floors it away from the crash
      if ((tv.holdUntil ?? 0) > nowMs) target = 0;
      if (tv.outAt !== undefined && nowMs > tv.outAt) this.victimOut(tv, tv.outReact ?? 'fist');
      if (tv.abandonedAt !== undefined) this.maybeTow(tv, nowMs);
      // Deadlock fallback: stood still a full cycle and more with no red light holding it
      // (a parked or abandoned car, the player in the lane): pull round it in the next lane.
      if (cur < 0.2 && sig > 0.5) {
        tv.stillSince ??= nowMs;
        if (nowMs - tv.stillSince > DEADLOCK_MS && !overtaking) {
          tv.overtakeUntil = nowMs + 9000;
          tv.ignorePlayerUntil = nowMs + 9000;
          tv.stillSince = undefined;
        }
      } else if (cur > 0.5) tv.stillSince = undefined;
      // pulling away from rest: about 2.5 m/s^2, easing off towards cruising speed
      const acc = Math.max(1.2, 2.7 - 0.12 * cur);
      tv.v = Math.max(0, cur + Math.max(-12 * dt, Math.min(acc * dt, target - cur)));
      const effSpeed = tv.v;

      tv.dist = (tv.dist + effSpeed * dt) % tv.path.totalLength;
      const smp = samplePolyline(tv.path.points, tv.path.cumLengths, tv.dist);
      const sideTo = overtaking ? this.nextLaneSide(tv.path) : 0;
      if (sideTo !== 0 || tv.side) {
        const ds = sideTo - (tv.side ?? 0);
        // steer across as it rolls, not sideways on the spot
        const lat = Math.min(1.6, 0.3 + 0.25 * effSpeed) * dt;
        tv.side = (tv.side ?? 0) + Math.max(-lat, Math.min(lat, ds));
        if (Math.abs(tv.side) < 0.01 && sideTo === 0) tv.side = 0;
      }
      const sd = tv.side ?? 0;
      tv.group.position.set(smp.x + Math.cos(smp.heading) * sd, 0.04, smp.z - Math.sin(smp.heading) * sd);
      // Body motion without physics: the nose dips under braking and lifts pulling away, the body leans
      // out of a bend (two cheap filters per car; the player's car has the real suspension).
      {
        const g = tv.group;
        const aL = dt > 0 ? Math.max(-9, Math.min(4, (effSpeed - cur) / dt)) : 0;
        let dh = smp.heading - g.rotation.y;
        dh = Math.atan2(Math.sin(dh), Math.cos(dh));
        const aT = dt > 0 && Math.abs(dh) < 0.5 ? Math.max(-6, Math.min(6, (dh / dt) * effSpeed)) : 0;
        const k = Math.min(1, dt * 5);
        const bp = (tv.bodyPitch = (tv.bodyPitch ?? 0) + (-aL * 0.0055 - (tv.bodyPitch ?? 0)) * k);
        const br = (tv.bodyRoll = (tv.bodyRoll ?? 0) + (aT * 0.009 - (tv.bodyRoll ?? 0)) * k);
        g.rotation.order = 'YXZ';
        g.rotation.x = bp;
        g.rotation.z = br;
      }
      tv.group.rotation.y = smp.heading;
      this.knock.apply(tv.group);
      for (const w of tv.wheels) {
        w.rotation.x -= effSpeed * dt * 3.0; // rolling without slipping on a ~0.33 m wheel
      }
    }

    this.updateBuses(dt, nowMs);
    this.updateHeroTraffic();
    this.updateDrivers(dt, nowMs);

    for (const fan of this.city.ceilingFans) fan.rotation.y += dt * 6;
    this.updateMaxwellInside(); // first: the dressing below takes the inside's stall LOD
    if (this.city.hallSteam?.mesh.visible) this.city.hallSteam.update(elapsed);

    for (const l of this.city.swayingLanterns) {
      l.mesh.rotation.z = Math.sin(elapsed * 1.7 + l.phase) * 0.06;
    }

    let best: LiveSpotInstance | null = null;
    let bestDist = Infinity;
    // A named local knocked off their feet is not someone to talk to until they are back up.
    const downSpots = this._downSpots;
    downSpots.length = 0;
    for (const p of this.people) if (p.spot && p.knock && this.chaos.isDown(p as unknown as ChaosPerson)) downSpots.push(p.spot);
    for (const inst of this.spots) {
      if (inst.marker) {
        const pulse = 1 + Math.sin(elapsed * 4.0 + inst.position.x) * 0.05;
        inst.marker.scale.setScalar(pulse);
        inst.marker.visible = inst !== this.activeVehicle && inst.spot.kind !== 'vehicle' && !this.learnHiddenSpots.has(inst);
      }
      if (this.activeVehicle) continue;
      const d = Math.hypot(
        inst.position.x - this.playerPos.x,
        inst.position.z - this.playerPos.z
      );
      if (d <= inst.spot.radius && d < bestDist && !downSpots.includes(inst)) {
        bestDist = d;
        best = inst;
      }
      if (inst.spot.kind === 'npc' && d < 5 && !this.inputPaused && !this.metNpcIds.has(inst.spot.id)) {
        if (this.callbacks.onNpcFirstNear?.(inst.spot) !== false) this.metNpcIds.add(inst.spot.id);
      }
    }
    this.nearestSpot = best;
    this.updatePeople(dt, nowMs);
  }

  // ---------------------------------------------------------------- people: reactions & handshakes

  /** Cross-fade a person from their base clip to a short reaction clip. */
  private startReact(p: PersonEntity, ms: number, which: 'talk' | 'idle' = 'talk') {
    const now = performance.now();
    let clip = which === 'talk' ? p.clips.talk : p.clips.idle;
    if (clip === p.base.getClip()) clip = clip === p.clips.talk ? p.clips.idle : p.clips.talk;
    const act = p.mixer.clipAction(clip);
    if (p.react === act) {
      p.reactUntil = Math.max(p.reactUntil, now + ms);
      return;
    }
    if (p.react) {
      p.react.fadeOut(0.2);
    }
    act.reset();
    act.setEffectiveWeight(1);
    act.play();
    if (p.react) act.fadeIn(0.2);
    else p.base.crossFadeTo(act, 0.25, false);
    p.react = act;
    p.reactUntil = now + ms;
  }

  private endReact(p: PersonEntity) {
    if (!p.react) return;
    p.base.enabled = true;
    p.base.setEffectiveTimeScale(1);
    p.base.play();
    p.react.crossFadeTo(p.base, 0.35, false);
    p.react = null;
  }

  private faceTowards(p: PersonEntity, x: number, z: number, ms: number) {
    if (!p.canTurn) return;
    p.faceYaw = Math.atan2(x - p.obj.position.x, z - p.obj.position.z);
    p.faceUntil = performance.now() + ms;
  }

  private bumpPerson(p: PersonEntity) {
    const now = performance.now();
    if (now - p.lastBump < BUMP_COOLDOWN_MS || now < p.shakeUntil) return;
    p.lastBump = now;
    this.faceTowards(p, this.playerPos.x, this.playerPos.z, 3200);
    this.startReact(p, 1700, 'talk');
    if (p.stroller) p.stroller.pauseUntil = Math.max(p.stroller.pauseUntil, now + 1100);
    if (p.free || p.kind === 'standing' || p.kind === 'chat') {
      const dx = p.obj.position.x - this.playerPos.x;
      const dz = p.obj.position.z - this.playerPos.z;
      const d = Math.hypot(dx, dz) || 1;
      // Sidestep out of the player's way (to the side they are already on), a little back too,
      // but never wander more than ~0.9 m from where they stand.
      const fx = Math.sin(this.playerYaw), fz = Math.cos(this.playerYaw);
      const side = dx * fz - dz * fx >= 0 ? 1 : -1;
      const tx = p.obj.position.x + fz * side * 0.42 + (dx / d) * 0.12;
      const tz = p.obj.position.z - fx * side * 0.42 + (dz / d) * 0.12;
      if (Math.hypot(tx - p.homeX, tz - p.homeZ) < 0.9) {
        p.stepX = tx - p.obj.position.x;
        p.stepZ = tz - p.obj.position.z;
      }
    }
    progression.bumpedPerson(p.name);
  }

  private _downSpots: LiveSpotInstance[] = [];

  private findShakeable(): PersonEntity | null {
    if (this.activeVehicle) return null;
    let best: PersonEntity | null = null;
    let bestD = SHAKE_RANGE;
    for (const p of this.people) {
      // Not the cook behind the counter, and not someone you just knocked or shoved.
      if (p.kind === 'cook' || p.knock) continue;
      const d = Math.hypot(p.obj.position.x - this.playerPos.x, p.obj.position.z - this.playerPos.z);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** H key: offer a handshake. The UI asks the quiz, then calls resolveHandshake(). */
  public requestHandshake(): boolean {
    if (this.inputPaused || this.pendingShake) return false;
    const p = this.findShakeable();
    if (!p) return false;
    this.pendingShake = p;
    this.engaged = p;
    this.faceTowards(p, this.playerPos.x, this.playerPos.z, 60000);
    if (p.stroller) p.stroller.pauseUntil = performance.now() + 60000;
    this.startReact(p, 60000, 'idle');
    this.callbacks.onHandshakeRequest?.({ name: p.name, kind: p.kind, id: p.spot?.spot.id });
    return true;
  }

  /** ok=true: shake hands; ok=false: left hanging; null: cancelled. */
  public resolveHandshake(ok: boolean | null) {
    const p = this.pendingShake;
    this.pendingShake = null;
    if (!p) return;
    if (this.engaged === p) this.engaged = null;
    this.lastShakeKind = p.kind;
    const now = performance.now();
    if (ok === null) {
      p.faceUntil = now + 800;
      p.reactUntil = now;
      if (p.stroller) p.stroller.pauseUntil = now + 300;
      return;
    }
    // Step in to arm's length and face each other.
    const dx = this.playerPos.x - p.obj.position.x;
    const dz = this.playerPos.z - p.obj.position.z;
    const d = Math.hypot(dx, dz) || 1;
    const gap = 0.82;
    const tx = p.obj.position.x + (dx / d) * gap;
    const tz = p.obj.position.z + (dz / d) * gap;
    if (!this.city.isPointBlocked(tx, tz, 0.3)) {
      this.playerPos.x = tx;
      this.playerPos.z = tz;
    }
    this.playerYaw = Math.atan2(p.obj.position.x - this.playerPos.x, p.obj.position.z - this.playerPos.z);
    this.currentMoveSpeed = 0;
    this.playerShakeStart = now;
    this.playerShakeUntil = now + SHAKE_MS;
    if (ok) {
      this.faceTowards(p, this.playerPos.x, this.playerPos.z, SHAKE_MS + 1500);
      p.shakeStart = now;
      p.shakeUntil = now + SHAKE_MS;
      this.startReact(p, SHAKE_MS + 900, 'talk');
      if (p.stroller) p.stroller.pauseUntil = now + SHAKE_MS + 900;
      this.playSuccessChime();
    } else {
      // Left hanging: they turn away and leave your hand in the air.
      if (p.canTurn) {
        p.faceYaw = Math.atan2(p.obj.position.x - this.playerPos.x, p.obj.position.z - this.playerPos.z);
        p.faceUntil = now + 2600;
      }
      this.startReact(p, 2000, 'talk');
      if (p.stroller) p.stroller.pauseUntil = now + 1400;
    }
  }

  private updatePeople(dt: number, now: number) {
    for (const p of this.people) {
      if (p.knock) continue;
      // End reactions
      if (p.react && now > p.reactUntil) this.endReact(p);
      // Small step back when pushed (free-standing NPCs only)
      if (p.stepX !== 0 || p.stepZ !== 0) {
        const k = Math.min(1, dt * 7);
        const sx = p.stepX * k;
        const sz = p.stepZ * k;
        const nx = p.obj.position.x + sx;
        const nz = p.obj.position.z + sz;
        if (this.city.isPointBlocked(nx, nz, 0.3)) {
          p.stepX = p.stepZ = 0;
        } else {
          p.obj.position.x = nx;
          p.obj.position.z = nz;
          p.stepX -= sx;
          p.stepZ -= sz;
          if (Math.hypot(p.stepX, p.stepZ) < 0.005) p.stepX = p.stepZ = 0;
          if (p.spot) {
            p.spot.position.x = nx;
            p.spot.position.z = nz;
            p.spot.marker?.position.set(nx, p.spot.marker.position.y, nz);
          }
        }
      }
      // Turning: towards the player while reacting, then back home (strollers follow their path)
      if (!p.canTurn) continue;
      let target: number | null = null;
      if (p.faceYaw !== null && now < p.faceUntil) target = p.faceYaw;
      else {
        p.faceYaw = null;
        if (!p.stroller) target = p.homeYaw;
      }
      if (p.stroller && now >= p.stroller.pauseUntil) continue;
      if (target === null) continue;
      const diff = wrapAngle(target - p.obj.rotation.y);
      if (Math.abs(diff) > 0.002) p.obj.rotation.y += diff * Math.min(1, dt * 7);
    }

    // Talking to someone: keep ~0.9 m apart and face each other.
    const e = this.engaged;
    if (e && !this.activeVehicle) {
      const dx = this.playerPos.x - e.obj.position.x;
      const dz = this.playerPos.z - e.obj.position.z;
      const d = Math.hypot(dx, dz) || 1e-3;
      const nx = dx / d, nz = dz / d;
      if (d < 0.9) {
        const step = Math.min(0.9 - d, dt * 2.5);
        const px = this.playerPos.x + nx * step;
        const pz = this.playerPos.z + nz * step;
        if (!this.city.isPointBlocked(px, pz, 0.45) && !this.personOtherThan(e, px, pz)) {
          this.playerPos.x = px;
          this.playerPos.z = pz;
        } else if (e.free) {
          const ex = e.obj.position.x - nx * step;
          const ez = e.obj.position.z - nz * step;
          if (!this.city.isPointBlocked(ex, ez, 0.3)) {
            e.obj.position.x = ex;
            e.obj.position.z = ez;
            if (e.spot) {
              e.spot.position.x = ex;
              e.spot.position.z = ez;
              e.spot.marker?.position.set(ex, e.spot.marker.position.y, ez);
            }
          }
        }
      }
      if (e.canTurn) {
        e.faceYaw = Math.atan2(dx, dz);
        e.faceUntil = now + 400;
      }
      const want = Math.atan2(-dx, -dz);
      this.playerYaw += wrapAngle(want - this.playerYaw) * Math.min(1, dt * 8);
    }

    if (this.follower) updateFollower(this.follower, dt, now, this.playerPos, this.playerYaw, Boolean(this.activeVehicle), (x, z) => this.city.isPointBlocked(x, z, 0.3));

    // Handshake hint: nearest person in reach
    const near = this.findShakeable();
    if (near !== this.nearPerson) {
      this.nearPerson = near;
      this.callbacks.onNearPersonChange?.(near ? near.name : null);
    }
  }

  /** Blend an arm toward a direction (k 0..1) after the mixer has posed it. */
  private aimBoneBlend(bone: THREE.Object3D | undefined, dir: THREE.Vector3, k: number) {
    if (!bone || k <= 0) return;
    const child = bone.children.find((c: any) => c.isBone);
    if (!child) return;
    const cur = child.getWorldPosition(this._sv3).sub(bone.getWorldPosition(this._sv4)).normalize();
    this.aimBone(bone, this._sv5.copy(cur).lerp(dir, k).normalize());
  }

  private poseShake(arm: THREE.Object3D | undefined, fore: THREE.Object3D | undefined, yaw: number, start: number, until: number, now: number) {
    if (now >= until || !arm) return;
    const t = (now - start) / 1000;
    const total = (until - start) / 1000;
    const k = Math.min(1, t / 0.3, (total - t) / 0.3);
    const ease = k * k * (3 - 2 * k);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    // Character's right is -X in its local frame (models face +Z)
    const rx = -Math.cos(yaw), rz = Math.sin(yaw);
    const pump = t > 0.35 && t < total - 0.3 ? Math.sin((t - 0.35) * 16) * 0.22 : 0;
    const upper = this._shU.set(fx * 0.62 + rx * 0.08, -0.78, fz * 0.62 + rz * 0.08).normalize();
    const lower = this._shL.set(fx * 0.95 - rx * 0.32, 0.05 + pump, fz * 0.95 - rz * 0.32).normalize();
    arm.updateWorldMatrix(true, true);
    this.aimBoneBlend(arm, upper, ease);
    this.aimBoneBlend(fore, lower, ease);
  }

  private applyHandshakePoses() {
    const now = performance.now();
    if (now < this.playerShakeUntil) {
      this.poseShake(this.playerArm.arm, this.playerArm.fore, this.playerYaw, this.playerShakeStart, this.playerShakeUntil, now);
    }
    for (const p of this.people) {
      if (now < p.shakeUntil) {
        const yawToPlayer = Math.atan2(this.playerPos.x - p.obj.position.x, this.playerPos.z - p.obj.position.z);
        this.poseShake(p.arm, p.fore, yawToPlayer, p.shakeStart, p.shakeUntil, now);
      }
    }
  }

  private _camDesired = new THREE.Vector3();
  private _camLook = new THREE.Vector3();

  /** Auto graphics quality: resolution, then tier, follow sustained frame time (adaptiveQuality.ts). */
  private updateAdaptiveResolution(rawDt: number, now: number) {
    this.quality.frame(rawDt, now, Boolean(this.loadMarks.warm));
  }

  /** Camera collision for the rig: building footprints and solid street furniture. */
  private camBlocked = makeCameraOccluder((x, z, pad) => this.city.isPointBlocked(x, z, pad));

  /** While driving the camera also keeps out of tall vehicles behind the car (buses, lorries, vans); cars sit below it. */
  private camBlockedDriving = (x: number, z: number): boolean => {
    if (this.camBlocked(x, z)) return true;
    if (this.busAt(x, z, 0.3)) return true;
    for (const tv of this.trafficVehicles) {
      const g = tv.group, fs = g.userData.fleetStyle;
      if (fs !== 'lorry' && fs !== 'van') continue;
      const dx = x - g.position.x, dz = z - g.position.z;
      if (dx * dx + dz * dz > 16) continue;
      const h = g.rotation.y;
      const lx = dx * Math.cos(h) - dz * Math.sin(h), lz = dx * Math.sin(h) + dz * Math.cos(h);
      if (Math.abs(lx) < 1.25 && Math.abs(lz) < ((g.userData.halfLen as number | undefined) ?? 2.6) + 0.3) return true;
    }
    return false;
  };

  private touchRectAt = 0;
  private touchShift = 0;
  /**
   * Phones: while the touch controls are up, the picture is slid so its centre sits in the middle of the band
   * the thumbs and HUD leave free (the interface layer says where that is through window.__touch.clear()).
   * Nothing happens on a desktop or when no such helper exists.
   */
  private frameForTouch() {
    const now = performance.now();
    if (now - this.touchRectAt > 500) {
      this.touchRectAt = now;
      const clear = (window as unknown as { __touch?: { clear?: () => { x: number; y: number; w: number; h: number } | null } }).__touch?.clear;
      const r = typeof clear === 'function' ? clear() : null;
      const H = window.innerHeight;
      this.touchShift = r && r.h > 40 && H > 0 ? Math.max(-0.2, Math.min(0.2, (H / 2 - (r.y + r.h / 2)) / H)) : 0;
    }
    const cam = this.camera, el = this.renderer.domElement;
    const w = el.width, h = el.height;
    if (Math.abs(this.touchShift) > 0.01) cam.setViewOffset(w, h, 0, Math.round(this.touchShift * h), w, h);
    else if (cam.view && cam.view.enabled) cam.clearViewOffset();
  }

  /** Chase / follow camera (camera/cameraRig.ts). False when the classic path below should run. */
  private updateRigCamera(dt: number): boolean {
    const veh = this.entry ? null : this.activeVehicle;
    const offsets = { yaw: this.camYawOffset, pitch: this.camPitchOffset };
    const common = {
      dt,
      offsets,
      mouseIdle: this.isDraggingCam ? 0 : (performance.now() - this.lastCamMouseAt) / 1000,
      lookBehind: Boolean(veh) && this.keys.has('KeyC'),
      snap: !this.cameraInitialized,
      blocked: veh ? this.camBlockedDriving : this.camBlocked,
    };
    const drive = this._drive;
    if (veh?.vehicleState && drive?.car) {
      const g = veh.vehicleState.group, t = drive.tel, cs = drive.car.s;
      this.camRig.driving({
        x: g.position.x, y: g.position.y, z: g.position.z, heading: veh.vehicleState.heading, speed: t.speed, vLong: t.vLong,
        slip: t.slip, yawRate: t.yawRate, aLong: t.aLong, halfLen: t.halfLen, isBus: Boolean(veh.bus), pitch: t.pitch, roll: t.roll,
        vx: cs.vx, vz: cs.vz, aLat: t.aLat, skid: t.skid, bump: t.bump, reversing: t.gear === -1,
      }, common);
      // frame edges streak above ~70 km/h
      this.pipeline.setSpeedBlur(this.camRig.driveMode === 'cinematic' ? 0 : Math.min(1, Math.max(0, (t.speed - 19) / 26)) * 0.85);
      drive.smoke.setViewport(this.renderer.domElement.height, this.camera.fov);
      if (this.timeOfDay === 'night') drive.smoke.setTint(0.2, 0.21, 0.24);
      else drive.smoke.setTint(0.86, 0.86, 0.84);
    } else if (veh) return false;
    else {
      this.pipeline.setSpeedBlur(0);
      const sprint = this.keys.has('ShiftLeft') || this.keys.has('ShiftRight');
      // the drawn (interpolated) player, not the last fixed step: the view moves as smoothly as the body
      const fp = this.footDraw();
      this.camRig.onFoot({ x: fp.x, y: fp.y, z: fp.z, yaw: this.simEnd.x !== Infinity ? this.playerDrawYaw : this.playerYaw, speed: this.currentMoveSpeed, sprint }, common);
    }
    this.frameForTouch();
    this.cameraInitialized = true;
    this.camYawOffset = offsets.yaw;
    this.camPitchOffset = offsets.pitch;
    const ft = this.frictionT(performance.now());
    if (ft >= 0 && ft < 1) {
      const amp = 0.06 * (1 - ft);
      this.camera.position.x += Math.sin(ft * 47) * amp;
      this.camera.position.y += Math.sin(ft * 61 + 1.3) * amp * 0.6;
    }
    this.skyDome.mesh.position.copy(this.camera.position);
    this.updateSunShadowFollow();
    return true;
  }

  /** 2048 px maps for the crowd bodies nearest the camera (peopleHd.ts). */
  public rbHd: RbHd | null = null;
  private dbgLoadGltf: ((url: string) => Promise<any>) | null = null;
  private dbgRb: Awaited<ReturnType<typeof loadRocketbox>> | null = null;
  /**
   * Character comparison hook (screenshots, frame-time tests): stands a crowd body ('rb:<archetype>@<variant>',
   * 'rb:hongle') or any skinned GLB built on the Rocketbox skeleton (url, scaled to h metres) at (x, z) facing
   * heading (radians), in the given clip at time t; animate keeps it playing. debugClearSpawned() removes them.
   */
  public async debugSpawn(url: string, x: number, z: number, heading = 0, opts: { clip?: string; t?: number; h?: number; female?: boolean; animate?: boolean; seat?: number } = {}) {
    if (!this.dbgRb || !this.dbgLoadGltf) return null;
    const female = opts.female ?? true;
    let model: THREE.Object3D;
    let clips: Record<string, THREE.AnimationClip>;
    if (url.startsWith('rbx:')) {
      // a crowd body by name: 'rbx:<body>@<variant>'
      const [name, v] = url.slice(4).split('@');
      const h = this.dbgRb.make(female, +(v ?? 1), pickLook(female, +(v ?? 1)), 'ped', { force: name });
      model = h.model;
      clips = h.clips as unknown as Record<string, THREE.AnimationClip>;
    } else if (url.startsWith('rb:')) {
      const [arch, v] = url.slice(3).split('@');
      const look = arch === 'hongle' ? hongleLook() : arch === 'teacher' ? teacherLook() : { ...pickLook(female, +(v ?? 1)), archetype: arch as Look['archetype'] };
      const h = this.dbgRb.make(female, +(v ?? 1), look, 'ped');
      model = h.model;
      clips = h.clips as unknown as Record<string, THREE.AnimationClip>;
    } else {
      const g = await this.dbgLoadGltf(url);
      model = SkeletonUtils.clone(g.scene);
      model.traverse((o: any) => {
        if (o.isMesh) {
          o.castShadow = true;
          o.receiveShadow = true;
          o.frustumCulled = false;
        }
      });
      model.updateMatrixWorld(true);
      const top = model.getObjectByName('HeadTop_End');
      const hh = top ? top.getWorldPosition(new THREE.Vector3()).y + 0.02 : 1.7;
      const inner = model.getObjectByName('rb_scale');
      if (inner && opts.h) inner.scale.multiplyScalar(opts.h / hh);
      clips = this.dbgRb.make(female, 1, pickLook(female, 1), 'ped').clips as unknown as Record<string, THREE.AnimationClip>;
    }
    model.position.set(x, this.city.getWalkableFloorY(x, z), z);
    model.rotation.y = heading;
    this.scene.add(model);
    const mixer = new THREE.AnimationMixer(model);
    mixer.clipAction(clips[opts.clip ?? 'idle']).play();
    mixer.update(opts.t ?? 0.5);
    model.userData.dbgMixer = mixer;
    if (opts.animate) this.ambientMixers.push(mixer);
    if (opts.seat !== undefined) {
      // on a hawker stool at floor height opts.seat, fitted and posed like the diners
      const bones: { thighL?: THREE.Bone; shinL?: THREE.Bone; thighR?: THREE.Bone; shinR?: THREE.Bone } = {};
      model.traverse((o: any) => {
        if (o.name === 'LeftUpLeg') bones.thighL = o;
        if (o.name === 'LeftLeg') bones.shinL = o;
        if (o.name === 'RightUpLeg') bones.thighR = o;
        if (o.name === 'RightLeg') bones.shinR = o;
      });
      model.position.y = opts.seat;
      const fit = this.fitSeated(model, bones, x, opts.seat, z, heading);
      this.seatedDiners.push({ root: model, heading, bones, ...fit });
    }
    (this.dbgSpawned ??= []).push(model);
    return model;
  }
  private dbgSpawned: THREE.Object3D[] | undefined;
  public debugClearSpawned() {
    const gone = new Set((this.dbgSpawned ?? []).map((m) => m.userData.dbgMixer));
    this.ambientMixers = this.ambientMixers.filter((m) => !gone.has(m));
    for (const m of this.dbgSpawned ?? []) m.removeFromParent();
    const spawned = new Set(this.dbgSpawned ?? []);
    this.seatedDiners = this.seatedDiners.filter((d) => !spawned.has(d.root));
    this.dbgSpawned = [];
  }

  private dbgCam: { pos: THREE.Vector3; target: THREE.Vector3; fov: number | null } | null = null;
  /**
   * Screenshot/debug camera: holds the camera at pos looking at target (optional fov) until called
   * with null. The player and the world keep running underneath.
   */
  public debugCam(pos: [number, number, number] | null, target?: [number, number, number], fov?: number) {
    if (!pos || !target) {
      this.dbgCam = null;
      return;
    }
    this.dbgCam = { pos: new THREE.Vector3(...pos), target: new THREE.Vector3(...target), fov: fov ?? null };
  }

  private updateCamera(dt: number) {
    if (this.dbgCam) {
      const d = this.dbgCam;
      if (d.fov && Math.abs(this.camera.fov - d.fov) > 0.01) {
        this.camera.fov = d.fov;
        this.camera.updateProjectionMatrix();
      }
      this.camera.position.copy(d.pos);
      this.camera.lookAt(d.target);
      this.skyDome.mesh.position.copy(this.camera.position);
      this.updateSunShadowFollow();
      return;
    }
    const onBus = this.busSys.updateCamera(dt);
    // Inside a 2.5 m-wide cabin the street-scale AO (2.5 m radius) blackens and mottles everything.
    const ao = this.pipeline.aoPass.configuration;
    if (onBus !== this.aoInterior) {
      this.aoInterior = onBus;
      if (onBus) {
        this.aoStreet = { r: ao.aoRadius, i: ao.intensity };
        ao.aoRadius = 0.35;
        ao.intensity = 1.5;
      } else if (this.aoStreet) {
        ao.aoRadius = this.aoStreet.r;
        ao.intensity = this.aoStreet.i;
      }
    }
    if (onBus) {
      this.skyDome.mesh.position.copy(this.camera.position);
      this.updateSunShadowFollow();
      return;
    }
    if (this.attractStart == null && this.cameraMode === 'third-person' && this.updateRigCamera(dt)) return;
    // While climbing in, the camera stays on the player and eases into the driving view afterwards.
    const veh = this.entry ? null : this.activeVehicle;
    const target = veh?.vehicleState
      ? veh.vehicleState.group.position
      : this.footDraw();
    const yaw =
      (veh?.vehicleState ? veh.vehicleState.heading : this.playerYaw) +
      this.camYawOffset;

    const speedRatio = veh?.vehicleState
      ? Math.min(1, Math.abs(veh.vehicleState.speed) / 30)
      : Math.min(1, this.currentMoveSpeed / 8.8);
    const targetFov = 48 + speedRatio * 11;
    if (Math.abs(this.camera.fov - targetFov) > 0.05) {
      this.camera.fov += (targetFov - this.camera.fov) * Math.min(1, dt * 5);
      this.camera.updateProjectionMatrix();
    }

    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);

    const desiredPos = this._camDesired;
    const lookTarget = this._camLook;

    if (this.cameraMode === 'third-person') {
      if (veh) {
        const bus = veh.bus;
        const dist = (bus ? 14 : 6.2) + speedRatio * 1.5;
        const height = (bus ? 4.6 : 2.04) + this.camPitchOffset * 2.5;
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
      const h = veh ? 64 : 52;
      desiredPos.set(target.x - fwdX * 26, target.y + h, target.z - fwdZ * 26);
      lookTarget.set(target.x + fwdX * 8, target.y + 1.5, target.z + fwdZ * 8);
    }

    // Title screen: slow orbit around the spawn point (set/cleared by TitleScreen).
    if (this.attractStart != null && !veh) {
      const t = (performance.now() - this.attractStart) / 1000;
      const a = yaw + Math.PI + 0.22 * Math.sin(t * 0.07);
      const d = 9 - Math.min(3, t * 0.08);
      desiredPos.set(target.x + Math.sin(a) * d, target.y + 3.6, target.z + Math.cos(a) * d);
      lookTarget.set(target.x + fwdX * 14, target.y + 2.2, target.z + fwdZ * 14);
    }

    if (!this.cameraInitialized) {
      this.camera.position.copy(desiredPos);
      this.cameraInitialized = true;
    } else {
      this.camera.position.lerp(desiredPos, Math.min(1, dt * 8.5));
    }
    this.camera.lookAt(lookTarget);
    const ft = this.frictionT(performance.now());
    if (ft >= 0 && ft < 1) {
      const amp = 0.06 * (1 - ft);
      this.camera.position.x += Math.sin(ft * 47) * amp;
      this.camera.position.y += Math.sin(ft * 61 + 1.3) * amp * 0.6;
    }
    const st = (performance.now() - this.camShakeStart) / this.camShakeMs;
    if (st >= 0 && st < 1) {
      const amp = this.camShakeAmp * (1 - st) * (1 - st);
      const tt = st * this.camShakeMs / 1000;
      this.camera.position.x += Math.sin(tt * 53) * amp;
      this.camera.position.y += Math.sin(tt * 71 + 1.3) * amp * 0.7;
      this.camera.position.z += Math.sin(tt * 61 + 2.1) * amp;
    }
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
      speedKmh: Math.round(rawSpd * 3.6),
      footMps: this.activeVehicle ? 0 : this.currentMoveSpeed,
      rpmRatio: this.drive.active ? this.drive.tel.rpm : 0,
      gear: this.drive.active ? (this.drive.tel.gear < 0 ? 'R' : this.drive.tel.gear === 0 ? 'N' : String(this.drive.tel.gear)) : 'N',
      isDriving: Boolean(this.activeVehicle),
      drivingVehicleName: this.activeVehicle?.spot.name ?? null,
      drivingVehicleId: this.activeVehicle?.spot.id ?? null,
      isSitting: this.isSitting,
      cameraMode: this.cameraMode,
      timeOfDay: this.timeOfDay,
      tilesLoaded: this.tilesLoadedFlag || !this.tiles,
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
      police: this.chaos.policeBlips(),
      policeSearch: this.chaos.searchArea(),
      zoneName: zone.en,
      zoneCn: zone.cn,
    });
  }

  private _sv1 = new THREE.Vector3();
  private _sv2 = new THREE.Vector3();
  private _sv3 = new THREE.Vector3();
  private _sv4 = new THREE.Vector3();
  private _sv5 = new THREE.Vector3();
  private _shU = new THREE.Vector3();
  private _shL = new THREE.Vector3();
  private _sq1 = new THREE.Quaternion();
  private _sq2 = new THREE.Quaternion();
  private _sq3 = new THREE.Quaternion();

  private aimBone(bone: THREE.Object3D | undefined, target: THREE.Vector3) {
    if (!bone || !bone.parent) return;
    const child = bone.children.find((c: any) => c.isBone);
    if (!child) return;
    const bp = bone.getWorldPosition(this._sv1);
    const cp = child.getWorldPosition(this._sv2);
    const cur = cp.sub(bp).normalize();
    const delta = this._sq1.setFromUnitVectors(cur, target);
    const worldQ = bone.getWorldQuaternion(this._sq2);
    const newWorld = delta.multiply(worldQ);
    const parentQ = bone.parent.getWorldQuaternion(this._sq3).invert();
    bone.quaternion.copy(parentQ.multiply(newWorld));
    bone.updateMatrixWorld(true);
  }

  /**
   * Seat a diner on a hawker stool (top 0.49 m, table 0.86 m away, radius 0.47, underside 0.725 m) to fit their own
   * legs: the hip joints a little above the seat, thighs sloped so the shins nearly reach the floor, shins angled
   * forward when the legs are long and left hanging when short (children), and the body moved back if the knees
   * would come up into the table. Returns the leg directions for applySeatedPoses.
   */
  private fitSeated(root: THREE.Object3D, b: { thighL?: THREE.Bone; shinL?: THREE.Bone }, x: number, floor: number, z: number, heading: number) {
    const foot = b.shinL?.children.find((c) => (c as THREE.Bone).isBone);
    if (!b.thighL || !b.shinL || !foot) return null;
    root.updateMatrixWorld(true);
    const pU = b.thighL.getWorldPosition(new THREE.Vector3());
    const pK = b.shinL.getWorldPosition(new THREE.Vector3());
    const pF = foot.getWorldPosition(new THREE.Vector3());
    const lt = pU.distanceTo(pK), ls = pK.distanceTo(pF);
    const ankle = THREE.MathUtils.clamp(pF.y - root.position.y, 0.04, 0.12);
    const fx = Math.sin(heading), fz = Math.cos(heading);
    const seat = floor + 0.49;
    const k = lt / 0.45;
    // thighs rest on the seat: nearly level (short legs hang a little, as on any stool), and the hip joint high
    // enough that the thigh's underside (radius ~7 cm) clears the seat across the stool's 19 cm radius
    const kneeWant = floor + ankle + ls * 0.97;
    const hip0 = seat + 0.085 * k;
    const sinT = THREE.MathUtils.clamp((hip0 - kneeWant) / lt, -0.06, 0.12);
    const cosT = Math.sqrt(1 - sinT * sinT);
    const hipY = Math.max(hip0, seat + 0.07 * k + (0.19 + 0.04) * (sinT / cosT));
    const kneeY = hipY - lt * sinT;
    const drop = kneeY - (floor + ankle);
    const shinDir = drop >= ls * 0.995
      ? new THREE.Vector3(fx * 0.12, -1, fz * 0.12).normalize() // short legs: feet hang
      : (() => { const c = Math.max(drop / ls, 0.2), hz = Math.sqrt(1 - c * c); return new THREE.Vector3(fx * hz, -c, fz * hz); })();
    // the hip joint 4 cm in front of the stool's centre puts the buttocks on the seat; move back only if the knees
    // would really reach the table's underside
    const reach = 0.04 + lt * cosT;
    const back = kneeY + 0.07 * k > floor + 0.72 && reach > 0.39 ? reach - 0.39 : 0;
    const hx = x + fx * (0.04 - back), hz = z + fz * (0.04 - back);
    const pelvis = (b.thighL.parent ?? b.thighL).getWorldPosition(new THREE.Vector3());
    root.position.x += hx - pelvis.x;
    root.position.z += hz - pelvis.z;
    root.position.y += hipY - pU.y;
    root.updateMatrixWorld(true);
    return { thighDir: new THREE.Vector3(fx * cosT, -sinT, fz * cosT), shinDir };
  }

  // Bend legs of seated diners after the mixer has posed them (thighs forward, shins down)
  private applySeatedPoses() {
    for (const d of this.seatedDiners) {
      const fx = Math.sin(d.heading);
      const fz = Math.cos(d.heading);
      if (!d.root.visible) continue;
      const thighDir = d.thighDir ?? this._sv4.set(fx, -0.12, fz).normalize();
      const shinDir = d.shinDir ?? this._sv5.set(fx * 0.12, -1, fz * 0.12).normalize();
      this.aimBone(d.bones.thighL, thighDir);
      this.aimBone(d.bones.shinL, shinDir);
      this.aimBone(d.bones.thighR, thighDir);
      this.aimBone(d.bones.shinR, shinDir);
    }
  }

  /** Debug: page memory handed back after texture uploads (gpuMemory.ts). */
  get textureBytesReleased() {
    return textureBytesReleased;
  }
  get geometryBytesReleased() {
    return geometryBytesReleased;
  }
  private lastRafTs = -1;
  private frameDt = 1 / 60;
  private animate = (ts?: number) => {
    this.rafId = requestAnimationFrame(this.animate);
    if (this.photo?.active) {
      // The world is frozen while the photo refines.
      this.clock.getDelta();
      this.lastRafTs = -1;
      this.photo.frame();
      return;
    }
    // Frame time from the rAF timestamps (the display's frame clock), not from when this callback
    // happened to start: main-thread work before it would otherwise shift every frame's step and
    // show as a judder in everything that moves.
    let rawDt = this.clock.getDelta();
    if (typeof ts === 'number') {
      const d = this.lastRafTs >= 0 ? (ts - this.lastRafTs) / 1000 : -1;
      if (d > 0 && d < 1) rawDt = d;
      this.lastRafTs = ts;
    }
    const now = performance.now();
    // a huge crash: a beat of hit-stop, then slow motion easing back to real time
    const dt = Math.min(rawDt, 0.05) * (this.hitStopAt ? this.crashTimeScale(now) : 1) * ((window as { __zbTimeScale?: number }).__zbTimeScale ?? 1);
    const elapsed = this.clock.elapsedTime;
    if (this.photoIdleAuto && now - this.lastInputAt > 6000 && !this.inputPaused && this.keys.size === 0) {
      this.lastInputAt = now;
      this.photoMode(true);
    }
    this.updateAdaptiveResolution(rawDt, now);

    this.updatePlayer(dt);
    interiors.update(this.playerPos.x, this.playerPos.z, this.camera.position.x, this.camera.position.z);
    heroFood.update(this.camera, dt);
    shopRooms.setTier(this.quality.tier);
    shopRooms.setPeopleApi(this.roomPeople);
    shopRooms.update(this.camera.position, dt);
    heroShopfronts.setTier(this.quality.tier);
    heroShopfronts.update(this.camera.position, this.timeOfDay === 'night');
    if (BAKED_GI_ON) this.updateBakedGi(rawDt);
    this.updateVehicle(dt);
    this.updateEntry(dt, now);
    this.updateAmbient(dt, elapsed);
    // the buses moved in updateAmbient: the rider goes with them this frame, not the next
    this.busSys.follow();
    this.frameDt = dt;
    this.crowd.rebuild(this.people);
    this.crowd.steer(dt, now, this.playerPos.x, this.playerPos.z, !this.activeVehicle);
    this.updatePeopleShade();
    this.chaos.update(dt, now);
    this.applySeatedPoses();
    this.life.apply(now, this.camera.position);
    shopRooms.pose(dt, this.camera.position, this.activeVehicle ? null : this.playerPos);
    this.applyHandshakePoses();
    this.chaos.applyPoses(now);
    if (!this.activeVehicle) this.shovePose.apply(now, this.playerYaw);
    this.applyEntryPoses(now);
    this.updateCamera(dt);
    this.updateSightLine();
    this.applyLearnShot(); // additive: eases the rig's camera toward a staged shot (teacher's class)
    // after the camera has moved: which zones of the hall are dressed follows this frame's camera (run before it,
    // a teleport or a cut showed one frame of the far stand-ins)
    this.updateMaxwellDressing(elapsed);
    this.writeHeadScreen();
    this.frameNo++;
    const driving = Boolean(this.activeVehicle);
    if (this.frameNo % 6 === 0) {
      // Shophouse street detail (props, goods, signs) is hidden chunk by chunk with distance.
      this.shopLod ??= this.scene.getObjectByName('shophouses')?.userData.updateLod ?? null;
      this.shopLod?.(this.camera.position.x, this.camera.position.z);
      updatePlainBuildingsLod(this.camera.position.x, this.camera.position.z, this.scene.getObjectByName('shophouses')?.userData.lodScale ?? 1);
    }
    tickWorldCells(this.camera, this.frameNo);
    if (this.tiles) {
      // Traversing the Google tileset costs several ms of CPU; while walking, every other frame is plenty.
      const tilesEvery = driving ? (this.quality.tier === 'high' ? 1 : 2) : this.perf.tilesEvery;
      if (this.frameNo % tilesEvery === 0) {
        this.camera.updateMatrixWorld();
        this.tiles.update();
      }
      this.calibrateTiles(now);
      if (!this.loadMarks.tiles && this.frameNo % 6 === 0) this.checkTilesGate();
      this.cullClippedTiles();
      this.uploadTileTextures();
    }

    // Shadow map: re-render every other frame on foot (alternating with the tiles traversal),
    // every frame when driving or when the shadow camera has just snapped to a new spot.
    const sm = this.renderer.shadowMap;
    sm.autoUpdate = false;
    const st = this.sunTarget.position;
    // Below high the map is re-rendered every other frame even while driving: a skipped frame reuses
    // the previous map together with its own matrix, so shadows stay put and only lag one frame.
    const highShadows = this.quality.tier === 'high';
    const moved = st.x !== this.lastShadowX || st.z !== this.lastShadowZ;
    // Inside the Maxwell hall the roof shades everything the camera can see: the sun map is redrawn only when its
    // box steps (about every metre walked) or every 30 frames, not every other frame (its casters were 150-300 draw
    // calls per update in the hall, people included).
    const inHall = !driving && this.mxInside(this.camera.position.x, this.camera.position.z);
    if (inHall ? moved || this.frameNo % 30 === 1 : this.perf.shadowEvery <= 1 || this.frameNo % this.perf.shadowEvery === 1 || (highShadows && (driving || moved))) {
      sm.needsUpdate = true;
      this.lastShadowX = st.x;
      this.lastShadowZ = st.z;
    }

    // From the car, small props (a few shadow texels each) stop casting: fewer shadow draw calls.
    const castersOff = driving || this.smallCastersTier;
    if (this.smallCasters && castersOff !== this.smallCastersOff) {
      this.smallCastersOff = castersOff;
      for (const m of this.smallCasters) m.castShadow = !castersOff;
    }

    // While the title's curtain hides the city being built (TitleScreen sets __zbHoldRender), draw
    // nothing: frames of a half-built street would only cost time, and each new material would
    // compile on the spot. Drawing resumes, still under the curtain, once the warm-up has compiled
    // the finished world's programs in parallel.
    if ((window as any).__zbHoldRender && !this.gpuReady && !this.drawOnce) {
      this.emitTelemetry(now);
      return;
    }
    this.drawOnce = false;
    this.rbHd?.update(Math.min(rawDt, 0.1), this.camera, this.renderer);
    for (const f of this.frameHooks) f(dt);
    this.syncMaterialMirrors();
    this.ensureSunShadowMap();
    this.quality.beginGpu();
    updateObjectLods(this.camera.position);
    heroGroundFrame(this.renderer, this.scene, this.camera);
    heroTreesTick(this.scene, this.renderer, this.camera, elapsed, this.quality.tier);
    bakedTreesTick(this.scene, this.renderer, this.camera, elapsed, this.quality.tier);
    if (heroUnitCount()) updateHeroUnits(this.camera.position, this.timeOfDay !== 'day');
    this.pipeline.render(elapsed);
    this.quality.endGpu();
    this.emitTelemetry(now);
  };

  /** Path-traced photo of the current view (P). `on` defaults to toggling. */
  public photoMode(on = !this.photo?.active): Promise<void> {
    const req = ++this.photoReq;
    if (!on) {
      this.photo?.exit();
      return Promise.resolve();
    }
    if (this.photo?.active) return Promise.resolve();
    return import('./photoMode').then(({ PhotoMode }) => {
      if (req !== this.photoReq) return;
      this.photo ??= new PhotoMode({
        renderer: this.renderer,
        scene: this.scene,
        camera: this.camera,
        sun: this.sunLight,
        tiles: () => this.tiles?.group ?? null,
        mask: () => (this.city ? { texture: this.city.maskTexture, bounds: this.city.maskBounds } : null),
        exclude: () => [this.skyDome.mesh],
        renderFrame: () => this.pipeline.render(this.clock.elapsedTime),
        night: () => this.timeOfDay === 'night',
        extraLights: (c, r) => walkinLampLights(this.timeOfDay === 'night', c, r),
        grade: () => this.pipeline.gradePass.uniforms,
      });
      const photo = this.photo;
      return withWalkinSkyGlow(this.timeOfDay === 'night', () => photo.enter());
    });
  }

  public dispose() {
    this.photo?.exit();
    cancelAnimationFrame(this.rafId);
    window.removeEventListener('resize', this.handleResize);
    this.resizeObs?.disconnect();
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('blur', this.clearKeys);
    document.removeEventListener('visibilitychange', this.clearKeys);
    this.renderer.domElement.removeEventListener('mousedown', this.handleMouseDown);
    this.renderer.domElement.removeEventListener('mousemove', this.handleMouseMove);
    this.renderer.domElement.removeEventListener('mouseup', this.handleMouseUp);
    window.clearInterval(this.dracoRecycle);
    this.dracoLoader.dispose();
    this.pipeline.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ---------------------------------------------------------------- learning layer hooks (HUD prompts)
  private _learnV = new THREE.Vector3();

  /** People near the player (or the player's car), nearest first. Cooks behind stalls are skipped. */
  public learnPeopleNear(radius = 12, n = 8) {
    const src = this.activeVehicle?.vehicleState ? this.activeVehicle.vehicleState.group.position : this.playerPos;
    const out: { i: number; name: string; kind: string; female: boolean; x: number; z: number; d: number; spotId?: string }[] = [];
    this.people.forEach((p, i) => {
      // Cooks behind stalls, and anyone knocked off their feet (no greeting someone lying in the road).
      if (p.kind === 'cook' || !p.obj.visible || this.chaos.isDown(p as unknown as ChaosPerson)) return;
      const d = Math.hypot(p.obj.position.x - src.x, p.obj.position.z - src.z);
      if (d < radius) out.push({ i, name: p.name, kind: p.kind, female: p.female, x: p.obj.position.x, z: p.obj.position.z, d, spotId: p.spot?.spot.id });
    });
    return out.sort((a, b) => a.d - b.d).slice(0, n);
  }

  /** Read-only view of the live world for the inspect layer (src/learn/worldIndex.ts). No per-frame cost. */
  public learnWorld() {
    return {
      camera: this.camera,
      player: this.playerPos,
      driving: this.activeVehicle?.vehicleState?.group ?? null,
      photo: Boolean(this.photo?.active),
      traffic: this.trafficVehicles as { group: THREE.Group }[],
      buses: this.transitBuses as { group: THREE.Group; type: string }[],
      spots: this.spots,
      cops: this.chaos ? this.chaos.copGroups() : [],
      people: this.people as { obj: THREE.Object3D; name: string; kind: string; female: boolean }[],
      /** Knocked down / getting up: not a learning target. */
      isDown: (p: unknown) => this.chaos.isDown(p as ChaosPerson),
    };
  }

  /** Live world position of person i (feet). */
  public learnPersonPos(i: number) {
    const p = this.people[i];
    return p ? { x: p.obj.position.x, y: p.obj.position.y, z: p.obj.position.z } : null;
  }

  /** Head bones of a model, found once and cached (Mixamo names on Rocketbox, HeadTop_End on others). */
  private learnHeadBones(obj: THREE.Object3D) {
    let b = obj.userData.learnHead as { head: THREE.Object3D | null; top: THREE.Object3D | null } | undefined;
    if (!b) {
      let head: THREE.Object3D | null = null;
      let top: THREE.Object3D | null = null;
      obj.traverse((o) => {
        if (!(o as THREE.Bone).isBone) return;
        const n = o.name.replace(/^mixamorig:?/, '');
        if (!top && /HeadTop_End$/.test(n)) top = o;
        if (!head && /(^|[^a-z])Head$/i.test(n) && !/HeadTop/.test(n)) head = o;
      });
      b = { head, top };
      obj.userData.learnHead = b;
    }
    return b;
  }

  /**
   * The live head of a model in world space: the crown (top of the head) and the face centre, with a
   * head radius. Falls back to standing height when a model has no head bone. Read-only.
   */
  private learnHeadOf(obj: THREE.Object3D) {
    const b = this.learnHeadBones(obj);
    const feet = obj.position;
    const face = new THREE.Vector3(feet.x, feet.y + 1.6, feet.z);
    const crown = new THREE.Vector3(feet.x, feet.y + 1.78, feet.z);
    if (b.head) b.head.getWorldPosition(face);
    if (b.top) b.top.getWorldPosition(crown);
    else if (b.head) crown.copy(face).setY(face.y + 0.2);
    if (b.head && b.top) face.lerp(crown, 0.35); // the bone sits at the neck; the face is above it
    const r = Math.max(0.1, Math.min(0.16, crown.distanceTo(face) * 0.9));
    return { crown, face, r };
  }

  /** Person i's head (crown, face centre, radius) in world space, or null. */
  public learnPersonHead(i: number) {
    const p = this.people[i];
    if (!p) return null;
    const h = this.learnHeadOf(p.obj);
    return { crown: { x: h.crown.x, y: h.crown.y, z: h.crown.z }, face: { x: h.face.x, y: h.face.y, z: h.face.z }, r: h.r };
  }

  /**
   * On-screen boxes (CSS pixels) of the faces within `maxDist` of the camera and in front of it, nearest
   * first, so HUD cards can keep off them. Includes debug-spawned figures. Read-only.
   */
  public learnFacesOnScreen(maxDist = 9, n = 6) {
    const cam = this.camera.position;
    const objs: THREE.Object3D[] = [];
    for (const p of this.people) if (p.obj.visible && p.obj.position.distanceTo(cam) < maxDist + 2) objs.push(p.obj);
    for (const m of this.dbgSpawned ?? []) if (m.parent && m.position.distanceTo(cam) < maxDist + 2) objs.push(m);
    const out: { x0: number; y0: number; x1: number; y1: number; d: number }[] = [];
    const camDir = this.camera.getWorldDirection(this._learnV.clone());
    for (const o of objs) {
      const h = this.learnHeadOf(o);
      const d = h.face.distanceTo(cam);
      if (d > maxDist || h.face.clone().sub(cam).dot(camDir) <= 0.05) continue;
      // project the face centre and a point one head radius off it (sideways on screen) for the size
      const c = this.learnProject(h.face.x, h.face.y, h.face.z);
      const up = this.learnProject(h.crown.x, h.crown.y + 0.04, h.crown.z);
      const chin = this.learnProject(h.face.x, h.face.y - h.r * 1.3, h.face.z);
      const half = Math.max(8, Math.abs(chin.y - up.y) * 0.5);
      out.push({ x0: c.x - half, x1: c.x + half, y0: Math.min(up.y, chin.y), y1: Math.max(up.y, chin.y), d });
    }
    return out.sort((a, b) => a.d - b.d).slice(0, n);
  }

  /** Index of the person standing at a spot (by spot id) or with a name, for world-anchored UI. -1 if none. */
  public learnPersonIndex(spotOrName: string) {
    return this.people.findIndex((p) => p.spot?.spot.id === spotOrName || p.name === spotOrName);
  }

  /** Which way a person faces (rotation about y; forward is (sin, cos)). Read-only. */
  public learnPersonYaw(i: number) {
    const p = this.people[i];
    return p ? p.obj.rotation.y : 0;
  }

  /**
   * Scripted walk for one person (the teacher arriving for a class): teleport to (fromX, fromZ), walk
   * on the ground to (x, z) at walking pace with their walk clip, then face `endYaw`. People code only:
   * nothing here touches the player, the camera or vehicles. Resolves on arrival.
   */
  /** Traffic holds short of this circle (the teacher's class), or null. */
  private learnHold: { x: number; z: number; r: number; walk?: { x: number; z: number; r: number } } | null = null;
  /** Traffic waits outside r; walkers turn back before stepping into `walk` (the class set). */
  public learnHoldTraffic(h: { x: number; z: number; r: number; walk?: { x: number; z: number; r: number } } | null) {
    this.learnHold = h;
  }

  /**
   * Static world meshes for the class's sight checks (read-only; cached for a moment): no people,
   * no player, no sky, nothing see-through (soft shadows, glass), no skinned or animated meshes.
   */
  private learnRayCache: { at: number; x: number; z: number; list: THREE.Object3D[] } | null = null;
  /**
   * Collect the meshes near x,z for the class's sight checks (explicit stack, no people, player, sky
   * or see-through materials). Big meshes (town-wide merged batches, photogrammetry tiles) would make
   * every ray test hundreds of thousands of triangles, so with `budgetMs` (the warm-up) their triangles
   * within 50 m are copied into small world-space proxies with a BVH. The live world is never touched.
   * The warm-up yields a frame whenever a slice runs over budget; without a budget it runs in one go
   * and tests big meshes directly (slow, but only a fallback).
   */
  private async learnCollectRayTargets(x: number, z: number, budgetMs = Infinity) {
    const skip = new Set<THREE.Object3D>([this.playerRoot, this.skyDome.mesh]);
    for (const p of this.people) skip.add(p.obj);
    for (const st of this.strollers) skip.add(st.group);
    const warm = budgetMs !== Infinity;
    const bvh = warm ? await import('three-mesh-bvh') : null;
    const list: THREE.Object3D[] = [];
    const sph = new THREE.Sphere();
    const stack: THREE.Object3D[] = [this.scene];
    const R = 50;
    let slice = performance.now();
    const breathe = async () => {
      if (warm && performance.now() - slice > budgetMs) {
        this.learnSliceMs = Math.max(this.learnSliceMs, performance.now() - slice);
        await new Promise((r) => requestAnimationFrame(() => r(null)));
        slice = performance.now();
      }
    };
    const proxyMat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
    const va = new THREE.Vector3(), vb = new THREE.Vector3(), vc = new THREE.Vector3();
    while (stack.length) {
      if (warm) await breathe();
      const o = stack.pop()!;
      if (!o.visible || skip.has(o) || o.name === 'class-set') continue;
      if ((o as THREE.SkinnedMesh).isSkinnedMesh) continue;
      for (const ch of o.children) stack.push(ch);
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.geometry) continue;
      const mats = Array.isArray(m.material) ? m.material : [m.material];
      if (mats.some((q) => q && q.transparent && q.opacity < 0.95)) continue;
      const g = m.geometry;
      if (!g.boundingSphere) g.computeBoundingSphere();
      if (!g.boundingSphere) continue;
      sph.copy(g.boundingSphere).applyMatrix4(m.matrixWorld);
      if (Math.hypot(sph.center.x - x, sph.center.z - z) - sph.radius > R) continue;
      const pos = g.getAttribute('position');
      const idx = g.index;
      const tris = (idx ? idx.count : pos?.count ?? 0) / 3;
      // 300, not thousands: the combined town has about a thousand meshes near a class, many just under
      // 4,000 triangles and spread wide, and testing those triangle by triangle cost 12 ms a ray
      if (!warm || !pos || tris < 300 || (m as THREE.InstancedMesh).isInstancedMesh) {
        list.push(m);
        continue;
      }
      // a big mesh: keep only its triangles near the class, in world space
      const out: number[] = [];
      const mw = m.matrixWorld;
      for (let t = 0; t < tris; t++) {
        if (warm && (t & 1023) === 0) await breathe();
        const ia = idx ? idx.getX(t * 3) : t * 3, ib = idx ? idx.getX(t * 3 + 1) : t * 3 + 1, ic = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;
        va.fromBufferAttribute(pos, ia).applyMatrix4(mw);
        vb.fromBufferAttribute(pos, ib).applyMatrix4(mw);
        vc.fromBufferAttribute(pos, ic).applyMatrix4(mw);
        const near = (v: THREE.Vector3) => Math.abs(v.x - x) < R && Math.abs(v.z - z) < R;
        if (near(va) || near(vb) || near(vc)) out.push(va.x, va.y, va.z, vb.x, vb.y, vb.z, vc.x, vc.y, vc.z);
      }
      if (!out.length) continue;
      const pg = new THREE.BufferGeometry();
      pg.setAttribute('position', new THREE.Float32BufferAttribute(out, 3));
      const proxy = new THREE.Mesh(pg, proxyMat);
      if (bvh && out.length / 9 > 500) {
        (pg as unknown as { boundsTree: unknown }).boundsTree = new bvh.MeshBVH(pg);
        proxy.raycast = bvh.acceleratedRaycast as unknown as THREE.Mesh['raycast'];
        if (warm) await breathe();
      }
      list.push(proxy);
    }
    this.learnReleaseSight();
    this.learnRayCache = { at: performance.now(), x, z, list };
    return list;
  }
  /** Free the sight-check proxies (after the class). */
  public learnReleaseSight() {
    for (const o of this.learnRayCache?.list ?? []) if (!o.parent) (o as THREE.Mesh).geometry.dispose();
    this.learnRayCache = null;
  }
  /** Longest uninterrupted slice of the last warm-up, in ms (for the class's no-hitch test). */
  public learnSliceMs = 0;
  /** Warm the sight-check mesh list over several frames (call before a burst of sight checks). */
  public async learnPrepareSight(x: number, z: number) {
    this.learnSliceMs = 0;
    const t = performance.now();
    await this.learnCollectRayTargets(x, z, 6);
    if (this.learnSliceMs === 0) this.learnSliceMs = performance.now() - t;
  }
  private learnRayTargets(x: number, z: number) {
    const c = this.learnRayCache;
    // sight lines are a few metres long: meshes within 50 m of a centre serve every query within 30 m (one class)
    if (c && performance.now() - c.at < 60000 && Math.hypot(x - c.x, z - c.z) < 30) return c.list;
    // not warmed: collect in one go (the async function runs synchronously with no budget)
    void this.learnCollectRayTargets(x, z);
    return this.learnRayCache!.list;
  }
  private learnRay = new THREE.Raycaster();
  /** True when nothing solid stands on the line from a to b (the last `endPad` metres are not tested). */
  public learnSightClear(a: { x: number; y: number; z: number }, b: { x: number; y: number; z: number }, endPad = 0.3) {
    const from = new THREE.Vector3(a.x, a.y, a.z);
    const dir = new THREE.Vector3(b.x, b.y, b.z).sub(from);
    const len = dir.length();
    if (len <= endPad) return true;
    this.learnRay.set(from, dir.normalize());
    this.learnRay.near = 0.05;
    this.learnRay.far = len - endPad;
    return this.learnRay.intersectObjects(this.learnRayTargets(a.x, a.z), false).length === 0;
  }
  /** Height above the floor of anything standing at x,z below `h` metres (a bush, bench, planter), or 0. */
  public learnHeadroom(x: number, z: number, h = 1.9) {
    const y0 = this.city.getWalkableFloorY(x, z);
    this.learnRay.set(new THREE.Vector3(x, y0 + h, z), new THREE.Vector3(0, -1, 0));
    this.learnRay.near = 0;
    this.learnRay.far = h - 0.25;
    const hit = this.learnRay.intersectObjects(this.learnRayTargets(x, z), false)[0];
    return hit ? h - hit.distance : 0;
  }

  /** Clear open ground for a prop or the camera: off the road, not inside a building or street furniture. */
  public learnSpotClear(x: number, z: number, pad = 0.5, allowRoad = false) {
    const y = this.city.getWalkableFloorY(x, z);
    return (allowRoad || !this.isRoadAt(x, z)) && y < 1.5 && !this.city.isPointBlocked(x, z, pad);
  }

  /** Put the player at x,z facing a point (the same fields the learn debug hooks use; no camera code). */
  public learnPlacePlayer(x: number, z: number, lookX: number, lookZ: number) {
    if (this.activeVehicle) return false;
    this.playerPos.set(x, this.city.getWalkableFloorY(x, z), z);
    this.playerYaw = Math.atan2(lookX - x, lookZ - z);
    this.camYawOffset = 0;
    this.cameraInitialized = false;
    return true;
  }

  /**
   * A staged camera shot (the teacher's class): after the rig has placed the camera each frame, the
   * camera eases from the rig's pose to this one; null blends back to the rig. The rig itself is unchanged.
   */
  private learnShotState: { pos: THREE.Vector3; quat: THREE.Quaternion; fov: number; t0: number } | null = null;
  public learnShot(shot: { pos: { x: number; y: number; z: number }; look: { x: number; y: number; z: number }; fov?: number } | null) {
    if (!shot) {
      if (this.learnShotState) this.camRig.beginBlend(1100);
      this.learnShotState = null;
      return;
    }
    const pos = new THREE.Vector3(shot.pos.x, shot.pos.y, shot.pos.z);
    const m = new THREE.Matrix4().lookAt(pos, new THREE.Vector3(shot.look.x, shot.look.y, shot.look.z), new THREE.Vector3(0, 1, 0));
    const quat = new THREE.Quaternion().setFromRotationMatrix(m);
    this.learnShotState = { pos, quat, fov: shot.fov ?? this.camera.fov, t0: this.learnShotState?.t0 ?? performance.now() };
  }
  private applyLearnShot() {
    const s = this.learnShotState;
    if (!s) return;
    const k = Math.min(1, (performance.now() - s.t0) / 1100);
    const e = k * k * (3 - 2 * k);
    const cam = this.camera;
    cam.position.lerp(s.pos, e);
    cam.quaternion.slerp(s.quat, e);
    const fov = cam.fov + (s.fov - cam.fov) * e;
    if (Math.abs(fov - cam.fov) > 0.01) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
  }

  /** One scripted walk per person at a time: a newer walk (or a placement) cancels the older one. */
  private learnWalkGen = new WeakMap<object, number>();
  /** Talk markers hidden while their person is walked away from their spot (the teacher's class). */
  private learnHiddenSpots = new Set<object>();

  public learnWalkPerson(spotOrName: string, from: { x: number; z: number } | null, x: number, z: number, endYaw: number): Promise<boolean> {
    const p = this.people.find((q) => q.spot?.spot.id === spotOrName || q.name === spotOrName);
    if (!p) return Promise.resolve(false);
    const gen = (this.learnWalkGen.get(p) ?? 0) + 1;
    this.learnWalkGen.set(p, gen);
    const place = (px: number, pz: number) => {
      const y = this.city.getWalkableFloorY(px, pz);
      p.obj.position.set(px, y, pz);
      if (p.spot) {
        p.spot.position.set(px, y, pz);
        p.spot.marker?.position.set(px, p.spot.marker.position.y, pz);
      }
    };
    if (from) place(from.x, from.z);
    p.obj.visible = true;
    // away from her own spot, her talk marker would float around the street: hide it until placed home
    if (p.spot) this.learnHiddenSpots.add(p.spot);
    const walk = p.clips.walk ? p.mixer.clipAction(p.clips.walk) : null;
    if (walk) {
      walk.reset().setEffectiveWeight(1).play();
      p.base.crossFadeTo(walk, 0.25, false);
    }
    const speed = 1.25;
    let last = performance.now();
    return new Promise((resolve) => {
      const step = () => {
        if (this.learnWalkGen.get(p) !== gen) {
          // superseded: the newer walk or placement owns her (and her clips) now
          resolve(false);
          return;
        }
        const now = performance.now();
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const dx = x - p.obj.position.x;
        const dz = z - p.obj.position.z;
        const d = Math.hypot(dx, dz);
        if (d < 0.05) {
          place(x, z);
          p.homeX = x;
          p.homeZ = z;
          p.homeYaw = endYaw;
          p.faceYaw = null;
          if (walk) {
            p.base.reset().play();
            walk.crossFadeTo(p.base, 0.3, false);
            setTimeout(() => this.learnWalkGen.get(p) === gen && walk.stop(), 400);
          }
          resolve(true);
          return;
        }
        const k = Math.min(d, speed * dt) / d;
        place(p.obj.position.x + dx * k, p.obj.position.z + dz * k);
        p.homeYaw = Math.atan2(dx, dz);
        p.faceYaw = null;
        p.homeX = p.obj.position.x;
        p.homeZ = p.obj.position.z;
        requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
  }

  /** Put a person back where they belong (after a scripted walk), facing `yaw`. */
  public learnPlacePerson(spotOrName: string, x: number, z: number, yaw: number) {
    const p = this.people.find((q) => q.spot?.spot.id === spotOrName || q.name === spotOrName);
    if (!p) return false;
    this.learnWalkGen.set(p, (this.learnWalkGen.get(p) ?? 0) + 1); // stops any scripted walk
    if (p.spot) this.learnHiddenSpots.delete(p.spot);
    if (p.clips.walk) {
      const walk = p.mixer.clipAction(p.clips.walk);
      if (walk.isRunning() && walk.getEffectiveWeight() > 0) {
        p.base.reset().play();
        walk.crossFadeTo(p.base, 0.2, false);
        setTimeout(() => walk.stop(), 300);
      }
    }
    const y = this.city.getWalkableFloorY(x, z);
    p.obj.position.set(x, y, z);
    p.obj.rotation.y = yaw;
    p.homeX = x;
    p.homeZ = z;
    p.homeYaw = yaw;
    if (p.spot) {
      p.spot.position.set(x, y, z);
      p.spot.marker?.position.set(x, p.spot.marker.position.y, z);
    }
    return true;
  }

  /** The scene, for learning props (the teacher's desk and whiteboard). Add to it; never remove others. */
  public learnScene() {
    return this.scene;
  }

  /** Ground height at a point (read-only; for world-anchored UI and props). */
  public learnFloorY(x: number, z: number) {
    return this.floorY(x, z);
  }

  /** Project a world point to CSS pixels (for world-anchored HUD bubbles). */
  public learnProject(x: number, y: number, z: number) {
    const v = this._learnV.set(x, y, z).project(this.camera);
    const el = this.renderer.getSize(this._cssSize);
    return {
      x: ((v.x + 1) / 2) * el.x,
      y: ((1 - v.y) / 2) * el.y,
      visible: v.z > -1 && v.z < 1 && v.x > -1.05 && v.x < 1.05 && v.y > -1.05 && v.y < 1.05,
    };
  }

  /** A person reacts to the player: wave back, turn their back on you, or laugh at you. */
  public learnReact(target: number | string, mood: 'wave' | 'snub' | 'laugh', ms = 2600) {
    const p = typeof target === 'number' ? this.people[target] : this.people.find((q) => q.spot?.spot.id === target || q.name === target);
    if (!p) return;
    const now = performance.now();
    const src = this.activeVehicle?.vehicleState ? this.activeVehicle.vehicleState.group.position : this.playerPos;
    if (mood === 'snub') {
      if (p.canTurn) {
        p.faceYaw = Math.atan2(p.obj.position.x - src.x, p.obj.position.z - src.z);
        p.faceUntil = now + ms;
      }
      this.startReact(p, Math.min(ms, 2200), 'talk');
      if (p.stroller) p.stroller.pauseUntil = now + 300;
    } else {
      this.faceTowards(p, src.x, src.z, ms);
      this.startReact(p, ms, 'talk');
      if (p.stroller) p.stroller.pauseUntil = now + ms;
    }
  }

  /** Nearby people turn to look and laugh (a short "shame" moment). Returns their names. */
  public learnCrowdLaugh(radius = 14, n = 3) {
    const near = this.learnPeopleNear(radius, n + 2).filter((q) => q.d > 0.5).slice(0, n);
    near.forEach((q) => this.learnReact(q.i, 'laugh', 2600));
    return near.map((q) => q.name);
  }

  /** The car stalls: dead stop. */
  public learnStallCar() {
    const vs = this.activeVehicle?.vehicleState;
    if (vs) vs.speed = 0;
  }

  // ---------------------------------------------------------------- side missions (src/missions)
  private follower: FollowState | null = null;

  /** Side missions: the named local at spot `spotId` walks after the player (null lets them go). */
  public missionFollow(spotId: string | null) {
    if (this.follower) releaseFollower(this.follower);
    this.follower = null;
    if (!spotId) return true;
    const p = this.people.find((q) => q.spot?.spot.id === spotId);
    if (!p) return false;
    this.follower = startFollower(p);
    return true;
  }

  /** Side missions: police cars within r metres of the player (or the player's car). */
  public missionPoliceNear(r: number) {
    const src = this.activeVehicle?.vehicleState ? this.activeVehicle.vehicleState.group.position : this.playerPos;
    return this.chaos ? this.chaos.policeNear(src.x, src.z, r) : false;
  }

  /** Side missions: the police take an interest in you (wanted stars, as in play). */
  public missionWanted(stars: number, why: string) {
    this.chaos?.addStars(Math.max(0, stars - progression.stars), why);
    return progression.stars;
  }

  // ---------------------------------------------------------------- the 红乐 storyline (src/story)
  /** The scene, for the storyline's few props (satay grills, lanterns, signs, crates). */
  public storyScene() {
    return this.scene;
  }

  /** Walking height at a point (rooms, Maxwell's raised floor, kerbs). */
  public storyGroundY(x: number, z: number) {
    return this.city.getWalkableFloorY(x, z);
  }

  /** Move a named local (an npc spot) to a new place, e.g. 红乐 turning up where the next scene is. */
  public storyPlaceNpc(spotId: string, x: number, z: number, yaw?: number) {
    const inst = this.spots.find((s) => s.spot.id === spotId);
    if (!inst) return false;
    const y = this.city.getWalkableFloorY(x, z);
    inst.position.set(x, y, z);
    inst.marker?.position.set(x, inst.marker.position.y, z);
    const p = this.people.find((q) => q.spot?.spot.id === spotId);
    if (p) {
      p.obj.position.set(x, y, z);
      if (yaw !== undefined) p.obj.rotation.y = yaw;
    }
    return true;
  }

  /**
   * Spawn clearance: the nearest point to (x, z) with nobody standing within r metres (people, spot NPCs,
   * walk-ups). Story jumps, mission starts and meeting spots put the player here, never inside a person.
   * Tries rings of 8 directions out to 4 m; falls back to the point itself.
   */
  public storyClearPoint(x: number, z: number, r = 1.2): { x: number; z: number } {
    const free = (px: number, pz: number) => this.people.every((q) => Math.hypot(q.obj.position.x - px, q.obj.position.z - pz) >= r);
    if (free(x, z)) return { x, z };
    for (let ring = 0.6; ring <= 4.01; ring += 0.6)
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        const px = x + Math.cos(a) * ring;
        const pz = z + Math.sin(a) * ring;
        if (free(px, pz)) return { x: px, z: pz };
      }
    return { x, z };
  }

  /** Tests: where everyone is standing (spawn-clearance assertions). */
  public storyPeopleXZ() {
    return this.people.map((q) => ({ x: q.obj.position.x, z: q.obj.position.z, id: q.spot?.spot.id ?? null }));
  }

  /** A parked vehicle spot's mesh (the van gets its stencil). */
  public storySpotMesh(id: string): THREE.Object3D | null {
    return this.spots.find((s) => s.spot.id === id)?.mesh ?? null;
  }

  /** Tests and the debug hook: move the car you are driving (stopped) to a point. */
  /** Driving right now (the story's room guard moves the car, not just you). */
  public storyIsDriving() {
    return Boolean(this.activeVehicle);
  }

  public storyWarpVehicle(x: number, z: number, heading?: number) {
    const vs = this.activeVehicle?.vehicleState;
    if (!vs) return false;
    // the ground at the new spot (not the old height: a car lifted into a room must come back down)
    vs.group.position.set(x, this.city.getWalkableFloorY(x, z), z);
    if (heading !== undefined) {
      vs.heading = heading;
      vs.group.rotation.y = heading;
    }
    vs.speed = 0;
    this.playerPos.set(x, this.playerPos.y, z);
    return true;
  }

  /** Heading of the car being driven (radians, + = turning left), or null on foot. */
  public learnCarHeading(): number | null {
    return this.activeVehicle?.vehicleState ? this.activeVehicle.vehicleState.heading : null;
  }
}
