// The atmosphere: rain and what it leaves, the air, and the night's small lights (opt-in: ?atmo=1).
//
//   state.ts    rain rate, film, soak and puddle level, overcast: shared uniforms with their own time constants
//   shading.ts  per-material wet response, ripples, extinction fog (shader chunks, installed by worldAO.ts)
//   rain.ts     falling streaks, splashes, eave drips (3 instanced draws)
//   lights.ts   stall bulbs and lit signs baked into the night field and glow map; bulb cards, halos, lamp
//               cones and headlamp beams in wet air (4 instanced draws)
//   steam.ts    wisps from cooking and off the sunlit wet road (1 instanced draw)
//
// What it reuses rather than duplicates: the world height field (cover over the five-foot ways), the night light
// field and the glow map (worldAO.ts), the shop rooms' spill (shopRooms/roomLight.ts), the lamp haze
// (lampHaze.ts), the screen-space reflection pass (renderPipeline.ts, am-realism), the eye adaptation, and the
// camera and grade of the post stage. The hero ground keeps its own wet model (fed by the film value here).
//
// URL: ?atmo=1 on; ?rain=0..1 pins the rain rate; ?wet=0..1 pins film, soak and puddles; ?weather=rain etc.
// (env/liveWeather.ts) drive it like live NEA weather; ?atmoDry=k speeds up drying. Console: window.__atmo.
import * as THREE from 'three';
import { getLiveWeather } from '../env/liveWeather';
import { glowTexture, hallFrame, hallSize, nightParams, nightTexture, waoTexture } from '../worldAO';
import { setLampHazeNight } from '../lampHaze';
import { DAY_HAZE } from '../renderPipeline';
import { atmoP, atmoQ, atmoR, pinRainRate, pinWetness, setWetState, stepWeather } from './state';
import { Rain, type FieldRefs } from './rain';
import { atmoNightSources, NightCards, stallBulbs, type GlowPt, type LampSpot, type SignFront, type StallSpot } from './lights';
import { Steam, type SteamSource } from './steam';
import { atmoEnabled, type AtmoTier } from './switch';
import type { NightLight } from '../worldAO';

export { atmoEnabled };

export interface AtmoHost {
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  camera: () => THREE.PerspectiveCamera;
  tier: () => AtmoTier;
  night: () => boolean;
  dusk: () => boolean;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  /** the pipeline (sky material, reflection switch) */
  pipeline: { ssrWet: boolean; applyPassToggles(): void; setExposureK(k: number): void };
  /** headlamps of moving and parked vehicles near the camera, world position and direction */
  headlamps: () => { p: THREE.Vector3; d: THREE.Vector3 }[];
}

/** fog colour in rain: by day the grey-white of a rain veil (photos: sky 215 to 247, far facades lift towards it); at
 * night the warm grey of wet air holding the street's light */
const DAY_RAIN_FOG = new THREE.Color('#b8bdc1');
const NIGHT_RAIN_FOG = new THREE.Color('#3b3631');
const RAIN_SKY = new THREE.Color('#d9dcdd');
const BOX = { x0: -672, z0: -533, size: 1200, hmax: 64, nightScale: 4 };

/** Tracks a value the engine also writes (on a time-of-day change): scales the engine's own value, never compounds. */
class Scaled {
  private base: number | null = null;
  private last: number | null = null;
  constructor(private get: () => number, private set: (v: number) => void) {}
  apply(k: number) {
    const cur = this.get();
    if (this.last === null || Math.abs(cur - this.last) > 1e-6) this.base = cur;
    const v = (this.base ?? cur) * k;
    this.set(v);
    this.last = v;
  }
}

class Atmosphere {
  private host: AtmoHost | null = null;
  private rain: Rain | null = null;
  private cards: NightCards | null = null;
  private steam: Steam | null = null;
  private refs: FieldRefs = { wao: waoTexture, night: nightTexture, glow: glowTexture, nightP: nightParams, box: BOX };
  private stalls: StallSpot[] = [];
  private signs: SignFront[] = [];
  private lamps: LampSpot[] = [];
  private sky = new THREE.Color();
  private fogBase = new THREE.Color();
  private fogC = new THREE.Color();
  private v2 = new THREE.Vector2();
  private fogLast = new THREE.Color(-1, -1, -1);
  private sun: Scaled | null = null;
  private hemi: Scaled | null = null;
  private env: Scaled | null = null;
  private hazeAmt = -1;
  private hazeNight = false;
  private t = 0;
  private frameMs = 0;
  private wetPinned = false;
  readonly on = atmoEnabled();

  constructor() {
    if (!this.on || typeof location === 'undefined') return;
    const q = new URLSearchParams(location.search);
    if (q.has('rain')) pinRainRate(Math.min(1, Number(q.get('rain')) || 0));
    if (q.has('wet')) {
      pinWetness(Math.min(1, Number(q.get('wet')) || 0));
      this.wetPinned = true;
    }
  }

  /** sources for the night bake (called from GameEngine.bakeWorldAO; empty when off) */
  sources(stalls: StallSpot[], signs: SignFront[], lamps: LampSpot[]): { bake: NightLight[]; glow: GlowPt[] } {
    if (!this.on) return { bake: [], glow: [] };
    this.stalls = stalls;
    this.signs = signs;
    this.lamps = lamps;
    return atmoNightSources(stalls, signs, lamps);
  }

  /** once the world and its fields are baked */
  start(host: AtmoHost, steamSrc: SteamSource[]) {
    if (!this.on || this.host) return;
    this.host = host;
    this.rain = new Rain(this.refs);
    this.cards = new NightCards(stallBulbs(this.stalls), this.lamps);
    this.steam = new Steam(this.refs);
    this.steam.setSources(steamSrc);
    host.scene.add(this.rain.group, this.cards.group, this.steam.mesh);
    this.sun = new Scaled(() => host.sun.intensity, (v) => (host.sun.intensity = v));
    this.hemi = new Scaled(() => host.hemi.intensity, (v) => (host.hemi.intensity = v));
    this.env = new Scaled(() => host.scene.environmentIntensity, (v) => (host.scene.environmentIntensity = v));
    (window as any).__atmo = {
      setRain: (r: number | null) => pinRainRate(r),
      setWet: (w: number | null) => pinWetness(w),
      setState: (film: number, soak: number, puddle: number) => setWetState(film, soak, puddle),
      state: () => ({ rain: atmoP.x, film: atmoQ.x, soak: atmoP.w, puddle: atmoP.y, overcast: atmoQ.y }),
      stats: () => this.stats(),
      /** Maxwell hall frame (corner x, z, axis x, z) and size, for placing test cameras */
      hall: () => ({ f: hallFrame.toArray(), s: hallSize.toArray() }),
    };
    console.info('[atmo] on', JSON.stringify(this.stats()));
  }

  stats() {
    return {
      tier: this.host?.tier(),
      state: { rain: +atmoP.x.toFixed(3), film: +atmoQ.x.toFixed(3), soak: +atmoP.w.toFixed(3), puddle: +atmoP.y.toFixed(3), overcast: +atmoQ.y.toFixed(3) },
      rain: this.rain?.stats(),
      cards: this.cards?.stats(),
      steam: this.steam?.count(),
      sources: { stalls: this.stalls.length, signs: this.signs.length, lamps: this.lamps.length },
      cpuMs: +this.frameMs.toFixed(3),
      // instance buffers (allocated at the high tier's size on every tier): rain 14 000, splash 1 600, drips 900
      // x 16 B; bulb cards 2 x stalls x 32 B; cones 40 and beams 24 x 44 B; steam 520 x 32 B. No textures.
      gpuMB: +(((14000 + 1600 + 900) * 16 + this.stalls.length * 64 + 64 * 44 + 520 * 32) / 1048576).toFixed(2),
    };
  }

  /** per frame, before the scene is drawn */
  frame(dt: number) {
    const h = this.host;
    if (!h || !this.rain) return;
    const t0 = performance.now();
    dt = Math.min(dt, 0.25);
    this.t += dt;
    const night = h.night();
    const dusk = h.dusk();
    const tier = h.tier();
    atmoR.x = tier === 'low' ? 0 : tier === 'medium' ? 1 : 2;
    this.rain.setTier(tier);
    this.steam!.setTier(tier);
    stepWeather(dt, { rain: getLiveWeather().rainAmount, night });
    const rain = atmoP.x, oc = atmoQ.y, film = atmoQ.x;
    // the engine's wet value is the film (the hero ground and the night reflections read it)
    nightParams.z = this.wetPinned ? atmoQ.x : film;
    // reflections: medium runs the screen-space pass while the street is wet
    const wet = film > 0.05 || atmoP.y > 0.05;
    if (h.pipeline.ssrWet !== wet) {
      h.pipeline.ssrWet = wet;
      h.pipeline.applyPassToggles();
    }

    // --- air. Extinction sigma (1/m): a humid tropical day sees about 5 to 6 km (sigma 0.00055: a 300 m tower
    // keeps 85 % of its contrast, the far skyline about half), night air holds the city's light; rain at 40 mm/h
    // cuts the view to about 700 m.
    const fog = h.scene.fog as THREE.FogExp2 | null;
    if (fog && (fog as THREE.FogExp2).isFogExp2) {
      if (!fog.color.equals(this.fogLast)) this.fogBase.copy(fog.color);
      const c = this.fogC.copy(this.fogBase).lerp(night || dusk ? NIGHT_RAIN_FOG : DAY_RAIN_FOG, night || dusk ? Math.min(1, rain * 1.4) * 0.8 : oc * 0.85);
      fog.color.copy(c);
      this.fogLast.copy(c);
      fog.density = (night ? 0.0008 : dusk ? 0.0007 : 0.00055) + oc * 0.0004 + rain * 0.0038;
    }
    // overcast: the sun goes, the sky closes to a bright grey, shadows soften (the eye adaptation lifts the rest)
    this.sun!.apply(night || dusk ? 1 : 1 - 0.85 * oc);
    this.hemi!.apply(night || dusk ? 1 : 1 + 1.6 * oc);
    const sm = (h.pipeline as unknown as { skyMat?: THREE.ShaderMaterial | null }).skyMat;
    if (sm) {
      // rain cloud: the photographed sky becomes an even bright grey-white (rain photos: sky luma 215 to 247)
      const u = sm.uniforms;
      u.uVeil.value = 0.08 + oc * 0.9;
      u.uSat.value = 1.0 - oc * 0.9;
      (u.uHaze.value as THREE.Color).copy(DAY_HAZE).lerp(RAIN_SKY, oc);
    }
    // under cloud the open sky is the light: the environment's share rises as the sun's falls
    // Without the sun an open level surface gets about 1.1 against 3.9 (sky 0.6 + sun 3.3, renderPipeline SKY_LIGHT):
    // the cloud itself is bright (the rain photographs' skies are 215-247), so the sky's light more than doubles,
    // and a camera opens up about a stop for the rest (rain photographs: frame luma 118-123, ground 87-125).
    this.env!.apply(night || dusk ? 1 : 1 + 1.6 * oc);
    h.pipeline.setExposureK(night || dusk ? 1 : 1 + 0.55 * oc);
    // humid glow round the lamps: grows with rain
    const humid = Math.min(1, 0.3 + rain * 0.9 + film * 0.1);
    const amt = 0.16 * (1 + humid * 1.6);
    if ((night || dusk) !== this.hazeNight || Math.abs(amt - this.hazeAmt) > 0.01) {
      this.hazeNight = night || dusk;
      this.hazeAmt = amt;
      setLampHazeNight(h.scene, this.hazeNight, amt);
    }

    // light on drops and steam by day: the sky, dimmer and greyer under cloud
    const cam = h.camera();
    if (night) this.sky.setRGB(0.012, 0.012, 0.014);
    else if (dusk) this.sky.setRGB(0.08, 0.09, 0.12);
    else this.sky.setRGB(0.62, 0.64, 0.67).multiplyScalar(1 - 0.35 * oc);
    const size = h.renderer.getDrawingBufferSize(this.v2);
    this.rain.update(cam, this.t, this.sky, night || dusk ? 1 : 0, 2 / Math.max(1, size.y));
    this.cards!.update(cam, this.t, night || dusk ? 1 : 0, humid, rain, night ? h.headlamps() : []);
    this.steam!.update(cam, this.t, this.sky, night || dusk ? 1 : 0, !night && !dusk);
    this.frameMs = this.frameMs * 0.95 + (performance.now() - t0) * 0.05;
  }
}

export const atmosphere = new Atmosphere();
