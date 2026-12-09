// Shared PBR materials and the small canvas textures behind them, for the close-up props: brushed
// stainless (anisotropic, streaked roughness, water spots), two-layer glass (faint tint plus an
// additive reflection layer, so reflections stay bright on a see-through pane), condensation,
// glazed melamine, translucent PP plastic, enamel, lacquered roast meat, and the drink label atlas
// (invented brands only). Everything here is created once and disposed with the dressing.
import * as THREE from 'three';
import { rand } from '../hawkerArt';
import { skinNormalTex } from './propGeo';
import { useHallProbe } from '../maxwellLight';

type G = CanvasRenderingContext2D;
const owned: (THREE.Material | THREE.Texture)[] = [];
function keep<T extends THREE.Material | THREE.Texture>(x: T): T {
  owned.push(x);
  return x;
}
function canvas(w: number, h: number, draw: (g: G) => void, srgb = true, repeat = true): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return keep(t);
}

/** Brushed stainless roughness: long horizontal grain, a few scratches, dried water spots, finger smudges. */
function steelRoughTex(seed: number, wet = 0): THREE.CanvasTexture {
  return canvas(512, 512, (g) => {
    const r = rand(seed);
    g.fillStyle = 'rgb(95,95,95)';
    g.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      const v = 70 + Math.floor(r() * 70);
      g.fillStyle = `rgba(${v},${v},${v},0.35)`;
      g.fillRect(r() * 512, r() * 512, 40 + r() * 260, 1);
    }
    // scratches: thin bright (rougher) arcs at random angles
    g.lineCap = 'round';
    for (let i = 0; i < 40; i++) {
      g.strokeStyle = `rgba(${150 + r() * 80},${150 + r() * 80},${150 + r() * 80},${0.25 + r() * 0.4})`;
      g.lineWidth = 0.6 + r();
      g.beginPath();
      const x = r() * 512, y = r() * 512, a = r() * Math.PI, L = 15 + r() * 80;
      g.moveTo(x, y);
      g.quadraticCurveTo(x + Math.cos(a) * L * 0.5 + (r() - 0.5) * 10, y + Math.sin(a) * L * 0.5 + (r() - 0.5) * 10, x + Math.cos(a) * L, y + Math.sin(a) * L);
      g.stroke();
    }
    // water spots: rough rings with smoother centres
    for (let i = 0; i < 25 + wet * 60; i++) {
      const x = r() * 512, y = r() * 512, rr = 1.5 + r() * 4;
      g.strokeStyle = `rgba(160,160,160,${0.12 + r() * 0.2})`;
      g.lineWidth = 0.8 + r() * 1.2;
      g.beginPath();
      g.ellipse(x, y, rr, rr * (0.7 + r() * 0.3), r() * 3, 0, Math.PI * 2);
      g.stroke();
    }
    // smudges (rougher, cloudy)
    for (let i = 0; i < 18; i++) {
      const x = r() * 512, y = r() * 512, rr = 20 + r() * 60;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, `rgba(170,170,170,${0.15 + r() * 0.2})`);
      gr.addColorStop(1, 'rgba(170,170,170,0)');
      g.fillStyle = gr;
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  }, false);
}
/** Faint colour variation for stainless (grime at the edges is in the geometry's AO band). */
function steelColorTex(seed: number): THREE.CanvasTexture {
  return canvas(256, 256, (g) => {
    const r = rand(seed + 1);
    g.fillStyle = '#d9dcdf';
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 900; i++) {
      const v = 200 + Math.floor(r() * 50);
      g.fillStyle = `rgba(${v},${v + 1},${v + 3},0.25)`;
      g.fillRect(r() * 256, r() * 256, 20 + r() * 120, 1);
    }
    for (let i = 0; i < 10; i++) {
      const x = r() * 256, y = r() * 256, rr = 10 + r() * 40;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, 'rgba(150,150,150,0.10)');
      gr.addColorStop(1, 'rgba(150,150,150,0)');
      g.fillStyle = gr;
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
  });
}

/** Fridge-door condensation: droplets thick at the bottom and edges, a frosted rim round the frame. */
function condensationTex(): THREE.CanvasTexture {
  return canvas(256, 512, (g) => {
    const r = rand(51);
    g.clearRect(0, 0, 256, 512);
    // frost band hugging the frame
    const edge = (x0: number, y0: number, x1: number, y1: number, gx: number, gy: number, gx1: number, gy1: number) => {
      const gr = g.createLinearGradient(gx, gy, gx1, gy1);
      gr.addColorStop(0, 'rgba(255,255,255,0.45)');
      gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr;
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
    };
    edge(0, 0, 16, 512, 0, 0, 16, 0);
    edge(240, 0, 256, 512, 256, 0, 240, 0);
    edge(0, 470, 256, 512, 0, 512, 0, 470);
    edge(0, 0, 256, 10, 0, 0, 0, 10);
    // droplets only along the frame and the bottom edge, where the cold glass meets the warm air
    for (let i = 0; i < 1400; i++) {
      const x = r() * 256, y = r() * 512;
      const d = Math.min(x, 256 - x, 512 - y, y * 2);
      if (r() > Math.exp(-d / 18)) continue;
      const rr = 0.7 + r() * r() * 2.6;
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.beginPath();
      g.arc(x, y, rr, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = 'rgba(255,255,255,0.9)';
      g.fillRect(x - rr * 0.4, y - rr * 0.5, Math.max(1, rr * 0.35), Math.max(1, rr * 0.35));
    }
    for (let i = 0; i < 5; i++) {
      const x = r() < 0.5 ? 8 + r() * 26 : 222 + r() * 26, y0 = 200 + r() * 200, L = 30 + r() * 80;
      g.strokeStyle = 'rgba(255,255,255,0.0)';
      g.fillStyle = 'rgba(255,255,255,0.35)';
      g.fillRect(x, y0, 1.6, L);
      g.clearRect(x - 2, y0 + 4, 1, L - 8);
      g.fillStyle = 'rgba(255,255,255,0.8)';
      g.beginPath();
      g.arc(x + 0.8, y0 + L, 2.4, 0, Math.PI * 2);
      g.fill();
    }
  }, false, false);
}

/** Rim band for hawker melamine (lathe v: outside 0..~0.45, rim ~0.5, inside up to 1). */
function melamineTex(band: string, motif: string): THREE.CanvasTexture {
  return canvas(256, 128, (g) => {
    g.fillStyle = '#f5f2ea';
    g.fillRect(0, 0, 256, 128);
    // v = 1 - y/128 in canvas space: rim at v ~0.47..0.56 -> y ~56..68
    g.fillStyle = band;
    g.fillRect(0, 55, 256, 3);
    g.fillRect(0, 69, 256, 2);
    for (let x = 0; x < 256; x += 16) {
      g.fillStyle = motif;
      g.beginPath();
      g.ellipse(x + 8, 63.5, 3.5, 2.2, 0, 0, Math.PI * 2);
      g.fill();
    }
    // faint wear in the well
    const r = rand(band.length * 31);
    for (let i = 0; i < 160; i++) {
      g.fillStyle = `rgba(120,110,90,${r() * 0.05})`;
      g.fillRect(r() * 256, 80 + r() * 48, 4 + r() * 20, 1);
    }
  });
}

// ------------------------------------------------------------------ drink labels (invented brands)
export const LABEL_COLS = 4;
export const LABEL_ROWS = 4;
interface Brand { name: string; sub: string; bg: string; fg: string; accent: string; cn?: string; motif: 'beans' | 'wave' | 'flower' | 'drop' | 'fruit' | 'stripe' | 'leaf' | 'grain' }
export const BRANDS: Brand[] = [
  { name: 'KOPI KAW', sub: 'Nanyang Coffee · Less Sweet', bg: '#3b2416', fg: '#f3e1c2', accent: '#c88a3c', cn: '咖啡', motif: 'beans' },
  { name: 'SHIOK!', sub: 'COLA · Ice Cold', bg: '#c8161d', fg: '#ffffff', accent: '#ffd23f', motif: 'wave' },
  { name: 'AH MA', sub: 'Chrysanthemum Tea', bg: '#f5d03b', fg: '#2e5e1e', accent: '#ffffff', cn: '菊花茶', motif: 'flower' },
  { name: 'BANDUNG', sub: 'Rose Milk Bliss', bg: '#f29bb8', fg: '#7a1240', accent: '#ffffff', motif: 'flower' },
  { name: 'LYCHEE LAH', sub: 'Sparkling Lychee', bg: '#fbe3ea', fg: '#c2185b', accent: '#5aa02c', motif: 'fruit' },
  { name: 'SEJUK', sub: 'Isotonic Drink', bg: '#1d6fd8', fg: '#ffffff', accent: '#9fd8ff', motif: 'drop' },
  { name: 'KAMPUNG', sub: 'Soya Bean Milk', bg: '#f4ecd2', fg: '#2c6e2f', accent: '#c9a24a', cn: '豆奶', motif: 'grain' },
  { name: 'TEH-O LIMAU', sub: 'Iced Lemon Tea', bg: '#b5651d', fg: '#fff6d8', accent: '#9ccc3c', motif: 'leaf' },
  { name: 'MERLION', sub: 'Spring Water', bg: '#e6f4fb', fg: '#0d5b9b', accent: '#7cc4ea', motif: 'wave' },
  { name: 'ORANGE KAKI', sub: '100% Juice', bg: '#f28c1b', fg: '#ffffff', accent: '#ffe07a', motif: 'fruit' },
  { name: 'SARSI UNCLE', sub: 'Since 1962', bg: '#5c1424', fg: '#f2c768', accent: '#f2c768', motif: 'stripe' },
  { name: 'XIAN CAO', sub: 'Grass Jelly Drink', bg: '#14181a', fg: '#8fd14f', accent: '#3a7d2a', cn: '仙草', motif: 'leaf' },
  { name: 'PANDAN FIZZ', sub: 'Sparkling Pandan', bg: '#2aa84a', fg: '#ffffff', accent: '#c8f06a', motif: 'leaf' },
  { name: 'WINTERMELON', sub: 'Tea Drink', bg: '#1f6f6a', fg: '#f6e7c1', accent: '#a8743c', cn: '冬瓜茶', motif: 'stripe' },
  { name: 'CHENDOL', sub: 'Coconut Milk Drink', bg: '#7cbf4a', fg: '#4a2a10', accent: '#f2ead2', motif: 'drop' },
  { name: 'LEMON BARLEY', sub: 'Less Sugar', bg: '#f6e27a', fg: '#6a4a10', accent: '#ffffff', cn: '薏米水', motif: 'grain' },
];
function drawLabel(g: G, b: Brand, x: number, y: number, w: number, h: number, seed: number) {
  const r = rand(seed);
  g.save();
  g.beginPath();
  g.rect(x, y, w, h);
  g.clip();
  const gr = g.createLinearGradient(x, y, x, y + h);
  gr.addColorStop(0, b.bg);
  gr.addColorStop(1, shadeHex(b.bg, -25));
  g.fillStyle = gr;
  g.fillRect(x, y, w, h);
  // motif band
  g.globalAlpha = 0.35;
  g.fillStyle = b.accent;
  for (let k = 0; k < 14; k++) {
    const px = x + r() * w, py = y + r() * h, s = h * (0.05 + r() * 0.08);
    g.beginPath();
    if (b.motif === 'stripe') g.rect(px, y, s * 0.4, h);
    else if (b.motif === 'wave') g.ellipse(px, y + h * 0.82, s * 3, s * 0.6, 0, 0, Math.PI * 2);
    else g.ellipse(px, py, s, s * (b.motif === 'beans' || b.motif === 'grain' ? 0.6 : 1), r() * 3, 0, Math.PI * 2);
    g.fill();
  }
  g.globalAlpha = 1;
  // the label repeats twice round the can so a face always shows the brand
  for (const ox of [0, w / 2]) {
    const cx = x + ox + w / 4;
    g.fillStyle = b.fg;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    let fs = h * 0.24;
    g.font = `900 ${fs}px "Arial Black","Helvetica Neue",Arial,sans-serif`;
    while (g.measureText(b.name).width > w * 0.44 && fs > 6) {
      fs -= 1;
      g.font = `900 ${fs}px "Arial Black","Helvetica Neue",Arial,sans-serif`;
    }
    g.fillText(b.name, cx, y + h * 0.42);
    g.font = `600 ${h * 0.1}px "Avenir Next",Arial,sans-serif`;
    g.fillText(b.sub, cx, y + h * 0.62);
    if (b.cn) {
      g.font = `700 ${h * 0.14}px "PingFang SC","Heiti SC","Noto Sans CJK SC",sans-serif`;
      g.fillText(b.cn, cx, y + h * 0.2);
    }
    g.fillStyle = b.accent;
    g.fillRect(cx - w * 0.18, y + h * 0.72, w * 0.36, h * 0.025);
  }
  // barcode + small print on the seam
  g.fillStyle = '#ffffff';
  g.fillRect(x + w * 0.47, y + h * 0.66, w * 0.06, h * 0.2);
  g.fillStyle = '#111';
  for (let k = 0; k < 12; k++) g.fillRect(x + w * 0.475 + k * w * 0.0042, y + h * 0.68, r() < 0.5 ? 1 : 2, h * 0.14);
  g.fillStyle = shadeHex(b.fg, 0);
  g.globalAlpha = 0.6;
  g.font = `${Math.max(5, h * 0.045)}px Arial`;
  g.fillText('325 ml', x + w * 0.5, y + h * 0.92);
  g.globalAlpha = 1;
  g.restore();
}
function shadeHex(hex: string, amt: number): string {
  const n = parseInt(hex.slice(1), 16);
  const c = (s: number) => Math.max(0, Math.min(255, ((n >> s) & 255) + amt));
  return `rgb(${c(16)},${c(8)},${c(0)})`;
}

/** Mottled skin for roast and poached meats (sphere UVs). */
function skinTex(base: string, dark: string, seed: number): THREE.CanvasTexture {
  return canvas(256, 256, (g) => {
    const r = rand(seed);
    g.fillStyle = base;
    g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 260; i++) {
      const x = r() * 256, y = r() * 256, rr = 3 + r() * 18;
      const gr = g.createRadialGradient(x, y, 0, x, y, rr);
      gr.addColorStop(0, dark + '55');
      gr.addColorStop(1, dark + '00');
      g.fillStyle = gr;
      g.fillRect(x - rr, y - rr, rr * 2, rr * 2);
    }
    // darker toward the poles (wing tips, neck, legs) and glaze drips running down
    const vg = g.createLinearGradient(0, 0, 0, 256);
    vg.addColorStop(0, dark + 'aa');
    vg.addColorStop(0.22, dark + '00');
    vg.addColorStop(0.78, dark + '00');
    vg.addColorStop(1, dark + 'cc');
    g.fillStyle = vg;
    g.fillRect(0, 0, 256, 256);
    g.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const x = r() * 256, y = 40 + r() * 120;
      g.strokeStyle = dark + '44';
      g.lineWidth = 2 + r() * 4;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + (r() - 0.5) * 6, y + 30 + r() * 80);
      g.stroke();
    }
    for (let i = 0; i < 400; i++) {
      g.fillStyle = `rgba(255,240,200,${r() * 0.15})`;
      g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
    }
  });
}

// ------------------------------------------------------------------ the material set
export interface PropMats {
  steel: THREE.MeshPhysicalMaterial; // brushed stainless, anisotropic along u
  steelWet: THREE.MeshPhysicalMaterial; // sink / prep surfaces
  steelDark: THREE.MeshStandardMaterial; // seasoned carbon steel (woks)
  alu: THREE.MeshStandardMaterial; // spun aluminium pots and kopi pots
  glassTint: THREE.MeshPhysicalMaterial;
  glassReflect: THREE.MeshPhysicalMaterial;
  glassEdge: THREE.MeshStandardMaterial;
  condensation: THREE.MeshStandardMaterial;
  melamine: THREE.MeshPhysicalMaterial[]; // a few rim patterns
  ceramic: THREE.MeshPhysicalMaterial; // kopi cups
  pp: THREE.MeshPhysicalMaterial; // clear PP cups and lids
  canMetal: THREE.MeshStandardMaterial;
  labels: THREE.MeshPhysicalMaterial; // cans/bottles: label atlas via aCell
  labelsLit: THREE.MeshPhysicalMaterial; // the same inside a lit chiller
  petClear: THREE.MeshPhysicalMaterial;
  capColors: THREE.MeshStandardMaterial;
  duck: THREE.MeshPhysicalMaterial;
  chicken: THREE.MeshPhysicalMaterial;
  roastChicken: THREE.MeshPhysicalMaterial;
  charSiew: THREE.MeshPhysicalMaterial;
  enamelRed: THREE.MeshPhysicalMaterial; // gas cylinders
  enamelGrey: THREE.MeshPhysicalMaterial;
  blackPlastic: THREE.MeshStandardMaterial;
  whitePaint: THREE.MeshStandardMaterial;
  flame: THREE.MeshBasicMaterial;
  tube: THREE.MeshBasicMaterial; // fluorescent tube
  chopstick: THREE.MeshStandardMaterial;
  rubber: THREE.MeshStandardMaterial;
  liquids: Record<'kopi' | 'teh' | 'soy' | 'chilli' | 'lime' | 'sugarcane' | 'syrup' | 'water' | 'broth' | 'curry' | 'congee' | 'oil', THREE.MeshPhysicalMaterial>;
  labelAtlas: THREE.CanvasTexture;
}

let mats: PropMats | null = null;
/** Per-instance atlas cell: vMapUv = uv * (1/cols, 1/rows) + cell offset (aCell attribute). */
export function atlasInstanced<T extends THREE.Material>(m: T, cols: number, rows: number): T {
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aCell;')
      .replace(
        '#include <uv_vertex>',
        `#include <uv_vertex>
#ifdef USE_MAP
  { float cc = floor(aCell + 0.5); vec2 cs = vec2(${(1 / cols).toFixed(6)}, ${(1 / rows).toFixed(6)});
    vMapUv = vec2(clamp(uv.x, 0.0, 1.0), clamp(uv.y, 0.002, 0.998)) * cs + vec2(mod(cc, ${cols.toFixed(1)}), ${(rows - 1).toFixed(1)} - floor(cc / ${cols.toFixed(1)})) * cs;
#ifdef USE_EMISSIVEMAP
    vEmissiveMapUv = vMapUv;
#endif
  }
#endif`
      );
  };
  m.customProgramCacheKey = () => `atlas${cols}x${rows}`;
  return m;
}

export function propMats(): PropMats {
  if (mats) (window as any).__propMats = mats;
  if (mats) return mats;
  const rough = steelRoughTex(11);
  const roughWet = steelRoughTex(29, 1);
  const col = steelColorTex(5);
  const steelOpts = (r: THREE.Texture): THREE.MeshPhysicalMaterialParameters => ({
    color: '#cdd4dc',
    map: col,
    metalness: 1,
    roughness: 1,
    roughnessMap: r,
    anisotropy: 0.55,
    anisotropyRotation: 0,
    envMapIntensity: 1.0,
  });
  const steel = keep(new THREE.MeshPhysicalMaterial(steelOpts(rough)));
  const steelWet = keep(new THREE.MeshPhysicalMaterial({ ...steelOpts(roughWet), roughness: 0.85 }));
  const labelAtlas = canvas(256 * LABEL_COLS, 128 * LABEL_ROWS, (g) => BRANDS.forEach((b, i) => drawLabel(g, b, (i % LABEL_COLS) * 256, Math.floor(i / LABEL_COLS) * 128, 256, 128, i * 7 + 3)), true, false);
  const labels = atlasInstanced(keep(new THREE.MeshPhysicalMaterial({ map: labelAtlas, metalness: 0.55, roughness: 0.28, clearcoat: 0.6, clearcoatRoughness: 0.12 })), LABEL_COLS, LABEL_ROWS);
  const labelsLit = atlasInstanced(keep(new THREE.MeshPhysicalMaterial({ map: labelAtlas, emissiveMap: labelAtlas, emissive: '#ffffff', emissiveIntensity: 0.32, metalness: 0.45, roughness: 0.3, clearcoat: 0.6, clearcoatRoughness: 0.1 })), LABEL_COLS, LABEL_ROWS);
  const liquid = (c: string, o: THREE.MeshPhysicalMaterialParameters = {}) => keep(new THREE.MeshPhysicalMaterial({ color: c, roughness: 0.08, clearcoat: 1, clearcoatRoughness: 0.05, ...o }));
  const skinN = keep(skinNormalTex(5));
  mats = {
    steel,
    steelWet,
    steelDark: keep(new THREE.MeshStandardMaterial({ color: '#2a2622', metalness: 0.75, roughness: 0.38 })),
    alu: keep(new THREE.MeshStandardMaterial({ color: '#c9ccce', metalness: 0.9, roughness: 0.34, roughnessMap: rough })),
    glassTint: keep(new THREE.MeshPhysicalMaterial({ side: THREE.DoubleSide, color: '#d8ebe4', transparent: true, opacity: 0.07, roughness: 0.05, metalness: 0, depthWrite: false })),
    glassReflect: keep(new THREE.MeshPhysicalMaterial({ color: '#000000', roughness: 0.03, metalness: 0, specularIntensity: 1, ior: 1.52, envMapIntensity: 0.3, side: THREE.DoubleSide, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false })),
    glassEdge: keep(new THREE.MeshStandardMaterial({ color: '#8fc4a8', roughness: 0.1, transparent: true, opacity: 0.55 })),
    condensation: keep(new THREE.MeshStandardMaterial({ color: '#ffffff', alphaMap: condensationTex(), transparent: true, opacity: 0.7, roughness: 0.25, depthWrite: false })),
    melamine: [
      ['#2a5fa8', '#2a5fa8'],
      ['#2e8a4a', '#d9433a'],
      ['#c8402c', '#e7b23a'],
      ['#f5f2ea', '#f5f2ea'],
    ].map(([b, m]) => keep(new THREE.MeshPhysicalMaterial({ map: melamineTex(b, m), roughness: 0.38, clearcoat: 0.7, clearcoatRoughness: 0.18 }))),
    ceramic: keep(new THREE.MeshPhysicalMaterial({ map: melamineTex('#2e7d4f', '#2e7d4f'), roughness: 0.2, clearcoat: 1, clearcoatRoughness: 0.06 })),
    pp: keep(new THREE.MeshPhysicalMaterial({ color: '#f4f6f6', transparent: true, opacity: 0.38, roughness: 0.22, clearcoat: 0.6, depthWrite: false, side: THREE.DoubleSide })),
    canMetal: keep(new THREE.MeshStandardMaterial({ color: '#d0d4d8', metalness: 1, roughness: 0.25 })),
    labels,
    labelsLit,
    petClear: keep(new THREE.MeshPhysicalMaterial({ color: '#e8f4ff', transparent: true, opacity: 0.3, roughness: 0.05, clearcoat: 1, depthWrite: false })),
    capColors: keep(new THREE.MeshStandardMaterial({ color: '#e8e8e8', roughness: 0.45 })),
    duck: keep(new THREE.MeshPhysicalMaterial({ map: skinTex('#8a3414', '#4e1a08', 17), normalMap: skinN, normalScale: new THREE.Vector2(0.7, 0.7), color: '#ffffff', roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12, sheen: 0.4, sheenColor: new THREE.Color('#d4682a') })),
    chicken: keep(new THREE.MeshPhysicalMaterial({ map: skinTex('#f1dc8c', '#c8a050', 13), normalMap: skinN, normalScale: new THREE.Vector2(0.6, 0.6), sheenRoughness: 0.4, roughness: 0.3, clearcoat: 1, clearcoatRoughness: 0.08, sheen: 0.5, sheenColor: new THREE.Color('#fff2c0') })),
    roastChicken: keep(new THREE.MeshPhysicalMaterial({ map: skinTex('#a8501a', '#4a1806', 23), normalMap: skinN, normalScale: new THREE.Vector2(0.7, 0.7), roughness: 0.28, clearcoat: 1, clearcoatRoughness: 0.06, sheen: 0.4, sheenColor: new THREE.Color('#ffb060') })),
    charSiew: keep(new THREE.MeshPhysicalMaterial({ color: '#8a1e12', roughness: 0.35, clearcoat: 1, clearcoatRoughness: 0.15 })),
    enamelRed: keep(new THREE.MeshPhysicalMaterial({ color: '#c2411f', roughness: 0.45, metalness: 0.2, clearcoat: 0.5, clearcoatRoughness: 0.35 })),
    enamelGrey: keep(new THREE.MeshPhysicalMaterial({ color: '#8d9497', roughness: 0.5, metalness: 0.3, clearcoat: 0.3 })),
    blackPlastic: keep(new THREE.MeshStandardMaterial({ color: '#141516', roughness: 0.55 })),
    whitePaint: keep(new THREE.MeshStandardMaterial({ color: '#f1f1ee', roughness: 0.45 })),
    flame: keep(new THREE.MeshBasicMaterial({ color: '#4f8dff', transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending, depthWrite: false })),
    tube: keep(new THREE.MeshBasicMaterial({ color: '#f4fbff' })),
    chopstick: keep(new THREE.MeshStandardMaterial({ color: '#c9a46a', roughness: 0.65 })),
    rubber: keep(new THREE.MeshStandardMaterial({ color: '#232323', roughness: 0.8 })),
    liquids: {
      kopi: liquid('#3a1c0c'),
      teh: liquid('#b07a46'),
      soy: liquid('#140a05'),
      chilli: liquid('#c8361c', { roughness: 0.3 }),
      lime: liquid('#a8c43a', { roughness: 0.4 }),
      sugarcane: liquid('#c9cf7a', { transparent: true, opacity: 0.9 }),
      syrup: liquid('#c81e3a'),
      water: liquid('#cfe3ea', { transparent: true, opacity: 0.4 }),
      broth: liquid('#c9a46a', { roughness: 0.12 }),
      curry: liquid('#c8601e', { roughness: 0.18 }),
      congee: liquid('#efe7d2', { roughness: 0.35, clearcoat: 0.3 }),
      oil: liquid('#2a1a0a', { roughness: 0.05 }),
    },
    labelAtlas,
  };
  return mats;
}

/** Point every reflective material at a local reflection probe (or back to the scene's sky). */
export function setPropEnv(env: THREE.Texture | null) {
  if (!mats) return;
  const list: THREE.Material[] = [mats.steel, mats.steelWet, mats.alu, mats.glassReflect, mats.glassTint, mats.canMetal, mats.labels, mats.labelsLit, mats.petClear, mats.pp, mats.ceramic, ...mats.melamine, mats.duck, mats.charSiew, mats.steelDark];
  for (const m of list) {
    // inside the hall the probe is box-projected and not darkened by the roof's sky visibility (maxwellLight.ts)
    if (env) useHallProbe(m as THREE.MeshStandardMaterial);
    (m as THREE.MeshStandardMaterial).envMap = env;
    m.needsUpdate = true;
  }
}

export function disposePropMats() {
  for (const x of owned.splice(0)) x.dispose();
  mats = null;
}
