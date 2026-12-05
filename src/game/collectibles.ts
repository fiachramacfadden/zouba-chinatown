// Hidden hanzi collectibles: glowing characters floating over Chinatown's streets.
// Engine-light: one shared atlas texture, plain sprites, picked up by distance from the player.
import * as THREE from 'three';

export interface HanziCollectible {
  hanzi: string;
  pinyin: string;
  english: string;
  /** Kid-friendly fact shown on pickup. */
  note: string;
  x: number;
  z: number;
}

/** Positions sit on real road centrelines (local x/z metres), spread around Chinatown. */
export const HANZI_COLLECTIBLES: HanziCollectible[] = [
  { hanzi: '龙', pinyin: 'lóng', english: 'dragon', note: 'Dragons bring luck. Look for them on temple roofs!', x: 20, z: -35 },
  { hanzi: '猫', pinyin: 'māo', english: 'cat', note: 'Shop cats keep Chinatown mice away.', x: -64, z: 98 },
  { hanzi: '福', pinyin: 'fú', english: 'good luck', note: 'Hung upside-down at New Year: 福到了, luck has arrived!', x: -109, z: 178 },
  { hanzi: '月', pinyin: 'yuè', english: 'moon', note: 'Mooncakes are eaten at the Mid-Autumn Festival.', x: 10, z: -108 },
  { hanzi: '火', pinyin: 'huǒ', english: 'fire', note: 'Looks like a little campfire with sparks.', x: 62, z: -100 },
  { hanzi: '山', pinyin: 'shān', english: 'mountain', note: 'Three peaks: it even looks like a mountain!', x: 90, z: -67 },
  { hanzi: '水', pinyin: 'shuǐ', english: 'water', note: 'Ask for 水 at any hawker stall.', x: -118, z: 71 },
  { hanzi: '狮', pinyin: 'shī', english: 'lion', note: 'Lion dancers jump around at Chinese New Year.', x: 57, z: -13 },
];

const COLS = 4;
const ROWS = 2;
const CELL = 128;

function makeAtlas(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = COLS * CELL;
  cv.height = ROWS * CELL;
  const ctx = cv.getContext('2d')!;
  HANZI_COLLECTIBLES.forEach((c, i) => {
    const cx = (i % COLS) * CELL + CELL / 2;
    const cy = Math.floor(i / COLS) * CELL + CELL / 2;
    const g = ctx.createRadialGradient(cx, cy, 6, cx, cy, CELL / 2);
    g.addColorStop(0, 'rgba(255,230,120,0.95)');
    g.addColorStop(0.55, 'rgba(255,170,40,0.55)');
    g.addColorStop(1, 'rgba(255,140,0,0)');
    ctx.fillStyle = g;
    ctx.fillRect(cx - CELL / 2, cy - CELL / 2, CELL, CELL);
    ctx.font = `bold ${Math.round(CELL * 0.58)}px "PingFang SC","Noto Sans SC","Microsoft YaHei",sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineWidth = 6;
    ctx.strokeStyle = '#7a1d00';
    ctx.strokeText(c.hanzi, cx, cy + 4);
    ctx.fillStyle = '#fff7d6';
    ctx.fillText(c.hanzi, cx, cy + 4);
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class HanziCollection {
  private group = new THREE.Group();
  private sprites: (THREE.Sprite | null)[] = [];
  private atlas: THREE.CanvasTexture;
  private baseY: number[] = [];
  found = new Set<number>();

  constructor(private scene: THREE.Scene, floorY: (x: number, z: number) => number) {
    this.atlas = makeAtlas();
    this.group.name = 'hanzi-collectibles';
    HANZI_COLLECTIBLES.forEach((c, i) => {
      // Each sprite views its own cell of the one shared atlas image.
      const tex = this.atlas.clone();
      tex.repeat.set(1 / COLS, 1 / ROWS);
      tex.offset.set((i % COLS) / COLS, 1 - (Math.floor(i / COLS) + 1) / ROWS);
      const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, toneMapped: false });
      const s = new THREE.Sprite(mat);
      s.scale.setScalar(1.6);
      let y = 0;
      try {
        y = floorY(c.x, c.z);
        if (!Number.isFinite(y)) y = 0;
      } catch {
        y = 0;
      }
      this.baseY[i] = y + 1.7;
      s.position.set(c.x, this.baseY[i], c.z);
      s.renderOrder = 5;
      this.group.add(s);
      this.sprites[i] = s;
    });
    scene.add(this.group);
  }

  /** Bob the sprites; returns the index of a collectible picked up this frame, or -1. */
  update(px: number, pz: number, timeS: number, driving: boolean): number {
    const reach = driving ? 6 : 2.6;
    let hit = -1;
    for (let i = 0; i < this.sprites.length; i++) {
      const s = this.sprites[i];
      if (!s) continue;
      s.position.y = this.baseY[i] + Math.sin(timeS * 2.2 + i) * 0.22;
      const k = 1.6 + Math.sin(timeS * 3.1 + i * 1.7) * 0.08;
      s.scale.set(k, k, 1);
      if (hit < 0 && Math.hypot(px - HANZI_COLLECTIBLES[i].x, pz - HANZI_COLLECTIBLES[i].z) < reach) hit = i;
    }
    if (hit >= 0) this.collect(hit);
    return hit;
  }

  collect(i: number) {
    const s = this.sprites[i];
    if (!s) return;
    this.group.remove(s);
    s.material.map?.dispose();
    s.material.dispose();
    this.sprites[i] = null;
    this.found.add(i);
  }

  dispose() {
    this.scene.remove(this.group);
    this.sprites.forEach((s) => {
      s?.material.map?.dispose();
      s?.material.dispose();
    });
    this.atlas.dispose();
  }
}
