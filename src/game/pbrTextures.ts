import * as THREE from 'three';

export interface PbrMaterialSet {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap?: THREE.CanvasTexture;
}

function makeCanvas(w: number, h: number) {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  return { canvas, ctx: canvas.getContext('2d')! };
}

function toTex(canvas: HTMLCanvasElement, srgb = true, rx = 1, ry = 1): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(rx, ry);
  tex.anisotropy = 8;
  return tex;
}

/** Realistic weathered Singapore asphalt with aggregate grain, tire wear & yellow double lines */
export function createAsphaltPbr(repeatX = 10): PbrMaterialSet {
  const { canvas: c, ctx } = makeCanvas(512, 512);
  const { canvas: b, ctx: bctx } = makeCanvas(512, 512);
  const { canvas: r, ctx: rctx } = makeCanvas(512, 512);

  // Base dark asphalt
  ctx.fillStyle = '#25282e';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#c8c8c8';
  rctx.fillRect(0, 0, 512, 512);

  // Subtle darker polished tire-track lanes
  for (const laneY of [125, 195, 315, 385]) {
    const grad = ctx.createLinearGradient(0, laneY - 24, 0, laneY + 24);
    grad.addColorStop(0, 'rgba(15,17,22,0)');
    grad.addColorStop(0.5, 'rgba(12,14,18,0.38)');
    grad.addColorStop(1, 'rgba(15,17,22,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, laneY - 24, 512, 48);

    // Tire tracks are slightly glossier (lower roughness)
    rctx.fillStyle = 'rgba(120,120,120,0.45)';
    rctx.fillRect(0, laneY - 16, 512, 32);
  }

  // Fine asphalt stone aggregate speckle
  for (let i = 0; i < 14000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 26 + Math.floor(Math.random() * 36);
    const sz = Math.random() > 0.8 ? 2 : 1;
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(x, y, sz, sz);
    const bv = 90 + Math.floor(Math.random() * 80);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, sz, sz);
  }

  // Subtle hair-line road tar seam cracks
  ctx.strokeStyle = 'rgba(12,13,16,0.55)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 256);
  ctx.lineTo(512, 256);
  ctx.stroke();

  // Authentic Singapore double-yellow curb lines (weathered slightly)
  ctx.fillStyle = '#d4a017';
  ctx.fillRect(0, 14, 512, 7);
  ctx.fillRect(0, 27, 512, 7);
  ctx.fillRect(0, 478, 512, 7);
  ctx.fillRect(0, 491, 512, 7);

  // Crisp thermoplastic dashed center lane divider
  ctx.fillStyle = '#e2e4e8';
  for (let x = 22; x < 512; x += 96) {
    ctx.fillRect(x, 250, 52, 11);
    bctx.fillStyle = '#e0e0e0';
    bctx.fillRect(x, 250, 52, 11);
  }

  const map = toTex(c, true, repeatX, 1);
  map.wrapT = THREE.ClampToEdgeWrapping;
  const bumpMap = toTex(b, false, repeatX, 1);
  bumpMap.wrapT = THREE.ClampToEdgeWrapping;
  const roughnessMap = toTex(r, false, repeatX, 1);
  roughnessMap.wrapT = THREE.ClampToEdgeWrapping;
  return { map, bumpMap, roughnessMap };
}

/** Realistic Singapore granite/concrete sidewalk paving with grout joints & weathering */
export function createSidewalkPbr(repeat = 30): PbrMaterialSet {
  const { canvas: c, ctx } = makeCanvas(512, 512);
  const { canvas: b, ctx: bctx } = makeCanvas(512, 512);

  ctx.fillStyle = '#b4aca0';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#a0a0a0';
  bctx.fillRect(0, 0, 512, 512);

  const tileW = 128;
  const tileH = 128;
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 4; col++) {
      const ox = col * tileW + (row % 2 === 1 ? 64 : 0);
      const oy = row * tileH;
      const tone = 165 + Math.floor(Math.random() * 20);
      ctx.fillStyle = `rgb(${tone},${tone - 5},${tone - 14})`;
      ctx.fillRect(ox % 512, oy, tileW - 3, tileH - 3);

      // Grout depression
      bctx.strokeStyle = '#383838';
      bctx.lineWidth = 4;
      bctx.strokeRect(ox % 512, oy, tileW, tileH);
    }
  }

  // Granite mineral speckle & tropical rain weathering
  for (let i = 0; i < 6500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const d = Math.random() > 0.5 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)';
    ctx.fillStyle = d;
    ctx.fillRect(x, y, 2, 2);
  }

  return {
    map: toTex(c, true, repeat, repeat),
    bumpMap: toTex(b, false, repeat, repeat),
  };
}

/** Authentic Maxwell Food Centre terrazzo / retro hawker floor tiles */
export function createHawkerFloorPbr(): PbrMaterialSet {
  const { canvas: c, ctx } = makeCanvas(512, 512);
  const { canvas: b, ctx: bctx } = makeCanvas(512, 512);
  const { canvas: r, ctx: rctx } = makeCanvas(512, 512);

  ctx.fillStyle = '#cfc4b2';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#b0b0b0';
  bctx.fillRect(0, 0, 512, 512);
  rctx.fillStyle = '#909090';
  rctx.fillRect(0, 0, 512, 512);

  const sz = 128;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#d8cebc' : '#c6baa5';
      ctx.fillRect(x * sz + 2, y * sz + 2, sz - 4, sz - 4);
      // Terrazzo flecks
      for (let k = 0; k < 180; k++) {
        ctx.fillStyle = k % 3 === 0 ? '#8c7d6b' : k % 3 === 1 ? '#ebe4d6' : '#57534e';
        ctx.fillRect(x * sz + 4 + Math.random() * (sz - 8), y * sz + 4 + Math.random() * (sz - 8), 3, 2);
      }
      bctx.strokeStyle = '#303030';
      bctx.lineWidth = 4;
      bctx.strokeRect(x * sz, y * sz, sz, sz);
      rctx.strokeStyle = '#ececec';
      rctx.lineWidth = 4;
      rctx.strokeRect(x * sz, y * sz, sz, sz);
    }
  }

  return {
    map: toTex(c, true, 9, 7),
    bumpMap: toTex(b, false, 9, 7),
    roughnessMap: toTex(r, false, 9, 7),
  };
}

/** Realistic weathered Singapore heritage shophouse facade with Peranakan tiles & louvered shutters */
export function createShophousePbr(
  wallHex: string,
  shutterHex: string,
  tileHex: string
): PbrMaterialSet {
  const { canvas: c, ctx } = makeCanvas(512, 768);
  const { canvas: b, ctx: bctx } = makeCanvas(512, 768);

  // Stucco plaster wall
  ctx.fillStyle = wallHex;
  ctx.fillRect(0, 0, 512, 768);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 768);

  // Subtle tropical weathering & stucco noise
  for (let i = 0; i < 9000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 768;
    ctx.fillStyle = Math.random() > 0.5 ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.04)';
    ctx.fillRect(x, y, 2, 2);
  }
  // Rain stain gradient under roof cornice
  const stain = ctx.createLinearGradient(0, 0, 0, 90);
  stain.addColorStop(0, 'rgba(35,30,25,0.22)');
  stain.addColorStop(1, 'rgba(35,30,25,0)');
  ctx.fillStyle = stain;
  ctx.fillRect(0, 0, 512, 90);

  // Ornate white stucco cornices & pilasters
  ctx.fillStyle = '#f8f5ec';
  ctx.fillRect(0, 26, 512, 22);
  ctx.fillRect(0, 392, 512, 20);
  ctx.fillRect(10, 26, 26, 742);
  ctx.fillRect(476, 26, 26, 742);
  ctx.fillRect(244, 26, 24, 386);
  bctx.fillStyle = '#dcdcdc';
  bctx.fillRect(0, 26, 512, 22);
  bctx.fillRect(0, 392, 512, 20);

  // Upper floor: 2 detailed Peranakan French louvered windows with fanlights
  const drawWindow = (cx: number) => {
    // Recessed shadow frame
    ctx.fillStyle = '#f8f5ec';
    ctx.fillRect(cx - 86, 118, 172, 238);
    // Fanlight stained-glass arch
    ctx.fillStyle = '#0f766e';
    ctx.beginPath();
    ctx.arc(cx, 122, 62, Math.PI, 0);
    ctx.fill();
    ctx.strokeStyle = '#fef3c7';
    ctx.lineWidth = 4;
    ctx.stroke();

    // Dark interior room behind glass + warm curtains
    const glassGrad = ctx.createLinearGradient(cx, 130, cx, 340);
    glassGrad.addColorStop(0, '#1e293b');
    glassGrad.addColorStop(0.65, '#334155');
    glassGrad.addColorStop(1, '#475569');
    ctx.fillStyle = glassGrad;
    ctx.fillRect(cx - 56, 130, 112, 210);
    // Subtle warm indoor glow
    ctx.fillStyle = 'rgba(253, 224, 71, 0.16)';
    ctx.fillRect(cx - 48, 140, 96, 190);

    // Timber louvered shutters flanking both sides
    for (const sx of [cx - 94, cx + 56]) {
      ctx.fillStyle = shutterHex;
      ctx.fillRect(sx, 130, 38, 210);
      bctx.fillStyle = '#c8c8c8';
      bctx.fillRect(sx, 130, 38, 210);
      ctx.strokeStyle = 'rgba(0,0,0,0.32)';
      ctx.lineWidth = 2;
      for (let sy = 140; sy < 334; sy += 10) {
        ctx.beginPath();
        ctx.moveTo(sx + 4, sy);
        ctx.lineTo(sx + 34, sy);
        ctx.stroke();
      }
    }

    // Window sill & decorative Peranakan ceramic tiles below sill
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(cx - 92, 340, 184, 14);
    ctx.fillStyle = tileHex;
    for (let tx = cx - 72; tx <= cx + 48; tx += 30) {
      ctx.fillRect(tx, 358, 24, 24);
      ctx.fillStyle = '#fef9c3';
      ctx.beginPath();
      ctx.arc(tx + 12, 370, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = tileHex;
    }
  };

  drawWindow(134);
  drawWindow(378);

  // Ground floor recessed storefront + warm shop interior + Peranakan dado tiles
  ctx.fillStyle = '#1c1917';
  ctx.fillRect(46, 446, 420, 322);
  // Warm illuminated interior shop display
  const shopGlow = ctx.createLinearGradient(0, 460, 0, 760);
  shopGlow.addColorStop(0, 'rgba(254, 215, 130, 0.42)');
  shopGlow.addColorStop(1, 'rgba(180, 83, 9, 0.18)');
  ctx.fillStyle = shopGlow;
  ctx.fillRect(58, 458, 396, 290);

  // Wooden bifold shop doors frame
  ctx.strokeStyle = '#78350f';
  ctx.lineWidth = 8;
  ctx.strokeRect(58, 458, 190, 298);
  ctx.strokeRect(264, 458, 190, 298);

  // Peranakan ceramic tile skirt on pillars
  for (const px of [12, 478]) {
    for (let py = 560; py < 760; py += 24) {
      ctx.fillStyle = (py / 24) % 2 === 0 ? tileHex : '#fef3c7';
      ctx.fillRect(px, py, 22, 22);
    }
  }

  return {
    map: toTex(c, true, 1, 1),
    bumpMap: toTex(b, false, 1, 1),
  };
}

/** Realistic backlit Singapore Hawker Stall Signboard with SGD prices! */
export function createHawkerSignTexture(
  cnTitle: string,
  enTitle: string,
  priceTag: string,
  bgColor: string,
  accentColor = '#fde047'
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(768, 192);

  // Slight glossy acrylic gradient
  const grad = ctx.createLinearGradient(0, 0, 0, 192);
  grad.addColorStop(0, bgColor);
  grad.addColorStop(1, '#111827');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 768, 192);

  // Metallic aluminum lightbox frame
  ctx.strokeStyle = '#d4d4d8';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, 758, 182);
  ctx.strokeStyle = accentColor;
  ctx.lineWidth = 3;
  ctx.strokeRect(16, 16, 736, 160);

  // Subtle plastic specular sheen
  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.fillRect(16, 16, 736, 62);

  // Bold Chinese stall name
  ctx.fillStyle = accentColor;
  ctx.font = '900 68px "Noto Sans SC", "PingFang SC", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(cnTitle, 42, 76);

  // English subtitle
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 26px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(enTitle.toUpperCase(), 44, 144);

  // Classic red/yellow Singapore price badge on right!
  ctx.fillStyle = '#dc2626';
  ctx.beginPath();
  ctx.roundRect(588, 42, 146, 108, 14);
  ctx.fill();
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 3;
  ctx.stroke();

  ctx.fillStyle = '#fef08a';
  ctx.font = '900 38px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(priceTag, 661, 88);
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 16px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('SGD · 现做', 661, 126);

  return toTex(canvas, true, 1, 1);
}

/** Authentic Singapore URA/LTA ground-level street name sign (white plate, deep green heritage border, Title Case + Chinese!) */
export function createStreetSignTexture(streetEn: string, streetCn: string): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(640, 192);
  // Brushed white enamel reflective plate
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, 640, 192);

  // Outer subtle aluminum bevel
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 6;
  ctx.strokeRect(3, 3, 634, 186);

  // Classic Singapore heritage deep-green inner border
  ctx.strokeStyle = '#065f46';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.roundRect(14, 14, 612, 164, 12);
  ctx.stroke();

  // Title-case English road name (Singapore Transport style, NOT US all-caps highway green!)
  const titleCase = streetEn
    .toLowerCase()
    .replace(/\b\w/g, (m) => m.toUpperCase())
    .replace(/\bRd\b/, 'Road')
    .replace(/\bSt\b/, 'Street');

  ctx.fillStyle = '#064e3b';
  ctx.font = '700 42px "Plus Jakarta Sans", -apple-system, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(titleCase, 320, 74);

  // Subtle divider line
  ctx.strokeStyle = 'rgba(6, 95, 70, 0.25)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(80, 108);
  ctx.lineTo(560, 108);
  ctx.stroke();

  // Chinese street name underneath
  ctx.fillStyle = '#1e293b';
  ctx.font = '600 34px "Noto Sans SC", sans-serif';
  ctx.fillText(streetCn, 320, 140);

  return toTex(canvas, true, 1, 1);
}

/** Vertical Chinatown neon/lacquer shop plaque */
export function createVerticalSignTexture(
  cnText: string,
  bgColor = '#991b1b',
  textColor = '#fef08a'
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(144, 420);
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 144, 420);
  ctx.strokeStyle = '#f59e0b';
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 132, 408);

  ctx.fillStyle = textColor;
  ctx.font = '900 66px "Noto Sans SC", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const chars = [...cnText];
  const step = 340 / Math.max(chars.length, 1);
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, 72, 48 + idx * step + step * 0.4);
  });
  return toTex(canvas, true, 1, 1);
}

/** Authentic Singapore black-and-white vehicle license plate */
export function createPlateTexture(plate: string): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(256, 64);
  ctx.fillStyle = '#09090b';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#e4e4e7';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#f8fafc';
  ctx.font = '800 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plate, 128, 34);
  return toTex(canvas, true, 1, 1);
}

/** Furrowed tropical tree bark bump & albedo */
export function createBarkPbr(): PbrMaterialSet {
  const { canvas: c, ctx } = makeCanvas(256, 256);
  const { canvas: b, ctx: bctx } = makeCanvas(256, 256);
  ctx.fillStyle = '#4a3728';
  ctx.fillRect(0, 0, 256, 256);
  bctx.fillStyle = '#707070';
  bctx.fillRect(0, 0, 256, 256);

  for (let x = 0; x < 256; x += 6) {
    ctx.fillStyle = x % 12 === 0 ? '#3b2b1e' : '#5c4634';
    ctx.fillRect(x, 0, 3, 256);
    bctx.fillStyle = x % 12 === 0 ? '#303030' : '#c0c0c0';
    bctx.fillRect(x, 0, 3, 256);
  }
  return { map: toTex(c, true, 2, 3), bumpMap: toTex(b, false, 2, 3) };
}

/** Lush tropical grass turf PBR for roadside verges and parks */
export function createGrassTurfPbr(rx = 1, ry = 20): PbrMaterialSet {
  const { canvas: c, ctx } = makeCanvas(512, 512);
  const { canvas: b, ctx: bctx } = makeCanvas(512, 512);
  ctx.fillStyle = '#3a6624';
  ctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, 512, 512);

  const greens = ['#2f571c', '#45762b', '#528732', '#345e20', '#60963b', '#2b4d19'];
  for (let i = 0; i < 22000; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    ctx.fillStyle = greens[i % greens.length];
    ctx.fillRect(x, y, 2, 4);
    const bv = 70 + (i % 110);
    bctx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bctx.fillRect(x, y, 2, 4);
  }
  return { map: toTex(c, true, rx, ry), bumpMap: toTex(b, false, rx, ry) };
}

/** Realistic alpha-cutout pinnate palm frond texture for feathery GTA palm trees & crisp ground shadows! */
export function createPalmFrondTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 256);
  ctx.clearRect(0, 0, 512, 256);

  // Central rachis stem
  const stemGrad = ctx.createLinearGradient(0, 128, 512, 128);
  stemGrad.addColorStop(0, '#4d6b2a');
  stemGrad.addColorStop(1, '#658a35');
  ctx.strokeStyle = stemGrad;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.moveTo(4, 128);
  ctx.quadraticCurveTo(260, 124, 504, 128);
  ctx.stroke();

  // 34 pairs of individual tapered palm leaflets!
  for (let i = 0; i < 36; i++) {
    const t = i / 35;
    const x = 18 + t * 476;
    const envelope = Math.sin(Math.pow(t, 0.75) * Math.PI);
    const len = 18 + envelope * 98;
    const sweep = 18 + t * 34;

    for (const dir of [-1, 1]) {
      const shade = i % 3 === 0 ? '#2f5d1e' : i % 3 === 1 ? '#3e7327' : '#4b832f';
      ctx.fillStyle = shade;
      ctx.beginPath();
      ctx.moveTo(x, 128 + dir * 2);
      ctx.quadraticCurveTo(
        x + sweep * 0.45,
        128 + dir * (len * 0.62),
        x + sweep,
        128 + dir * len
      );
      ctx.quadraticCurveTo(
        x + sweep * 0.35 + 6,
        128 + dir * (len * 0.48),
        x + 7,
        128 + dir * 2
      );
      ctx.closePath();
      ctx.fill();
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Realistic alpha-cutout tropical broadleaf cluster for lush rain trees (Angsana) */
export function createBroadleafClusterTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.clearRect(0, 0, 512, 512);

  // Twigs
  ctx.strokeStyle = '#3f2e21';
  ctx.lineWidth = 5;
  for (let b = 0; b < 6; b++) {
    const ang = (b / 6) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(256, 256);
    ctx.lineTo(256 + Math.cos(ang) * 185, 256 + Math.sin(ang) * 185);
    ctx.stroke();
  }

  const leafShades = ['#1f4d1a', '#295e21', '#356f29', '#417f31', '#24541d', '#4d8c38'];
  for (let i = 0; i < 210; i++) {
    const r = Math.pow(Math.random(), 0.62) * 215;
    const a = Math.random() * Math.PI * 2;
    const lx = 256 + Math.cos(a) * r;
    const ly = 256 + Math.sin(a) * r;
    const rot = Math.random() * Math.PI * 2;
    const lw = 18 + Math.random() * 18;
    const lh = 10 + Math.random() * 9;

    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(rot);
    ctx.fillStyle = leafShades[i % leafShades.length];
    ctx.beginPath();
    ctx.ellipse(0, 0, lw, lh, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

/** Heritage Chinatown carved teak & gold-leaf traditional shop plaque (zero garish price badges!) */
export function createHeritagePlaqueTexture(
  cnTitle: string,
  enSubtitle: string,
  woodHex = '#29170e',
  goldHex = '#e6c27a'
): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(640, 160);
  ctx.fillStyle = woodHex;
  ctx.fillRect(0, 0, 640, 160);

  // Subtle wood grain streaks
  ctx.fillStyle = 'rgba(255,255,255,0.03)';
  for (let y = 0; y < 160; y += 6) {
    ctx.fillRect(0, y, 640, 2);
  }

  // Brass/gold-leaf double inlaid border
  ctx.strokeStyle = goldHex;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 624, 144);
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, 604, 124);

  ctx.fillStyle = goldHex;
  ctx.font = '700 54px "Noto Sans SC", serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cnTitle, 320, 68);

  ctx.fillStyle = '#e7e5e4';
  ctx.font = '600 20px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(enSubtitle, 320, 122);

  return toTex(canvas, true, 1, 1);
}

/** Authentic Singapore ERP (Electronic Road Pricing) Royal-Blue Overhead Gantry Sign */
export function createErpSignTexture(): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 192);
  ctx.fillStyle = '#1d4ed8';
  ctx.fillRect(0, 0, 512, 192);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, 496, 176);

  ctx.fillStyle = '#ffffff';
  ctx.font = '900 84px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText('ERP', 36, 98);

  // Amber LED matrix tariff window
  ctx.fillStyle = '#09090b';
  ctx.fillRect(236, 36, 240, 120);
  ctx.strokeStyle = '#94a3b8';
  ctx.lineWidth = 3;
  ctx.strokeRect(236, 36, 240, 120);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '700 38px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('IN OPERATION', 356, 72);
  ctx.font = '700 42px monospace';
  ctx.fillStyle = '#4ade80';
  ctx.fillText('$2.00', 356, 122);

  return toTex(canvas, true, 1, 1);
}

export function createMidriseFacadeTexture(baseHex = '#dcd6cc', accentHex = '#2c5282'): THREE.CanvasTexture {
  const { canvas, ctx } = makeCanvas(512, 512);
  ctx.fillStyle = baseHex;
  ctx.fillRect(0, 0, 512, 512);

  // 4 stories per 512px tile
  for (let floor = 0; floor < 4; floor++) {
    const fy = floor * 128;
    // Spandrel slab band & shadow
    ctx.fillStyle = 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, fy, 512, 8);
    ctx.fillStyle = accentHex;
    ctx.fillRect(0, fy + 8, 512, 14);

    // 4 recessed window bays per floor
    for (let bay = 0; bay < 4; bay++) {
      const bx = 14 + bay * 124;
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(bx, fy + 30, 96, 76);
      const wg = ctx.createLinearGradient(bx, fy + 30, bx, fy + 106);
      wg.addColorStop(0, '#334155');
      wg.addColorStop(0.6, '#1e293b');
      wg.addColorStop(1, '#475569');
      ctx.fillStyle = wg;
      ctx.fillRect(bx + 4, fy + 34, 88, 68);
      // Mullion
      ctx.fillStyle = baseHex;
      ctx.fillRect(bx + 46, fy + 30, 4, 76);
      // AC condenser unit on ledge!
      if ((floor + bay) % 2 === 0) {
        ctx.fillStyle = '#cbd5e1';
        ctx.fillRect(bx + 68, fy + 88, 24, 18);
        ctx.fillStyle = '#334155';
        ctx.beginPath();
        ctx.arc(bx + 77, fy + 97, 6, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  return toTex(canvas, true, 1, 1);
}

