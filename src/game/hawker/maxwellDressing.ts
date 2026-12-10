import { CJK_SANS } from '../signs/cjk';
// Close-up dressing for Maxwell Food Centre: what a player sees standing at a stall. Built when the
// player comes within DRESS_RANGE of the hall and disposed when they leave (FREE_RANGE), it replaces
// the hall's simple stall props (maxwellHall's LOD group) with:
//   - brushed-stainless counters with bullnose edges and back worktops, glass display cases and
//     sneeze guards (two-layer glass), trays of food photographed from above, laminated photo menus
//   - melamine crockery stacks, kopi cups on saucers, PP cups with lids and straws, condiment trays,
//     chopstick holders, tissue packets, kopi pots
//   - woks on ring burners with flames, stockpots with lids and ladles, steamers, LPG cylinders,
//     plastic crates, hanging roast ducks / chickens / char siew, wall fans, tube lights, cables,
//     stall number and NEA licence plates
//   - glass-door drinks chillers: lit interior, wire shelves, instanced cans and bottles with
//     invented-brand labels, condensation and frost on the glass, reflections of the hall
//   - plated food on the tables, drain grates, wet floor patches, rising steam
// Everything repeated is instanced (scatter.ts); small props draw only near the camera. Reflective
// materials use a reflection probe captured inside the hall once the dressing is built.
import * as THREE from 'three';
import { loadTexture } from '../ktx';
import { dressTables, foodLod, TABLE_LOD } from './tableDressing';
import { setTableEnv } from './tableSet';
import { maxwellFixturePlan, maxwellRoofPlan, MX_ZONE_COUNT, mxZone, mxZoneDist } from '../maxwellHall';
import { hallSignTex, lanternGeo, lanternPaperTex } from './hallRoof';
import { dressFixtures } from './hallFixtures';
import * as BGU from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { MAXWELL_CENTER_X, MAXWELL_CENTER_Z, MAXWELL_ROT_Y } from '../chinatownGps';
import { maxwellStallLayout, MAXWELL_HERO_STALLS, MX_FLOOR, MX_SLOT_W, type MaxwellUnit } from '../maxwellStalls';
import { rand } from '../hawkerArt';
import { DISH_ATLAS_URL, dishCell } from './dishPhotos';
import * as G from './propGeo';
import { atlasInstanced, BRANDS, disposePropMats, propMats, setPropEnv, type PropMats } from './propMats';
import { Scatter } from './scatter';
import { Steam, type SteamSource } from './steam';
import { setHallEnv } from '../maxwellLight';
import { baySpill, dishAtlasTexture, dressBayExtras, makeBayExtras } from './stallBay';
import { dressSpill, makeSpillKit } from './stallSpill';

export const DRESS_RANGE = 75;
/** the engine starts building the dressing (a few ms a frame) this far from the hall's centre */
export const MX_PREBUILD_RANGE = 125;
/** within this of the hall's centre (its half-diagonal is about 39 m) a dressing still being built in steps is finished at once */
export const MX_CLOSE_RANGE = 55;
export const FREE_RANGE = 140;
const F = MX_FLOOR;
const SW = MX_SLOT_W;
const CT = 0.985; // counter top
const BT = 0.9; // back worktop top
let SMALL = 6; // small props draw within this many metres (set per tier)
let MID = 10;
/** Per graphics tier: radius round the camera in which hall zones show the close-up dressing. */
const TIER_LOD: Record<string, { zone: number; small: number; mid: number; relief: number }> = {
  low: { zone: 7, small: 3.5, mid: 6, relief: 0 },
  medium: { zone: 11, small: 5, mid: 9, relief: 4 },
  high: { zone: 16, small: 8, mid: 14, relief: 7 },
};

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _e = new THREE.Euler();
const _p = new THREE.Vector3();
const _s = new THREE.Vector3();
function trs(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx): THREE.Matrix4 {
  _e.set(rx, ry, rz);
  _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy, sz));
}

/** Small canvas textures painted for the dressing (plates, posters, fridge headers, fan blur). */
function canvasTexture(w: number, h: number, draw: (g: CanvasRenderingContext2D) => void, srgb = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** Stall plates atlas: unit number (blue enamel) and NEA licence (white) for every unit, 8 x 16 cells. */
function paintPlates(units: MaxwellUnit[]): THREE.CanvasTexture {
  const CW = 128, CH = 64;
  return canvasTexture(CW * 8, CH * 32, (g) => {
    units.forEach((u, i) => {
      // unit plate: cell 2i, licence: 2i + 1
      for (const kind of [0, 1]) {
        const c = i * 2 + kind;
        const x = (c % 8) * CW, y = Math.floor(c / 8) * CH;
        if (kind === 0) {
          g.fillStyle = '#0d3b7a';
          g.fillRect(x, y, CW, CH);
          g.strokeStyle = '#e8eef6';
          g.lineWidth = 3;
          g.strokeRect(x + 4, y + 4, CW - 8, CH - 8);
          g.fillStyle = '#ffffff';
          g.font = 'bold 30px "Arial Narrow",Arial,sans-serif';
          g.textAlign = 'center';
          g.textBaseline = 'middle';
          g.fillText(u.unit, x + CW / 2, y + CH / 2 + 1);
        } else {
          g.fillStyle = '#fbfbf7';
          g.fillRect(x, y, CW, CH);
          g.fillStyle = '#1f6b3a';
          g.fillRect(x, y, CW, 13);
          g.fillStyle = '#ffffff';
          g.font = 'bold 9px Arial';
          g.textAlign = 'left';
          g.textBaseline = 'middle';
          g.fillText('FOOD SHOP LICENCE', x + 5, y + 7);
          g.fillStyle = '#222';
          g.font = '8px Arial';
          g.fillText('Licensee: ' + (u.def.en.split(/[·&]/)[0].trim().slice(0, 20)), x + 5, y + 24);
          // invented, deliberately not a real licence format
          g.fillText(`Licence No: ZB${String(10400 + u.seed * 7).slice(-5)}K`, x + 5, y + 36);
          g.fillText('Valid till 31-12-2027', x + 5, y + 48);
          g.fillStyle = '#1f6b3a';
          g.font = 'bold 18px Arial';
          g.textAlign = 'right';
          g.fillText(['A', 'A', 'B', 'A'][u.seed % 4], x + CW - 8, y + 42);
        }
      }
    });
  });
}

function fanBlurTexture(): THREE.CanvasTexture {
  return canvasTexture(128, 128, (g) => {
    g.clearRect(0, 0, 128, 128);
    const gr = g.createRadialGradient(64, 64, 8, 64, 64, 62);
    gr.addColorStop(0, 'rgba(190,200,205,0.0)');
    gr.addColorStop(0.2, 'rgba(190,200,205,0.55)');
    gr.addColorStop(0.85, 'rgba(200,208,212,0.35)');
    gr.addColorStop(1, 'rgba(200,208,212,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(64, 64, 62, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#3a3d40';
    g.beginPath();
    g.arc(64, 64, 9, 0, Math.PI * 2);
    g.fill();
  });
}
function fanGrilleTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    g.strokeStyle = 'rgba(235,238,240,1)';
    g.lineWidth = 2;
    for (let r = 20; r < 126; r += 13) {
      g.beginPath();
      g.arc(128, 128, r, 0, Math.PI * 2);
      g.stroke();
    }
    for (let k = 0; k < 36; k++) {
      const a = (k / 36) * Math.PI * 2;
      g.beginPath();
      g.moveTo(128 + Math.cos(a) * 20, 128 + Math.sin(a) * 20);
      g.lineTo(128 + Math.cos(a) * 126, 128 + Math.sin(a) * 126);
      g.stroke();
    }
    g.fillStyle = '#e9ecee';
    g.beginPath();
    g.arc(128, 128, 22, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#1d5fa8';
    g.font = 'bold 12px Arial';
    g.textAlign = 'center';
    g.fillText('KAZE', 128, 132);
  });
}

function fridgeHeaderTexture(): THREE.CanvasTexture {
  return canvasTexture(512, 256, (g) => {
    // two variants stacked: red "ICE COLD" and blue "SEJUK"
    const panel = (y: number, bg: string, a: string, b: string) => {
      const gr = g.createLinearGradient(0, y, 0, y + 128);
      gr.addColorStop(0, bg);
      gr.addColorStop(1, '#00000033');
      g.fillStyle = bg;
      g.fillRect(0, y, 512, 128);
      g.fillStyle = gr;
      g.fillRect(0, y, 512, 128);
      g.fillStyle = '#ffffff';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = '900 54px "Arial Black",Arial,sans-serif';
      g.fillText(a, 256, y + 52);
      g.font = `700 26px ${CJK_SANS}`;
      g.fillText(b, 256, y + 100);
    };
    panel(0, '#c8161d', 'ICE COLD', '冰冻饮料 · Minuman Sejuk');
    panel(128, '#1d6fd8', 'SEJUK!', 'Cold Drinks · 冷饮');
  });
}

function wetPatchTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    g.clearRect(0, 0, 256, 256);
    let s = 9;
    const r = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 26; i++) {
      const x = 128 + (r() - 0.5) * 150, y = 128 + (r() - 0.5) * 150, rr = 18 + r() * 50;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, 'rgba(255,255,255,0.9)');
      gr.addColorStop(0.7, 'rgba(255,255,255,0.6)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(0, 0, 256, 256);
    }
  }, false);
}

function grateTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 32, (g) => {
    g.fillStyle = '#0d0d0d';
    g.fillRect(0, 0, 256, 32);
    g.fillStyle = '#9ea4a8';
    for (let x = 0; x < 256; x += 8) g.fillRect(x, 0, 4, 32);
    g.fillRect(0, 0, 256, 3);
    g.fillRect(0, 29, 256, 3);
  });
}

function tubeLightGlowTexture(): THREE.CanvasTexture {
  return canvasTexture(64, 16, (g) => {
    const gr = g.createLinearGradient(0, 0, 0, 16);
    gr.addColorStop(0, 'rgba(255,255,255,0)');
    gr.addColorStop(0.5, 'rgba(255,255,255,1)');
    gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 64, 16);
  }, false);
}

type Keep = <T extends THREE.Material | THREE.Texture | THREE.BufferGeometry>(x: T) => T;
/**
 * The close-up dressing of a stall bay: materials and shared geometry made once, then `dress()`
 * emits one unit's counter, display, crockery, cooking kit, chiller and wall furniture into an
 * instancer. Used for every stall of the hall and for the workshop's single bay (stallBay.ts).
 */
export function makeBayDresser(keep: Keep, units: MaxwellUnit[]) {
    const M = propMats();
    // ---- materials local to the dressing
    const dishTex = dishAtlasTexture(); // shared with the hall's menu boards; not ours to dispose
    const food = atlasInstanced(keep(new THREE.MeshPhysicalMaterial({ map: dishTex, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 })), 8, 8);
    const foodMatte = atlasInstanced(keep(new THREE.MeshStandardMaterial({ map: dishTex, roughness: 0.6 })), 8, 8);
    const plates = keep(paintPlates(units));
    const plateMat = atlasInstanced(keep(new THREE.MeshStandardMaterial({ map: plates, roughness: 0.35, metalness: 0.1 })), 8, 32);
    const laminate = atlasInstanced(keep(new THREE.MeshPhysicalMaterial({ map: dishTex, roughness: 0.25, clearcoat: 1, clearcoatRoughness: 0.08 })), 8, 8);
    const fanBlur = keep(new THREE.MeshBasicMaterial({ map: keep(fanBlurTexture()), transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    const fanGrille = keep(new THREE.MeshStandardMaterial({ map: keep(fanGrilleTexture()), transparent: true, alphaTest: 0.3, side: THREE.DoubleSide, roughness: 0.4 }));
    const fridgeHeader = keep(fridgeHeaderTexture());
    const headerMat = atlasInstanced(keep(new THREE.MeshStandardMaterial({ map: fridgeHeader, emissiveMap: fridgeHeader, emissive: '#ffffff', emissiveIntensity: 0.9 })), 1, 2);
    const fridgeInside = keep(new THREE.MeshStandardMaterial({ color: '#dfe9f2', emissive: '#bcd8ff', emissiveIntensity: 0.38, roughness: 0.6 }));
    const fridgeBody = keep(new THREE.MeshPhysicalMaterial({ color: '#f2f2f0', roughness: 0.35, clearcoat: 0.4 }));
    const fridgeRed = keep(new THREE.MeshPhysicalMaterial({ color: '#b5161b', roughness: 0.35, clearcoat: 0.6 }));
    const ledStrip = keep(new THREE.MeshBasicMaterial({ color: '#d8ecff' }));
    ledStrip.userData.probeBoost = 24;
    const wood = keep(new THREE.MeshStandardMaterial({ color: '#b98a55', roughness: 0.75 }));
    const kick = keep(new THREE.MeshStandardMaterial({ color: '#2a2c2e', roughness: 0.6, metalness: 0.4 }));
    const bamboo = keep(new THREE.MeshStandardMaterial({ color: '#c9a46a', roughness: 0.8 }));
    const crateMats = ['#1d5fa8', '#c62828', '#2e7d32', '#f0b400'].map((c) => keep(new THREE.MeshStandardMaterial({ color: c, roughness: 0.55 })));
    const ppColors = ['#3a1c0c', '#b07a46', '#c9cf7a', '#f29ab6', '#a8c43a', '#e2d6b2'];
    const lime = keep(new THREE.MeshPhysicalMaterial({ color: '#5f9a2a', roughness: 0.45, clearcoat: 0.5 }));
    const limeCut = keep(new THREE.MeshStandardMaterial({ color: '#c9dc6a', roughness: 0.6 }));
    const cable = keep(new THREE.MeshStandardMaterial({ color: '#202020', roughness: 0.6 }));
    const whiteCable = keep(new THREE.MeshStandardMaterial({ color: '#e8e8e4', roughness: 0.6 }));
    const tubeGlow = keep(new THREE.MeshBasicMaterial({ map: keep(tubeLightGlowTexture()), color: '#dff0ff', transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false }));
    const wet = keep(new THREE.MeshPhysicalMaterial({ color: '#30261c', alphaMap: keep(wetPatchTexture()), transparent: true, opacity: 0.32, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
    const grate = keep(new THREE.MeshStandardMaterial({ map: keep(grateTexture()), metalness: 0.7, roughness: 0.45, polygonOffset: true, polygonOffsetFactor: -5, polygonOffsetUnits: -5 }));
    const tissueMat = keep(new THREE.MeshPhysicalMaterial({ color: '#ffffff', roughness: 0.3, clearcoat: 0.8, clearcoatRoughness: 0.2, sheen: 0.5 }));
    const tissueCols = ['#ffffff', '#ffd6e4', '#d7ecfb', '#fff1c4', '#e0f5d8'];

    const posters = keep(paintPosters());
    const posterMat = atlasInstanced(keep(new THREE.MeshStandardMaterial({ map: posters, roughness: 0.55 })), 4, 2);
    const clockFace = keep(clockTexture());
    const clockMat = keep(new THREE.MeshPhysicalMaterial({ map: clockFace, roughness: 0.2, clearcoat: 1 }));

    // ---- shared geometry
    const counterGeo = keep(
      G.sweepX(
        [
          [-0.8, 0], [-0.22, 0], [-0.22, 0.1], [-0.155, 0.1], [-0.155, 0.93],
          ...arc(-0.155 + 0.026, 0.958, 0.028, -Math.PI / 2 - 0.0, Math.PI / 2, 6).map(([z, y]) => [z, y] as [number, number]),
          [-0.74, CT], [-0.74, CT + 0.07], [-0.77, CT + 0.08], [-0.8, CT + 0.07],
        ],
        SW - 0.4,
        [0, 1, 2, 3, 4, 12, 13],
        1,
        1
      ).translate(-(SW - 0.4) / 2, 0, 0)
    );
    const backGeo = keep(G.sweepX([[-2.86, 0], [-2.2, 0], [-2.2, 0.08], [-2.16, 0.08], [-2.16, BT - 0.03], ...arc(-2.16 + 0.02, BT - 0.02, 0.02, -Math.PI / 2, Math.PI / 2, 4), [-2.86, BT], [-2.86, BT + 0.35], [-2.89, BT + 0.35], [-2.89, 0]], 2.2, [0, 1, 2, 3, 4, 10, 11, 12, 13], 1, 1).translate(-0.9, 0, 0));
    const kickGeo = new THREE.BoxGeometry(SW - 0.42, 0.1, 0.02);
    keep(kickGeo);
    const pane = (w: number, h: number) => G.cached(`pane${w.toFixed(3)}:${h.toFixed(3)}`, () => new THREE.PlaneGeometry(w, h));
    const rod = (L: number, r = 0.009) => G.cached(`rod${L}:${r}`, () => new THREE.CylinderGeometry(r, r, L, 8));
    const trayGeo = G.roundBoxGeo(0.32, 0.03, 0.26, 0.008, 2);
    const foodRect = G.cached('foodrect', () => new THREE.PlaneGeometry(0.3, 0.24).rotateX(-Math.PI / 2));
    const curl = (w: number, h: number, k: number) => {
      const g = new THREE.PlaneGeometry(w, h, 8, 4);
      const pa = g.getAttribute('position');
      for (let i = 0; i < pa.count; i++) {
        const u = pa.getX(i) / (w / 2), v = pa.getY(i) / (h / 2);
        // the laminate bows off the steel at the free bottom corners
        pa.setZ(i, k * (u * u * 0.4 + Math.max(0, -v) ** 2 * 0.6 * (0.4 + Math.abs(u))));
      }
      g.computeVertexNormals();
      return g;
    };
    const lamGeo = G.cached('laminate', () => curl(0.2, 0.2, 0.012).translate(0, 0, 0.0012));
    const lamBack = G.cached('laminateback', () => curl(0.215, 0.215, 0.012));
    const tapeGeo = G.cached('tape', () => new THREE.PlaneGeometry(0.05, 0.018));
    const tapeMat = keep(new THREE.MeshPhysicalMaterial({ color: '#f4f1e4', transparent: true, opacity: 0.55, roughness: 0.35, clearcoat: 0.5, depthWrite: false }));
    const plateCellGeo = G.cached('plate', () => new THREE.PlaneGeometry(0.16, 0.08));
    // an open-fronted cabinet: sides, roof, plinth and back (the door glass closes it)
    const fridgeShell = keep(
      G.mergeAll([
        G.roundBoxGeo(0.05, 1.86, 0.64, 0.012, 2).clone().translate(-0.305, 0.93, 0),
        G.roundBoxGeo(0.05, 1.86, 0.64, 0.012, 2).clone().translate(0.305, 0.93, 0),
        G.roundBoxGeo(0.66, 0.3, 0.64, 0.012, 2).clone().translate(0, 1.71, 0),
        G.roundBoxGeo(0.66, 0.2, 0.64, 0.012, 2).clone().translate(0, 0.1, 0),
        new THREE.BoxGeometry(0.62, 1.86, 0.03).translate(0, 0.93, -0.305),
      ])
    );
    const doorFrame = keep(frameGeo(0.6, 1.5, 0.045, 0.035));
    const fridgeBack = G.cached('fridgeback', () => new THREE.PlaneGeometry(0.54, 1.42));
    const fridgeShelf = G.wireShelfGeo(0.54, 0.46, 16);
    const headerGeo = G.cached('fheader', () => new THREE.PlaneGeometry(0.6, 0.2));
    const grille = G.cached('fgrille', () => new THREE.PlaneGeometry(0.56, 0.12));
    const handleGeo = G.cached('fhandle', () => new THREE.BoxGeometry(0.022, 0.55, 0.03));
    const ledGeo = G.cached('fled', () => new THREE.BoxGeometry(0.012, 1.4, 0.012));
    const crate = G.cached('crate', () => crateGeo());
    const fanHead = G.cached('fanhead', () => new THREE.CircleGeometry(0.2, 24));
    const fanMotor = G.cached('fanmotor', () => new THREE.CylinderGeometry(0.06, 0.075, 0.12, 14).rotateX(Math.PI / 2));
    const fanArm = G.cached('fanarm', () => new THREE.BoxGeometry(0.04, 0.04, 0.28));
    const tubeGeo = G.cached('tube', () => new THREE.CylinderGeometry(0.013, 0.013, 1.2, 10).rotateZ(Math.PI / 2));
    const battenGeo = G.cached('batten', () => G.roundBoxGeo(1.24, 0.035, 0.07, 0.01, 2));
    const glowGeo = G.cached('tubeglow', () => new THREE.PlaneGeometry(1.4, 0.3).rotateX(Math.PI / 2));
    const condGeo = G.cached('cond', () => new THREE.PlaneGeometry(0.53, 1.43));
    const grateGeo = G.cached('grate', () => new THREE.PlaneGeometry(SW - 0.1, 0.16).rotateX(-Math.PI / 2));
    const wetGeo = G.cached('wet', () => new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2));
    const condTray = G.roundBoxGeo(0.26, 0.018, 0.12, 0.006, 2);
    const holder = G.cached('chopholder', () => G.lathe([[0.0005, 0], [0.04, 0], [0.042, 0.004], [0.04, 0.13], [0.036, 0.13], [0.036, 0.006], [0.0005, 0.006]], 18, [1, 2, 3, 4, 5]));
    const spoon = G.cached('spoon', () => spoonGeo());
    const boardGeo = G.roundBoxGeo(0.42, 0.04, 0.3, 0.01, 2);
    const cleaver = G.cached('cleaver', () => cleaverGeo());
    const kopiPot = G.cached('kopipot', () => kopiPotGeo());
    const riceCooker = G.cached('ricecooker', () => G.lathe([[0.0005, 0], [0.17, 0], [0.18, 0.02], [0.18, 0.24], [0.17, 0.26], [0.12, 0.29], [0.04, 0.3], [0.0005, 0.3]], 28, [1, 2, 3]));
    const steamerGeo = G.cached('steamer', () => G.lathe([[0.24, 0], [0.25, 0.01], [0.25, 0.1], [0.24, 0.105], [0.235, 0.1], [0.235, 0.012], [0.0005, 0.012]], 28, [1, 2, 3, 4]));
    const steamerLid = G.cached('steamerlid', () => G.lathe([[0.25, 0], [0.25, 0.03], [0.2, 0.07], [0.06, 0.09], [0.0005, 0.09]], 28, [1, 2]));
    const hookRail = (L: number) => G.cached(`rail${L}`, () => new THREE.CylinderGeometry(0.008, 0.008, L, 8).rotateZ(Math.PI / 2));

    const tmp = new THREE.Matrix4();
    const X = makeBayExtras(keep, M, units);
    const SK = makeSpillKit(keep, M, X.geo.stool);
    const dress = (S: Scatter, U: MaxwellUnit, steam: SteamSource[], whiteCables: THREE.BufferGeometry[], blackCables: THREE.BufferGeometry[]) => {
      const theta = U.row.facing > 0 ? Math.PI / 2 : -Math.PI / 2;
      const base = trs(U.row.frontX, F, U.lz, 0, theta, 0);
      const at = (x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) => tmp.copy(base).multiply(trs(x, y, z, rx, ry, rz, sx, sy, sz));
      // what stands out in the aisle, in front of open and shut stalls alike (stallSpill.ts)
      dressSpill(S, SK, baySpill(U), at, U.seed, SMALL, MID);
      if (U.closed || U.provision) return;
      /** world-ish (Maxwell-local) point of a stall-local position */
      const pt = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z).applyMatrix4(base);
      const r = rand(U.seed * 31 + 7);
      const def = U.def;
      const pk = def.props;
      const drinks = pk === 'kopi' || pk === 'toast' || pk === 'sugarcane' || pk === 'coconut' || pk === 'fridge_drinks' || pk === 'shaved_ice';
      const halal = !!def.halal;
      const melIdx = halal ? 1 : Math.floor(r() * 4);
      const mel = M.melamine[melIdx];

      // ---------------- counter, kick plate, back worktop
      S.add(counterGeo, M.steel, at(0, 0, 0), { shadow: true });
      S.add(kickGeo, kick, at(0, 0.05, -0.215));
      if (pk !== 'fridge_drinks') S.add(backGeo, M.steelWet, at(-0.12, 0, 0), { shadow: true });

      // laminated photo menus taped on the counter front (the stall's own dishes)
      {
        const n = Math.min(def.dishes.length, 4);
        for (let i = 0; i < n; i++) {
          const x = -0.9 + i * 0.27 + (r() - 0.5) * 0.02;
          const y = 0.62 + (r() - 0.5) * 0.03;
          S.add(lamBack, M.whitePaint, at(x, y, -0.153, 0, 0, (r() - 0.5) * 0.04), { near: MID });
          const rot = (r() - 0.5) * 0.05;
          S.add(lamGeo, laminate, at(x, y, -0.152, 0, 0, rot), { near: MID, cell: dishCell(def.dishes[i][0]) });
          for (const tx of [-0.09, 0.09]) S.add(tapeGeo, tapeMat, at(x + tx, y + 0.1 + tx * rot, -0.149, 0, 0, rot + (tx > 0 ? -0.6 : 0.6)), { near: MID, renderOrder: 2 });
        }
      }
      // unit number and NEA licence plates on the left pilaster face
      S.add(plateCellGeo, plateMat, at(-SW / 2 + 0.07, 2.12, 0.063), { cell: units.indexOf(U) * 2, near: MID });
      S.add(plateCellGeo, plateMat, at(-SW / 2 + 0.07, 2.0, 0.063), { cell: units.indexOf(U) * 2 + 1, near: MID });

      // ---------------- display case / sneeze guard
      const wide = pk === 'padang' || pk === 'trays' || pk === 'rojak' || pk === 'oyster';
      const roast = pk === 'chicken';
      const noGuard = pk === 'satay' || pk === 'prata' || pk === 'thosai' || pk === 'shaved_ice' || pk === 'sugarcane';
      const caseW = wide ? 2.3 : roast ? 1.35 : 1.15;
      const caseX = wide ? 0 : -0.55;
      const caseH = roast ? 0.82 : 0.48;
      if (!noGuard && pk !== 'fridge_drinks') {
        const z0 = -0.2, z1 = -0.7; // front and back of the case
        const tilt = 0.18;
        const frontH = caseH / Math.cos(tilt);
        // glass: front (leaning back), top, two sides
        const panes: [THREE.BufferGeometry, THREE.Matrix4][] = [
          [pane(caseW - 0.02, frontH), at(caseX, CT + caseH / 2, z0 - Math.sin(tilt) * frontH * 0.5, -tilt)],
          [pane(caseW - 0.02, Math.abs(z1 - z0) - 0.05), at(caseX, CT + caseH, (z0 + z1) / 2 - 0.05, -Math.PI / 2)],
          [pane(Math.abs(z1 - z0) - 0.05, caseH), at(caseX - caseW / 2, CT + caseH / 2, (z0 + z1) / 2 - 0.03, 0, Math.PI / 2)],
          [pane(Math.abs(z1 - z0) - 0.05, caseH), at(caseX + caseW / 2, CT + caseH / 2, (z0 + z1) / 2 - 0.03, 0, Math.PI / 2)],
        ];
        for (const [gm, mm] of panes) {
          S.add(gm, M.glassTint, mm, { renderOrder: 2 });
          S.add(gm, M.glassReflect, mm, { renderOrder: 3 });
        }
        // stainless frame: corner posts, top rails
        for (const sx of [-1, 1]) {
          S.add(rod(caseH, 0.005), M.steel, at(caseX + sx * caseW / 2, CT + caseH / 2, z0 - Math.sin(tilt) * caseH * 0.5, -tilt));
          S.add(rod(caseH, 0.005), M.steel, at(caseX + sx * caseW / 2, CT + caseH / 2, z1));
        }
        S.add(rod(caseW, 0.006), M.steel, at(caseX, CT + caseH, z0 - Math.sin(tilt) * caseH, 0, 0, Math.PI / 2));
        S.add(rod(caseW, 0.006), M.steel, at(caseX, CT + caseH, z1, 0, 0, Math.PI / 2));
        S.add(rod(caseW, 0.005), M.steel, at(caseX, CT + 0.006, z0, 0, 0, Math.PI / 2));
        // contents
        if (roast) {
          const duck = /duck|roast|烧|鸭/i.test(def.en + (def.cn ?? ''));
          S.add(hookRail(caseW - 0.04), M.steel, at(caseX, CT + caseH - 0.06, -0.48));
          const n = 3; // a few good birds behind the glass beat a row of them
          for (let k = 0; k < n; k++) {
            const x = caseX - caseW / 2 + 0.2 + k * ((caseW - 0.4) / Math.max(1, n - 1)) + (r() - 0.5) * 0.05;
            const sway = (r() - 0.5) * 0.25;
            const sc = 0.9 + r() * 0.22;
            const tw = sway + (r() - 0.5) * 0.6;
            const hy = CT + caseH - 0.06;
            if (duck && k % 3 === 2) S.add(G.charSiewGeo(), M.charSiew, at(x, hy, -0.48, 0, sway, (r() - 0.5) * 0.06, sc));
            else if (duck && k % 3 === 1) S.add(G.hangingChickenGeo(), M.roastChicken, at(x, hy, -0.48, 0, tw, (r() - 0.5) * 0.05, sc), { shadow: true });
            else if (duck) S.add(G.roastDuckGeo(), M.duck, at(x, hy, -0.48, 0, tw, (r() - 0.5) * 0.05, sc), { shadow: true });
            else S.add(G.hangingChickenGeo(), k % 4 === 3 ? M.roastChicken : M.chicken, at(x, hy, -0.48, 0, tw, (r() - 0.5) * 0.05, sc), { shadow: true });
          }
          // chopping block and cleaver in front of the case, a plated order waiting
          S.add(G.cached('block', () => G.lathe([[0.0005, 0], [0.2, 0], [0.205, 0.01], [0.205, 0.07], [0.2, 0.08], [0.0005, 0.08]], 28, [1, 2, 3, 4])), wood, at(0.62, CT, -0.47), { shadow: true });
          S.add(cleaver, M.steel, at(0.62, CT + 0.083, -0.45, 0, 0.6, 0), { near: MID });
          S.add(G.plateGeo(), mel, at(0.95, CT, -0.34), { near: MID });
          foodLod(S, food, [duck ? 'roast_meat_rice' : 'chicken_rice', 0.11, 1.03, 0.04], at(0.95, CT + 0.021, -0.34, 0, r() * 6).clone(), dishCell(duck ? 'roast_meat_rice' : 'chicken_rice'));
        } else {
          // gastronorm trays of food inside the case
          const nx = Math.max(1, Math.floor((caseW - 0.05) / 0.34));
          const kinds = trayKinds(pk, def.dishes.map((d) => d[0]));
          for (let row = 0; row < (wide ? 2 : 1); row++)
            for (let k = 0; k < nx; k++) {
              const x = caseX - ((nx - 1) * 0.34) / 2 + k * 0.34;
              const z = wide ? -0.33 - row * 0.27 : -0.45;
              S.add(trayGeo, M.steel, at(x, CT + 0.016, z), { near: MID });
              S.add(foodRect, foodMatte, at(x, CT + 0.033, z, 0, (r() < 0.5 ? 0 : Math.PI)), { near: MID, cell: dishCell(kinds[(k + row * 2 + U.seed) % kinds.length]) });
            }
        }
      }

      // ---------------- crockery and condiments on the counter (right of the case)
      const cx0 = noGuard ? -0.95 : caseX + caseW / 2 + 0.1;
      const free = (x: number) => x > cx0 && x < 1.2;
      if (!drinks) {
        // stack of plates and bowls waiting to be filled
        if (free(0.55)) for (let k = 0; k < 7; k++) S.add(G.plateGeo(), mel, at(0.55, CT + k * 0.009, -0.6, 0, r() * 6), { near: MID });
        if (free(0.85)) for (let k = 0; k < 5; k++) S.add(G.bowlGeo(), mel, at(0.88, CT + k * 0.024, -0.62, 0, r() * 6), { near: MID });
        // condiment tray: chilli, dark soy, calamansi halves
        if (free(0.25)) {
          S.add(condTray, M.steel, at(0.22, CT + 0.009, -0.38), { near: SMALL });
          const dishes: [number, keyof PropMats['liquids']][] = [[-0.08, 'chilli'], [0.0, 'soy'], [0.08, 'chilli']];
          for (const [dx, liq] of dishes) {
            S.add(G.sauceDishGeo(), M.melamine[3], at(0.22 + dx, CT + 0.018, -0.38), { near: SMALL });
            S.add(G.discGeo(0.03, 14), M.liquids[liq], at(0.22 + dx, CT + 0.031, -0.38), { near: SMALL });
          }
          for (let k = 0; k < 4; k++) {
            const lx = 0.4 + (k % 2) * 0.045, lz = -0.36 - Math.floor(k / 2) * 0.045;
            S.add(G.cached('limehalf', () => new THREE.SphereGeometry(0.018, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2)), lime, at(lx, CT, lz, Math.PI, 0, 0), { near: SMALL });
            S.add(G.discGeo(0.017, 10), limeCut, at(lx, CT + 0.0005, lz), { near: SMALL });
          }
        }
        // chopsticks and spoons
        if (free(1.0)) {
          S.add(holder, M.steel, at(1.02, CT, -0.36), { near: SMALL });
          S.add(G.chopstickBundleGeo(), M.chopstick, at(1.02, CT, -0.36), { near: SMALL });
          for (let k = 0; k < 6; k++) S.add(spoon, M.melamine[3], at(1.05 + (k % 3) * 0.012, CT + 0.004 + k * 0.006, -0.56, 0, 0.3 + k * 0.05, 0), { near: SMALL });
        }
        // a plated order ready to go out
        if (!roast && free(0.2)) {
          const kind = def.dishes[0][0];
          const bowl = /soup|laksa|porridge|prawn_mee|mee_rebus|mee_soto|kway_chap|sup_kambing|yong_tau|curry_noodle|ban_mian|tau_/.test(kind);
          if (bowl) {
            S.add(G.bowlGeo(0.095, 0.075), mel, at(-0.05 + (cx0 > 0 ? 0.35 : 0), CT, -0.32), { near: MID });
            S.add(discZoom(0.085, 1.45), food, at(-0.05 + (cx0 > 0 ? 0.35 : 0), CT + 0.062, -0.32, 0, r() * 6), { near: MID, cell: dishCell(kind) });
          } else {
            S.add(G.plateGeo(), mel, at(-0.05 + (cx0 > 0 ? 0.35 : 0), CT, -0.32), { near: MID });
            S.add(discZoom(0.122, 1.02), food, at(-0.05 + (cx0 > 0 ? 0.35 : 0), CT + 0.0235, -0.32, 0, r() * 6), { near: MID, cell: dishCell(kind) });
          }
        }
      } else {
        // drinks counter: cups upturned on saucers, a tray of iced drinks, kopi pots
        for (let k = 0; k < 9; k++) {
          const x = 0.15 + (k % 3) * 0.13, z = -0.62 + Math.floor(k / 3) * 0.13;
          if (!free(x)) continue;
          S.add(G.saucerGeo(), M.ceramic, at(x, CT, z), { near: SMALL });
          S.add(G.kopiCupGeo(), M.ceramic, at(x, CT + 0.083, z, Math.PI, r() * 6, 0), { near: SMALL });
        }
        for (let k = 0; k < 2; k++) {
          // two kopi peng waiting: PP cup, drink, lid, straw
          const x = 0.62 + k * 0.11, z = -0.33;
          if (!free(x)) continue;
          S.add(G.cached('ppliq', () => G.lathe([[0.0005, 0.002], [0.028, 0.002], [0.04, 0.1], [0.0005, 0.1]], 16, [1, 2])), M.liquids.kopi, at(x, CT, z), { near: SMALL, color: ppColors[(U.seed + k) % ppColors.length] });
          S.add(G.plasticCupGeo(), M.pp, at(x, CT, z), { near: SMALL, renderOrder: 2 });
          S.add(G.cupLidGeo(), M.pp, at(x, CT, z), { near: SMALL, renderOrder: 2 });
          S.add(G.strawGeo(), M.liquids.syrup, at(x + 0.008, CT + 0.08, z, 0.12, 0, -0.1), { near: SMALL, color: ['#ffffff', '#3b8fe0', '#e04848'][k % 3] });
        }
        // stack of PP cups
        if (free(0.95)) for (let k = 0; k < 9; k++) S.add(G.plasticCupGeo(), M.pp, at(0.98, CT + k * 0.012, -0.62), { near: SMALL, renderOrder: 2 });
        // aluminium kopi pots with long spouts
        for (let k = 0; k < 2; k++) if (free(0.6 + k * 0.2)) S.add(kopiPot, M.alu, at(0.62 + k * 0.2, CT, -0.62, 0, -0.6 + k * 0.4, 0), { near: MID, shadow: true });
      }
      // tissue packets for sale on the counter edge
      if (r() < 0.6 && free(1.15)) for (let k = 0; k < 3; k++) S.add(G.tissuePackGeo(), tissueMat, at(1.12, CT + k * 0.024, -0.3, 0, 0.1 * k, 0), { near: SMALL, color: tissueCols[(U.seed + k) % tissueCols.length] });

      // ---------------- back worktop by stall type
      if (pk !== 'fridge_drinks') {
        const potAt = (x: number, rad: number, h: number, liq: keyof PropMats['liquids'], lid = false) => {
          S.add(G.stockpotGeo(rad, h), M.alu, at(x, BT, -2.48), { shadow: true });
          if (lid) S.add(G.potLidGeo(rad), M.alu, at(x + 0.02, BT + h, -2.48, 0.05, 0, 0.04));
          else {
            S.add(G.discGeo(rad - 0.004, 28), M.liquids[liq], at(x, BT + h - 0.05, -2.48));
            S.add(G.ladleGeo(), M.steel, at(x + rad * 0.3, BT + h - 0.12, -2.48 + rad * 0.2, 0.25, r() * 3, -0.2), { near: MID });
          }
          steam.push({ ...v3(pt(x, BT + h + 0.05, -2.48)), n: lid ? 2 : 4 });
        };
        switch (pk) {
          case 'wok':
          case 'oyster': {
            S.add(G.burnerGeo(), M.steelDark, at(0.5, BT + 0.07, -2.45));
            S.add(G.flameGeo(), M.flame, at(0.5, BT + 0.06, -2.45), { near: MID });
            S.add(G.wokGeo(), M.steelDark, at(0.5, BT + 0.09, -2.45, 0, Math.PI * 0.85, 0), { shadow: true });
            S.add(G.discGeo(0.17, 20), M.liquids.oil, at(0.5, BT + 0.12, -2.45));
            S.add(G.spatulaGeo(), M.steel, at(0.38, BT + 0.25, -2.4, 0, 0.4, 0.5), { near: MID });
            potAt(-0.35, 0.16, 0.28, 'broth');
            steam.push({ ...v3(pt(0.5, BT + 0.25, -2.45)), n: 5, smoke: 0.6, size: 1.2 });
            break;
          }
          case 'noodle':
          case 'soup_pot':
          case 'porridge':
          case 'dessert_pots':
            potAt(-0.4, 0.22, 0.42, pk === 'porridge' ? 'congee' : pk === 'noodle' ? 'broth' : 'curry');
            potAt(0.3, 0.2, 0.36, 'broth', pk !== 'noodle');
            if (pk === 'noodle') for (let k = 0; k < 3; k++) S.add(G.cached('basket', () => noodleBasketGeo()), M.steel, at(0.15 + k * 0.17, BT + 0.38, -2.3, 0.5, 0, 0), { near: MID });
            break;
          case 'chicken':
            potAt(0.35, 0.24, 0.4, 'broth', true);
            S.add(riceCooker, M.whitePaint, at(-0.45, BT, -2.5), { shadow: true });
            steam.push({ ...v3(pt(-0.45, BT + 0.3, -2.5)), n: 2 });
            break;
          case 'steamer':
            for (let k = 0; k < 4; k++) S.add(steamerGeo, bamboo, at(0.4, BT + k * 0.1, -2.45, 0, k, 0));
            S.add(steamerLid, bamboo, at(0.4, BT + 0.4, -2.45));
            steam.push({ ...v3(pt(0.4, BT + 0.5, -2.45)), n: 5, size: 1.2 });
            break;
          case 'grill':
          case 'satay':
            S.add(G.burnerGeo(), M.steelDark, at(0.4, BT + 0.07, -2.45));
            S.add(G.flameGeo(), M.flame, at(0.4, BT + 0.06, -2.45), { near: MID });
            steam.push({ ...v3(pt(0.3, BT + 0.15, pk === 'satay' ? -0.45 : -2.45)), n: 5, smoke: 1, size: 1.3 });
            break;
          case 'kopi':
          case 'toast':
            // kopi boiler urns
            for (const px of [-0.5, 0.0]) {
              S.add(G.stockpotGeo(0.18, 0.5), M.alu, at(px, BT, -2.5), { shadow: true });
              S.add(G.potLidGeo(0.18), M.alu, at(px, BT + 0.5, -2.5));
            }
            steam.push({ ...v3(pt(-0.25, BT + 0.6, -2.5)), n: 2 });
            break;
          default:
            potAt(0.4, 0.2, 0.34, 'curry', r() < 0.5);
        }
        // chopping board, squeeze bottles and jars on the worktop
        S.add(boardGeo, wood, at(-0.15, BT + 0.02, -2.4, 0, (r() - 0.5) * 0.2, 0), { near: MID });
        for (let k = 0; k < 3; k++) S.add(G.squeezeBottleGeo(), M.melamine[3], at(-0.75 + k * 0.07, BT, -2.7), { near: SMALL, color: ['#c8361c', '#2a1a0a', '#e8c440'][k] });
        for (let k = 0; k < 2; k++) {
          S.add(G.jarGeo(), M.petClear, at(-0.5 + k * 0.09, BT, -2.72), { near: SMALL, renderOrder: 2 });
          S.add(G.jarLidGeo(), M.enamelRed, at(-0.5 + k * 0.09, BT, -2.72), { near: SMALL });
          S.add(G.cached('jarfill', () => G.lathe([[0.0005, 0.003], [0.032, 0.003], [0.032, 0.07], [0.0005, 0.07]], 12, [1, 2])), M.liquids.chilli, at(-0.5 + k * 0.09, BT, -2.72), { near: SMALL });
        }
      }
      // LPG cylinders under the worktop and crates stacked by the side wall
      if (pk !== 'fridge_drinks' && !drinks) {
        S.add(G.gasCylinderGeo(), r() < 0.7 ? M.enamelRed : M.enamelGrey, at(0.75, 0.02, -2.5, 0, r() * 6, 0), { near: MID });
        if (r() < 0.5) S.add(G.gasCylinderGeo(), M.enamelGrey, at(0.4, 0.02, -2.52, 0, r() * 6, 0), { near: MID });
      }
      {
        const n = 1 + Math.floor(r() * 3);
        for (let k = 0; k < n; k++) S.add(crate, crateMats[(U.seed + k) % 4], at(-SW / 2 + 0.32, k * 0.25, -1.95 + (r() - 0.5) * 0.04, 0, Math.PI / 2 + (r() - 0.5) * 0.1, 0), { near: MID });
      }

      // ---------------- wall fan, tube light, cables
      {
        const side = r() < 0.5 ? -1 : 1;
        const fx = side * (SW / 2 - 0.1), fz = -1.0 - r() * 0.8, fy = 2.35;
        const yaw = -side * 0.9;
        S.add(fanArm, M.whitePaint, at(fx - side * 0.1, fy, fz, 0, Math.PI / 2, 0), { near: MID });
        S.add(fanMotor, M.whitePaint, at(fx - side * 0.25, fy, fz, 0, yaw, 0), { near: MID });
        S.add(fanHead, fanBlur, at(fx - side * 0.25, fy, fz, 0.25, yaw, 0, 1), { near: MID, renderOrder: 2 });
        S.add(fanHead, fanGrille, at(fx - side * 0.25, fy, fz, 0.25, yaw, 0, 1.0), { near: MID });
        // cable from the fan up into the ceiling
        whiteCables.push(G.tubeAlong([pt(fx - side * 0.02, fy, fz), pt(fx - side * 0.02, fy + 0.3, fz + 0.1), pt(fx - side * 0.02, 2.96, fz + 0.3)], 0.005, 12));
      }
      // a loose cable down the back wall to the worktop sockets
      {
        blackCables.push(G.tubeAlong([pt(0.95, 2.95, -2.9), pt(1.0, 2.2, -2.91), pt(0.9, 1.4, -2.9), pt(0.8, BT + 0.4, -2.9)], 0.006, 16));
      }

      // ---------------- the walls: grade card, posters, calendar, clock, hanging utensils
      {
        const L = -SW / 2 + 0.095, R = SW / 2 - 0.095;
        // hygiene grade card by the front, on the left wall (cell 0 = A, 1 = B)
        S.add(G.cached('poster_a4', () => new THREE.PlaneGeometry(0.21, 0.297)), posterMat, at(L, 1.75, -0.4, 0, Math.PI / 2, 0), { near: MID, cell: U.seed % 4 === 2 ? 1 : 0 });
        // a calendar and a poster or two on the back wall
        S.add(G.cached('poster_cal', () => new THREE.PlaneGeometry(0.36, 0.52)), posterMat, at(-0.95 + r() * 0.15, 1.95, -2.905, 0, 0, (r() - 0.5) * 0.03), { near: MID, cell: 2 });
        S.add(G.cached('poster_a3', () => new THREE.PlaneGeometry(0.3, 0.42)), posterMat, at(R, 1.9, -1.9 - r() * 0.3, 0, -Math.PI / 2, (r() - 0.5) * 0.03), { near: MID, cell: 3 + Math.floor(r() * 5) });
        // wall clock
        S.add(G.cached('clock', () => G.lathe([[0.0005, 0], [0.13, 0], [0.135, 0.008], [0.13, 0.03], [0.12, 0.032], [0.0005, 0.03]], 32, [1, 2, 3, 4]).rotateX(Math.PI / 2)), M.blackPlastic, at(0.45, 2.45, -2.91), { near: MID });
        S.add(G.cached('clockface', () => new THREE.CircleGeometry(0.12, 32)), clockMat, at(0.45, 2.45, -2.875), { near: MID });
        // utensil rail over the worktop: ladles, a strainer, a spatula on S-hooks
        if (pk !== 'fridge_drinks') {
          S.add(hookRail(1.0), M.steel, at(-0.2, 1.72, -2.86));
          for (let k = 0; k < 5; k++) {
            const x = -0.62 + k * 0.2;
            const kind = k % 3;
            if (kind === 0) S.add(G.ladleGeo(), M.steel, at(x, 1.72 - 0.47, -2.84, Math.PI, 0, 0), { near: MID });
            else if (kind === 1) S.add(G.cached('strainer', () => noodleBasketGeo()), M.steel, at(x, 1.72 - 0.38, -2.83, Math.PI, 0, 0), { near: MID });
            else S.add(G.spatulaGeo(), M.steel, at(x, 1.7, -2.84, 0, 0, -Math.PI / 2), { near: MID });
          }
        }
      }

      // ---------------- drinks chiller
      const hasFridge = drinks || U.seed % 5 < 3;
      if (hasFridge) {
        const fridgeAt = (fx: number, fz: number, red: boolean) => {
          S.add(fridgeShell, red ? fridgeRed : fridgeBody, at(fx, 0.04, fz), { shadow: true });
          S.add(fridgeBack, fridgeInside, at(fx, 0.95, fz - 0.27));
          S.add(headerGeo, headerMat, at(fx, 1.73, fz + 0.326), { cell: red ? 0 : 1 });
          S.add(grille, kick, at(fx, 0.12, fz + 0.326));
          S.add(doorFrame, M.blackPlastic, at(fx, 0.94, fz + 0.33), { shadow: true });
          S.add(handleGeo, M.steel, at(fx + 0.26, 0.98, fz + 0.36));
          S.add(ledGeo, ledStrip, at(fx - 0.25, 0.95, fz + 0.27));
          S.add(ledGeo, ledStrip, at(fx + 0.25, 0.95, fz + 0.27));
          const gp = at(fx, 0.94, fz + 0.33).clone();
          S.add(pane(0.53, 1.43), M.glassTint, gp, { renderOrder: 2 });
          S.add(pane(0.53, 1.43), M.glassReflect, gp, { renderOrder: 3 });
          S.add(condGeo, M.condensation, at(fx, 0.94, fz + 0.334), { renderOrder: 4 });
          // shelves and stock
          for (let sh = 0; sh < 5; sh++) {
            const sy = 0.3 + sh * 0.28;
            S.add(fridgeShelf, M.steel, at(fx, sy, fz), { near: MID });
            const cans = sh % 2 === 0;
            const brandBase = (U.seed + sh * 3) % BRANDS.length;
            for (let row = 0; row < 2; row++)
              for (let k = 0; k < (cans ? 7 : 7); k++) {
                const x = fx - 0.22 + k * 0.073 + (r() - 0.5) * 0.006;
                const z = fz + 0.12 - row * 0.09;
                if (r() < 0.12) continue; // a few sold
                const b = (brandBase + Math.floor(k / 2)) % BRANDS.length;
                const yaw = (r() - 0.5) * 0.5;
                if (cans) {
                  S.add(G.canBodyGeo(), M.labelsLit, at(x, sy + 0.005, z, 0, yaw, 0), { near: SMALL, cell: b });
                  S.add(G.canEndsGeo(), M.canMetal, at(x, sy + 0.005, z, 0, yaw, 0), { near: SMALL });
                } else {
                  S.add(G.bottleLiquidGeo(), M.liquids.water, at(x, sy + 0.005, z, 0, yaw, 0), { near: SMALL, color: BRANDS[b].bg });
                  S.add(G.bottleLabelGeo(), M.labelsLit, at(x, sy + 0.005, z, 0, yaw, 0), { near: SMALL, cell: b });
                  S.add(G.bottleGeo(), M.petClear, at(x, sy + 0.005, z, 0, yaw, 0), { near: SMALL, renderOrder: 2 });
                  S.add(G.bottleCapGeo(), M.capColors, at(x, sy + 0.005, z, 0, yaw, 0), { near: SMALL, color: BRANDS[b].accent });
                }
              }
          }
        };
        if (pk === 'fridge_drinks') for (const fx of [-0.7, 0, 0.7]) fridgeAt(fx, -2.55, fx === 0);
        else fridgeAt(SW / 2 - 0.42, -1.45, r() < 0.4);
      }

      // drain grate along the stall front and the odd wet patch on the floor
      // (the drain grating, wet patches and tube lights are the floor's and the bay shell's now)
      void grateGeo; void grate; void battenGeo; void tubeGeo; void glowGeo; void tubeGlow;
      if (drinks || r() < 0.3) {
        const s = 0.6 + r() * 0.9;
        if (false as boolean) S.add(wetGeo, wet, at((r() - 0.5) * 1.6, 0.01, 0.5 + r() * 0.6, 0, r() * 6, 0, s, 1, s * (0.6 + r() * 0.6)), { renderOrder: 1 });
      }
      // flies? no. A stall-front tissue on the counter for chope is part of the table dressing.
      dressBayExtras(S, X, U, at, SMALL, MID);
      void halal;
    };
    return { dress, M, food, tissueMat, tissueCols, whiteCable, cable, extras: X };
}

export class MaxwellDressing {
  readonly root = new THREE.Group();
  private scatter = new Scatter(mxZone, true);
  private zones = new Uint8Array(MX_ZONE_COUNT);
  private lod: { zone: number; small: number; mid: number; relief: number };
  private steam: Steam | null = null;
  private owned: (THREE.Material | THREE.Texture | THREE.BufferGeometry)[] = [];
  private probe: { cube: THREE.WebGLCubeRenderTarget; pm: THREE.WebGLRenderTarget | null; at: number; done: number; tag?: string } | null = null;
  private stats = { meshes: 0, instances: 0, triangles: 0, buildMs: 0, longestStep: ['', 0] as [string, number] };
  private _cam = new THREE.Vector3();
  private _inv = new THREE.Matrix4();

  /**
   * tier: the graphics tier (low / medium / high...); stand-in: the hall's simple stall props and
   * table food, one child group per zone (`userData.mxZone`), shown where the dressing is not.
   */
  constructor(tier: string, private standIn: THREE.Object3D | null = null, deferred = false) {
    this.lod = TIER_LOD[tier] ?? (tier.startsWith('ultra') || tier === 'epic' ? TIER_LOD.high : TIER_LOD.medium);
    SMALL = this.lod.small;
    MID = this.lod.mid;
    TABLE_LOD.relief = this.lod.relief;
    TABLE_LOD.small = this.lod.small;
    TABLE_LOD.mid = this.lod.mid;
    this.root.name = 'maxwellDressing';
    this.root.position.set(MAXWELL_CENTER_X, 0, MAXWELL_CENTER_Z);
    this.root.rotation.y = MAXWELL_ROT_Y;
    this.root.updateMatrixWorld(true);
    this.root.matrixAutoUpdate = false;
    this.pending = this.steps();
    if (!deferred) while (!this.step(Infinity));
  }

  /** The build as a sequence of short steps (deferred: the engine runs them a few ms a frame). */
  private pending: Generator<string, void, unknown> | null = null;
  /** Run build steps for up to `budgetMs`; true once the dressing is complete. */
  step(budgetMs: number): boolean {
    if (!this.pending) return true;
    const t0 = performance.now();
    for (;;) {
      const s0 = performance.now();
      const r = this.pending.next();
      const dt = performance.now() - s0;
      this.stats.buildMs += dt;
      if (dt > this.stats.longestStep[1]) this.stats.longestStep = [r.done ? 'end' : r.value, Math.round(dt)];
      if (r.done) {
        this.pending = null;
        this.stats.buildMs = Math.round(this.stats.buildMs);
        return true;
      }
      if (performance.now() - t0 >= budgetMs) return false;
    }
  }
  get ready() {
    return !this.pending;
  }

  info() {
    return { ...this.stats, probe: !!this.probe?.pm, zones: this.zones.join(''), live: this.scatter.live() };
  }

  private keep<T extends THREE.Material | THREE.Texture | THREE.BufferGeometry>(x: T): T {
    this.owned.push(x);
    return x;
  }

  private *steps(): Generator<string, void, unknown> {
    const S = this.scatter;
    const units = maxwellStallLayout(MAXWELL_HERO_STALLS);
    const steam: SteamSource[] = [];
    const D = makeBayDresser((x) => this.keep(x), units);
    yield 'materials';
    const { M, food, tissueMat, tissueCols, whiteCable, cable } = D;
    const whiteCables: THREE.BufferGeometry[] = [];
    const blackCables: THREE.BufferGeometry[] = [];
    for (const U of units) {
      D.dress(S, U, steam, whiteCables, blackCables);
      yield 'stall';
    }

    // cables: one merged mesh per colour
    for (const [list, mat] of [[whiteCables, whiteCable], [blackCables, cable]] as const) {
      if (!list.length) continue;
      const g = this.keep(mergeNI(list));
      list.forEach((x) => x.dispose());
      const mesh = new THREE.Mesh(g, mat);
      mesh.name = 'stallCables';
      this.root.add(mesh);
    }

    yield 'cables';
    // ---------------- lanterns under the roof and at the stall fronts (hallRoof.ts), close-up level
    {
      const RP = maxwellRoofPlan();
      const paperTex = this.keep(lanternPaperTex());
      const paper = this.keep(new THREE.MeshStandardMaterial({ map: paperTex, emissive: '#ff3a22', emissiveMap: paperTex, emissiveIntensity: 0.1, roughness: 0.7 }));
      paper.name = 'mxLanternPaper';
      const gold = this.keep(new THREE.MeshStandardMaterial({ color: '#b8922e', metalness: 0.7, roughness: 0.4 }));
      const tassel = this.keep(new THREE.MeshStandardMaterial({ color: '#dcae1a', roughness: 0.85 }));
      for (const [list, scale, drop] of [[RP.lanterns, 1, 1.56], [RP.stallLanterns, 0.5, 0.32]] as const) {
        const g = lanternGeo(scale, true, drop);
        for (const k of ['paper', 'trim', 'tassel'] as const) {
          g[k].name = `lantern${scale}${k}`;
          this.keep(g[k]);
        }
        for (const h of list) {
          const m = trs(h.x, h.y, h.z, 0, h.ry ?? 0, 0);
          S.add(g.paper, paper, m);
          S.add(g.trim, gold, m);
          S.add(g.tassel, tassel, m);
        }
      }
    }

    yield 'lanterns';
    // ---------------- fixtures and the things people leave about (hallFixtures.ts), close-up level
    {
      const signMat = this.keep(new THREE.MeshStandardMaterial({ map: this.keep(hallSignTex()), alphaTest: 0.5, roughness: 0.55 }));
      dressFixtures(S, (x) => this.keep(x), D.extras, M, maxwellFixturePlan(), F, signMat, MID, SMALL);
    }

    yield 'fixtures';
    // ---------------- tables: plated food, drinks, tissue packets, trays
    yield* dressTables(S, M, food, (x) => this.keep(x), tissueMat, tissueCols);
    yield 'tables';

    const st = S.build(this.root);
    // Under the roof the sun never reaches these: no sun-shadow casters (they were 67 draw calls in each
    // shadow pass from the aisle). The hall's light field (maxwellLight.ts) shades the interior.
    this.root.traverse((o) => (o.castShadow = false));
    this.stats.meshes = st.meshes;
    this.stats.instances = st.instances;
    this.stats.triangles = st.triangles;
    this.steam = new Steam(steam);
    this.root.add(this.steam.mesh);
  }


  /** Camera in world space. Re-picks near props and animates steam. */
  update(camWorld: THREE.Vector3, t: number) {
    // the root's own matrix (not its subtree): on the frames right after the build it has not been rendered yet
    this.root.updateWorldMatrix(true, false);
    this._inv.copy(this.root.matrixWorld).invert();
    this._cam.copy(camWorld).applyMatrix4(this._inv);
    // zones near the camera get the close-up dressing (hysteresis: on inside R, off beyond R + 2)
    const R = this.lod.zone;
    for (let z = 0; z < MX_ZONE_COUNT; z++) {
      const d = mxZoneDist(z, this._cam.x, this._cam.z);
      this.zones[z] = d < R ? 1 : d > R + 2 ? 0 : this.zones[z];
    }
    if (this.standIn) for (const g of this.standIn.children) if (g.userData.mxZone >= 0) g.visible = !this.zones[g.userData.mxZone];
    this.scatter.update(this._cam, this.zones);
    this.steam?.update(t);
  }

  /**
   * A reflection probe in the hall (rendered once, a few frames after the build, with the
   * dressing in place), so stainless, glass and wet floors reflect the hall instead of the sky.
   */
  captureProbe(renderer: THREE.WebGLRenderer, scene: THREE.Scene, tag = '') {
    const it = this.probeSteps(renderer, scene, tag);
    while (!it.next().done);
  }

  /** True when the probe for `tag` (the time of day) is in place. */
  hasProbe(tag = '') {
    return !!this.probe?.pm && this.probe.tag === tag;
  }

  /**
   * The probe capture as steps, one cube face per step, then the prefilter: the engine runs one a
   * frame. `isolate(true)` hides what the probe need not see (the city, people); `isolate(false)`
   * restores it. Sun shadows are not redrawn for the probe's faces (they would be, six times).
   */
  /** Set while the remaining steps are run back to back (the camera arrived first): no waiting for the driver then. */
  rush = false;

  *probeSteps(renderer: THREE.WebGLRenderer, scene: THREE.Scene, tag = '', isolate: (on: boolean) => void = () => {}): Generator<string, void, unknown> {
    if (this.probe?.pm && this.probe.tag === tag) return;
    // a new capture (time of day changed): the old probe goes once the new one is in place
    const old = this.probe?.pm ?? null;
    // 256: the same PMREM size as the sky environment (1K equirect / 4), so the materials that swap to this probe keep
    // their compiled programs (three keys them on the cube-UV size); at 128 the 40-odd hall materials all recompiled
    // at once, a stall of seconds just after arriving
    const cube = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: false });
    const cam = new THREE.CubeCamera(0.2, 120, cube);
    const p = new THREE.Vector3(-7.5, F + 1.7, 0).applyMatrix4(this.root.matrixWorld);
    cam.position.copy(p);
    // emitters at their real brightness relative to the lit surfaces, for the capture only (maxwellHall.ts probeBoost)
    const boosted: [THREE.Material, number][] = [];
    scene.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (!m || Array.isArray(m) || !m.userData.probeBoost || boosted.some((b) => b[0] === m)) return;
      boosted.push([m, m.userData.probeBoost as number]);
    });
    const boost = (on: boolean) => {
      for (const [m, k] of boosted) {
        const f = on ? k : 1 / k;
        if ((m as THREE.MeshStandardMaterial).isMeshStandardMaterial) (m as THREE.MeshStandardMaterial).emissiveIntensity *= f;
        else (m as THREE.MeshBasicMaterial).color.multiplyScalar(f);
      }
    };
    cam.updateMatrixWorld();
    if (cam.coordinateSystem !== renderer.coordinateSystem) {
      cam.coordinateSystem = renderer.coordinateSystem;
      cam.updateCoordinateSystem();
    }
    // Compile what the capture draws first and let the driver finish it between frames: drawing a
    // program the driver is still compiling waits for it on the main thread (seconds while loading).
    {
      const prevTarget = renderer.getRenderTarget();
      isolate(true);
      boost(true);
      try {
        renderer.setRenderTarget(cube, 0);
        renderer.compile(scene, cam.children[0] as THREE.Camera);
      } finally {
        boost(false);
        isolate(false);
        renderer.setRenderTarget(prevTarget);
      }
      const progs = (renderer.info.programs ?? []) as { isReady?: () => boolean }[];
      const t0 = performance.now();
      while (!this.rush && performance.now() - t0 < 20000 && !progs.every((q) => !q.isReady || q.isReady())) yield 'programs';
      if (this.disposed) {
        cube.dispose();
        return;
      }
    }
    for (let face = 0; face < 6; face++) {
      const steamVis = this.steam?.mesh.visible;
      if (this.steam) this.steam.mesh.visible = false;
      const prevTarget = renderer.getRenderTarget();
      const prevFace = renderer.getActiveCubeFace();
      const prevLevel = renderer.getActiveMipmapLevel();
      const prevXr = renderer.xr.enabled;
      const prevShadow = renderer.shadowMap.autoUpdate;
      renderer.xr.enabled = false;
      renderer.shadowMap.autoUpdate = false;
      isolate(true);
      boost(true);
      try {
        renderer.setRenderTarget(cube, face);
        renderer.render(scene, cam.children[face] as THREE.Camera);
      } finally {
        boost(false);
        isolate(false);
        renderer.setRenderTarget(prevTarget, prevFace, prevLevel);
        renderer.xr.enabled = prevXr;
        renderer.shadowMap.autoUpdate = prevShadow;
        if (this.steam && steamVis !== undefined) this.steam.mesh.visible = steamVis;
      }
      yield 'face';
      if (this.disposed) {
        cube.dispose();
        return; // disposed meanwhile
      }
    }
    cube.texture.needsPMREMUpdate = true;
    const pmrem = new THREE.PMREMGenerator(renderer);
    const pm = pmrem.fromCubemap(cube.texture);
    pmrem.dispose();
    cube.dispose();
    this.probe = { cube, pm, at: performance.now(), done: 1, tag };
    setPropEnv(pm.texture);
    setTableEnv(pm.texture);
    setHallEnv(pm.texture, p);
    old?.dispose();
  }

  private disposed = false;
  dispose() {
    this.disposed = true;
    if (this.standIn) for (const g of this.standIn.children) g.visible = true;
    this.scatter.dispose();
    this.steam?.dispose();
    this.steam = null;
    for (const x of this.owned.splice(0)) x.dispose();
    this.probe?.pm?.dispose();
    this.probe = null;
    setPropEnv(null);
    setHallEnv(null);
    setTableEnv(null);
    disposePropMats();
    G.disposePropGeometry();
    this.root.removeFromParent();
  }
}

// ------------------------------------------------------------------ helpers
function v3(p: THREE.Vector3) {
  return { x: p.x, y: p.y, z: p.z };
}
function arc(cz: number, cy: number, r: number, a0: number, a1: number, n: number): [number, number][] {
  const out: [number, number][] = [];
  for (let k = 0; k <= n; k++) {
    const a = a0 + ((a1 - a0) * k) / n;
    out.push([cz + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return out;
}
/** A disc whose UVs show the middle 1/zoom of the cell (food inside a bowl without its rim). */
function discZoom(r: number, zoom: number): THREE.BufferGeometry {
  return G.cached(`discz${r}:${zoom}`, () => {
    const g = new THREE.CircleGeometry(r, 28).rotateX(-Math.PI / 2);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, 0.5 + (uv.getX(i) - 0.5) / zoom, 0.5 + (uv.getY(i) - 0.5) / zoom);
    return g;
  });
}
/** Rectangular door frame (a ring) in the x-y plane, depth along z. */
function frameGeo(w: number, h: number, bar: number, d: number): THREE.BufferGeometry {
  const parts = [
    new THREE.BoxGeometry(w, bar, d).translate(0, h / 2 - bar / 2, 0),
    new THREE.BoxGeometry(w, bar, d).translate(0, -h / 2 + bar / 2, 0),
    new THREE.BoxGeometry(bar, h - bar * 2, d).translate(-w / 2 + bar / 2, 0, 0),
    new THREE.BoxGeometry(bar, h - bar * 2, d).translate(w / 2 - bar / 2, 0, 0),
  ];
  return G.cached(`frame${w}:${h}:${bar}:${d}`, () => mergeNI(parts));
}
function mergeNI(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const { mergeGeometries } = BGU;
  return mergeGeometries(parts.map((g) => (g.index ? g.toNonIndexed() : g)), false)!;
}
/** Plastic crate with open lattice sides (box shell with darker slots painted as geometry ribs). */
function crateGeo(): THREE.BufferGeometry {
  const W = 0.5, H = 0.25, D = 0.36, t = 0.012;
  const parts: THREE.BufferGeometry[] = [
    new THREE.BoxGeometry(W, t, D).translate(0, t / 2, 0),
    new THREE.BoxGeometry(W, 0.03, t).translate(0, H - 0.015, D / 2 - t / 2),
    new THREE.BoxGeometry(W, 0.03, t).translate(0, H - 0.015, -D / 2 + t / 2),
    new THREE.BoxGeometry(t, 0.03, D).translate(W / 2 - t / 2, H - 0.015, 0),
    new THREE.BoxGeometry(t, 0.03, D).translate(-W / 2 + t / 2, H - 0.015, 0),
  ];
  for (let k = 0; k <= 8; k++) {
    const x = -W / 2 + t / 2 + (k * (W - t)) / 8;
    for (const z of [D / 2 - t / 2, -D / 2 + t / 2]) parts.push(new THREE.BoxGeometry(0.018, H, t).translate(x, H / 2, z));
  }
  for (let k = 0; k <= 6; k++) {
    const z = -D / 2 + t / 2 + (k * (D - t)) / 6;
    for (const x of [W / 2 - t / 2, -W / 2 + t / 2]) parts.push(new THREE.BoxGeometry(t, H, 0.018).translate(x, H / 2, z));
  }
  for (const y of [0.08, 0.16]) {
    parts.push(new THREE.BoxGeometry(W, 0.014, t).translate(0, y, D / 2 - t / 2), new THREE.BoxGeometry(W, 0.014, t).translate(0, y, -D / 2 + t / 2));
    parts.push(new THREE.BoxGeometry(t, 0.014, D).translate(W / 2 - t / 2, y, 0), new THREE.BoxGeometry(t, 0.014, D).translate(-W / 2 + t / 2, y, 0));
  }
  return mergeNI(parts);
}
function spoonGeo(): THREE.BufferGeometry {
  // Chinese soup spoon: a shallow scoop with a short upturned handle (lying along +z)
  const bowl = G.lathe([[0.0005, 0], [0.018, 0.002], [0.024, 0.012], [0.022, 0.014], [0.016, 0.005], [0.0005, 0.004]], 12);
  bowl.scale(1, 1, 1.5);
  const handle = new THREE.BoxGeometry(0.014, 0.004, 0.07).rotateX(-0.35).translate(0, 0.02, -0.06);
  return mergeNI([bowl, handle]);
}
function spoonGeoCached() {
  return G.cached('spoon', () => spoonGeo());
}
function cleaverGeo(): THREE.BufferGeometry {
  const blade = new THREE.BoxGeometry(0.2, 0.003, 0.1).translate(0, 0, 0);
  const handle = new THREE.CylinderGeometry(0.012, 0.014, 0.12, 8).rotateZ(Math.PI / 2).translate(0.16, 0.005, -0.03);
  return mergeNI([blade, handle]);
}
function kopiPotGeo(): THREE.BufferGeometry {
  const body = G.lathe([[0.0005, 0], [0.06, 0], [0.068, 0.01], [0.072, 0.12], [0.066, 0.2], [0.05, 0.24], [0.052, 0.245], [0.0005, 0.245]], 20, [1, 5]);
  const spout = new THREE.CylinderGeometry(0.008, 0.016, 0.24, 8).rotateZ(-0.75).translate(0.14, 0.15, 0);
  const handle = new THREE.TorusGeometry(0.06, 0.008, 6, 12, Math.PI).rotateZ(-Math.PI / 2).translate(-0.072, 0.13, 0);
  return mergeNI([body, spout, handle]);
}
function noodleBasketGeo(): THREE.BufferGeometry {
  // wire noodle-blanching basket on a long handle
  const cup = G.lathe([[0.0005, 0], [0.05, 0], [0.065, 0.08], [0.066, 0.12]], 14);
  const handle = new THREE.CylinderGeometry(0.006, 0.006, 0.35, 6).translate(0, 0.25, -0.03);
  return mergeNI([cup, handle]);
}
/** What fills the trays in a stall's display case. */
function trayKinds(pk: string, dishes: string[]): string[] {
  if (pk === 'trays' || pk === 'padang') return ['tray_curry_chicken', 'tray_tofu', 'tray_veg', 'tray_sweet_sour', 'tray_fried_fish'];
  if (pk === 'noodle') return ['tray_veg', ...dishes];
  return dishes.length ? dishes : ['tray_veg'];
}

/** Wall posters (4 x 2 cells of 256 x 362): grade cards A and B, a lunar calendar, and five posters. */
function paintPosters(): THREE.CanvasTexture {
  const W = 256, H = 362;
  return canvasTexture(W * 4, H * 2, (g) => {
    const cell = (i: number, draw: (x: number, y: number) => void) => draw((i % 4) * W, Math.floor(i / 4) * H);
    const text = (t: string, x: number, y: number, font: string, col: string, align: CanvasTextAlign = 'center') => {
      g.fillStyle = col;
      g.font = font;
      g.textAlign = align;
      g.textBaseline = 'middle';
      g.fillText(t, x, y);
    };
    const CN = `${CJK_SANS}`;
    // 0, 1: hygiene grade cards (invented layout)
    for (const [i, grade, col] of [[0, 'A', '#1f7a3a'], [1, 'B', '#1d5fa8']] as const)
      cell(i, (x, y) => {
        g.fillStyle = '#fbfbf6';
        g.fillRect(x, y, W, H);
        g.fillStyle = col;
        g.fillRect(x, y, W, 46);
        text('FOOD HYGIENE GRADE', x + W / 2, y + 23, 'bold 18px Arial', '#fff');
        g.strokeStyle = col;
        g.lineWidth = 10;
        g.beginPath();
        g.arc(x + W / 2, y + 170, 88, 0, Math.PI * 2);
        g.stroke();
        text(grade, x + W / 2, y + 176, 'bold 130px "Arial Black",Arial', col);
        text('食品卫生等级', x + W / 2, y + 290, `bold 22px ${CN}`, '#333');
        text('Display at stall front · Valid 2026/27', x + W / 2, y + 328, '12px Arial', '#555');
      });
    // 2: lunar calendar
    cell(2, (x, y) => {
      g.fillStyle = '#c8161d';
      g.fillRect(x, y, W, H);
      g.fillStyle = '#f6d36a';
      g.fillRect(x + 10, y + 10, W - 20, 120);
      text('福', x + W / 2, y + 72, `bold 90px ${CN}`, '#c8161d');
      g.fillStyle = '#fffaf0';
      g.fillRect(x + 12, y + 140, W - 24, H - 152);
      text('2026  丙午年', x + W / 2, y + 160, `bold 18px ${CN}`, '#c8161d');
      for (let d = 0; d < 35; d++) {
        const cx = x + 30 + (d % 7) * 33, cy = y + 192 + Math.floor(d / 7) * 32;
        text(String((d % 31) + 1), cx, cy, 'bold 15px Arial', d % 7 === 0 ? '#c8161d' : '#222');
        text(['初一', '初二', '初三', '初四', '初五', '初六', '初七'][d % 7], cx, cy + 12, `8px ${CN}`, '#777');
      }
      text('Lim Brothers Hardware · 林兄弟五金', x + W / 2, y + H - 22, `bold 11px ${CN}`, '#c8161d'); // on the paper, clear of the red edge
    });
    // 3..7: stall-wall posters (all invented)
    const posters: [string, string, string, string][] = [
      ['RETURN YOUR TRAY', '请自行归还托盘', 'Keep our tables clean for the next diner', '#1f6f9a'],
      ['NO SMOKING', '禁止吸烟 · Dilarang Merokok', 'Fine up to $1,000', '#c8161d'],
      ['E-PAYMENT ACCEPTED', '可用电子付款', 'Scan at the counter · Cash also OK', '#6b2a8a'],
      ['SELF-SERVICE', '自助取餐 · Layan Diri', 'Please wait for your number', '#2e7d32'],
      ['NO CHOPE AT PEAK', '高峰时间请勿霸位', 'Be kind, share the table lah', '#e07b00'],
    ];
    posters.forEach(([en, cn, sub, col], k) =>
      cell(3 + k, (x, y) => {
        g.fillStyle = '#fdfdf9';
        g.fillRect(x, y, W, H);
        g.fillStyle = col;
        g.fillRect(x, y, W, 120);
        g.fillRect(x, y + H - 22, W, 22);
        g.fillStyle = 'rgba(255,255,255,0.18)';
        g.beginPath();
        g.arc(x + W - 30, y + 30, 70, 0, Math.PI * 2);
        g.fill();
        let fs = 34;
        g.font = `900 ${fs}px "Arial Black",Arial`;
        while (g.measureText(en).width > W - 24 && fs > 12) g.font = `900 ${--fs}px "Arial Black",Arial`;
        text(en, x + W / 2, y + 62, g.font, '#fff');
        text(cn, x + W / 2, y + 170, `bold 22px ${CN}`, '#222');
        text(sub, x + W / 2, y + 215, '14px Arial', '#444');
        // a simple pictogram
        g.strokeStyle = col;
        g.lineWidth = 8;
        g.strokeRect(x + W / 2 - 50, y + 245, 100, 70);
        g.beginPath();
        g.moveTo(x + W / 2 - 50, y + 245);
        g.lineTo(x + W / 2 + 50, y + 315);
        g.stroke();
      })
    );
  });
}
function clockTexture(): THREE.CanvasTexture {
  return canvasTexture(256, 256, (g) => {
    g.fillStyle = '#fbfaf5';
    g.beginPath();
    g.arc(128, 128, 126, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = '#222';
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.font = 'bold 26px Arial';
    for (let h = 1; h <= 12; h++) {
      const a = (h / 12) * Math.PI * 2;
      g.fillText(String(h), 128 + Math.sin(a) * 96, 128 - Math.cos(a) * 96);
    }
    g.font = '12px Arial';
    g.fillStyle = '#c8161d';
    g.fillText('ZOUBA QUARTZ', 128, 170);
    const hand = (a: number, L: number, w: number, c: string) => {
      g.strokeStyle = c;
      g.lineWidth = w;
      g.lineCap = 'round';
      g.beginPath();
      g.moveTo(128, 128);
      g.lineTo(128 + Math.sin(a) * L, 128 - Math.cos(a) * L);
      g.stroke();
    };
    hand((12.4 / 12) * Math.PI * 2, 58, 7, '#111');
    hand((24 / 60) * Math.PI * 2, 86, 5, '#111');
    hand((41 / 60) * Math.PI * 2, 92, 2, '#c8161d');
  });
}

