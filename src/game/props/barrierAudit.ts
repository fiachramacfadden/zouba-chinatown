// Collision audit (dev tool, loaded on demand through window.__zbAudit): compares where the player is
// blocked with what is actually drawn there, on a fine ground grid.
//
// Blocked: the world's point query (isPointBlocked, no pad) at each cell centre.
// Drawn: thin orthographic side renders of the scene between 0.35 m and 1.9 m above the street. Every
// slab of the grid (one cell thick) is rendered looking along it from both ends, once per axis, so any
// wall, post, rail, panel or trunk that crosses the slab covers pixels whatever way it faces. Horizontal
// surfaces (the street, a floor) have no height in a side view and never count, so a raised platform
// counts only by its edge.
//
// A blocked cell on the edge of a blocked region with nothing drawn within one cell is an invisible
// barrier; a drawn cell with no collider within one cell is something the player walks through.
import * as THREE from 'three';

export interface AuditWorld {
  isPointBlocked: (x: number, z: number, pad: number) => boolean;
  colliderTagsAt: (x: number, z: number, pad: number) => string[];
}

export interface AuditGrid {
  x0: number;
  z0: number;
  cell: number;
  nx: number;
  nz: number;
  blocked: Uint8Array;
  drawn: Uint8Array;
}

const Y0 = 0.35;
const Y1 = 1.9;
const RES = 0.05; // metres per pixel across the slab (fine enough to catch a 6 cm sign post)

/** Hide what moves (people, vehicles, particles) and what has no height (sky, ground). */
function hideDynamic(scene: THREE.Scene, extra: THREE.Object3D[]): THREE.Object3D[] {
  const hidden: THREE.Object3D[] = [];
  const hide = (o: THREE.Object3D) => {
    if (o.visible) {
      o.visible = false;
      hidden.push(o);
    }
  };
  for (const o of extra) hide(o);
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if ((o as THREE.SkinnedMesh).isSkinnedMesh || (o as THREE.Points).isPoints || (o as THREE.Sprite).isSprite || (o as THREE.Line).isLine) return hide(o);
    if (/sky|skidMarks|tyreSmoke|collectible|hanzi|debris|propDyn/i.test(o.name)) return hide(o);
    // sky domes (a big inside-out sphere); merged city-wide meshes are large too, so go by shape
    const prm = (m.geometry as THREE.SphereGeometry | undefined)?.parameters as { radius?: number } | undefined;
    if (m.isMesh && prm?.radius && prm.radius * Math.max(m.scale.x, 1) > 300) hide(o);
    else if (m.isMesh && prm?.radius && prm.radius > 40 && (m.material as THREE.Material).side === THREE.BackSide) hide(o);
  });
  return hidden;
}

/**
 * Audit one square tile (side `size` m from x0, z0). Draws only what is visible right now, so the
 * caller moves the player (and its streaming / LOD) to the tile first.
 */
export function auditTile(renderer: THREE.WebGLRenderer, scene: THREE.Scene, world: AuditWorld, extraHide: THREE.Object3D[], x0: number, z0: number, size: number, cell = 0.5): AuditGrid {
  const n = Math.round(size / cell);
  const W = Math.round(size / RES);
  const H = Math.round((Y1 - Y0) / RES);
  const blocked = new Uint8Array(n * n);
  const drawn = new Uint8Array(n * n);
  for (let j = 0; j < n; j++)
    for (let i = 0; i < n; i++) blocked[j * n + i] = world.isPointBlocked(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell, 0) ? 1 : 0;

  const rt = new THREE.WebGLRenderTarget(W, H, { depthBuffer: true });
  const px = new Uint8Array(W * H * 4);
  const cam = new THREE.OrthographicCamera(-size / 2, size / 2, (Y1 - Y0) / 2, -(Y1 - Y0) / 2, 0, cell);
  const prevTarget = renderer.getRenderTarget();
  const prevAuto = renderer.autoClear;
  const prevShadow = renderer.shadowMap.autoUpdate;
  const prevColor = new THREE.Color();
  renderer.getClearColor(prevColor);
  const prevAlpha = renderer.getClearAlpha();
  const prevBg = scene.background;
  const prevFog = scene.fog;
  const prevOverride = scene.overrideMaterial;
  const hidden = hideDynamic(scene, extraHide);
  renderer.shadowMap.autoUpdate = false;
  renderer.autoClear = true;
  renderer.setClearColor(0x000000, 0);
  scene.background = null;
  scene.fog = null;
  const ym = (Y0 + Y1) / 2;
  const colsPerCell = Math.round(cell / RES);
  const mark = (slab: number, alongX: boolean, mirrored: boolean) => {
    renderer.readRenderTargetPixels(rt, 0, 0, W, H, px);
    for (let c = 0; c < W; c++) {
      let hit = false;
      for (let r = 0; r < H && !hit; r++) if (px[(r * W + c) * 4 + 3] > 8) hit = true;
      if (!hit) continue;
      const k = Math.floor((mirrored ? W - 1 - c : c) / colsPerCell);
      if (k < 0 || k >= n) continue;
      // alongX: slab = x index, k = z index; otherwise slab = z index, k = x index
      drawn[alongX ? k * n + slab : slab * n + k] = 1;
    }
  };
  try {
    renderer.setRenderTarget(rt);
    for (let s = 0; s < n; s++) {
      // slabs across x (cameras look along x; screen right = +z when looking +x)
      const xa = x0 + s * cell, zc = z0 + size / 2;
      cam.position.set(xa, ym, zc);
      cam.lookAt(xa + 1, ym, zc);
      cam.updateMatrixWorld();
      renderer.render(scene, cam);
      mark(s, true, false);
      cam.position.set(xa + cell, ym, zc);
      cam.lookAt(xa + cell - 1, ym, zc);
      cam.updateMatrixWorld();
      renderer.render(scene, cam);
      mark(s, true, true);
      // slabs across z (looking -z: screen right = +x; looking +z: screen right = -x)
      const za = z0 + s * cell, xc = x0 + size / 2;
      cam.position.set(xc, ym, za + cell);
      cam.lookAt(xc, ym, za + cell - 1);
      cam.updateMatrixWorld();
      renderer.render(scene, cam);
      mark(s, false, false);
      cam.position.set(xc, ym, za);
      cam.lookAt(xc, ym, za + 1);
      cam.updateMatrixWorld();
      renderer.render(scene, cam);
      mark(s, false, true);
    }
  } finally {
    renderer.setRenderTarget(prevTarget);
    renderer.autoClear = prevAuto;
    renderer.shadowMap.autoUpdate = prevShadow;
    renderer.setClearColor(prevColor, prevAlpha);
    scene.background = prevBg;
    scene.fog = prevFog;
    scene.overrideMaterial = prevOverride;
    for (const o of hidden) o.visible = true;
    rt.dispose();
  }
  return { x0, z0, cell, nx: n, nz: n, blocked, drawn };
}

export interface AuditCluster {
  x: number;
  z: number;
  cells: number;
  tags: Record<string, number>;
}

export interface AuditResult {
  invisible: number;
  walkThrough: number;
  boundary: number;
  clusters: AuditCluster[];
  walkClusters: AuditCluster[];
  png: string;
}

/** Classify a stitched grid, cluster the flags, tag each cluster with its collider sources, draw the heat map. */
export function analyseGrid(g: AuditGrid, world: AuditWorld, scale = 2): AuditResult {
  const { nx, nz, blocked: B, drawn: V } = g;
  const at = (a: Uint8Array, i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= nz ? 0 : a[j * nx + i]);
  // past the grid edge counts as blocked, so a footprint cut by the edge is not an edge cell
  const atB = (i: number, j: number) => (i < 0 || j < 0 || i >= nx || j >= nz ? 1 : B[j * nx + i]);
  const near = (a: Uint8Array, i: number, j: number) => {
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) if (at(a, i + di, j + dj)) return true;
    return false;
  };
  // 0 free, 1 blocked interior, 2 blocked edge + drawn, 3 invisible barrier edge, 4 drawn, no collider, 5 drawn + blocked
  const cls = new Uint8Array(nx * nz);
  let invisible = 0, walk = 0, boundary = 0;
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const k = j * nx + i;
      if (B[k]) {
        const edge = !atB(i - 1, j) || !atB(i + 1, j) || !atB(i, j - 1) || !atB(i, j + 1);
        if (!edge) { cls[k] = V[k] ? 5 : 1; continue; }
        boundary++;
        if (near(V, i, j)) cls[k] = 2;
        else { cls[k] = 3; invisible++; }
      } else if (V[k]) {
        if (near(B, i, j)) cls[k] = 5;
        else { cls[k] = 4; walk++; }
      }
    }
  const cluster = (want: number): AuditCluster[] => {
    const seen = new Uint8Array(nx * nz);
    const out: AuditCluster[] = [];
    const stack: number[] = [];
    for (let k0 = 0; k0 < cls.length; k0++) {
      if (cls[k0] !== want || seen[k0]) continue;
      let sx = 0, sz = 0, cnt = 0;
      const tags: Record<string, number> = {};
      stack.push(k0);
      seen[k0] = 1;
      while (stack.length) {
        const k = stack.pop()!;
        const i = k % nx, j = (k - i) / nx;
        const x = g.x0 + (i + 0.5) * g.cell, z = g.z0 + (j + 0.5) * g.cell;
        sx += x; sz += z; cnt++;
        if (want === 3 && (cnt <= 40 || cnt % 8 === 0)) for (const t of world.colliderTagsAt(x, z, 0)) tags[t] = (tags[t] || 0) + 1;
        for (let dj = -1; dj <= 1; dj++)
          for (let di = -1; di <= 1; di++) {
            const ii = i + di, jj = j + dj;
            if (ii < 0 || jj < 0 || ii >= nx || jj >= nz) continue;
            const kk = jj * nx + ii;
            if (!seen[kk] && cls[kk] === want) { seen[kk] = 1; stack.push(kk); }
          }
      }
      out.push({ x: +(sx / cnt).toFixed(1), z: +(sz / cnt).toFixed(1), cells: cnt, tags });
    }
    return out.sort((a, b) => b.cells - a.cells);
  };
  const clusters = cluster(3);
  const walkClusters = cluster(4);

  const cv = document.createElement('canvas');
  cv.width = nx * scale;
  cv.height = nz * scale;
  const ctx = cv.getContext('2d')!;
  const img = ctx.createImageData(nx * scale, nz * scale);
  const pal: [number, number, number][] = [
    [18, 20, 24], // free
    [70, 74, 82], // blocked interior
    [150, 156, 166], // blocked edge, drawn
    [255, 40, 40], // invisible barrier
    [255, 200, 0], // drawn, walk-through
    [110, 116, 126], // drawn + blocked
  ];
  for (let j = 0; j < nz; j++)
    for (let i = 0; i < nx; i++) {
      const c = pal[cls[j * nx + i]];
      for (let dy = 0; dy < scale; dy++)
        for (let dx = 0; dx < scale; dx++) {
          // +z down the image, +x to the right
          const o = ((j * scale + dy) * nx * scale + i * scale + dx) * 4;
          img.data[o] = c[0];
          img.data[o + 1] = c[1];
          img.data[o + 2] = c[2];
          img.data[o + 3] = 255;
        }
    }
  ctx.putImageData(img, 0, 0);
  // invisible barriers again, enlarged, so single cells read at map scale
  ctx.fillStyle = 'rgba(255,40,40,0.85)';
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) if (cls[j * nx + i] === 3) ctx.fillRect((i - 1) * scale, (j - 1) * scale, scale * 3, scale * 3);
  // 50 m grid lines with labels
  ctx.strokeStyle = 'rgba(80,160,255,0.35)';
  ctx.fillStyle = 'rgba(120,180,255,0.9)';
  ctx.font = '12px sans-serif';
  const step = 50;
  for (let x = Math.ceil(g.x0 / step) * step; x < g.x0 + nx * g.cell; x += step) {
    const p = ((x - g.x0) / g.cell) * scale;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, nz * scale); ctx.stroke();
    ctx.fillText(String(x), p + 2, 12);
  }
  for (let z = Math.ceil(g.z0 / step) * step; z < g.z0 + nz * g.cell; z += step) {
    const p = ((z - g.z0) / g.cell) * scale;
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(nx * scale, p); ctx.stroke();
    ctx.fillText(String(z), 2, p - 2);
  }
  return { invisible, walkThrough: walk, boundary, clusters, walkClusters, png: cv.toDataURL('image/png') };
}
