// People painted into the shop interiors (the interior-mapped shop windows of every shophouse, see
// facadeKit.interiorMaterial and the shopfrontArt atlases) are cut-outs of the same Rocketbox avatars that
// walk the streets: same looks (pickLook), same clothes, aprons for staff. Once the avatars load, a few
// dozen are posed (standing, behind a counter, seated at a table, eating) and rendered off screen to a
// sprite sheet; the atlas painters then draw from it (drawPersonSprite) and repaint their atlases.
//
// It costs nothing per frame: the people are baked into textures the windows already sample.
import * as THREE from 'three';
import { aimBone } from './body/crowd';
import type { RbAttire } from './rbAttire';
import type { LookRole, RbMakeOpts } from './peopleLook';

export type SpriteKind = 'stand' | 'staff' | 'seat';

interface Cell {
  x: number;
  y: number;
}

/** Sprite cell: 1.0 m x 2.0 m of world at SPPM pixels per metre; the floor is FLOOR_PX up from the bottom. */
const SPPM = 160;
const CW = SPPM * 1.0, CH = SPPM * 2.0;
const FLOOR_PX = Math.round(SPPM * 0.04);
const SS = 2; // supersampling
/** Seated sprites: the hips sit this far (m) behind the cell centre. */
export const SEAT_BACK = 0.2;

let sheet: HTMLCanvasElement | null = null;
const cells: Record<SpriteKind, Cell[]> = { stand: [], staff: [], seat: [] };
const listeners: (() => void)[] = [];

export function peopleSpritesReady() {
  return sheet !== null;
}

/** Called (once) when the sprites are in; if they already are, straight away. */
export function onPeopleSprites(fn: () => void) {
  if (sheet) fn();
  else listeners.push(fn);
}

function h1(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * Draw a person with their feet on `yFloor` (canvas px) centred on x, at `ppm` canvas pixels per metre.
 * `clipY`: nothing below it is drawn (someone behind a counter). `flip` mirrors (seated diners face +x).
 * Returns false (draws nothing) until the sprites are baked.
 */
export function drawPersonSprite(
  ctx: CanvasRenderingContext2D,
  kind: SpriteKind,
  x: number,
  yFloor: number,
  ppm: number,
  seed: number,
  opts: { clipY?: number; flip?: boolean } = {},
): boolean {
  if (!sheet) return false;
  const list = cells[kind].length ? cells[kind] : cells.stand;
  if (!list.length) return false;
  const c = list[Math.floor(h1(seed) * list.length) % list.length];
  const k = ppm / SPPM;
  const w = CW * k, h = CH * k;
  ctx.save();
  if (opts.clipY !== undefined) {
    ctx.beginPath();
    ctx.rect(x - w, yFloor - h - 10, w * 2, opts.clipY - (yFloor - h - 10));
    ctx.clip();
  }
  ctx.translate(x, yFloor + FLOOR_PX * k);
  if (opts.flip) ctx.scale(-1, 1);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sheet, c.x, c.y, CW, CH, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}

type MakeHuman = (
  female: boolean,
  variant: number,
  role?: LookRole,
  forced?: undefined,
  mo?: RbMakeOpts,
) => { model: THREE.Object3D; mixer: THREE.AnimationMixer; clips: { idle: THREE.AnimationClip; talk: THREE.AnimationClip }; hip: number };

interface Spec {
  kind: SpriteKind;
  female: boolean;
  v: number;
  role: LookRole;
  attire?: RbAttire;
  yaw: number;
  talk?: boolean;
  eat?: boolean;
}

/** Who gets baked: a Chinatown mix (pickLook weights the variants: mostly Chinese, Malay, Indian, tourists). */
function specs(): Spec[] {
  const S: Spec[] = [];
  // customers / browsers standing in shops, three-quarter views either way
  for (let i = 0; i < 16; i++) S.push({ kind: 'stand', female: i % 3 !== 1, v: 501 + i * 7, role: 'ped', yaw: (i % 2 ? 1 : -1) * (0.3 + h1(i) * 0.5), talk: i % 4 === 3 });
  // staff behind counters: aprons, uniform tees, a few in their own clothes
  const APRONS = ['#f2efe8', '#1c1c1c', '#1f4f8a', '#6e1c27', '#2e6b45'];
  for (let i = 0; i < 12; i++) {
    const attire: RbAttire | undefined = i % 4 === 3 ? undefined : i % 4 === 2 ? { shirt: ['#eeece6', '#b3202a', '#1f3a5f'][i % 3] } : { apron: APRONS[i % APRONS.length], shirt: i % 2 ? '#eeece6' : undefined };
    S.push({ kind: 'staff', female: i % 2 === 0, v: 701 + i * 5, role: attire ? 'cook' : 'ped', attire, yaw: (h1(i + 40) - 0.5) * 0.5, talk: i % 3 === 0 });
  }
  // seated diners, side on (facing +x), some eating
  for (let i = 0; i < 14; i++) S.push({ kind: 'seat', female: i % 2 === 1, v: 901 + i * 11, role: 'diner', yaw: Math.PI / 2 - 0.25 + h1(i + 80) * 0.2, eat: i % 3 === 0 });
  return S;
}

const _d = new THREE.Vector3();

/** Seated at a table: thighs forward, shins down, forearms on the table (or a spoon to the mouth). */
function sitPose(model: THREE.Object3D, yaw: number, eat: boolean) {
  const bones: Record<string, THREE.Object3D> = {};
  model.traverse((o) => {
    if ((o as THREE.Bone).isBone) bones[o.name] = o;
  });
  const fx = Math.sin(yaw), fz = Math.cos(yaw);
  const rx = -Math.cos(yaw), rz = Math.sin(yaw); // the person's right
  model.updateMatrixWorld(true);
  const aim = (n: string, x: number, y: number, z: number) => aimBone(bones[n], _d.set(x, y, z).normalize(), 1);
  aim('LeftUpLeg', fx - rx * 0.08, -0.12, fz - rz * 0.08);
  aim('LeftLeg', fx * 0.1, -1, fz * 0.1);
  aim('RightUpLeg', fx + rx * 0.08, -0.12, fz + rz * 0.08);
  aim('RightLeg', fx * 0.1, -1, fz * 0.1);
  aim('LeftArm', fx * 0.3 - rx * 0.1, -0.95, fz * 0.3 - rz * 0.1);
  aim('LeftForeArm', fx + rx * 0.45, -0.12, fz + rz * 0.45);
  if (eat) {
    aim('RightArm', fx * 0.55 + rx * 0.1, -0.7, fz * 0.55 + rz * 0.1);
    aim('RightForeArm', fx * 0.15 - rx * 0.4, 1, fz * 0.15 - rz * 0.4);
  } else {
    aim('RightArm', fx * 0.3 + rx * 0.1, -0.95, fz * 0.3 + rz * 0.1);
    aim('RightForeArm', fx - rx * 0.45, -0.12, fz - rz * 0.45);
  }
}

function srgb(c: number) {
  c = c <= 0 ? 0 : c >= 1 ? 1 : c;
  return c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;
}

/**
 * Bake the sprite sheet with the game's renderer (off screen, its own scene and lights), then tell the
 * atlas painters. Spread over a few frames so loading does not hitch.
 */
export async function bakePeopleSprites(renderer: THREE.WebGLRenderer, makeHuman: MakeHuman, untrack: (m: THREE.Object3D) => void) {
  if (sheet) return;
  const t0 = performance.now();
  let busy = 0; // main-thread time spent baking (frames are let through in between)
  let mark = t0;
  const list = specs();
  const cols = 12;
  const rows = Math.ceil(list.length / cols);
  const out = document.createElement('canvas');
  out.width = cols * CW;
  out.height = rows * CH;
  const octx = out.getContext('2d')!;
  const tmp = document.createElement('canvas');
  tmp.width = CW * SS;
  tmp.height = CH * SS;
  const tctx = tmp.getContext('2d')!;
  const img = tctx.createImageData(tmp.width, tmp.height);

  const scene = new THREE.Scene();
  // a shop's light: soft and overhead-ish, a little warm, from in front of the person
  scene.add(new THREE.HemisphereLight('#fffaf0', '#6b5a4c', 1.5));
  const key = new THREE.DirectionalLight('#fff3e2', 2.2);
  key.position.set(0.6, 2.2, 2.5);
  scene.add(key);
  const fill = new THREE.DirectionalLight('#dfe8ff', 0.6);
  fill.position.set(-1.5, 1.0, 1.0);
  scene.add(fill);
  const cam = new THREE.OrthographicCamera(-0.5, 0.5, 2.0 - FLOOR_PX / SPPM, -FLOOR_PX / SPPM, 0.1, 20);
  cam.position.set(0, 0, 6); // looking down -z at the person's front
  const rt = new THREE.WebGLRenderTarget(CW * SS, CH * SS, { type: THREE.FloatType, depthBuffer: true });
  const px = new Float32Array(CW * SS * CH * SS * 4);

  const prevTarget = renderer.getRenderTarget();
  const prevClear = renderer.getClearColor(new THREE.Color());
  const prevAlpha = renderer.getClearAlpha();

  for (let i = 0; i < list.length; i++) {
    const s = list[i];
    let h: ReturnType<MakeHuman>;
    try {
      h = makeHuman(s.female, s.v, s.role, undefined, { attire: s.attire });
    } catch (e) {
      console.warn('people sprite', e);
      continue;
    }
    const m = h.model;
    untrack(m);
    m.rotation.y = s.yaw;
    // seated people sit back in the cell (hips at -SEAT_BACK) so the knees and arms reaching for the table fit
    if (s.kind === 'seat') m.position.set(-SEAT_BACK, 0.46 - h.hip, 0);
    scene.add(m);
    const act = h.mixer.clipAction(s.talk ? h.clips.talk : h.clips.idle);
    act.play();
    h.mixer.update(0.4 + h1(s.v) * 2.5);
    m.updateMatrixWorld(true);
    if (s.kind === 'seat') sitPose(m, s.yaw, Boolean(s.eat));
    m.traverse((o) => {
      const mm = o as THREE.SkinnedMesh;
      if (mm.isSkinnedMesh) mm.skeleton.update();
    });

    renderer.setRenderTarget(rt);
    renderer.setClearColor(0x000000, 0);
    renderer.clear(true, true, false);
    renderer.render(scene, cam);
    renderer.readRenderTargetPixels(rt, 0, 0, CW * SS, CH * SS, px);
    renderer.setRenderTarget(prevTarget);
    renderer.setClearColor(prevClear, prevAlpha);
    scene.remove(m);
    h.mixer.stopAllAction();

    // linear float, bottom row first -> sRGB bytes, top row first (straight alpha)
    const W = CW * SS, H = CH * SS, d = img.data;
    for (let y = 0; y < H; y++) {
      const src = (H - 1 - y) * W * 4, dst = y * W * 4;
      for (let x = 0; x < W * 4; x += 4) {
        const a = Math.min(1, px[src + x + 3]);
        const inv = a > 1e-4 ? 1 / a : 0; // the render premultiplies nothing, but edges blend with the clear colour
        d[dst + x] = srgb(px[src + x] * inv) * 255;
        d[dst + x + 1] = srgb(px[src + x + 1] * inv) * 255;
        d[dst + x + 2] = srgb(px[src + x + 2] * inv) * 255;
        d[dst + x + 3] = a * 255;
      }
    }
    tctx.putImageData(img, 0, 0);
    const cx = (i % cols) * CW, cy = Math.floor(i / cols) * CH;
    octx.imageSmoothingEnabled = true;
    octx.imageSmoothingQuality = 'high';
    octx.drawImage(tmp, 0, 0, tmp.width, tmp.height, cx, cy, CW, CH);
    cells[s.kind].push({ x: cx, y: cy });
    // let a frame through every few people
    if (i % 2 === 1) {
      busy += performance.now() - mark;
      await new Promise((r) => requestAnimationFrame(() => r(null)));
      mark = performance.now();
    }
  }
  busy += performance.now() - mark;
  rt.dispose();
  sheet = out;
  (window as { __zbPeopleSheet?: HTMLCanvasElement }).__zbPeopleSheet = out;
  const paints: number[] = [];
  for (const fn of listeners.splice(0)) {
    const p0 = performance.now();
    try {
      fn();
    } catch (e) {
      console.warn('people sprite repaint', e);
    }
    paints.push(Math.round(performance.now() - p0));
    await new Promise((r) => requestAnimationFrame(() => r(null)));
  }
  console.info(`[people sprites] ${list.length} baked in ${Math.round(busy)} ms main thread (${Math.round(performance.now() - t0)} ms wall); atlas repaints ${paints.join(' / ')} ms`);
}
