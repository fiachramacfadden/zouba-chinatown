// Switch and engine glue for the crowd director (heroCrowd). Opt-in: ?heroCrowd=1 or localStorage['zb.heroCrowd']
// = '1'; with it off the old street walkers run as before and nothing here is built.
//
// The engine hands in its own person factory (the same Rocketbox bodies, looks, props and reactions as everyone
// else); this module turns the director's spawn requests into people and back.
import * as THREE from 'three';
import { FeetShadows } from './feetShadows';
import { CrowdDirector, type CrowdBody, type CrowdHost, type CrowdRoad, type SpawnReq } from './crowdDirector';
import { FarCrowd } from './farCrowd';
import { makeBodyFadeable } from './fade';
import { buildStools, crowdSpots, type StallFront } from './crowdSpots';
import { BUDGETS, crowdClock, rng, type DayKind, type Who } from './crowdPlan';
import { dressRbAttire } from '../rbAttire';
import { umbrellaWeather } from '../peopleLook';
import { RB_POOL, headOf } from '../crowdCatalog';
import type { Archetype, Look, LookRole, RbMakeOpts } from '../peopleLook';
import { lowTierNow } from '../objects/switch';

export function heroCrowdOn(): boolean {
  if (typeof location === 'undefined') return false;
  const q = new URLSearchParams(location.search).get('heroCrowd');
  if (q === '1') return true;
  if (q === '0') return false;
  try {
    const ls = localStorage.getItem('zb.heroCrowd');
    if (ls !== null) return ls === '1';
    return !lowTierNow(); // on by default above the low tier
  } catch {
    return false;
  }
}

interface Human {
  model: THREE.Object3D;
  mixer: THREE.AnimationMixer;
  clips: { idle: THREE.AnimationClip; walk: THREE.AnimationClip; talk: THREE.AnimationClip };
  look: Look | null;
  hip: number;
  child: boolean;
}

export interface HeroCrowdEnv {
  scene: THREE.Scene;
  tier: string;
  night(): boolean;
  roads: CrowdRoad[];
  blocked(x: number, z: number, r: number): boolean;
  floorY(x: number, z: number): number;
  player(): { x: number; z: number } | null;
  make(female: boolean, v: number, role: LookRole, look: Look | undefined, mo: RbMakeOpts): Human;
  pickLook(female: boolean, v: number, role: LookRole): Look;
  softShadow(w: number): THREE.Mesh;
  walkSpeed(h: Human): number;
  add(h: Human, root: THREE.Object3D, clip: THREE.AnimationClip, kind: 'stroller' | 'standing' | 'chat' | 'diner', female: boolean, extra: object): CrowdBody['person'];
  seat(root: THREE.Object3D, x: number, y: number, z: number, heading: number): void;
  park(person: unknown, root: THREE.Object3D, mixer: THREE.AnimationMixer, readd: boolean): void;
  unpark(person: unknown, root: THREE.Object3D, model: THREE.Object3D, look: Look | null, walking: boolean): void;
}

export interface HeroCrowd {
  director: CrowdDirector;
  far: FarCrowd;
  stools: THREE.InstancedMesh | null;
  update(dt: number, camera: THREE.Camera, opts: { nearDist?: number; driving?: boolean }): void;
  setClock(hour: number, day: DayKind, wet?: number): void;
  stats(): Record<string, unknown>;
}

type Body = CrowdBody & { model: THREE.Object3D; look: Look | null };

function archetypeFor(who: Who, female: boolean, r: () => number): Archetype | null {
  switch (who) {
    case 'tourist': {
      // visitors are mostly from the region (M: Singapore Tourism Board arrivals 2024: mainland China, Indonesia,
      // India, Malaysia, Australia, Japan and Korea lead; Pagoda 2025 and 2026 photos show East Asian, South Asian
      // and Western visitors): East Asian-looking 40%, Indian 8%, Western, African and mixed the rest
      const u = r();
      if (u < 0.4) return female ? 'youngF' : 'youngM';
      if (u < 0.48) return female ? 'indianF' : 'indianM';
      return female ? 'touristF' : 'tourist';
    }
    case 'elder':
      return female ? 'auntie' : 'uncle';
    case 'office':
      return female ? 'officeF' : 'office';
    case 'worker': {
      const u = r();
      return female ? 'youngF' : u < 0.5 ? 'youngM' : u < 0.75 ? 'malayM' : 'indianM';
    }
    case 'local': {
      // residents and visitors from elsewhere in Singapore (M: Census 2020 Outram planning area is about three
      // quarters Chinese; Malay and Indian Singaporeans visit and work here)
      const u = r();
      if (u < 0.72) return female ? 'youngF' : 'youngM';
      if (u < 0.86) return female ? 'malayF' : 'malayM';
      return female ? 'indianF' : 'indianM';
    }
    default:
      return null;
  }
}

export async function startHeroCrowd(env: HeroCrowdEnv): Promise<HeroCrowd> {
  const tier = env.tier === 'low' || env.tier === 'high' ? env.tier : 'medium';
  umbrellaWeather.on = true;
  const budget = BUDGETS[tier];
  const stalls = ((window as unknown as { __pagodaStalls?: StallFront[] }).__pagodaStalls ?? []) as StallFront[];
  const { spots, stools } = crowdSpots(stalls, env.blocked);
  const stoolMesh = buildStools(stools, env.floorY);
  if (stoolMesh) env.scene.add(stoolMesh);
  const feet = new FeetShadows(budget.near);
  env.scene.add(feet.mesh);

  const host: CrowdHost = {
    spawn(q: SpawnReq): CrowdBody | null {
      const r = rng(q.seed);
      const v = 1 + (q.seed % 9973);
      let h: Human;
      if (q.mode === 'keeper') {
        // shop staff in the doorway: an everyday body in plain clothes, hands free (attire marks them as staff)
        h = env.make(q.female, v, 'cook', undefined, { avoidFaces: q.avoidFaces, at: { x: q.x, z: q.z }, attire: {} });
      } else if (q.who === 'child') {
        const pm = q.parent ? findModel(q.parent.root) : null;
        const eth = pm ? RB_POOL.find((b) => b.name === pm.userData.rocketbox)?.eth : undefined;
        h = env.make(q.female, v, 'ped', undefined, { avoidFaces: q.avoidFaces, at: { x: q.x, z: q.z }, child: true, eth });
      } else {
        const arch = archetypeFor(q.who, q.female, r);
        const look = arch ? { ...env.pickLook(q.female, v, 'ped'), archetype: arch } : undefined;
        // about half the workers on the street are food-delivery riders on foot to a shop (box on the back)
        h = env.make(q.female, v, 'ped', look, { avoidFaces: q.avoidFaces, at: { x: q.x, z: q.z }, keepArchetype: !!look, delivery: q.who === 'worker' && !q.female && r() < 0.55 });
      }
      if (q.cap && !h.child && q.mode !== 'keeper' && q.mode !== 'sit') {
        const name = h.model.userData.rocketbox as string;
        dressRbAttire(h.model, name, { cap: q.cap }, !!h.look?.female);
      }
      const female = !!h.look?.female;
      let root: THREE.Object3D;
      let person: CrowdBody['person'];
      const y = env.floorY(q.x, q.z);
      const y0 = y > -0.5 ? y : 0.12;
      if (q.mode === 'walk') {
        const g = new THREE.Group();
        g.add(h.model);
        const sh = env.softShadow(h.child ? 0.65 : 0.95);
        sh.position.y = 0.015;
        g.add(sh);
        g.position.set(q.x, y0, q.z);
        g.rotation.y = q.yaw;
        env.scene.add(g);
        h.mixer.clipAction(h.clips.walk).play();
        h.mixer.update(r() * 2);
        root = g;
        person = env.add(h, g, h.clips.walk, 'stroller', female, { stroller: { pauseUntil: 0 } });
      } else if (q.mode === 'sit') {
        // the engine's seat fit poses thighs and shins onto a 0.49 m stool; the kopitiam stool is 0.45 m
        h.model.userData.zbTablePose = true; // no table: arms stay with the idle clip (no eating mime)
        h.model.position.set(q.x, y0 + 0.45 - h.hip, q.z);
        h.model.rotation.y = q.yaw;
        env.scene.add(h.model);
        h.mixer.clipAction(h.clips.idle).play();
        h.mixer.update(r() * 3);
        env.seat(h.model, q.x, y0 + (0.45 - 0.49), q.z, q.yaw);
        root = h.model;
        person = env.add(h, root, h.clips.idle, 'diner', female, {});
      } else {
        const clip = q.mode === 'chat' && r() < 0.5 ? h.clips.talk : h.clips.idle;
        h.model.position.set(q.x, y0, q.z);
        h.model.rotation.y = q.yaw;
        const sh = env.softShadow(0.95);
        sh.position.y = 0.03;
        h.model.add(sh);
        env.scene.add(h.model);
        h.mixer.clipAction(clip).play();
        h.mixer.update(r() * 3);
        root = h.model;
        person = env.add(h, root, clip, q.mode === 'chat' ? 'chat' : 'standing', female, {});
      }
      const pm = findModel(root);
      const body: Body = {
        root, mixer: h.mixer, person, clips: h.clips, walkSpeed: q.mode === 'walk' ? env.walkSpeed(h) : 1.3,
        mode: q.mode, who: q.who, female, child: h.child, pose: q.mode === 'walk' ? 'walk' : 'idle',
        eth: pm ? RB_POOL.find((b) => b.name === pm.userData.rocketbox)?.eth : undefined,
        face: pm ? headOf(pm.userData.rocketbox as string) : undefined,
        // its own fading materials (textures stay shared): dissolves into and out of the far crowd
        fade: makeBodyFadeable(h.model),
        model: h.model, look: h.look,
      };
      return body;
    },
    despawn(b: CrowdBody) {
      env.park(b.person, b.root, b.mixer, false);
      b.mixer.stopAllAction();
      b.mixer.uncacheRoot(b.root);
      b.root.traverse((o: any) => {
        if (o.isSkinnedMesh) o.skeleton?.dispose();
      });
    },
    park(b: CrowdBody) {
      env.park(b.person, b.root, b.mixer, true);
    },
    unpark(b: CrowdBody) {
      const bb = b as Body;
      env.unpark(b.person, b.root, bb.model, bb.look, b.mode === 'walk');
    },
    floorY: env.floorY,
    blocked: env.blocked,
    player: env.player,
  };

  const director = new CrowdDirector(host, env.roads, spots, tier);
  // diagnostics for the frame-match tools (who stands where): window.__zbCrowdDirector
  (window as unknown as { __zbCrowdDirector?: CrowdDirector }).__zbCrowdDirector = director;
  const far = new FarCrowd(env.scene, budget.farFrames, budget.far, env.floorY);
  director.far = far;
  // far crowd looks: real crowd people baked through their walk cycle
  // (who and sex in the order the crowd needs them most, so each tier covers the commonest kinds first)
  const lookWho: [Who, boolean][] = [['tourist', false], ['local', true], ['elder', true], ['tourist', true], ['local', false], ['office', false], ['elder', false], ['office', true], ['tourist', false], ['local', true], ['worker', false], ['tourist', true]];
  for (let i = 0; i < budget.farLooks; i++) {
    const [who, female] = lookWho[i % lookWho.length];
    const b = host.spawn({ who, female, seed: 7001 + i * 131, mode: 'walk', x: 0, z: 0, yaw: 0 });
    if (!b) continue;
    try {
      far.addLook(b);
    } finally {
      host.despawn(b);
    }
  }

  // for the capture tools' visibility test (tools/crowds/capture.mjs)
  (window as unknown as { __zbTHREE?: typeof THREE }).__zbTHREE = THREE;
  (window as unknown as { __rbInfo?: unknown }).__rbInfo = (name: string) => {
    const b = RB_POOL.find((p) => p.name === name);
    return b ? { head: headOf(b), eth: b.eth, age: b.age, sex: b.sex } : null;
  };
  const explicitClock = new URLSearchParams(location.search).has('clock');
  let night = env.night();
  const clock = crowdClock(location.search, night);
  director.setClock(clock.hour, clock.day);

  return {
    director,
    far,
    stools: stoolMesh,
    update(dt, camera, opts) {
      const n = env.night();
      if (n !== night && !explicitClock) {
        night = n;
        const c = crowdClock(location.search, n);
        director.setClock(c.hour, c.day);
      }
      director.update(dt, camera, opts);
      // diagnostics (frame-match judging without the people): window.__zbHidePeople = metres from the camera
      // within which nobody is drawn (Infinity: the far crowd too)
      const hide = (window as unknown as { __zbHidePeople?: number }).__zbHidePeople;
      if (hide) director.hideWithin(camera.position.x, camera.position.z, hide);
      far.group.visible = !(hide && hide > 1e5);
      feet.begin();
      director.forEachBody((x, y, z, yaw, fade, seated) => feet.add(x, y, z, yaw, fade, seated));
      feet.end();
    },
    setClock(hour, day, wet = 0) {
      director.setClock(hour, day, wet);
    },
    stats() {
      return {
        ...director.stats,
        tier,
        budget,
        farLooks: far.lookCount,
        farVerts: far.verts,
        farMB: +(far.bytes / 1048576).toFixed(1),
        farDrawCalls: far.drawCalls(),
        stools: stools.length,
        spots: spots.length,
      };
    },
  };
}

function findModel(root: THREE.Object3D): THREE.Object3D | null {
  let found: THREE.Object3D | null = null;
  root.traverse((o) => {
    if (!found && o.userData.rocketbox) found = o;
  });
  return found;
}
