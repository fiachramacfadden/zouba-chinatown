// Low-poly Singapore Police Force Fast Response Car (a Corolla-style saloon), built procedurally.
// White body, blue/white check band over a red pin stripe, POLICE in dark blue on the doors and
// bonnet, and a red/blue roof light bar. Geometry and materials are shared across the pool.
import * as THREE from 'three';
import { createPlateTexture } from './pbrTextures';

const L = 4.6; // length (z)
const W = 1.78; // width (x)
const WHEEL_R = 0.31;
const AXLE_Z = 1.36;
const SPF_BLUE = '#0d2a6e';

interface Shared {
  body: THREE.BufferGeometry;
  cabin: THREE.BufferGeometry;
  roof: THREE.BufferGeometry;
  pillar: THREE.BufferGeometry;
  tyre: THREE.BufferGeometry;
  hub: THREE.BufferGeometry;
  lamp: THREE.BufferGeometry;
  bumper: THREE.BufferGeometry;
  band: THREE.BufferGeometry;
  word: THREE.BufferGeometry;
  bonnet: THREE.BufferGeometry;
  white: THREE.Material;
  glass: THREE.Material;
  rubber: THREE.Material;
  alloy: THREE.Material;
  trim: THREE.Material;
  head: THREE.Material;
  tail: THREE.Material;
  bandMat: THREE.Material;
  wordMat: THREE.Material;
  bonnetMat: THREE.Material;
  shadowMat: THREE.Material;
  shadow: THREE.BufferGeometry;
  barBase: THREE.BufferGeometry;
  barLens: THREE.BufferGeometry;
  barMat: THREE.Material;
}

let shared: Shared | null = null;

function canvasTex(w: number, h: number, draw: (ctx: CanvasRenderingContext2D) => void) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** Extrude a side profile (z, y) across the car's width, centred on x = 0. */
function extrudeProfile(shape: THREE.Shape, width: number, bevel: number) {
  const g = new THREE.ExtrudeGeometry(shape, {
    depth: width - bevel * 2,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: Math.min(bevel, 0.025),
    bevelSegments: 2,
    curveSegments: 8,
  });
  // shape x -> world z, extrusion -> world x
  g.rotateY(-Math.PI / 2);
  g.translate((width - bevel * 2) / 2, 0, 0);
  g.computeVertexNormals();
  return g;
}

function buildShared(): Shared {
  // Lower body: bumper to bumper up to the waistline, with wheel arches cut out.
  const b = new THREE.Shape();
  const bot = 0.3;
  b.moveTo(-L / 2 + 0.08, bot);
  b.lineTo(-AXLE_Z - 0.45, bot);
  b.absarc(-AXLE_Z, WHEEL_R + 0.02, 0.42, Math.PI, 0, true);
  b.lineTo(AXLE_Z - 0.45, bot);
  b.absarc(AXLE_Z, WHEEL_R + 0.02, 0.42, Math.PI, 0, true);
  b.lineTo(L / 2 - 0.12, bot);
  b.quadraticCurveTo(L / 2 + 0.02, bot + 0.05, L / 2, 0.62); // front bumper
  b.quadraticCurveTo(L / 2 - 0.05, 0.78, L / 2 - 0.4, 0.84); // nose
  b.lineTo(0.98, 0.96); // bonnet
  b.lineTo(-1.32, 0.98); // waist (under the windows)
  b.lineTo(-L / 2 + 0.3, 1.0); // boot lid
  b.quadraticCurveTo(-L / 2 + 0.02, 0.98, -L / 2, 0.72); // tail
  b.quadraticCurveTo(-L / 2 - 0.02, bot + 0.04, -L / 2 + 0.08, bot);
  const body = extrudeProfile(b, W, 0.1);

  // Glasshouse: windscreen, roof line and rear screen.
  const c = new THREE.Shape();
  c.moveTo(-1.3, 0.96);
  c.lineTo(-0.82, 1.4);
  c.quadraticCurveTo(-0.3, 1.47, 0.3, 1.45);
  c.lineTo(0.96, 0.94);
  c.lineTo(-1.3, 0.96);
  const cabin = extrudeProfile(c, W - 0.2, 0.04);

  // White roof panel and B/C pillars over the glass.
  const r = new THREE.Shape();
  r.moveTo(-0.8, 1.41);
  r.quadraticCurveTo(-0.3, 1.49, 0.28, 1.47);
  r.lineTo(0.3, 1.43);
  r.quadraticCurveTo(-0.3, 1.45, -0.8, 1.37);
  r.lineTo(-0.8, 1.41);
  const roof = extrudeProfile(r, W - 0.16, 0.02);
  const pillar = new THREE.BoxGeometry(W - 0.15, 0.48, 0.09);

  const tyre = new THREE.CylinderGeometry(WHEEL_R, WHEEL_R, 0.22, 16).rotateZ(Math.PI / 2);
  const hub = new THREE.CylinderGeometry(0.19, 0.19, 0.23, 10).rotateZ(Math.PI / 2);
  const lamp = new THREE.BoxGeometry(0.42, 0.12, 0.05);
  const bumper = new THREE.BoxGeometry(W - 0.02, 0.14, 0.1);

  // Livery textures.
  const bandTex = canvasTex(1024, 64, (ctx) => {
    // Two rows of blue and white checks over a red pin stripe.
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 1024, 64);
    const s = 24;
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i * s < 1024; i++) {
        if ((i + row) % 2 === 0) {
          ctx.fillStyle = SPF_BLUE;
          ctx.fillRect(i * s, row * s, s, s);
        }
      }
    }
    ctx.fillStyle = '#d0202e';
    ctx.fillRect(0, 50, 1024, 14);
  });
  const wordTex = canvasTex(512, 128, (ctx) => {
    ctx.clearRect(0, 0, 512, 128);
    // Police crest: a dark blue roundel with a gold ring and star.
    ctx.beginPath();
    ctx.arc(60, 64, 50, 0, Math.PI * 2);
    ctx.fillStyle = SPF_BLUE;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = '#d9b44a';
    ctx.stroke();
    ctx.fillStyle = '#d9b44a';
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
      const rr = i % 2 === 0 ? 26 : 11;
      ctx.lineTo(60 + Math.cos(a) * rr, 64 + Math.sin(a) * rr);
    }
    ctx.fill();
    ctx.fillStyle = SPF_BLUE;
    ctx.font = "900 92px 'Arial Black', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLICE', 128, 68, 375);
  });
  const bonnetTex = canvasTex(512, 128, (ctx) => {
    ctx.clearRect(0, 0, 512, 128);
    ctx.fillStyle = SPF_BLUE;
    ctx.font = "900 100px 'Arial Black', 'Helvetica Neue', Arial, sans-serif";
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('POLICE', 256, 68, 490);
  });
  const shadowTex = canvasTex(64, 128, (ctx) => {
    const g = ctx.createRadialGradient(32, 64, 4, 32, 64, 62);
    g.addColorStop(0, 'rgba(0,0,0,0.6)');
    g.addColorStop(0.6, 'rgba(0,0,0,0.3)');
    g.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 128);
  });

  return {
    body,
    cabin,
    roof,
    pillar,
    tyre,
    hub,
    lamp,
    bumper,
    band: new THREE.PlaneGeometry(3.7, 0.2),
    word: new THREE.PlaneGeometry(1.15, 0.29),
    bonnet: new THREE.PlaneGeometry(0.95, 0.24),
    shadow: new THREE.PlaneGeometry(2.3, 4.9).rotateX(-Math.PI / 2),
    barBase: new THREE.BoxGeometry(1.2, 0.07, 0.3),
    barLens: new THREE.BoxGeometry(0.54, 0.12, 0.26),
    white: new THREE.MeshPhysicalMaterial({ color: '#f4f6f8', roughness: 0.22, metalness: 0.15, clearcoat: 1, clearcoatRoughness: 0.08 }),
    glass: new THREE.MeshStandardMaterial({ color: '#1d2a38', roughness: 0.06, metalness: 0.5 }),
    rubber: new THREE.MeshStandardMaterial({ color: '#141414', roughness: 0.9 }),
    alloy: new THREE.MeshStandardMaterial({ color: '#b8bec6', roughness: 0.35, metalness: 0.8 }),
    trim: new THREE.MeshStandardMaterial({ color: '#2a2e33', roughness: 0.6 }),
    head: new THREE.MeshBasicMaterial({ color: '#f5f2e6' }),
    tail: new THREE.MeshBasicMaterial({ color: '#b3121c' }),
    bandMat: new THREE.MeshStandardMaterial({ map: bandTex, roughness: 0.3, polygonOffset: true, polygonOffsetFactor: -2 }),
    wordMat: new THREE.MeshStandardMaterial({ map: wordTex, transparent: true, roughness: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    bonnetMat: new THREE.MeshStandardMaterial({ map: bonnetTex, transparent: true, roughness: 0.3, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    shadowMat: new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false }),
    barMat: new THREE.MeshStandardMaterial({ color: '#1c2430', roughness: 0.5 }),
  };
}

export interface PoliceCarParts {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  red: THREE.MeshBasicMaterial;
  blue: THREE.MeshBasicMaterial;
  /** Roof height (m), for glow sprites. */
  barY: number;
  bar: THREE.Group;
}

export function buildPoliceCar(plate: string): PoliceCarParts {
  const s = (shared ??= buildShared());
  const group = new THREE.Group();
  const mesh = (g: THREE.BufferGeometry, m: THREE.Material, cast = false) => {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    group.add(o);
    return o;
  };
  mesh(s.body, s.white, true);
  mesh(s.cabin, s.glass, true);
  mesh(s.roof, s.white);
  const bp = mesh(s.pillar, s.white);
  bp.position.set(0, 1.19, -0.12);
  bp.rotation.x = 0.05;
  const shadow = mesh(s.shadow, s.shadowMat);
  shadow.position.y = 0.02;
  shadow.receiveShadow = false;

  // Bumpers and lamps
  const fb = mesh(s.bumper, s.trim);
  fb.position.set(0, 0.38, L / 2 - 0.02);
  const rb = mesh(s.bumper, s.trim);
  rb.position.set(0, 0.38, -L / 2 + 0.03);
  for (const sx of [-0.6, 0.6]) {
    const h = mesh(s.lamp, s.head);
    h.position.set(sx, 0.74, L / 2 - 0.04);
    h.rotation.x = -0.35;
    const t = mesh(s.lamp, s.tail);
    t.position.set(sx, 0.84, -L / 2 + 0.01);
  }

  // Livery: check band + red pin stripe along both sides, POLICE with crest above it, POLICE on the bonnet.
  for (const sgn of [-1, 1]) {
    const band = mesh(s.band, s.bandMat);
    band.position.set(sgn * (W / 2 + 0.004), 0.6, -0.05);
    band.rotation.y = sgn * Math.PI / 2;
    const word = mesh(s.word, s.wordMat);
    word.position.set(sgn * (W / 2 + 0.006), 0.83, sgn > 0 ? 0.25 : -0.35);
    word.rotation.y = sgn * Math.PI / 2;
    word.renderOrder = 2;
  }
  const bon = mesh(s.bonnet, s.bonnetMat);
  bon.position.set(0, 0.99, 1.4);
  bon.rotation.set(-Math.PI / 2 + 0.06, 0, 0);
  bon.renderOrder = 2;

  // Plates
  const pMat = new THREE.MeshBasicMaterial({ map: createPlateTexture(plate) });
  const plateGeo = new THREE.PlaneGeometry(0.52, 0.13);
  const rp = new THREE.Mesh(plateGeo, pMat);
  rp.position.set(0, 0.55, -L / 2 - 0.035);
  rp.rotation.y = Math.PI;
  const fp = new THREE.Mesh(plateGeo, pMat);
  fp.position.set(0, 0.42, L / 2 + 0.04);
  group.add(rp, fp);

  // Wheels
  const wheels: THREE.Object3D[] = [];
  for (const z of [-AXLE_Z, AXLE_Z]) {
    for (const sx of [-1, 1]) {
      const w = new THREE.Mesh(s.tyre, s.rubber);
      w.castShadow = true;
      w.position.set(sx * (W / 2 - 0.13), WHEEL_R, z);
      const hub = new THREE.Mesh(s.hub, s.alloy);
      w.add(hub);
      group.add(w);
      wheels.push(w);
    }
  }

  // Roof light bar (lens materials are per car so each flashes on its own beat).
  const bar = new THREE.Group();
  const barY = 1.5;
  bar.position.set(0, barY, -0.22);
  bar.add(new THREE.Mesh(s.barBase, s.barMat));
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.4, 0.02, 0.02) });
  const blue = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.02, 0.05, 0.4) });
  const lr = new THREE.Mesh(s.barLens, red);
  lr.position.set(-0.3, 0.085, 0); // red on the driver's (right-hand) side is local -x
  const lb = new THREE.Mesh(s.barLens, blue);
  lb.position.set(0.3, 0.085, 0);
  bar.add(lr, lb);
  group.add(bar);
  return { group, wheels, red, blue, barY, bar };
}
