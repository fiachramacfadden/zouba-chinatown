// In-page scene audit for tools/gates/standins.mjs (evaluated in the game page, no imports).
// window.__standinsAudit({ centre: [x, z], radius, floatGap }) looks at everything drawn within `radius` m of
// `centre` and returns the stand-ins and floating parts it finds:
//   balls     a part that is a plain sphere or ellipsoid, 12-60 cm across, in poultry colours (the old
//             yellow-ball chickens and brown-ball ducks), untextured and not lit from inside
//   cards     a fridge-sized picture (a textured upright quad) laid on the face of a fridge-sized box: the old
//             flat fridge front; a fridge must have its stocked inside set back behind the door frame
//   discs     a bare table top: a flat horizontal disc 55-160 cm across, untextured and one flat colour
//   floating  a group of touching parts with nothing under or behind it: no part of it within `floatGap`
//             (10 cm) of anything anchored (the ground, a building, any part over 6 m)
// Parts: a plain mesh is split into its connected pieces (vertices welded at 1 mm); an instance of an instanced
// or batched mesh is one part. Hidden things, sprites, lines-only, skinned people, glows and see-through
// effects are left out (they are not props).
window.__standinsAudit = function audit(opt) {
  const z = window.__zb;
  const scene = z.scene;
  const V = z.camera.position.constructor;
  const M4 = z.camera.matrixWorld.constructor;
  const R = opt.radius || 40;
  const GAP = opt.floatGap ?? 0.1;
  const [CX, CZ] = opt.centre;
  const BIG = 6;
  const CELL = 0.5;
  scene.updateMatrixWorld(true);
  let Box3 = null;
  scene.traverse((o) => { if (!Box3 && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); Box3 = o.geometry.boundingBox?.constructor; } });

  // drawn: visible all the way up, and on a layer the camera renders (colliders and helpers live on other layers)
  const shown = (o) => { if (o.layers && !o.layers.test(z.camera.layers)) return false; for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const pathName = (o) => { const n = []; for (let p = o; p && n.length < 4; p = p.parent) if (p.name) n.push(p.name); return n.join(' < ') || '(unnamed)'; };
  const matOf = (o, g) => (Array.isArray(o.material) ? o.material[g ?? 0] : o.material);
  // (faint see-through lit surfaces are glass: a glass case holds its lid, a glass door its handle; smoke,
  // steam, glows and light pools are unlit, additive or depth-free sprites)
  const litSurface = (m) => /MeshStandardMaterial|MeshPhysicalMaterial|MeshLambertMaterial|MeshPhongMaterial/.test(m.type);
  const isEffect = (m) => !m || m.visible === false || m.type === 'ShadowMaterial' || m.colorWrite === false ||
    m.blending === 2 /* additive */ || (m.transparent && (m.opacity ?? 1) < 0.35 && m.depthWrite === false && !litSurface(m));
  // see-through surfaces (glass, skylights, translucent roofing, decals) are not props, but things hang from and rest on them
  const supportOnly = (m) => !!(m && m.transparent);
  const onBody = (o) => { for (let p = o.parent; p; p = p.parent) if (p.isBone || p.isSkinnedMesh) return true; return false; };
  const SKIP_NAME = /sky|cloud|star|sun|moon|rain|steam|smoke|puff|glow|flare|halo|beam|bird|pigeon|crow|fx|particle|debug|helper|shadowCatcher|probe|heldProp/i;

  // ---- parts -------------------------------------------------------------------------------------------
  const parts = []; // { lo:[3], hi:[3], big, src, desc }
  const tris = []; // flat: 9 floats per triangle
  const triPart = [];
  const pushTri = (a, b, c, pid) => { tris.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z); triPart.push(pid); };
  // parts are gathered 3 m past the region, so what holds a thing at its edge is there too; only things whose middle
  // is inside the region are reported
  const inRegion = (lo, hi) => hi[0] > CX - R - 3 && lo[0] < CX + R + 3 && hi[2] > CZ - R - 3 && lo[2] < CZ + R + 3 && lo[1] < 60;
  const middleIn = (lo, hi) => Math.abs((lo[0] + hi[0]) / 2 - CX) < R && Math.abs((lo[2] + hi[2]) / 2 - CZ) < R;
  const hsv = (r, g, b) => { const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0; if (d > 1e-6) { if (mx === r) h = ((g - b) / d) % 6; else if (mx === g) h = (b - r) / d + 2; else h = (r - g) / d + 4; } h *= 60; if (h < 0) h += 360; return [h, mx ? d / mx : 0, mx]; };
  const srgb = (c) => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
  const textured = (m) => !!(m && (m.map || m.emissiveMap && m.emissiveIntensity > 0.05));
  const lit = (m) => !!(m && m.emissive && m.emissiveIntensity > 0.05 && (m.emissive.r + m.emissive.g + m.emissive.b) > 0.15);

  // shape tests on a list of local points (Float32Array xyz) of one connected piece
  const shape = (pts) => {
    const n = pts.length / 3;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = pts[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    const c = [0, 1, 2].map((k) => (lo[k] + hi[k]) / 2), h = [0, 1, 2].map((k) => (hi[k] - lo[k]) / 2);
    let ell = n >= 20 && h.every((x) => x > 1e-4);
    if (ell) for (let i = 0; i < n; i++) { let q = 0; for (let k = 0; k < 3; k++) { const d = (pts[i * 3 + k] - c[k]) / h[k]; q += d * d; } if (q < 0.7 || q > 1.3) { ell = false; break; } }
    // disc: thin in y, round in x-z (every rim point at the same radius)
    let disc = false;
    if (n >= 12 && h[1] < 0.035 && h[0] > 0.2 && Math.abs(h[0] - h[2]) / h[0] < 0.12) {
      disc = true;
      for (let i = 0; i < n; i++) { const dx = (pts[i * 3] - c[0]) / h[0], dz = (pts[i * 3 + 2] - c[2]) / h[2]; const r = Math.hypot(dx, dz); if (r > 1.05 || (r < 0.9 && r > 0.02)) { disc = false; break; } }
    }
    return { c, h, ell, disc, n };
  };

  const geoCache = new Map(); // geometry uuid + range -> [{ idx:[], pts, shape }]
  const pieces = (geo, start = 0, count = Infinity) => {
    const key = geo.uuid + ':' + start + ':' + count;
    if (geoCache.has(key)) return geoCache.get(key);
    const pos = geo.attributes.position; const idx = geo.index;
    const tot = idx ? idx.count : pos.count; const end = Math.min(tot, start + count);
    const vi = (t) => (idx ? idx.getX(t) : t);
    const weld = new Map(); const parent = [];
    const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
    const id = (v) => { const k = Math.round(pos.getX(v) * 1000) + ',' + Math.round(pos.getY(v) * 1000) + ',' + Math.round(pos.getZ(v) * 1000); let w = weld.get(k); if (w === undefined) { w = parent.length; parent.push(w); weld.set(k, w); } return w; };
    const triW = [];
    for (let t = start; t + 2 < end; t += 3) {
      const a = id(vi(t)), b = id(vi(t + 1)), c = id(vi(t + 2));
      triW.push(a, b, c);
      const ra = find(a), rb = find(b), rc = find(c); parent[rb] = ra; parent[find(rc)] = ra;
    }
    const groups = new Map();
    for (let i = 0; i < triW.length; i += 3) { const r = find(triW[i]); let g = groups.get(r); if (!g) groups.set(r, (g = [])); g.push((start + i)); }
    const out = [];
    for (const g of groups.values()) {
      const vs = new Set();
      for (const t of g) for (let k = 0; k < 3; k++) vs.add(vi(t + k));
      const pts = new Float32Array(vs.size * 3); let j = 0;
      for (const v of vs) { pts[j++] = pos.getX(v); pts[j++] = pos.getY(v); pts[j++] = pos.getZ(v); }
      out.push({ tris: g, pts, shape: shape(pts) });
    }
    geoCache.set(key, out);
    return out;
  };

  const tmp = [new V(), new V(), new V()];
  const colourOf = (o, m, geo, piece, inst) => {
    let r = m?.color?.r ?? 1, g = m?.color?.g ?? 1, b = m?.color?.b ?? 1;
    const ca = geo.attributes.color;
    if (ca && m?.vertexColors && piece) { const t = piece.tris[0]; const v = geo.index ? geo.index.getX(t) : t; r *= ca.getX(v); g *= ca.getY(v); b *= ca.getZ(v); }
    if (inst != null && o.instanceColor) { r *= o.instanceColor.getX(inst); g *= o.instanceColor.getY(inst); b *= o.instanceColor.getZ(inst); }
    return [srgb(r), srgb(g), srgb(b)];
  };
  const uniformColour = (m, geo, piece) => {
    const ca = geo.attributes.color;
    if (!ca || !m?.vertexColors) return true;
    let mn = Infinity, mx = -Infinity;
    for (const t of piece.tris.slice(0, 400)) for (let k = 0; k < 3; k++) { const v = geo.index ? geo.index.getX(t + k) : t + k; const s = ca.getX(v) + ca.getY(v) + ca.getZ(v); mn = Math.min(mn, s); mx = Math.max(mx, s); }
    return mx - mn < 0.06;
  };

  const found = { balls: [], cards: [], discs: [], flatTops: [], floating: [], unreadable: [], skipped: 0, parts: 0, tris: 0, trace: [] };
  const describe = (o, m, geo, piece, M, inst) => {
    const s = piece.shape;
    const sx = Math.hypot(M.elements[0], M.elements[1], M.elements[2]), sy = Math.hypot(M.elements[4], M.elements[5], M.elements[6]), sz = Math.hypot(M.elements[8], M.elements[9], M.elements[10]);
    const W = [s.h[0] * 2 * sx, s.h[1] * 2 * sy, s.h[2] * 2 * sz];
    const at = new V(...s.c).applyMatrix4(M);
    const where = [at.x, at.y, at.z].map((x) => +x.toFixed(2));
    const label = `${pathName(o)} [${m?.name || m?.type || '?'}${m?.color ? ' #' + m.color.getHexString() : ''}]`;
    if (opt.trace && new RegExp(opt.trace).test(label)) found.trace.push({ label, ell: s.ell, disc: s.disc, n: s.n, h: s.h, W, textured: textured(m), lit: lit(m), up: Math.abs(M.elements[5]) / (sy || 1) });
    if (s.ell && !textured(m) && !lit(m)) {
      const d = Math.max(...W), dmin = Math.min(...W);
      const [hue, sat, val] = hsv(...colourOf(o, m, geo, piece, inst));
      if (d >= 0.12 && d <= 0.6 && d / dmin < 2.6 && hue >= 10 && hue <= 55 && sat >= 0.25 && val >= 0.2) found.balls.push({ what: label, at: where, size: W.map((x) => +x.toFixed(2)), hsv: [Math.round(hue), +sat.toFixed(2), +val.toFixed(2)] });
    }
    const up = Math.abs(M.elements[5]) / (sy || 1);
    if (s.disc && up > 0.95 && !textured(m) && uniformColour(m, geo, piece)) {
      const d = Math.max(W[0], W[2]);
      // the old stand-in: a plain white or grey disc (no moulded edge, no texture); a coloured flat top on a
      // far level with its setting on it is the far level of a real moulded table, reported in `flatTops` only
      const [, sat, val] = hsv(...colourOf(o, m, geo, piece, inst));
      if (d >= 0.55 && d <= 1.6) discCands.push({ white: sat < 0.15 && val > 0.7, pid: parts.length - 1, c: at.clone(), r: d / 2, top: at.y + W[1] / 2, rec: { what: label, at: where, diameter: +d.toFixed(2) } });
    }
  };

  const addPart = (lo, hi, src, holds = false) => { const big = holds || Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) > BIG; parts.push({ lo, hi, big, src }); return parts.length - 1; };
  const boxTris = (lo3, hi3, M, pid) => {
    // the 12 triangles of a local box transformed by M (an oriented box in the world)
    const C = []; for (let i = 0; i < 8; i++) C.push(new V(i & 1 ? hi3[0] : lo3[0], i & 2 ? hi3[1] : lo3[1], i & 4 ? hi3[2] : lo3[2]).applyMatrix4(M));
    const F = [[0, 1, 3, 2], [4, 6, 7, 5], [0, 4, 5, 1], [2, 3, 7, 6], [0, 2, 6, 4], [1, 5, 7, 3]];
    for (const [a, b, c, d] of F) { pushTri(C[a], C[b], C[c], pid); pushTri(C[a], C[c], C[d], pid); }
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const p of C) { lo[0] = Math.min(lo[0], p.x); lo[1] = Math.min(lo[1], p.y); lo[2] = Math.min(lo[2], p.z); hi[0] = Math.max(hi[0], p.x); hi[1] = Math.max(hi[1], p.y); hi[2] = Math.max(hi[2], p.z); }
    return [lo, hi];
  };
  const discCands = []; // flat discs, judged once the triangles are in (a pot's soup surface has the pot's wall round it)
  const cardQuads = []; // textured upright quads of fridge-front size, checked once the triangles are in
  const IM = new M4();

  scene.traverse((o) => {
    // wires and cables drawn as lines hold things up too: each line object is one part, its segments its triangles
    if (o.isLine && o.geometry?.attributes?.position && shown(o) && !SKIP_NAME.test(pathName(o))) {
      const pos = o.geometry.attributes.position, M = o.matrixWorld, step = o.isLineSegments ? 2 : 1;
      const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity], seg = [];
      for (let i = 0; i + 1 < pos.count; i += step) {
        const a = new V().fromBufferAttribute(pos, i).applyMatrix4(M), b = new V().fromBufferAttribute(pos, i + 1).applyMatrix4(M);
        seg.push(a, b);
        for (const v of [a, b]) { lo[0] = Math.min(lo[0], v.x); lo[1] = Math.min(lo[1], v.y); lo[2] = Math.min(lo[2], v.z); hi[0] = Math.max(hi[0], v.x); hi[1] = Math.max(hi[1], v.y); hi[2] = Math.max(hi[2], v.z); }
      }
      if (seg.length && inRegion(lo, hi)) { const pid = addPart(lo, hi, { o, name: pathName(o), mat: 'line' }); for (let i = 0; i < seg.length; i += 2) pushTri(seg[i], seg[i + 1], seg[i + 1], pid); }
      return;
    }
    if (!(o.isMesh || o.isInstancedMesh || o.isBatchedMesh) || o.isSkinnedMesh || !o.geometry?.attributes?.position) return;
    if (!shown(o)) return;
    const geo = o.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const m0 = matOf(o);
    if (opt.trace && new RegExp(opt.trace).test(pathName(o))) found.trace.push({ seen: pathName(o), effect: isEffect(m0), skip: SKIP_NAME.test(pathName(o)) || SKIP_NAME.test(m0?.name || ''), mat: m0?.name, vis: m0?.visible, op: m0?.opacity, bb: [geo.boundingBox.min.toArray(), geo.boundingBox.max.toArray()], pos: o.position.toArray() });
    if (isEffect(m0) || onBody(o) || SKIP_NAME.test(pathName(o)) || SKIP_NAME.test(m0?.name || '')) { found.skipped++; return; }
    // geometry whose vertex arrays the page dropped once they were uploaded (the hero street's, unless ?keepGeo):
    // its triangles cannot be read back, so nothing can be said about what stands on it (counted, and failed by the gate)
    { const pa = geo.attributes.position; if (pa.array && pa.array.length < pa.count * pa.itemSize) { const bb = new Box3().copy(geo.boundingBox).applyMatrix4(o.matrixWorld); if (inRegion(bb.min.toArray(), bb.max.toArray())) found.unreadable.push(pathName(o)); return; } }
    const holdsOnly = supportOnly(m0);
    // a quick region test on the object's own bounds (instanced meshes: their instances are tested one by one)
    if (o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh) {
      const bb = new Box3().copy(geo.boundingBox).applyMatrix4(o.matrixWorld);
      if (!inRegion(bb.min.toArray(), bb.max.toArray())) return;
      const M = o.matrixWorld;
      for (const pc of pieces(geo)) {
        const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
        const vw = [];
        for (let i = 0; i < pc.pts.length; i += 3) { const v = new V(pc.pts[i], pc.pts[i + 1], pc.pts[i + 2]).applyMatrix4(M); vw.push(v); lo[0] = Math.min(lo[0], v.x); lo[1] = Math.min(lo[1], v.y); lo[2] = Math.min(lo[2], v.z); hi[0] = Math.max(hi[0], v.x); hi[1] = Math.max(hi[1], v.y); hi[2] = Math.max(hi[2], v.z); }
        if (!inRegion(lo, hi)) continue;
        const pid = addPart(lo, hi, { o, name: pathName(o), mat: m0?.name || m0?.type }, holdsOnly);
        if (holdsOnly) { const idx = geo.index, pos = geo.attributes.position; for (const t of pc.tris) { for (let k = 0; k < 3; k++) tmp[k].fromBufferAttribute(pos, idx ? idx.getX(t + k) : t + k).applyMatrix4(M); pushTri(tmp[0], tmp[1], tmp[2], pid); } continue; }
        const idx = geo.index, pos = geo.attributes.position;
        for (const t of pc.tris) { for (let k = 0; k < 3; k++) tmp[k].fromBufferAttribute(pos, idx ? idx.getX(t + k) : t + k).applyMatrix4(M); pushTri(tmp[0], tmp[1], tmp[2], pid); }
        const mm = Array.isArray(o.material) ? matOf(o, geo.groups.find((g) => pc.tris[0] >= g.start && pc.tris[0] < g.start + g.count)?.materialIndex) : m0;
        describe(o, mm, geo, pc, M, null);
        // fridge-front candidates: a flat textured quad standing upright, 35-90 cm wide and 0.9-2.0 m tall
        if (pc.shape.n <= 6 && textured(mm)) {
          const t = pc.tris[0]; for (let k = 0; k < 3; k++) tmp[k].fromBufferAttribute(pos, idx ? idx.getX(t + k) : t + k).applyMatrix4(M);
          const n = new V().subVectors(tmp[1], tmp[0]).cross(new V().subVectors(tmp[2], tmp[0])).normalize();
          if (Math.abs(n.y) < 0.2) {
            const ax = new V(n.z, 0, -n.x).normalize();
            let a0 = Infinity, a1 = -Infinity, d0 = Infinity, d1 = -Infinity;
            for (const v of vw) { const a = v.dot(ax), d = v.dot(n); a0 = Math.min(a0, a); a1 = Math.max(a1, a); d0 = Math.min(d0, d); d1 = Math.max(d1, d); }
            const wide = a1 - a0, tall = hi[1] - lo[1];
            if (opt.trace && new RegExp(opt.trace).test(pathName(o))) found.trace.push({ quad: pathName(o), thick: d1 - d0, wide, tall });
            if (d1 - d0 < 0.02 && wide >= 0.35 && wide <= 0.9 && tall >= 0.9 && tall <= 2.0) cardQuads.push({ pid, lo, hi, n, ax, wide, tall, label: `${pathName(o)} [${mm?.name || mm?.type}]` });
          }
        }
      }
    } else {
      const n = o.isBatchedMesh ? (o._instanceInfo?.length ?? o.instanceCount ?? 0) : o.count;
      for (let i = 0; i < n; i++) {
        let gb = geo.boundingBox, start = 0, count = Infinity;
        if (o.isBatchedMesh) {
          let gid; try { if (o.getVisibleAt && !o.getVisibleAt(i)) continue; gid = o.getGeometryIdAt(i); } catch { continue; }
          if (gid == null || gid < 0) continue;
          gb = o.getBoundingBoxAt(gid, new Box3());
          const rg = o.getGeometryRangeAt(gid); start = geo.index ? (rg.indexStart ?? rg.start) : (rg.vertexStart ?? rg.start); count = geo.index ? (rg.indexCount ?? rg.count) : (rg.vertexCount ?? rg.count);
          if (!gb) continue;
        }
        // (an instance its shader puts out of sight: the parked fleet's far bodies while the near car stands there)
        if (geo.attributes.zbHide?.isInstancedBufferAttribute && geo.attributes.zbHide.getX(i) > 0.5) continue;
        o.getMatrixAt(i, IM);
        const M = new M4().multiplyMatrices(o.matrixWorld, IM);
        const lo3 = gb.min.toArray(), hi3 = gb.max.toArray();
        const pid = parts.length;
        const [lo, hi] = boxTris(lo3, hi3, M, pid);
        if (!inRegion(lo, hi)) { tris.length -= 108; triPart.length -= 12; continue; }
        addPart(lo, hi, { o, name: pathName(o), mat: m0?.name || m0?.type, inst: i }, holdsOnly);
        if (!holdsOnly) for (const pc of pieces(geo, start, count)) describe(o, m0, geo, pc, M, i);
      }
    }
  });
  found.parts = parts.length; found.tris = triPart.length;

  // triangle / box overlap (separating axes)
  const triBox = (t, bc, bh) => {
    const o = t * 9;
    const v = [0, 1, 2].map((q) => [tris[o + q * 3] - bc[0], tris[o + q * 3 + 1] - bc[1], tris[o + q * 3 + 2] - bc[2]]);
    for (let a = 0; a < 3; a++) { const mn = Math.min(v[0][a], v[1][a], v[2][a]), mx = Math.max(v[0][a], v[1][a], v[2][a]); if (mn > bh[a] || mx < -bh[a]) return false; }
    const e = [0, 1, 2].map((q) => [v[(q + 1) % 3][0] - v[q][0], v[(q + 1) % 3][1] - v[q][1], v[(q + 1) % 3][2] - v[q][2]]);
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const nrm = cross(e[0], e[1]);
    const axes = [nrm];
    for (let i = 0; i < 3; i++) for (let a = 0; a < 3; a++) { const u = [0, 0, 0]; u[a] = 1; axes.push(cross(u, e[i])); }
    for (const ax of axes) {
      if (Math.abs(ax[0]) + Math.abs(ax[1]) + Math.abs(ax[2]) < 1e-12) continue;
      const p = v.map((x) => dot(x, ax)); const r = bh[0] * Math.abs(ax[0]) + bh[1] * Math.abs(ax[1]) + bh[2] * Math.abs(ax[2]);
      if (Math.min(...p) > r || Math.max(...p) < -r) return false;
    }
    return true;
  };
  // ---- grid of triangles ---------------------------------------------------------------------------------
  const grid = new Map();
  const key = (i, j, k) => (i * 73856093) ^ (j * 19349663) ^ (k * 83492791);
  const NT = triPart.length;
  for (let t = 0; t < NT; t++) {
    const o = t * 9;
    let x0 = Math.min(tris[o], tris[o + 3], tris[o + 6]), x1 = Math.max(tris[o], tris[o + 3], tris[o + 6]);
    let y0 = Math.min(tris[o + 1], tris[o + 4], tris[o + 7]), y1 = Math.max(tris[o + 1], tris[o + 4], tris[o + 7]);
    let z0 = Math.min(tris[o + 2], tris[o + 5], tris[o + 8]), z1 = Math.max(tris[o + 2], tris[o + 5], tris[o + 8]);
    x0 = Math.max(x0, CX - R - 4); x1 = Math.min(x1, CX + R + 4); z0 = Math.max(z0, CZ - R - 4); z1 = Math.min(z1, CZ + R + 4); y1 = Math.min(y1, 60);
    if (x0 > x1 || z0 > z1 || y0 > y1) continue;
    const i0 = Math.floor(x0 / CELL), i1 = Math.floor(x1 / CELL), j0 = Math.floor(y0 / CELL), j1 = Math.floor(y1 / CELL), k0 = Math.floor(z0 / CELL), k1 = Math.floor(z1 / CELL);
    // a large triangle (a roof sheet, a wall, the ground) goes only into the cells it really passes through
    const many = (i1 - i0 + 1) * (j1 - j0 + 1) * (k1 - k0 + 1) > 27;
    const hc = [CELL / 2, CELL / 2, CELL / 2];
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      if (many && !triBox(t, [(i + 0.5) * CELL, (j + 0.5) * CELL, (k + 0.5) * CELL], hc)) continue;
      const h = key(i, j, k); let c = grid.get(h); if (!c) grid.set(h, (c = [])); c.push(t);
    }
  }
  const near = (lo, hi, pad, fn) => {
    const i0 = Math.floor((lo[0] - pad) / CELL), i1 = Math.floor((hi[0] + pad) / CELL), j0 = Math.floor((lo[1] - pad) / CELL), j1 = Math.floor((hi[1] + pad) / CELL), k0 = Math.floor((lo[2] - pad) / CELL), k1 = Math.floor((hi[2] + pad) / CELL);
    const seen = new Set();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (let k = k0; k <= k1; k++) {
      const c = grid.get(key(i, j, k)); if (!c) continue;
      for (const t of c) { if (seen.has(t)) continue; seen.add(t); if (fn(t) === true) return; }
    }
  };

  // ---- fridge cards: a textured quad on the face of a fridge-sized box, with nothing in front of it ------
  for (const q of cardQuads) {
    const bc = [(q.lo[0] + q.hi[0]) / 2, (q.lo[1] + q.hi[1]) / 2, (q.lo[2] + q.hi[2]) / 2];
    // in front: the walls of a recess round the picture (door frame, side panels, shelves) run from the picture's
    // plane forward; something merely standing in front of it (a stool, a person) does not reach back to it
    const behind = new Set(), span = new Map();
    near(q.lo, q.hi, 0.7, (t) => {
      const p = triPart[t]; if (p === q.pid) return;
      for (let k = 0; k < 3; k++) {
        const o = t * 9 + k * 3; const d = [tris[o] - bc[0], tris[o + 1] - bc[1], tris[o + 2] - bc[2]];
        const along = d[0] * q.n.x + d[1] * q.n.y + d[2] * q.n.z;
        const side = d[0] * q.ax.x + d[2] * q.ax.z;
        if (along < 0.01 && along > -0.9 && Math.abs(side) < q.wide / 2 + 0.2 && Math.abs(d[1]) < q.tall / 2 + 0.4) behind.add(p);
        if (Math.abs(side) > q.wide / 2 + 0.1 || Math.abs(d[1]) > q.tall / 2 + 0.1 || along > 0.8) continue;
        const sp = span.get(p) || [Infinity, -Infinity]; sp[0] = Math.min(sp[0], along); sp[1] = Math.max(sp[1], along); span.set(p, sp);
      }
    });
    let front = 0;
    for (const [lo, hi] of span.values()) if (lo <= 0.05 && hi > front) front = hi;
    // flat on a box: the box right behind it is fridge-sized and nothing frames the picture in front
    const fridgeBox = [...behind].some((p) => { const P = parts[p]; const W = [P.hi[0] - P.lo[0], P.hi[1] - P.lo[1], P.hi[2] - P.lo[2]]; return W[1] > 1.4 && W[1] < 2.2 && Math.max(W[0], W[2]) < 1.0 && Math.min(W[0], W[2]) > 0.35 &&
      // and the picture is its front: most of the box's height, within it (a header or a poster above it is not)
      q.tall > 0.6 * W[1] && q.lo[1] > P.lo[1] - 0.1 && q.hi[1] < P.hi[1] + 0.1 &&
      P.lo[1] < 2.0; }); // standing on a floor (a blade sign up on a facade is not a fridge)
    if (front < 0.15 && (fridgeBox || /fridge/i.test(q.label))) found.cards.push({ what: q.label, at: bc.map((x) => +x.toFixed(2)), depthInFront: +front.toFixed(3) });
  }

  // ---- discs: a table top stands free; a disc with a wall rising round its rim is a liquid in a pot or a lid
  // a ball that is a figure's head is not a stand-in prop: a body (torso 20-50 cm wide, 30-70 cm tall) stands
  // straight under it (the plain far-level figures behind shop windows, shopRooms/system.ts addProxies)
  found.balls = found.balls.filter((b) => {
    const lo = [b.at[0] - b.size[0] / 2, b.at[1] - b.size[1] / 2, b.at[2] - b.size[2] / 2];
    let body = false;
    near([lo[0], lo[1] - 0.3, lo[2]], [lo[0] + b.size[0], lo[1], lo[2] + b.size[2]], 0.05, (t) => {
      const q = parts[triPart[t]], w = Math.max(q.hi[0] - q.lo[0], q.hi[2] - q.lo[2]), h = q.hi[1] - q.lo[1];
      if (w > 0.2 && w < 0.5 && h > 0.3 && h < 0.7 && q.hi[1] < lo[1] + 0.06 && q.hi[1] > lo[1] - 0.2 && Math.abs((q.lo[0] + q.hi[0]) / 2 - b.at[0]) < 0.12 && Math.abs((q.lo[2] + q.hi[2]) / 2 - b.at[2]) < 0.12) return (body = true);
    });
    if (body) found.heads = (found.heads ?? 0) + 1;
    return !body;
  });
  for (const dc of discCands) {
    let walled = false;
    near([dc.c.x - dc.r * 1.2, dc.top, dc.c.z - dc.r * 1.2], [dc.c.x + dc.r * 1.2, dc.top + 0.2, dc.c.z + dc.r * 1.2], 0, (t) => {
      if (triPart[t] === dc.pid) return;
      for (let k = 0; k < 3; k++) {
        const o = t * 9 + k * 3; const hd = Math.hypot(tris[o] - dc.c.x, tris[o + 2] - dc.c.z), dy = tris[o + 1] - dc.top;
        if (hd > dc.r * 0.9 && hd < dc.r * 1.2 && dy > 0.02 && dy < 0.2) { walled = true; return true; }
      }
    });
    // and a table top is at table height over the floor round it (the lowest surface within 1.5 m)
    // (the floor: the highest surface of something anchored, 0.4-1.6 m under the top, within 1.5 m round)
    let floor = -Infinity;
    near([dc.c.x - 1.5, dc.top - 1.6, dc.c.z - 1.5], [dc.c.x + 1.5, dc.top - 0.4, dc.c.z + 1.5], 0, (t) => {
      if (!parts[triPart[t]].big) return;
      for (let k = 0; k < 3; k++) { const o = t * 9 + k * 3, y = tris[o + 1]; if (y > floor && y < dc.top - 0.4 && y > dc.top - 1.6 && Math.hypot(tris[o] - dc.c.x, tris[o + 2] - dc.c.z) < 1.5) floor = y; }
    });
    const tableHigh = dc.top - floor > 0.6 && dc.top - floor < 0.95;
    if (opt.trace && new RegExp(opt.trace).test(dc.rec.what)) found.trace.push({ disc: dc.rec, walled, r: dc.r, top: dc.top, floor, c: dc.c.toArray() });
    if (!tableHigh) continue;
    if (!walled) (dc.white ? found.discs : found.flatTops).push(dc.rec);
  }

  // ---- floating: clusters of touching parts with no anchored part among them ----------------------------
  const up = parts.map((_, i) => i);
  const find = (a) => { while (up[a] !== a) { up[a] = up[up[a]]; a = up[a]; } return a; };
  const anchored = new Uint8Array(parts.length);
  parts.forEach((p, i) => { if (p.big) anchored[i] = 1; });
  for (let i = 0; i < parts.length; i++) {
    const P = parts[i]; if (P.big) continue;
    const bc = [(P.lo[0] + P.hi[0]) / 2, (P.lo[1] + P.hi[1]) / 2, (P.lo[2] + P.hi[2]) / 2];
    const bh = [(P.hi[0] - P.lo[0]) / 2 + GAP, (P.hi[1] - P.lo[1]) / 2 + GAP, (P.hi[2] - P.lo[2]) / 2 + GAP];
    near(P.lo, P.hi, GAP, (t) => {
      const q = triPart[t]; if (q === i) return;
      const a = find(i), b = find(q); if (a === b) return;
      if (!triBox(t, bc, bh)) return;
      up[b] = a; anchored[a] = anchored[a] | anchored[b];
    });
  }
  const clusters = new Map();
  for (let i = 0; i < parts.length; i++) { const r = find(i); let c = clusters.get(r); if (!c) clusters.set(r, (c = { parts: [], anchored: 0 })); c.parts.push(i); if (parts[i].big) c.anchored = 1; }
  for (const c of clusters.values()) {
    if (c.anchored) continue;
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const i of c.parts) for (let k = 0; k < 3; k++) { lo[k] = Math.min(lo[k], parts[i].lo[k]); hi[k] = Math.max(hi[k], parts[i].hi[k]); }
    const size = Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
    if (size < 0.03) continue; // crumbs and decals below 3 cm
    if (!middleIn(lo, hi)) continue; // past the region's edge: what holds it may be past the gathered margin
    const names = [...new Set(c.parts.map((i) => parts[i].src.name + (parts[i].src.inst != null ? '#inst' : '') + ' [' + parts[i].src.mat + ']'))].slice(0, 3);
    // how far the nearest anchored surface is (within 1 m): the smallest padding of one of its parts' boxes that an
    // anchored triangle passes through (the same test as the 10 cm contact), the size of the gap to close
    const mine = new Set(c.parts); let gap = Infinity, nearName = '', from = '';
    const pads = [0.15, 0.2, 0.3, 0.45, 0.7, 1.0];
    for (const i of c.parts) {
      const P = parts[i];
      const bc = [(P.lo[0] + P.hi[0]) / 2, (P.lo[1] + P.hi[1]) / 2, (P.lo[2] + P.hi[2]) / 2];
      near(P.lo, P.hi, Math.min(1.0, gap), (t) => {
        const q = triPart[t]; if (mine.has(q) || !clusters.get(find(q))?.anchored) return;
        for (const pd of pads) {
          if (pd >= gap) break;
          if (triBox(t, bc, [(P.hi[0] - P.lo[0]) / 2 + pd, (P.hi[1] - P.lo[1]) / 2 + pd, (P.hi[2] - P.lo[2]) / 2 + pd])) { gap = pd; nearName = parts[q].src.name; from = P.src.name; break; }
        }
      });
    }
    let keep;
    if (opt.keepTris) { keep = []; for (let t = 0; t < triPart.length && keep.length < 9 * 4000; t++) if (mine.has(triPart[t])) for (let k = 0; k < 9; k++) keep.push(+tris[t * 9 + k].toFixed(3)); }
    found.floating.push({ tris: keep, what: names.join(' + '), parts: c.parts.length, at: [(lo[0] + hi[0]) / 2, lo[1], (lo[2] + hi[2]) / 2].map((x) => +x.toFixed(2)), size: +size.toFixed(2), gap: gap === Infinity ? '>1 m' : '<' + gap, nearest: nearName, from });
  }
  found.floating.sort((a, b) => b.size - a.size);
  return found;
};

// Known stand-ins put into the scene on purpose (the gate's own check that it can see them): a yellow ball
// "chicken" hanging in the air, a bare white disc table top, and a flat fridge card on a box. Returns a remover.
window.__standinsControl = function control() {
  const z = window.__zb;
  const V = z.camera.position.constructor;
  let Mesh = null, Geo = null, plain = null, pic = null, Attr = null;
  z.scene.traverse((o) => {
    if (!o.isMesh || o.isInstancedMesh || o.isSkinnedMesh || o.isBatchedMesh) return;
    if (!Mesh && o.constructor.name !== 'Object3D') { Mesh = o.constructor; Geo = o.geometry.constructor; Attr = o.geometry.attributes.position.constructor; }
    const m = Array.isArray(o.material) ? null : o.material;
    if (m && m.isMeshStandardMaterial && !m.map && !m.transparent && !plain) plain = m;
    if (m && m.isMeshStandardMaterial && m.map && !m.transparent && !pic) pic = m;
  });
  // the geometry class is borrowed from a mesh in the scene and may be a subclass that builds its own shape: clear it
  const geoFrom = (arr) => { const g = new Geo(); g.setIndex(null); for (const k of Object.keys(g.attributes)) g.deleteAttribute(k); g.clearGroups(); g.setAttribute('position', new Attr(new Float32Array(arr), 3)); g.computeVertexNormals(); g.computeBoundingBox(); return g; };
  const sphere = (r, ws = 12, hs = 8) => { const P = (i, j) => { const th = (j / hs) * Math.PI, ph = (i / ws) * Math.PI * 2; return [r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), r * Math.sin(th) * Math.sin(ph)]; }; const a = []; for (let j = 0; j < hs; j++) for (let i = 0; i < ws; i++) { const p00 = P(i, j), p10 = P(i + 1, j), p01 = P(i, j + 1), p11 = P(i + 1, j + 1); a.push(...p00, ...p01, ...p10, ...p10, ...p01, ...p11); } return geoFrom(a); };
  const disc = (r, h, seg = 24) => { const a = []; for (let i = 0; i < seg; i++) { const t0 = (i / seg) * Math.PI * 2, t1 = ((i + 1) / seg) * Math.PI * 2; const p = (t, y) => [r * Math.cos(t), y, r * Math.sin(t)]; a.push(0, h / 2, 0, ...p(t1, h / 2), ...p(t0, h / 2), 0, -h / 2, 0, ...p(t0, -h / 2), ...p(t1, -h / 2), ...p(t0, h / 2), ...p(t1, h / 2), ...p(t0, -h / 2), ...p(t0, -h / 2), ...p(t1, h / 2), ...p(t1, -h / 2)); } return geoFrom(a); };
  const box = (w, h, d) => { const x = w / 2, y = h / 2, q = d / 2; const C = [[-x, -y, -q], [x, -y, -q], [-x, y, -q], [x, y, -q], [-x, -y, q], [x, -y, q], [-x, y, q], [x, y, q]]; const F = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]]; const a = []; for (const [p, r, s, t] of F) a.push(...C[p], ...C[r], ...C[s], ...C[p], ...C[s], ...C[t]); return geoFrom(a); };
  const quad = (w, h) => geoFrom([-w / 2, -h / 2, 0, w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, -h / 2, 0, w / 2, h / 2, 0, -w / 2, h / 2, 0]);
  const yellow = plain.clone(); yellow.color.set('#f1d08a'); yellow.emissive?.set(0); yellow.name = 'controlBall';
  const white = plain.clone(); white.color.set('#ffffff'); white.emissive?.set(0); white.name = 'controlDisc';
  const p = z.playerPos; const yaw = z.playerYaw ?? 0;
  const ahead = (d, side = 0) => new V(p.x + Math.sin(yaw) * d + Math.cos(yaw) * side, p.y, p.z + Math.cos(yaw) * d - Math.sin(yaw) * side);
  const made = [];
  const add = (geo, mat, at, ry = 0) => { const m = new Mesh(geo, mat); m.position.copy(at); m.rotation.y = ry; m.name = 'standinsControl'; z.scene.add(m); m.updateMatrixWorld(true); made.push(m); return m; };
  add(sphere(0.13), yellow, ahead(1.6, 0).setY(p.y + 2.2));
  const fl = add(box(0.2, 0.2, 0.2), yellow, ahead(0, 0).setY(p.y + 25)); fl.name = 'standinsControl floater'; // high over everything
  add(disc(0.45, 0.02), white, ahead(0, 0).setY(p.y + 0.75)); // at table height where the player stands (the player's own body is not looked at)
  const fb = ahead(1.6, -1.2).setY(p.y + 1.4);
  add(box(0.62, 1.85, 0.6), plain, fb, yaw);
  const q = add(quad(0.5, 1.4), pic || plain, fb.clone().add(new V(Math.sin(yaw) * -0.305, 0.1, Math.cos(yaw) * -0.305)), yaw + Math.PI);
  q.name = 'standinsControl fridge';
  return made.length;
};
window.__standinsControlRemove = function () { const z = window.__zb; const rm = []; z.scene.traverse((o) => { if (/^standinsControl/.test(o.name)) rm.push(o); }); rm.forEach((o) => o.parent.remove(o)); return rm.length; };
