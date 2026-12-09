import * as THREE from 'three';
import { Batch, box } from './batch';
import { registerHeroGlow } from './heroMaterials';

/**
 * The gilded name board: carved gilt characters on a dark teal ground inside a gilt frame of carved
 * clouds, on the porch's front beam. The board is the temple's own: 佛牙寺, read right to left as
 * written on the building (docs/realism/LANDMARK_REFS.md, 2025-02-18). The upper board carries the
 * temple's second name, 龍華院.
 *
 * The lettering is drawn once in a canvas with the device's own Kai (brush) face where one exists
 * (KaiTi, STKaiti, Kaiti SC, BiauKai, AR PL UKai), otherwise its serif or Hei face; no font is
 * bundled. The same canvas gives the carving: the stroke mask, blurred, becomes the height of a
 * normal map, and the gilt / ground split drives metalness and roughness. 3 textures per board.
 */

const FONTS = '"KaiTi","STKaiti","Kaiti SC","Kaiti TC","BiauKai","AR PL UKai CN","AR PL UKai TW","DFKai-SB","Noto Serif CJK SC","Songti SC","SimSun",serif';

export function boardTextures(text: string, W = 1024, H = 384, vertical = false) {
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d')!;
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const n = [...text].length;
  const fs = vertical ? Math.min(W * 0.72, (H * 0.86) / n) : Math.min(H * 0.7, (W * 0.84) / n);
  g.font = `${Math.round(fs)}px ${FONTS}`;
  // draw character by character (right-to-left order is in the string itself)
  [...text].forEach((ch, i) => {
    const t = (i + 0.5) / n;
    if (vertical) g.fillText(ch, W / 2, H * (0.07 + 0.86 * t));
    else g.fillText(ch, W * (0.08 + 0.84 * t), H * 0.53);
  });
  const mask = g.getImageData(0, 0, W, H).data;
  // carved height: blur the stroke mask (rounded stroke section)
  let hgt = new Float32Array(W * H);
  for (let i = 0; i < hgt.length; i++) hgt[i] = mask[i * 4] / 255;
  for (let pass = 0; pass < 2; pass++) {
    const nh = new Float32Array(hgt.length);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        let s = 0, k = 0;
        for (let j = -2; j <= 2; j++) for (let i = -2; i <= 2; i++) { const xx = x + i, yy = y + j; if (xx >= 0 && yy >= 0 && xx < W && yy < H) { s += hgt[yy * W + xx]; k++; } }
        nh[y * W + x] = s / k;
      }
    hgt = nh;
  }
  const col = new Uint8ClampedArray(W * H * 4), nor = new Uint8ClampedArray(W * H * 4), orm = new Uint8ClampedArray(W * H * 4);
  let seed = 3;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const k = y * W + x;
      const m = mask[k * 4] / 255;
      const gild = THREE.MathUtils.smoothstep(m, 0.25, 0.6);
      const grain = 0.94 + 0.06 * rnd();
      // dark teal ground (2025-02-18 eastern-entrance photograph, set5: median 71, 117, 121 in daylight; the
      // albedo a little deeper), gold leaf on the characters
      const br = 44, bg = 84, bb = 88;
      col[k * 4] = (br + (232 - br) * gild) * grain;
      col[k * 4 + 1] = (bg + (184 - bg) * gild) * grain;
      col[k * 4 + 2] = (bb + (92 - bb) * gild) * grain;
      col[k * 4 + 3] = 255;
      const hl = hgt[y * W + Math.max(0, x - 1)], hr = hgt[y * W + Math.min(W - 1, x + 1)], hu = hgt[Math.max(0, y - 1) * W + x], hd = hgt[Math.min(H - 1, y + 1) * W + x];
      const s = 6;
      const nx = -(hr - hl) * s, ny = (hu - hd) * s, il = 1 / Math.hypot(nx, ny, 1);
      nor[k * 4] = (nx * il * 0.5 + 0.5) * 255; nor[k * 4 + 1] = (ny * il * 0.5 + 0.5) * 255; nor[k * 4 + 2] = (il * 0.5 + 0.5) * 255; nor[k * 4 + 3] = 255;
      // ORM: occlusion at the carving's foot, roughness (gilt 0.25, paint 0.7), metal (gilt)
      orm[k * 4] = 255 * (1 - 0.35 * THREE.MathUtils.smoothstep(hgt[k], 0.05, 0.3) * (1 - gild));
      orm[k * 4 + 1] = 255 * (0.7 - 0.45 * gild);
      orm[k * 4 + 2] = 255 * gild;
      orm[k * 4 + 3] = 255;
    }
  const mk = (px: Uint8ClampedArray, srgb: boolean) => {
    const t = new THREE.DataTexture(px, W, H, THREE.RGBAFormat);
    t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
    t.flipY = true;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8;
    t.needsUpdate = true;
    return t;
  };
  return { map: mk(col, true), normal: mk(nor, false), orm: mk(orm, false) };
}

/**
 * A board w x h (m) centred at (x, y, z) facing +z: the lettered face and a deep gilt frame of
 * carved cloud scrolls (the frame is merged gold geometry in the batch).
 */
const boardCache = new Map<string, ReturnType<typeof boardTextures>>();
export function nameBoard(B: Batch, group: THREE.Group, text: string, x: number, y: number, z: number, w: number, h: number, vertical = false) {
  // the hero and near levels letter the same board: one set of canvases for both
  const key = text + (vertical ? ':v' : '');
  let t = boardCache.get(key);
  if (!t) boardCache.set(key, (t = boardTextures(text, vertical ? 384 : 1024, vertical ? 1024 : 384, vertical)));
  const mat = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normal, roughnessMap: t.orm, metalnessMap: t.orm, roughness: 1, metalness: 1 });
  mat.name = 'hero:nameBoard';
  // by night the board is lit from the porch fittings: the gilt catches it (emissive through the albedo)
  mat.emissive = new THREE.Color('#ffd9a0');
  mat.emissiveMap = t.map;
  registerHeroGlow(mat, 0.55, 0);
  // three reads AO from red of aoMap only with uv2; occlusion stays in the ORM for the hero shader's convention
  const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  face.position.set(x, y, z + 0.06);
  face.name = 'hero:nameBoard';
  group.add(face);
  // backing board and the frame: four cloud-scrolled rails, raised and gilt
  B.add('lacquerShade', box(w + 0.2, h + 0.2, 0.1, x, y - h / 2 - 0.1, z), '#5b1d14', 0.8);
  const fw = Math.min(w, h) * 0.13;
  const rail = (rw: number, rh: number, rx: number, ry: number) => {
    // a bead of cloud scrolls: a row of half-discs along the rail
    const n = Math.max(3, Math.round(Math.max(rw, rh) / (fw * 1.1)));
    for (let i = 0; i < n; i++) {
      const t0 = (i + 0.5) / n;
      const cx = rw > rh ? rx - rw / 2 + rw * t0 : rx, cy = rw > rh ? ry : ry - rh / 2 + rh * t0;
      const s = new THREE.SphereGeometry(fw * 0.62, 18, 9, 0, Math.PI * 2, 0, Math.PI / 2);
      s.rotateX(Math.PI / 2);
      s.scale(1, 1, 0.55);
      s.translate(cx, cy, z + 0.08);
      B.add('gold', s, '#ffffff', 1, 'metric');
    }
    B.add('gold', box(rw, rh, fw * 0.5, rx, ry - rh / 2, z + 0.05), '#ffffff', 0.9);
  };
  rail(w + fw * 2, fw, x, y + h / 2 + fw / 2);
  rail(w + fw * 2, fw, x, y - h / 2 - fw / 2);
  rail(fw, h, x - w / 2 - fw / 2, y);
  rail(fw, h, x + w / 2 + fw / 2, y);
  return face;
}
