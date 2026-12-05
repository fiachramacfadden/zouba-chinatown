import * as THREE from 'three';

/** Creates a crisp procedural canvas texture for signage, roads, facades, and tiles */
export function makeSignTexture(
  cnText: string,
  enText: string,
  bgColor = '#991b1b',
  textColor = '#fde68a',
  borderColor = '#f59e0b',
  width = 512,
  height = 160
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d')!;

  // Background
  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, width, height);

  // Decorative double border
  ctx.strokeStyle = borderColor;
  ctx.lineWidth = 8;
  ctx.strokeRect(8, 8, width - 16, height - 16);
  ctx.lineWidth = 2;
  ctx.strokeRect(18, 18, width - 36, height - 36);

  // Chinese main title
  ctx.fillStyle = textColor;
  ctx.font = `900 ${Math.floor(height * 0.4)}px "Noto Sans SC", "PingFang SC", sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(cnText, width / 2, height * 0.42);

  // English subtitle
  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.floor(height * 0.16)}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(enText.toUpperCase(), width / 2, height * 0.78);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function makeVerticalSignTexture(
  cnText: string,
  bgColor = '#b91c1c',
  textColor = '#fef08a'
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = bgColor;
  ctx.fillRect(0, 0, 128, 384);
  ctx.strokeStyle = '#fbbf24';
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 116, 372);

  ctx.fillStyle = textColor;
  ctx.font = '900 62px "Noto Sans SC", "PingFang SC", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const chars = [...cnText];
  const spacing = 310 / Math.max(chars.length, 1);
  chars.forEach((ch, idx) => {
    ctx.fillText(ch, 64, 52 + idx * spacing + spacing * 0.35);
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makeRoadTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;

  // Rich textured Singapore asphalt
  ctx.fillStyle = '#2c3038';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle asphalt grain
  for (let i = 0; i < 4500; i++) {
    const x = Math.random() * 512;
    const y = Math.random() * 512;
    const v = 35 + Math.floor(Math.random() * 25);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 6})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Double yellow curb edge lines (authentic Singapore roads!)
  ctx.fillStyle = '#eab308';
  ctx.fillRect(0, 14, 512, 8);
  ctx.fillRect(0, 28, 512, 8);
  ctx.fillRect(0, 476, 512, 8);
  ctx.fillRect(0, 490, 512, 8);

  // White dashed center divider
  ctx.fillStyle = '#e5e7eb';
  for (let x = 20; x < 512; x += 96) {
    ctx.fillRect(x, 250, 54, 12);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.repeat.set(9, 1);
  tex.anisotropy = 8;
  return tex;
}

export function makeHawkerFloorTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  const tile = 64;
  for (let y = 0; y < 4; y++) {
    for (let x = 0; x < 4; x++) {
      ctx.fillStyle = (x + y) % 2 === 0 ? '#e7dcc8' : '#d6c6ac';
      ctx.fillRect(x * tile, y * tile, tile, tile);
      ctx.strokeStyle = '#bfa98a';
      ctx.lineWidth = 2;
      ctx.strokeRect(x * tile, y * tile, tile, tile);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(14, 9);
  return tex;
}

export function makeSidewalkTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#c8bfb0';
  ctx.fillRect(0, 0, 256, 256);

  // Subtle paving blocks
  ctx.strokeStyle = '#afa595';
  ctx.lineWidth = 2;
  for (let y = 0; y < 256; y += 64) {
    const offset = (y / 64) % 2 === 0 ? 0 : 32;
    for (let x = -32; x < 256; x += 64) {
      ctx.strokeRect(x + offset, y, 64, 64);
    }
  }
  for (let i = 0; i < 800; i++) {
    ctx.fillStyle = 'rgba(0,0,0,0.04)';
    ctx.fillRect(Math.random() * 256, Math.random() * 256, 3, 3);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(28, 28);
  return tex;
}

export function makeShophouseFacadeTexture(
  wallColor: string,
  shutterColor: string
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 384;
  const ctx = canvas.getContext('2d')!;

  // Plaster wall
  ctx.fillStyle = wallColor;
  ctx.fillRect(0, 0, 256, 384);

  // Decorative white cornice molding
  ctx.fillStyle = 'rgba(255,255,255,0.75)';
  ctx.fillRect(0, 14, 256, 12);
  ctx.fillRect(0, 196, 256, 10);

  // Two heritage wooden louvered windows on upper floor
  const drawWindow = (wx: number, wy: number) => {
    // White trim
    ctx.fillStyle = '#fefce8';
    ctx.fillRect(wx - 8, wy - 10, 76, 114);
    // Dark glass interior
    ctx.fillStyle = '#1e293b';
    ctx.fillRect(wx, wy, 60, 96);
    // Louvered shutters left & right
    ctx.fillStyle = shutterColor;
    ctx.fillRect(wx - 18, wy, 18, 96);
    ctx.fillRect(wx + 60, wy, 18, 96);
    // Louver slats
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2;
    for (let s = wy + 8; s < wy + 94; s += 8) {
      ctx.beginPath();
      ctx.moveTo(wx - 16, s);
      ctx.lineTo(wx - 2, s);
      ctx.moveTo(wx + 62, s);
      ctx.lineTo(wx + 76, s);
      ctx.stroke();
    }
    // Fanlight arch accent
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(wx + 30, wy - 2, 26, Math.PI, 0);
    ctx.fill();
  };

  drawWindow(36, 62);
  drawWindow(160, 62);

  // Ground-floor five-foot-way arches
  ctx.fillStyle = '#292524';
  ctx.fillRect(24, 232, 92, 152);
  ctx.fillRect(140, 232, 92, 152);
  // Warm interior glow
  ctx.fillStyle = 'rgba(254, 215, 130, 0.32)';
  ctx.fillRect(30, 240, 80, 144);
  ctx.fillRect(146, 240, 80, 144);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function makePlateTexture(plate: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#111827';
  ctx.fillRect(0, 0, 256, 64);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 4;
  ctx.strokeRect(4, 4, 248, 56);
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 34px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(plate, 128, 34);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
