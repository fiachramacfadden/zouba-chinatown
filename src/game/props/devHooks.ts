// window.__zbAudit: the collision audit (barrierAudit.ts), loaded only when a test asks for it.
// tile() audits one square around wherever the player stands and stitches it into a running grid;
// analyse() classifies the whole grid and returns the heat map.
import type * as THREE from 'three';
import type { AuditGrid, AuditWorld } from './barrierAudit';

export interface AuditHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  world: AuditWorld;
  /** what moves (vehicles, the player): hidden while the audit renders */
  dynamic: () => THREE.Object3D[];
}

export function installAuditHook(host: AuditHost) {
  let acc: AuditGrid | null = null;
  (window as unknown as { __zbAudit: unknown }).__zbAudit = {
    /** Start a grid over [x0, x0 + w] x [z0, z0 + h]. */
    begin(x0: number, z0: number, w: number, h: number, cell = 0.5) {
      const nx = Math.round(w / cell), nz = Math.round(h / cell);
      acc = { x0, z0, cell, nx, nz, blocked: new Uint8Array(nx * nz), drawn: new Uint8Array(nx * nz) };
      return { nx, nz };
    },
    async tile(x0: number, z0: number, size: number) {
      const m = await import('./barrierAudit');
      const t0 = performance.now();
      const g = m.auditTile(host.renderer, host.scene, host.world, host.dynamic(), x0, z0, size, acc?.cell ?? 0.5);
      if (acc) {
        const oi = Math.round((x0 - acc.x0) / acc.cell), oj = Math.round((z0 - acc.z0) / acc.cell);
        for (let j = 0; j < g.nz; j++)
          for (let i = 0; i < g.nx; i++) {
            const ii = oi + i, jj = oj + j;
            if (ii < 0 || jj < 0 || ii >= acc.nx || jj >= acc.nz) continue;
            acc.blocked[jj * acc.nx + ii] = g.blocked[j * g.nx + i];
            acc.drawn[jj * acc.nx + ii] = g.drawn[j * g.nx + i];
          }
      }
      let b = 0, d = 0;
      for (let k = 0; k < g.blocked.length; k++) { b += g.blocked[k]; d += g.drawn[k]; }
      let bin = '';
      for (let k = 0; k < g.drawn.length; k++) bin += String.fromCharCode(g.drawn[k]);
      return { ms: Math.round(performance.now() - t0), blocked: b, drawn: d, drawnB64: btoa(bin) };
    },
    /** Put a tile's saved drawn mask back (blocked is recomputed from the live world). */
    put(x0: number, z0: number, size: number, drawnB64: string) {
      if (!acc) return;
      const n = Math.round(size / acc.cell);
      const bin = atob(drawnB64);
      const oi = Math.round((x0 - acc.x0) / acc.cell), oj = Math.round((z0 - acc.z0) / acc.cell);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) {
          const ii = oi + i, jj = oj + j;
          if (ii < 0 || jj < 0 || ii >= acc.nx || jj >= acc.nz) continue;
          acc.drawn[jj * acc.nx + ii] = bin.charCodeAt(j * n + i);
          acc.blocked[jj * acc.nx + ii] = host.world.isPointBlocked(acc.x0 + (ii + 0.5) * acc.cell, acc.z0 + (jj + 0.5) * acc.cell, 0) ? 1 : 0;
        }
    },
    async analyse(scale = 2) {
      if (!acc) return null;
      const m = await import('./barrierAudit');
      return m.analyseGrid(acc, host.world, scale);
    },
    tagsAt: (x: number, z: number) => host.world.colliderTagsAt(x, z, 0),
    /**
     * Walkability: flood fill on foot (player pad 0.45 m) from (sx, sz) over [x0, x0 + w] x [z0, z0 + w],
     * then the five-foot ways (the free part of every shophouse outline): how much is reachable, and
     * whether each arcade row is one continuous walk. Points `probe` report reachable or not.
     */
    async reach(x0: number, z0: number, w: number, cell: number, sx: number, sz: number, probe: [string, number, number][]) {
      const n = Math.round(w / cell);
      const free = new Uint8Array(n * n);
      for (let j = 0; j < n; j++)
        for (let i = 0; i < n; i++) free[j * n + i] = host.world.isPointBlocked(x0 + (i + 0.5) * cell, z0 + (j + 0.5) * cell, 0.45) ? 0 : 1;
      const seen = new Uint8Array(n * n);
      const q = new Int32Array(n * n);
      const ci = (x: number) => Math.floor((x - x0) / cell);
      let h = 0, t = 0;
      const s0 = ci(sz) * n + ci(sx);
      if (free[s0]) { seen[s0] = 1; q[t++] = s0; }
      while (h < t) {
        const k = q[h++];
        const i = k % n, j = (k - i) / n;
        if (i > 0 && free[k - 1] && !seen[k - 1]) { seen[k - 1] = 1; q[t++] = k - 1; }
        if (i < n - 1 && free[k + 1] && !seen[k + 1]) { seen[k + 1] = 1; q[t++] = k + 1; }
        if (j > 0 && free[k - n] && !seen[k - n]) { seen[k - n] = 1; q[t++] = k - n; }
        if (j < n - 1 && free[k + n] && !seen[k + n]) { seen[k + n] = 1; q[t++] = k + n; }
      }
      // five-foot ways: free cells inside the OSM shophouse outlines
      const data = await fetch('/data/chinatown_real.json').then((r) => r.json());
      const arc = new Uint8Array(n * n);
      for (const b of data.buildings as { p: [number, number][]; s: string }[]) {
        if (b.s !== 'shophouse') continue;
        let bx0 = Infinity, bx1 = -Infinity, bz0 = Infinity, bz1 = -Infinity;
        for (const [x, z] of b.p) { bx0 = Math.min(bx0, x); bx1 = Math.max(bx1, x); bz0 = Math.min(bz0, z); bz1 = Math.max(bz1, z); }
        for (let j = Math.max(0, ci(bz0)); j <= Math.min(n - 1, ci(bz1)); j++)
          for (let i = Math.max(0, ci(bx0)); i <= Math.min(n - 1, ci(bx1)); i++) {
            const k = j * n + i;
            if (!free[k]) continue;
            const x = x0 + (i + 0.5) * cell, z = z0 + (j + 0.5) * cell;
            let c = false;
            for (let a = 0, bb = b.p.length - 1; a < b.p.length; bb = a++) {
              const [xi, zi] = b.p[a], [xj, zj] = b.p[bb];
              if (zi > z !== zj > z && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c;
            }
            if (c) arc[k] = 1;
          }
      }
      let arcN = 0, arcR = 0;
      for (let k = 0; k < arc.length; k++) if (arc[k]) { arcN++; if (seen[k]) arcR++; }
      // rows: arcade cells joined across gaps up to 1.5 m; a row in more than one strict piece is split
      const comp = (mask: Uint8Array, reachR: number) => {
        const lab = new Int32Array(n * n).fill(-1);
        const sizes: number[] = [];
        for (let k0 = 0; k0 < mask.length; k0++) {
          if (!mask[k0] || lab[k0] >= 0) continue;
          const id = sizes.length;
          let h2 = 0, t2 = 0, sz = 0;
          q[t2++] = k0; lab[k0] = id;
          while (h2 < t2) {
            const k = q[h2++];
            sz++;
            const i = k % n, j = (k - i) / n;
            for (let dj = -reachR; dj <= reachR; dj++)
              for (let di = -reachR; di <= reachR; di++) {
                const ii = i + di, jj = j + dj;
                if (ii < 0 || jj < 0 || ii >= n || jj >= n) continue;
                if (reachR === 1 && di !== 0 && dj !== 0) continue;
                const kk = jj * n + ii;
                if (mask[kk] && lab[kk] < 0) { lab[kk] = id; q[t2++] = kk; }
              }
          }
          sizes.push(sz);
        }
        return { lab, sizes };
      };
      const rows = comp(arc, Math.ceil(1.5 / cell));
      const strict = comp(arc, 1);
      const pieces = new Map<number, Map<number, number>>();
      for (let k = 0; k < arc.length; k++) {
        if (!arc[k]) continue;
        const r = rows.lab[k], s2 = strict.lab[k];
        let m = pieces.get(r);
        if (!m) pieces.set(r, (m = new Map()));
        m.set(s2, (m.get(s2) || 0) + 1);
      }
      const splits: { row: number; cells: number; pieces: number[]; at: [number, number] }[] = [];
      let rowsN = 0;
      for (const [r, m] of pieces) {
        if (rows.sizes[r] < 40) continue;
        rowsN++;
        const big = [...m.values()].filter((v) => v >= 12).sort((a, b) => b - a);
        if (big.length > 1) {
          let ax = 0, az = 0, c = 0;
          for (let k = 0; k < arc.length; k++) if (rows.lab[k] === r) { const i = k % n; ax += x0 + (i + 0.5) * cell; az += z0 + ((k - i) / n + 0.5) * cell; c++; }
          splits.push({ row: r, cells: rows.sizes[r], pieces: big, at: [+(ax / c).toFixed(1), +(az / c).toFixed(1)] });
        }
      }
      const probes = probe.map(([name, x, z]) => {
        const k = ci(z) * n + ci(x);
        return { name, x, z, free: !!free[k], reachable: !!seen[k] };
      });
      // map: reachable (light), free but cut off (red), blocked (dark), arcade reachable (green)
      const cv = document.createElement('canvas');
      cv.width = n; cv.height = n;
      const ctx = cv.getContext('2d')!;
      const img = ctx.createImageData(n, n);
      for (let k = 0; k < n * n; k++) {
        const c = arc[k] ? (seen[k] ? [60, 200, 90] : [255, 60, 60]) : free[k] ? (seen[k] ? [150, 150, 150] : [140, 60, 60]) : [25, 25, 30];
        img.data[k * 4] = c[0]; img.data[k * 4 + 1] = c[1]; img.data[k * 4 + 2] = c[2]; img.data[k * 4 + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      return { arcadeCells: arcN, arcadeReachable: arcR, rows: rowsN, splits, probes, png: cv.toDataURL('image/png') };
    },
  };
}
