// Hidden hanzi collectibles: small in-world signs (a red-paper 斗方 pasted on a wall, or a lacquered
// wooden plaque on a shop pillar) at eye height, found by walking up to them. A faint sheen shows
// when the player is within ~15 m so they stay discoverable without glowing like pickups.
import * as THREE from 'three';

export interface HanziCollectible {
  hanzi: string;
  pinyin: string;
  english: string;
  /** Kid-friendly fact shown on pickup. */
  note: string;
  /** Pickup point (local x/z metres). Moved at load to just in front of the sign's wall. */
  x: number;
  z: number;
}

/** Seed points on real street centrelines (Pagoda, Smith, Temple St…); each sign goes on the nearest shop wall. */
export const HANZI_COLLECTIBLES: HanziCollectible[] = [
  { hanzi: '龙', pinyin: 'lóng', english: 'dragon', note: 'Dragons bring luck. Look for them on temple roofs!', x: 12.8, z: 264.7 },
  { hanzi: '猫', pinyin: 'māo', english: 'cat', note: 'Shop cats keep Chinatown mice away.', x: -64, z: 98 },
  { hanzi: '福', pinyin: 'fú', english: 'good luck', note: 'Hung upside-down at New Year: 福到了, luck has arrived!', x: -109, z: 178 },
  { hanzi: '月', pinyin: 'yuè', english: 'moon', note: 'Mooncakes are eaten at the Mid-Autumn Festival.', x: 10, z: -108 },
  { hanzi: '火', pinyin: 'huǒ', english: 'fire', note: 'Looks like a little campfire with sparks.', x: 72.3, z: 166.1 },
  { hanzi: '山', pinyin: 'shān', english: 'mountain', note: 'Three peaks: it even looks like a mountain!', x: 40.8, z: 209.4 },
  { hanzi: '水', pinyin: 'shuǐ', english: 'water', note: 'Ask for 水 at any hawker stall.', x: -118, z: 71 },
  { hanzi: '狮', pinyin: 'shī', english: 'lion', note: 'Lion dancers jump around at Chinese New Year.', x: 57, z: -13 },
];

/** Red-paper diamonds for the New Year words, lacquered wooden plaques for the rest. */
const PAPER = new Set(['福', '月', '水', '火']);
const EYE = 1.62;
const NEAR = 15;
const FONT = '"Kaiti SC","STKaiti","KaiTi","Noto Serif SC","Noto Sans SC","PingFang SC",serif';

function speckle(ctx: CanvasRenderingContext2D, w: number, h: number, alpha: number, seed: number) {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 900; i++) {
    ctx.fillStyle = rnd() > 0.5 ? `rgba(0,0,0,${alpha})` : `rgba(255,240,220,${alpha * 0.6})`;
    ctx.fillRect(rnd() * w, rnd() * h, 1 + rnd() * 2, 1 + rnd() * 2);
  }
}

function paperTexture(hanzi: string, seed: number): THREE.CanvasTexture {
  const S = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = S;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#b3261e';
  ctx.fillRect(0, 0, S, S);
  speckle(ctx, S, S, 0.06, seed);
  // sun-faded edges and a fold crease
  ctx.strokeStyle = 'rgba(255,220,200,0.10)';
  ctx.lineWidth = 10;
  ctx.strokeRect(5, 5, S - 10, S - 10);
  ctx.strokeStyle = 'rgba(0,0,0,0.08)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, S / 2);
  ctx.lineTo(S, S / 2);
  ctx.stroke();
  // ink character, drawn for a diamond (the plane is rotated 45°, so counter-rotate the glyph)
  ctx.save();
  ctx.translate(S / 2, S / 2);
  ctx.rotate(-Math.PI / 4);
  if (hanzi === '福') ctx.rotate(Math.PI); // 福 hangs upside down: 福到了
  ctx.font = `900 ${Math.round(S * 0.5)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#17110e';
  ctx.fillText(hanzi, 0, S * 0.02);
  ctx.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

function plaqueTexture(hanzi: string, seed: number): THREE.CanvasTexture {
  const W = 192;
  const H = 256;
  const cv = document.createElement('canvas');
  cv.width = W;
  cv.height = H;
  const ctx = cv.getContext('2d')!;
  // dark lacquered timber frame with grain
  ctx.fillStyle = '#3a2315';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 1;
  for (let y = 3; y < H; y += 5) {
    ctx.beginPath();
    ctx.moveTo(0, y + Math.sin(y * 0.3 + seed) * 1.5);
    ctx.lineTo(W, y + Math.sin(y * 0.21 + seed) * 1.5);
    ctx.stroke();
  }
  // inner panel: oxblood lacquer, thin gilt rule
  ctx.fillStyle = '#6e1c14';
  ctx.fillRect(16, 16, W - 32, H - 32);
  speckle(ctx, W, H, 0.05, seed + 3);
  ctx.strokeStyle = '#b88a3e';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, W - 48, H - 48);
  ctx.font = `900 ${Math.round(W * 0.56)}px ${FONT}`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#d8b25a';
  ctx.fillText(hanzi, W / 2, H / 2 + 4);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

type Solid = (x: number, z: number) => boolean;

/** Distance along (dx, dz) to the first solid point within `far`, refined to ~2 cm; -1 if none. */
function march(solid: Solid, x: number, z: number, dx: number, dz: number, far: number): number {
  if (solid(x, z)) return -1;
  let prev = 0;
  for (let d = 0.2; d <= far; d += 0.2) {
    if (solid(x + dx * d, z + dz * d)) {
      let lo = prev;
      let hi = d;
      for (let k = 0; k < 4; k++) {
        const m = (lo + hi) / 2;
        if (solid(x + dx * m, z + dz * m)) hi = m;
        else lo = m;
      }
      return lo;
    }
    prev = d;
  }
  return -1;
}

/** Nearest building face near (x, z): its surface point and outward normal. */
function findWall(solid: Solid, x: number, z: number): { px: number; pz: number; nx: number; nz: number } | null {
  let best: { d: number; a: number } | null = null;
  for (let k = 0; k < 32; k++) {
    const a = (k / 32) * Math.PI * 2;
    const dx = Math.cos(a);
    const dz = Math.sin(a);
    const d = march(solid, x, z, dx, dz, 22);
    if (d < 0) continue;
    // a building face: solid all the way in for a few metres (not a tree, bin, bollard or planter)
    if (![0.4, 1.2, 2.2, 3.4].every((k) => solid(x + dx * (d + k), z + dz * (d + k)))) continue;
    if (!best || d < best.d) best = { d, a };
  }
  if (!best) return null;
  const at = (a: number) => {
    const d = march(solid, x, z, Math.cos(a), Math.sin(a), 24);
    return d < 0 ? null : new THREE.Vector2(x + Math.cos(a) * d, z + Math.sin(a) * d);
  };
  const p = at(best.a)!;
  let nx = -Math.cos(best.a);
  let nz = -Math.sin(best.a);
  // Wall normal from two neighbouring hits, if they lie on one flat face with p.
  const p0 = at(best.a - 0.06);
  const p1 = at(best.a + 0.06);
  if (p0 && p1) {
    const t = p1.clone().sub(p0);
    if (t.length() > 0.05) {
      t.normalize();
      const off = Math.abs((p.x - p0.x) * t.y - (p.y - p0.y) * t.x);
      if (off < 0.12) {
        nx = -t.y;
        nz = t.x;
        if (nx * (x - p.x) + nz * (z - p.y) < 0) {
          nx = -nx;
          nz = -nz;
        }
      }
    }
  }
  return { px: p.x, pz: p.y, nx, nz };
}

export class HanziCollection {
  private group = new THREE.Group();
  private signs: (THREE.Mesh | null)[] = [];
  private mats: THREE.MeshStandardMaterial[][] = [];
  private placed: boolean[] = [];
  private wood = new THREE.MeshStandardMaterial({ color: 0x3a2315, roughness: 0.6, metalness: 0 });
  private nextTry = 0;
  private giveUpAt = -1;
  found = new Set<number>();

  /**
   * @param solid static building collision (2D). Each sign snaps to the nearest wall face once the
   *              buildings have loaded; with no wall in reach it stands on a small timber post.
   */
  constructor(
    private scene: THREE.Scene,
    private floorY: (x: number, z: number) => number,
    private solid?: Solid
  ) {
    this.group.name = 'hanzi-collectibles';
    HANZI_COLLECTIBLES.forEach((c, i) => {
      const paper = PAPER.has(c.hanzi);
      const map = paper ? paperTexture(c.hanzi, i) : plaqueTexture(c.hanzi, i);
      const face = new THREE.MeshStandardMaterial({
        map,
        roughness: paper ? 0.92 : 0.45,
        metalness: 0,
        emissive: new THREE.Color(0xffe2a8),
        emissiveMap: map,
        emissiveIntensity: 0,
        polygonOffset: true,
        polygonOffsetFactor: -2,
        polygonOffsetUnits: -2,
      });
      const mesh = paper
        ? new THREE.Mesh(new THREE.PlaneGeometry(0.44, 0.44), face)
        : new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.54, 0.04), [this.wood, this.wood, this.wood, this.wood, face, this.wood]);
      mesh.receiveShadow = true;
      mesh.userData.hanziIndex = i;
      this.mats[i] = [face];
      this.signs[i] = mesh;
      this.placed[i] = false;
    });
    scene.add(this.group);
  }

  private fy(x: number, z: number) {
    try {
      const y = this.floorY(x, z);
      return Number.isFinite(y) ? y : 0;
    } catch {
      return 0;
    }
  }

  /** Put sign i on the nearest wall, or (fallback) on a post at its seed point. */
  private place(i: number, fallback: boolean): boolean {
    const c = HANZI_COLLECTIBLES[i];
    const mesh = this.signs[i]!;
    const paper = PAPER.has(c.hanzi);
    const wall = this.solid ? findWall(this.solid, c.x, c.z) : null;
    if (wall) {
      const lift = paper ? 0.012 : 0.022;
      const sx = wall.px + wall.nx * lift;
      const sz = wall.pz + wall.nz * lift;
      // pickup point: a step out from the wall, on the pavement in front of the sign
      c.x = wall.px + wall.nx * 1.1;
      c.z = wall.pz + wall.nz * 1.1;
      const floor = this.fy(c.x, c.z);
      mesh.position.set(sx, floor + EYE, sz);
      mesh.lookAt(sx + wall.nx, floor + EYE, sz + wall.nz);
      if (paper) mesh.rotateZ(Math.PI / 4);
    } else if (fallback) {
      const floor = this.fy(c.x, c.z);
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.07, EYE - 0.25, 0.07), this.wood);
      post.position.set(c.x, floor + (EYE - 0.25) / 2, c.z);
      this.group.add(post);
      mesh.position.set(c.x, floor + EYE, c.z + 0.05);
      if (paper) mesh.rotateZ(Math.PI / 4);
    } else {
      return false;
    }
    this.group.add(mesh);
    this.placed[i] = true;
    return true;
  }

  /** Sheen on nearby signs; returns the index of a collectible picked up this frame, or -1. */
  update(px: number, pz: number, timeS: number, driving: boolean): number {
    // Buildings (and so their collision) stream in after start: keep trying to find walls for a while.
    if (this.giveUpAt < 0) this.giveUpAt = timeS + 40;
    if (timeS >= this.nextTry && this.placed.some((p, i) => !p && this.signs[i])) {
      this.nextTry = timeS + 1.5;
      const late = timeS > this.giveUpAt;
      this.placed.forEach((p, i) => {
        if (!p && this.signs[i]) this.place(i, late);
      });
    }
    // On foot only: you find a sign by walking up to it, never by driving through it.
    const reach = driving ? 0 : 2.6;
    let hit = -1;
    for (let i = 0; i < this.signs.length; i++) {
      if (!this.signs[i]) continue;
      const d = Math.hypot(px - HANZI_COLLECTIBLES[i].x, pz - HANZI_COLLECTIBLES[i].z);
      // A slow, faint catch-the-light when close; nothing from afar.
      const near = Math.max(0, Math.min(1, (NEAR - d) / 5));
      const sheen = Math.pow(Math.max(0, Math.sin(timeS * 1.4 + i * 1.3)), 6);
      this.mats[i][0].emissiveIntensity = near * (0.06 + 0.22 * sheen);
      if (hit < 0 && d < reach) hit = i;
    }
    if (hit >= 0) this.collect(hit);
    return hit;
  }

  collect(i: number) {
    const s = this.signs[i];
    if (!s) return;
    this.group.remove(s);
    s.geometry.dispose();
    this.mats[i].forEach((m) => {
      m.map?.dispose();
      m.dispose();
    });
    this.signs[i] = null;
    this.found.add(i);
  }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    this.signs.forEach((s) => s?.geometry.dispose());
    this.mats.forEach((ms) =>
      ms.forEach((m) => {
        m.map?.dispose();
        m.dispose();
      })
    );
    this.wood.dispose();
  }
}
