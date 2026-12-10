// In-page scene audit (evaluated in the game page by tools/audit/scene_audit.mjs, no imports).
// window.__sceneAudit({ centre: [x, z], radius }) reads every mesh drawn within `radius` m of `centre` back from
// the live three.js scene and returns what a mesh and scene hygiene pass would flag, each case with its world
// position and the mesh (path of names) responsible:
//   occluders   a surface of another build step standing in front of a hand-built front (shopfront, sign,
//               interior entrance, landmark front), within 3 m of it: the Ya Kun class of bug; and helper
//               volumes (colliders, zones, GI and shadow proxies) left visible
//   zfight      coplanar faces of different meshes (or of one merged mesh) overlapping within 2 cm, neither
//               lifted by a polygon offset
//   backfaces   faces seen from behind from the street: single-sided faces the street sees the back of (a hole),
//               two-sided shells seen mostly from inside (flipped geometry hidden by DoubleSide), instances with
//               a mirroring matrix (three does not flip their winding), vertex normals against the winding
//   shadow      the sun's bias and normal bias against its texel size, and open (zero-thickness) surfaces that
//               both cast and receive the sun's shadow: the self-shadowing that speckles as acne
//   duplicates  the same geometry placed twice at the same spot
//   degenerate  zero-area triangles, NaN or huge vertices, missing normals, missing UVs under a texture, broken tangents
//   materials   magenta, untextured default white, texture that failed to load (no image or a 0-size one)
//   floating    cars, street furniture and people standing more than 5 cm off the ground or sunk more than 10 cm
//   scale       doors, people, cars, chairs, tables far off their real size
//   lod         levels of one object that differ in size or place (they pop), and building walls that stop short
//               of the ground (a light gap)
// Hidden objects, other camera layers, skinned people (except for floating and scale), and glows / additive
// effects are left out.
window.__sceneAudit = function sceneAudit(opt) {
  const z = window.__zb;
  const scene = z.scene;
  const V = z.camera.position.constructor;
  const M4 = z.camera.matrixWorld.constructor;
  const R = opt.radius || 40;
  const [CX, CZ] = opt.centre;
  const PAD = 4;
  const t0 = performance.now();
  scene.updateMatrixWorld(true);
  let Box3 = null;
  scene.traverse((o) => { if (!Box3 && o.geometry) { if (!o.geometry.boundingBox) o.geometry.computeBoundingBox(); Box3 = o.geometry.boundingBox?.constructor; } });

  const shown = (o) => { if (o.layers && !o.layers.test(z.camera.layers)) return false; for (let p = o; p; p = p.parent) if (!p.visible) return false; return true; };
  const pathName = (o) => { const n = []; for (let p = o; p && n.length < 5; p = p.parent) if (p.name) n.push(p.name); return n.join(' < ') || '(unnamed ' + o.type + ')'; };
  /** the build step a mesh comes from: the named child of the scene it hangs under, else its own name */
  const srcOf = (o) => { let top = o; while (top.parent && top.parent !== scene) top = top.parent; const own = o.name || ''; return (top.name || '') + (top !== o && own ? '/' + own : '') || own || '(unnamed)'; };
  const matOf = (o, g) => (Array.isArray(o.material) ? o.material[g ?? 0] : o.material);
  const litSurface = (m) => /MeshStandardMaterial|MeshPhysicalMaterial|MeshLambertMaterial|MeshPhongMaterial/.test(m.type);
  const isEffect = (m) => !m || m.visible === false || m.type === 'ShadowMaterial' || m.colorWrite === false ||
    m.blending === 2 || (m.transparent && (m.opacity ?? 1) < 0.35 && m.depthWrite === false && !litSurface(m));
  const SKIP_NAME = /sky|cloud|star|rain|steam|smoke|puff|glow|flare|halo|beam|bird|pigeon|crow|fx|particle|debug|helper|shadowCatcher|heldProp|lightPool|LightPool|haze|spill|Spill/i;
  const HELPER_NAME = /collider|giVol|gi:|giBox|giZone|proxy|shadow-shell|sentinel|bbox|bounds|occluder/i;
  const inRegion = (lo, hi) => hi[0] > CX - R - PAD && lo[0] < CX + R + PAD && hi[2] > CZ - R - PAD && lo[2] < CZ + R + PAD && lo[1] < 80;
  const middleIn = (p) => Math.abs(p[0] - CX) < R && Math.abs(p[2] - CZ) < R;
  const r2 = (x) => Math.round(x * 100) / 100;
  const P3 = (v) => [r2(v[0] ?? v.x), r2(v[1] ?? v.y), r2(v[2] ?? v.z)];

  // ---- owners and world triangles -------------------------------------------------------------------
  // an owner is one drawn thing: a mesh, or one instance of an instanced / batched mesh
  const owners = []; // { o, name, src, m, side, flags, inst, lo, hi, geo, start, count, M, tris:[a,b) }
  let T = new Float32Array(9 * 200000), TN = new Float32Array(3 * 200000), TO = new Int32Array(200000), nT = 0;
  const grow = () => { const c = T.length / 9 * 2; const t = new Float32Array(9 * c); t.set(T); T = t; const n = new Float32Array(3 * c); n.set(TN); TN = n; const q = new Int32Array(c); q.set(TO); TO = q; };
  const MAX_T = opt.maxTris || 3500000;
  const va = new V(), vb = new V(), vc = new V(), e1 = new V(), e2 = new V(), nn = new V();
  let truncated = 0;
  const pushTri = (a, b, c, oid) => {
    if (nT >= MAX_T) { truncated++; return; }
    if (nT * 9 + 9 > T.length) grow();
    const k = nT * 9;
    T[k] = a.x; T[k + 1] = a.y; T[k + 2] = a.z; T[k + 3] = b.x; T[k + 4] = b.y; T[k + 5] = b.z; T[k + 6] = c.x; T[k + 7] = c.y; T[k + 8] = c.z;
    e1.subVectors(b, a); e2.subVectors(c, a); nn.crossVectors(e1, e2);
    const l = nn.length(); if (l > 0) nn.multiplyScalar(1 / l);
    TN[nT * 3] = nn.x; TN[nT * 3 + 1] = nn.y; TN[nT * 3 + 2] = nn.z;
    TO[nT] = oid; nT++;
  };
  const found = {
    occluders: [], helpersVisible: [], zfight: [], backfaces: [], mirrored: [], normalsFlipped: [], shadow: { lights: [], openCasters: [] },
    duplicates: [], degenerate: [], materials: [], floating: [], scale: [], lod: [], groundGaps: [],
    stats: { owners: 0, tris: 0, unreadable: [], skipped: 0 },
  };
  const geoChecked = new Set();
  const matChecked = new Set();
  const flagOf = (m) => ({
    double: m.side === 2, back: m.side === 1, transparent: !!m.transparent && (m.opacity ?? 1) < 0.98 || (!!m.transparent && m.depthWrite === false),
    offset: !!m.polygonOffset && (m.polygonOffsetFactor !== 0 || m.polygonOffsetUnits !== 0), alphaTest: (m.alphaTest || 0) > 0,
    depthWrite: m.depthWrite !== false,
  });

  // degenerate / material checks on each geometry and material once
  const checkGeo = (o, geo, m, start, count, M, label) => {
    const key = geo.uuid + ':' + start;
    if (geoChecked.has(key)) return; geoChecked.add(key);
    const pos = geo.attributes.position, idx = geo.index;
    const tot = idx ? idx.count : pos.count, end = Math.min(tot, start + (count === Infinity ? tot : count));
    let zero = 0, nan = 0, huge = 0, n = 0;
    const vi = (t) => (idx ? idx.getX(t) : t);
    for (let t = start; t + 2 < end; t += 3) {
      va.fromBufferAttribute(pos, vi(t)); vb.fromBufferAttribute(pos, vi(t + 1)); vc.fromBufferAttribute(pos, vi(t + 2));
      n++;
      if (!Number.isFinite(va.x + va.y + va.z + vb.x + vb.y + vb.z + vc.x + vc.y + vc.z)) { nan++; continue; }
      if (Math.max(Math.abs(va.x), Math.abs(va.y), Math.abs(va.z)) > 1e5) huge++;
      e1.subVectors(vb, va); e2.subVectors(vc, va); nn.crossVectors(e1, e2);
      const lmax = Math.max(e1.length(), e2.length());
      if (nn.length() < 1e-9 || (lmax > 0 && nn.length() / (lmax * lmax) < 1e-6)) zero++;
    }
    const lit = m && litSurface(m) && !m.flatShading;
    const noNormal = lit && !geo.attributes.normal;
    const needsUv = m && (m.map || m.normalMap || m.roughnessMap || m.aoMap) && !geo.attributes.uv;
    let badTangent = 0;
    if (geo.attributes.tangent) { const ta = geo.attributes.tangent; for (let i = 0; i < Math.min(ta.count, 5000); i++) { const l = Math.hypot(ta.getX(i), ta.getY(i), ta.getZ(i)); if (!(l > 0.5 && l < 1.5)) badTangent++; } }
    let nanNormal = 0;
    if (geo.attributes.normal) { const na = geo.attributes.normal; for (let i = 0; i < Math.min(na.count, 20000); i++) { const l = na.getX(i) * na.getX(i) + na.getY(i) * na.getY(i) + na.getZ(i) * na.getZ(i); if (!(l > 0.25)) nanNormal++; } }
    if (zero > Math.max(2, n * 0.01) || nan || huge || noNormal || needsUv || badTangent || nanNormal > 2) {
      const at = new V(); geo.boundingBox && geo.boundingBox.getCenter(at).applyMatrix4(M);
      found.degenerate.push({ what: label, src: srcOf(o), at: P3(at), tris: n, zeroArea: zero, nan, huge, noNormal, missingUv: !!needsUv, badTangent, zeroNormals: nanNormal });
    }
  };
  const texBroken = (t) => {
    if (!t) return null;
    if (t.isCompressedTexture) return (t.mipmaps && t.mipmaps.length && t.mipmaps[0].width) ? null : 'compressed texture with no levels';
    if (t.isDataTexture || t.isCanvasTexture || t.isVideoTexture || t.isRenderTargetTexture || t.isFramebufferTexture || t.isDepthTexture) return null;
    const im = t.image;
    const rec = t.zbRec;
    if (rec && (rec.state === 'idle' || rec.state === 'loading')) return null; // streaming in (ktx.ts), not missing
    if (rec && rec.state === 'failed') return 'failed to load (ktx.ts)';
    if (!im) return 'no image';
    if (Array.isArray(im)) return null;
    if (typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement) { if (im.complete && !im.naturalWidth) return 'image failed to load: ' + (im.currentSrc || im.src || '').slice(-60); if (!im.complete) return 'image still loading: ' + (im.src || '').slice(-60); return null; }
    if ((im.width === 0 || im.height === 0)) return '0-size image';
    return null;
  };
  const checkMat = (o, m, label, size) => {
    if (!m || matChecked.has(m.uuid + (size > 1.5 ? 'big' : ''))) return; matChecked.add(m.uuid + (size > 1.5 ? 'big' : ''));
    const issues = [];
    const c = m.color;
    if (c && c.r > 0.85 && c.g < 0.15 && c.b > 0.85) issues.push('magenta');
    for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap']) { const b = texBroken(m[k]); if (b) issues.push(k + ': ' + b); }
    const untextured = !m.map && !o.geometry?.attributes?.color && !o.instanceColor && !m.vertexColors && !m.onBeforeCompile?.toString().includes('map');
    if (size > 1.5 && untextured && c && litSurface(m) && c.r > 0.98 && c.g > 0.98 && c.b > 0.98 && !m.emissiveIntensity) issues.push('untextured default white');
    if (/placeholder|missing|fallback|todo/i.test(m.name || '')) issues.push('named ' + m.name);
    if (issues.length) found.materials.push({ what: label, src: srcOf(o), mat: (m.name || m.type) + (c ? ' #' + c.getHexString() : ''), issues });
  };

  const IM = new M4();
  const unreadable = new Set();
  const people = [];
  const tmpBox = () => new Box3();
  const addOwner = (o, m, geo, M, inst, start, count, lo, hi) => {
    const id = owners.length;
    const ow = { id, o, name: pathName(o), src: srcOf(o), m, flags: flagOf(m), inst, geo, start, count, M, lo, hi, t0: nT, t1: nT, det: M.determinant() };
    owners.push(ow);
    return ow;
  };
  const addTris = (ow) => {
    const { geo, start, count, M } = ow; const pos = geo.attributes.position, idx = geo.index;
    const tot = idx ? idx.count : pos.count, end = Math.min(tot, start + (count === Infinity ? tot : count));
    for (let t = start; t + 2 < end; t += 3) {
      va.fromBufferAttribute(pos, idx ? idx.getX(t) : t).applyMatrix4(M);
      vb.fromBufferAttribute(pos, idx ? idx.getX(t + 1) : t + 1).applyMatrix4(M);
      vc.fromBufferAttribute(pos, idx ? idx.getX(t + 2) : t + 2).applyMatrix4(M);
      // a mirroring matrix flips the winding: three flips the culling back for a mesh (not for an instance)
      if (ow.det < 0) pushTri(va, vc, vb, ow.id); else pushTri(va, vb, vc, ow.id);
    }
    ow.t1 = nT;
  };
  const triCountOf = (geo, start, count) => { const tot = geo.index ? geo.index.count : geo.attributes.position.count; return Math.floor((Math.min(tot, start + (count === Infinity ? tot : count)) - start) / 3); };

  scene.traverse((o) => {
    if (o.isSkinnedMesh) { if (shown(o)) people.push(o); return; }
    // shadow-only casters draw nothing in the colour pass (drawRange 0 there)
    if (o.userData?.shadowOnly) { found.stats.skipped++; return; }
    if (!(o.isMesh || o.isInstancedMesh || o.isBatchedMesh) || !o.geometry?.attributes?.position) return;
    if (!shown(o)) return;
    const geo = o.geometry;
    if (!geo.boundingBox) geo.computeBoundingBox();
    const m0 = matOf(o);
    const nm = pathName(o);
    if (isEffect(m0) || SKIP_NAME.test(nm) || SKIP_NAME.test(m0?.name || '')) { found.stats.skipped++; return; }
    const pa = geo.attributes.position;
    if (pa.array && pa.array.length < pa.count * pa.itemSize) { const bb = tmpBox().copy(geo.boundingBox).applyMatrix4(o.matrixWorld); if (inRegion(bb.min.toArray(), bb.max.toArray())) unreadable.add(nm); return; }
    if (o.isMesh && !o.isInstancedMesh && !o.isBatchedMesh) {
      const bb = tmpBox().copy(geo.boundingBox).applyMatrix4(o.matrixWorld);
      if (!inRegion(bb.min.toArray(), bb.max.toArray())) return;
      const groups = Array.isArray(o.material) && geo.groups.length ? geo.groups : [{ start: 0, count: Infinity, materialIndex: 0 }];
      for (const g of groups) {
        const m = matOf(o, g.materialIndex);
        if (isEffect(m)) continue;
        const ow = addOwner(o, m, geo, o.matrixWorld, null, g.start, g.count, bb.min.toArray(), bb.max.toArray());
        addTris(ow);
        checkGeo(o, geo, m, g.start, g.count, o.matrixWorld, nm);
        const sz = bb.max.clone().sub(bb.min); checkMat(o, m, nm, Math.max(sz.x, sz.y, sz.z));
      }
      return;
    }
    const n = o.isBatchedMesh ? (o._instanceInfo?.length ?? o.instanceCount ?? 0) : o.count;
    const zbHide = geo.attributes.zbHide?.isInstancedBufferAttribute ? geo.attributes.zbHide : null;
    let regionTris = 0;
    for (let i = 0; i < n; i++) {
      let gb = geo.boundingBox, start = 0, count = Infinity;
      if (o.isBatchedMesh) {
        let gid; try { if (o.getVisibleAt && !o.getVisibleAt(i)) continue; gid = o.getGeometryIdAt(i); } catch { continue; }
        if (gid == null || gid < 0) continue;
        gb = o.getBoundingBoxAt(gid, tmpBox());
        const rg = o.getGeometryRangeAt(gid); start = geo.index ? (rg.indexStart ?? rg.start) : (rg.vertexStart ?? rg.start); count = geo.index ? (rg.indexCount ?? rg.count) : (rg.vertexCount ?? rg.count);
        if (!gb) continue;
      }
      if (zbHide && zbHide.getX(i) > 0.5) continue;
      o.getMatrixAt(i, IM);
      if (Math.abs(IM.elements[0]) + Math.abs(IM.elements[5]) + Math.abs(IM.elements[10]) + Math.abs(IM.elements[1]) + Math.abs(IM.elements[4]) < 1e-6) continue; // scaled to nothing (an LOD slot that is off)
      const M = new M4().multiplyMatrices(o.matrixWorld, IM);
      const bb = tmpBox().copy(gb).applyMatrix4(M);
      if (!inRegion(bb.min.toArray(), bb.max.toArray())) continue;
      const ow = addOwner(o, m0, geo, M, i, start, count, bb.min.toArray(), bb.max.toArray());
      // three's renderer flips the culling for a mirrored mesh, never for one instance of an instanced or batched mesh
      const instDet = IM.determinant();
      if (instDet < 0 && !ow.flags.double) found.mirrored.push({ what: nm, src: srcOf(o), inst: i, at: P3(bb.getCenter(new V())) });
      ow.det = o.matrixWorld.determinant(); // the renderer's winding follows the mesh, not the instance
      const tc = triCountOf(geo, start, count);
      if (regionTris + tc < 400000) { regionTris += tc; addTris(ow); }
      if (i < 3 || o.isBatchedMesh) checkGeo(o, geo, m0, start, count, M, nm);
    }
    checkMat(o, m0, nm, 3);
  });
  found.stats.unreadable = [...unreadable].slice(0, 20);
  found.stats.owners = owners.length; found.stats.tris = nT; found.stats.truncated = truncated;
  const tCollect = performance.now();

  // ---- spatial grid (1 m cells) and a ray caster that sees both sides --------------------------------
  const CS = 1;
  const grid = new Map();
  const big = []; // triangles over 3000 cells: tested by every ray
  const key = (ix, iy, iz) => ((ix + 2048) * 4096 + (iz + 2048)) * 256 + (iy + 64);
  for (let t = 0; t < nT; t++) {
    const k = t * 9;
    const x0 = Math.floor(Math.min(T[k], T[k + 3], T[k + 6]) / CS), x1 = Math.floor(Math.max(T[k], T[k + 3], T[k + 6]) / CS);
    const y0 = Math.floor(Math.min(T[k + 1], T[k + 4], T[k + 7]) / CS), y1 = Math.floor(Math.max(T[k + 1], T[k + 4], T[k + 7]) / CS);
    const z0 = Math.floor(Math.min(T[k + 2], T[k + 5], T[k + 8]) / CS), z1 = Math.floor(Math.max(T[k + 2], T[k + 5], T[k + 8]) / CS);
    if ((x1 - x0 + 1) * (y1 - y0 + 1) * (z1 - z0 + 1) > 3000) { big.push(t); continue; }
    for (let ix = x0; ix <= x1; ix++) for (let iy = y0; iy <= y1; iy++) for (let iz = z0; iz <= z1; iz++) {
      const kk = key(ix, iy, iz); let c = grid.get(kk); if (!c) grid.set(kk, (c = [])); c.push(t);
    }
  }
  const stamp = new Int32Array(nT); let ray = 0;
  const hitTri = (t, ox, oy, oz, dx, dy, dz) => {
    const k = t * 9;
    const ax = T[k], ay = T[k + 1], az = T[k + 2];
    const e1x = T[k + 3] - ax, e1y = T[k + 4] - ay, e1z = T[k + 5] - az, e2x = T[k + 6] - ax, e2y = T[k + 7] - ay, e2z = T[k + 8] - az;
    const px = dy * e2z - dz * e2y, py = dz * e2x - dx * e2z, pz = dx * e2y - dy * e2x;
    const det = e1x * px + e1y * py + e1z * pz;
    if (Math.abs(det) < 1e-12) return -1;
    const inv = 1 / det;
    const sx = ox - ax, sy = oy - ay, sz = oz - az;
    const u = (sx * px + sy * py + sz * pz) * inv; if (u < 0 || u > 1) return -1;
    const qx = sy * e1z - sz * e1y, qy = sz * e1x - sx * e1z, qz = sx * e1y - sy * e1x;
    const v = (dx * qx + dy * qy + dz * qz) * inv; if (v < 0 || u + v > 1) return -1;
    const t2 = (e2x * qx + e2y * qy + e2z * qz) * inv;
    return t2 > 1e-4 ? t2 : -1;
  };
  /** nearest hit along the ray within tmax: { t, tri, back } or null; skip(ownerId) leaves owners out */
  const cast = (ox, oy, oz, dx, dy, dz, tmax, skip) => {
    ray++;
    let best = tmax, bt = -1;
    const test = (t) => { if (stamp[t] === ray) return; stamp[t] = ray; const ow = owners[TO[t]]; if (skip && skip(ow)) return; const h = hitTri(t, ox, oy, oz, dx, dy, dz); if (h > 0 && h < best) { best = h; bt = t; } };
    for (const t of big) test(t);
    let ix = Math.floor(ox / CS), iy = Math.floor(oy / CS), iz = Math.floor(oz / CS);
    const stx = dx > 0 ? 1 : -1, sty = dy > 0 ? 1 : -1, stz = dz > 0 ? 1 : -1;
    const tdx = Math.abs(CS / dx), tdy = Math.abs(CS / dy), tdz = Math.abs(CS / dz);
    let tmx = dx !== 0 ? ((dx > 0 ? (ix + 1) * CS - ox : ox - ix * CS) / Math.abs(dx)) : Infinity;
    let tmy = dy !== 0 ? ((dy > 0 ? (iy + 1) * CS - oy : oy - iy * CS) / Math.abs(dy)) : Infinity;
    let tmz = dz !== 0 ? ((dz > 0 ? (iz + 1) * CS - oz : oz - iz * CS) / Math.abs(dz)) : Infinity;
    let tc = 0;
    for (let steps = 0; steps < 600; steps++) {
      const c = grid.get(key(ix, iy, iz)); if (c) for (const t of c) test(t);
      if (bt >= 0 && best <= tc) break;
      if (tmx < tmy && tmx < tmz) { tc = tmx; ix += stx; tmx += tdx; } else if (tmy < tmz) { tc = tmy; iy += sty; tmy += tdy; } else { tc = tmz; iz += stz; tmz += tdz; }
      if (tc > best || tc > tmax) break;
    }
    if (bt < 0) return null;
    const back = dx * TN[bt * 3] + dy * TN[bt * 3 + 1] + dz * TN[bt * 3 + 2] > 0;
    return { t: best, tri: bt, back, ow: owners[TO[bt]] };
  };
  const solid = (ow) => !ow.flags.transparent || ow.flags.depthWrite && !ow.flags.alphaTest && (ow.m.opacity ?? 1) > 0.9;
  const skipSeeThrough = (ow) => !solid(ow) || ow.flags.alphaTest;
  // picks: what the camera sees at screen points ([u, v] in -1..1): the first three surfaces along each ray
  if (opt.picks) {
    const cam = z.camera; const out = [];
    for (const [u, v] of opt.picks) {
      const p = new V(u, v, 0.5).unproject(cam).sub(cam.position).normalize();
      const hits = []; let skip = new Set();
      for (let k = 0; k < 3; k++) {
        const h = cast(cam.position.x, cam.position.y, cam.position.z, p.x, p.y, p.z, 200, (o2) => skip.has(o2.id) || skipSeeThrough(o2));
        if (!h) break;
        hits.push({ what: h.ow.name, src: h.ow.src, inst: h.ow.inst, d: +h.t.toFixed(2), back: h.back, side: h.ow.m.side, mat: (h.ow.m.name || h.ow.m.type) + (h.ow.m.color ? ' #' + h.ow.m.color.getHexString() : ''), at: P3([cam.position.x + p.x * h.t, cam.position.y + p.y * h.t, cam.position.z + p.z * h.t]) });
        skip.add(h.ow.id);
      }
      out.push({ uv: [u, v], hits });
    }
    found.picks = out;
  }

  /** how many street-level view rays stopped on each triangle (filled by the back-face pass) */
  let triSeen = null;
  // ---- roles: what is a hand-built front, what is a generic shell -------------------------------------
  const FRONT = /shopfront|heroShop:|hero:sign|hero:nameBoard|shop-signs|sign:face|sign-near|nameBoard|interior-|interiors|shopRooms|shoproom-|hero_int|hero:street|hero:interior|fsStallFaces|pagodaFascias|kioskFascia|landmark_|buddhaToothHero|chinatown-complex-front|nhbPlaque|streetNamePlate|signboard|yakunFront/i;
  const NOT_FRONT = /far|Far|shadow-shell|bake|Lod|lod|ground|Ground|floor|Floor|Wear|Env/;
  const SHELL = /plain-buildings|plain-|shophouses|skyline|edge-sites|corner-features|keong-saik-wedge|landmarks|civicLandmarks|heroShopFar|shoproom-far|shoproom:far|static-batches|osm|bayShell|peoples-park-complex|chinatownComplex|ccx|yakun/i;
  const isFront = (ow) => FRONT.test(ow.name) && !NOT_FRONT.test(ow.name);
  const groupOf = (ow) => ow.src.split('/')[0];

  // (a) occluders: rays from points on each hand-built front out along its face normal; a solid surface of
  // another build step within 3 m that covers most of the front is an occluder
  {
    const per = new Map(); // front owner id -> { n, hits: Map(occluder name -> {n, at, d}) }
    const cap = opt.frontRays || 120000;
    let rays = 0;
    const frontOwners = owners.filter((ow) => isFront(ow) && solid(ow) && ow.t1 > ow.t0);
    // spread the ray budget over the fronts by their area
    let totalArea = 0;
    const area = (t) => { const k = t * 9; e1.set(T[k + 3] - T[k], T[k + 4] - T[k + 1], T[k + 5] - T[k + 2]); e2.set(T[k + 6] - T[k], T[k + 7] - T[k + 1], T[k + 8] - T[k + 2]); return nn.crossVectors(e1, e2).length() / 2; };
    for (const ow of frontOwners) for (let t = ow.t0; t < ow.t1; t++) if (Math.abs(TN[t * 3 + 1]) < 0.7) totalArea += area(t);
    const dens = Math.min(16, cap / Math.max(totalArea, 1)); // rays per m2
    for (const ow of frontOwners) {
      const rec = { n: 0, area: 0, hits: new Map(), ow };
      for (let t = ow.t0; t < ow.t1 && rays < cap; t++) {
        const nx = TN[t * 3], ny = TN[t * 3 + 1], nz = TN[t * 3 + 2];
        if (Math.abs(ny) > 0.7) continue; // upright faces only: fronts and signs face the street
        const a = area(t); if (a < 1e-4) continue;
        rec.area += a;
        let k = a * dens; let cnt = Math.floor(k) + (Math.random() < k - Math.floor(k) ? 1 : 0);
        const sides = ow.flags.double ? [1, -1] : [1];
        for (let s = 0; s < cnt; s++) {
          let u = Math.random(), v = Math.random(); if (u + v > 1) { u = 1 - u; v = 1 - v; }
          const q = t * 9;
          const px = T[q] + (T[q + 3] - T[q]) * u + (T[q + 6] - T[q]) * v, py = T[q + 1] + (T[q + 4] - T[q + 1]) * u + (T[q + 7] - T[q + 1]) * v, pz = T[q + 2] + (T[q + 5] - T[q + 2]) * u + (T[q + 8] - T[q + 2]) * v;
          if (py < 0.3 || !middleIn([px, py, pz])) continue;
          for (const sg of sides) {
            rays++; rec.n++;
            const h = cast(px + nx * sg * 0.015, py + ny * sg * 0.015, pz + nz * sg * 0.015, nx * sg, ny * sg, nz * sg, 3, (o2) => o2 === ow || skipSeeThrough(o2) || groupOf(o2) === groupOf(ow) && o2.o === ow.o);
            if (!h) continue;
            const o2 = h.ow;
            if (groupOf(o2) === groupOf(ow) || isFront(o2)) continue; // its own build step's columns, other fronts
            const size = Math.max(o2.hi[0] - o2.lo[0], o2.hi[1] - o2.lo[1], o2.hi[2] - o2.lo[2]);
            if (size < 2.5) continue; // a post, a lamp, a table: furniture in front of a front is life, not a bug
            const keyN = o2.name + (o2.inst != null ? '#' + o2.inst : '');
            let e = rec.hits.get(keyN); if (!e) rec.hits.set(keyN, (e = { n: 0, d: 0, at: [px, py, pz], nrm: [nx * sg, ny * sg, nz * sg], o2 }));
            e.n++; e.d += h.t;
          }
        }
      }
      if (rec.n) per.set(ow.id, rec);
    }
    // join a front's records by its mesh (a shopfront is many triangles of one mesh)
    const byFront = new Map();
    for (const rec of per.values()) {
      const kf = rec.ow.name + (rec.ow.inst != null ? '#' + rec.ow.inst : '');
      let f = byFront.get(kf); if (!f) byFront.set(kf, (f = { n: 0, area: 0, hits: new Map(), ow: rec.ow }));
      f.n += rec.n; f.area += rec.area;
      for (const [k2, e] of rec.hits) { const g = f.hits.get(k2); if (!g) f.hits.set(k2, { ...e }); else { g.n += e.n; g.d += e.d; } }
    }
    for (const [kf, f] of byFront) for (const [k2, e] of f.hits) {
      const frac = e.n / f.n;
      if (frac < 0.25 || e.n < 6) continue;
      found.occluders.push({ front: kf, frontSrc: f.ow.src, occluder: k2, occluderSrc: e.o2.src, covered: +frac.toFixed(2), frontArea: +f.area.toFixed(1), dist: +(e.d / e.n).toFixed(2), at: P3(e.at), nrm: e.nrm.map((x) => +x.toFixed(2)), occluderMat: (e.o2.m.name || e.o2.m.type) + (e.o2.m.color ? ' #' + e.o2.m.color.getHexString() : '') });
    }
    found.occluders.sort((a, b) => b.covered * b.frontArea - a.covered * a.frontArea);
    found.stats.frontRays = rays; found.stats.fronts = byFront.size;
    // helper volumes left visible
    for (const ow of owners) if (HELPER_NAME.test(ow.name) && solid(ow) && (ow.m.colorWrite !== false) && middleIn([(ow.lo[0] + ow.hi[0]) / 2, 0, (ow.lo[2] + ow.hi[2]) / 2])) {
      const size = Math.max(ow.hi[0] - ow.lo[0], ow.hi[1] - ow.lo[1], ow.hi[2] - ow.lo[2]);
      if (size > 1) found.helpersVisible.push({ what: ow.name, src: ow.src, inst: ow.inst, at: P3([(ow.lo[0] + ow.hi[0]) / 2, (ow.lo[1] + ow.hi[1]) / 2, (ow.lo[2] + ow.hi[2]) / 2]), size: +size.toFixed(1) });
    }
  }
  const tOcc = performance.now();

  // (b) z-fighting: coplanar overlapping faces. Triangles are bucketed by plane (normal to ~3 degrees, offset to
  // 2 cm); within a bucket and its neighbours, pairs whose 2D footprints overlap in the plane are measured.
  {
    const bucket = new Map();
    const QN = 24, QD = 0.02;
    const triArea = new Float32Array(nT);
    const canon = new Float32Array(nT * 4);
    for (let t = 0; t < nT; t++) {
      const ow = owners[TO[t]];
      if (!solid(ow) || ow.flags.offset) continue;
      const k = t * 9;
      e1.set(T[k + 3] - T[k], T[k + 4] - T[k + 1], T[k + 5] - T[k + 2]); e2.set(T[k + 6] - T[k], T[k + 7] - T[k + 1], T[k + 8] - T[k + 2]);
      const a = nn.crossVectors(e1, e2).length() / 2; triArea[t] = a;
      if (a < 0.002) continue;
      let nx = TN[t * 3], ny = TN[t * 3 + 1], nz = TN[t * 3 + 2];
      // canonical direction: a plane and its flipped copy land in the same bucket
      if (nx < -1e-6 || (Math.abs(nx) <= 1e-6 && (ny < -1e-6 || (Math.abs(ny) <= 1e-6 && nz < 0)))) { nx = -nx; ny = -ny; nz = -nz; }
      const d = nx * T[k] + ny * T[k + 1] + nz * T[k + 2];
      canon[t * 4] = nx; canon[t * 4 + 1] = ny; canon[t * 4 + 2] = nz; canon[t * 4 + 3] = d;
      const bk = Math.round(nx * QN) + ',' + Math.round(ny * QN) + ',' + Math.round(nz * QN) + ',' + Math.floor(d / QD);
      let b = bucket.get(bk); if (!b) bucket.set(bk, (b = [])); b.push(t);
    }
    // 2D overlap of two triangles in a plane: sample the smaller one (12 points) against the larger
    const SAMP = [[1 / 3, 1 / 3], [0.1, 0.1], [0.8, 0.1], [0.1, 0.8], [0.45, 0.45], [0.45, 0.1], [0.1, 0.45], [0.25, 0.6], [0.6, 0.25], [0.2, 0.2], [0.65, 0.15], [0.15, 0.65]];
    const inside = (t, px, py, pz) => {
      const k = t * 9; const nx = TN[t * 3], ny = TN[t * 3 + 1], nz = TN[t * 3 + 2];
      for (let e = 0; e < 3; e++) {
        const a = e * 3, b = ((e + 1) % 3) * 3;
        const ex = T[k + b] - T[k + a], ey = T[k + b + 1] - T[k + a + 1], ez = T[k + b + 2] - T[k + a + 2];
        const wx = px - T[k + a], wy = py - T[k + a + 1], wz = pz - T[k + a + 2];
        const cx = ey * wz - ez * wy, cy = ez * wx - ex * wz, cz = ex * wy - ey * wx;
        if (cx * nx + cy * ny + cz * nz < -1e-6) return false;
      }
      return true;
    };
    const lo = (t, c) => Math.min(T[t * 9 + c], T[t * 9 + 3 + c], T[t * 9 + 6 + c]);
    const hi = (t, c) => Math.max(T[t * 9 + c], T[t * 9 + 3 + c], T[t * 9 + 6 + c]);
    const pairs = new Map();
    const seen = new Set();
    const keys = [...bucket.keys()];
    let tested = 0;
    for (const bk of keys) {
      const [a, b, c, dd] = bk.split(',').map(Number);
      const A = bucket.get(bk);
      // neighbours: same normal cell, offset cell and the next one (so every pair within 2 cm meets once)
      const cand = [];
      for (const dn of [0, 1]) { const nb = bucket.get(a + ',' + b + ',' + c + ',' + (dd + dn)); if (nb) cand.push([nb, dn === 0]); }
      for (const [B, same] of cand) {
        if (A.length * B.length > 4e6) continue;
        // sweep on x
        const sa = A.slice().sort((p, q) => lo(p, 0) - lo(q, 0)), sb = same ? sa : B.slice().sort((p, q) => lo(p, 0) - lo(q, 0));
        let j0 = 0;
        for (let i = 0; i < sa.length; i++) {
          const t = sa[i]; const tx0 = lo(t, 0), tx1 = hi(t, 0);
          while (j0 < sb.length && hi(sb[j0], 0) < tx0 - 0.001) j0++;
          for (let j = same ? i + 1 : j0; j < sb.length; j++) {
            const u = sb[j]; if (lo(u, 0) > tx1 + 0.001) { if (!same) break; else break; }
            if (u === t) continue;
            if (hi(u, 1) < lo(t, 1) || lo(u, 1) > hi(t, 1) || hi(u, 2) < lo(t, 2) || lo(u, 2) > hi(t, 2)) continue;
            const ot = TO[t], ou = TO[u];
            const owT = owners[ot], owU = owners[ou];
            const dot = canon[t * 4] * canon[u * 4] + canon[t * 4 + 1] * canon[u * 4 + 1] + canon[t * 4 + 2] * canon[u * 4 + 2];
            if (dot < 0.9985) continue;
            const gap = Math.abs(canon[t * 4 + 3] - canon[u * 4 + 3]);
            if (gap > 0.02) continue;
            // facing: same way, or opposite ways when one of them is drawn two-sided
            const fdot = TN[t * 3] * TN[u * 3] + TN[t * 3 + 1] * TN[u * 3 + 1] + TN[t * 3 + 2] * TN[u * 3 + 2];
            if (fdot < 0 && !owT.flags.double && !owU.flags.double) continue;
            if (ot === ou) {
              // inside one mesh: triangles sharing a vertex are neighbours on a surface, not a second skin
              let share = false;
              for (let p = 0; p < 3 && !share; p++) for (let q = 0; q < 3; q++) { const pk = t * 9 + p * 3, qk = u * 9 + q * 3; if (Math.abs(T[pk] - T[qk]) + Math.abs(T[pk + 1] - T[qk + 1]) + Math.abs(T[pk + 2] - T[qk + 2]) < 1e-4) { share = true; break; } }
              if (share) continue;
            }
            tested++;
            const [s, l] = triArea[t] < triArea[u] ? [t, u] : [u, t];
            const k = s * 9; let inn = 0;
            for (const [p, q] of SAMP) {
              const px = T[k] + (T[k + 3] - T[k]) * p + (T[k + 6] - T[k]) * q, py = T[k + 1] + (T[k + 4] - T[k + 1]) * p + (T[k + 7] - T[k + 1]) * q, pz = T[k + 2] + (T[k + 5] - T[k + 2]) * p + (T[k + 8] - T[k + 2]) * q;
              if (inside(l, px, py, pz)) inn++;
            }
            if (inn < 3) continue;
            const ov = triArea[s] * inn / SAMP.length;
            const pk = ot < ou ? ot + ':' + ou : ou + ':' + ot;
            const nameKey = [owT.name, owU.name].sort().join(' || ');
            let e = pairs.get(nameKey);
            if (!e) pairs.set(nameKey, (e = { a: owT.name, b: owU.name, aSrc: owT.src, bSrc: owU.src, same: ot === ou, area: 0, n: 0, gapMax: 0, at: null, nrm: null, owners: new Set(), best: 0 }));
            e.area += ov; e.n++; e.gapMax = Math.max(e.gapMax, gap); e.owners.add(pk);
            if (ov > e.best) { e.best = ov; e.at = [T[k] / 3 + T[k + 3] / 3 + T[k + 6] / 3, T[k + 1] / 3 + T[k + 4] / 3 + T[k + 7] / 3, T[k + 2] / 3 + T[k + 5] / 3 + T[k + 8] / 3]; e.nrm = [TN[s * 3], TN[s * 3 + 1], TN[s * 3 + 2]]; e.gap = gap; }
            void seen;
          }
        }
      }
    }
    for (const e of pairs.values()) {
      if (e.area < 0.02 || !e.at || !middleIn(e.at)) continue;
      found.zfight.push({ a: e.a, b: e.b, aSrc: e.aSrc, bSrc: e.bSrc, sameMesh: e.same, area: +e.area.toFixed(2), faces: e.n, places: e.owners.size, gap: +(e.gap ?? 0).toFixed(4), at: P3(e.at), nrm: e.nrm.map((x) => +x.toFixed(2)) });
    }
    found.zfight.sort((a, b) => b.area - a.area);
    found.stats.zPairsTested = tested;
  }
  const tZ = performance.now();

  // (c) back faces: street-level viewpoints on a 4 m grid (walkable, not blocked) look round in 320 directions
  const views = [];
  {
    const city = z.city;
    const STEP = opt.viewStep || 4;
    for (let x = CX - R + 2; x <= CX + R - 2; x += STEP) for (let zz = CZ - R + 2; zz <= CZ + R - 2; zz += STEP) {
      if (city.isPointBlocked(x, zz, 0.3)) continue;
      const y = city.getWalkableFloorY(x, zz);
      if (!(y < 1.5)) continue;
      // a ceiling straight above under 2.2 m: inside something
      const up = cast(x, y + 1.6, zz, 0, 1, 0, 0.6, skipSeeThrough);
      if (up) continue;
      views.push([x, y + 1.6, zz]);
    }
    const DIRS = [];
    const ND = opt.viewDirs || 320;
    for (let i = 0; i < ND; i++) { const yv = 1 - (i + 0.5) / ND * 1.15; const r = Math.sqrt(Math.max(0, 1 - yv * yv)); const th = i * 2.399963; DIRS.push([Math.cos(th) * r, Math.max(-0.95, yv), Math.sin(th) * r]); }
    const per = new Map(); // owner name -> {front, back, frontSided, at, from}
    triSeen = new Uint16Array(nT);
    for (const v of views) for (const d of DIRS) {
      const l = Math.hypot(d[0], d[1], d[2]); const dx = d[0] / l, dy = d[1] / l, dz = d[2] / l;
      const h = cast(v[0], v[1], v[2], dx, dy, dz, 60, skipSeeThrough);
      if (!h) continue;
      if (triSeen[h.tri] < 65535) triSeen[h.tri]++;
      const ow = h.ow; const nameKey = ow.name;
      let e = per.get(nameKey); if (!e) per.set(nameKey, (e = { front: 0, back: 0, single: 0, at: null, from: null, src: ow.src, double: ow.flags.double, owners: new Set(), bestD: 1e9 }));
      if (!h.back) { e.front++; continue; }
      e.back++; e.owners.add(ow.id);
      if (!ow.flags.double && !ow.flags.back) e.single++;
      const px = v[0] + dx * h.t, py = v[1] + dy * h.t, pz = v[2] + dz * h.t;
      if (h.t < e.bestD && h.t > 1.5) { e.bestD = h.t; e.at = [px, py, pz]; e.from = v; }
    }
    for (const [nm, e] of per) {
      const tot = e.front + e.back;
      if (e.back < 8 || !e.at) continue;
      const frac = e.back / tot;
      // single-sided faces seen from behind are holes; two-sided shells seen mostly from behind are inside out
      if (e.single >= 8 || (e.double && frac > 0.5)) found.backfaces.push({ what: nm, src: e.src, kind: e.single >= 8 ? 'hole (single-sided face seen from behind)' : 'two-sided, seen mostly from behind (flipped geometry)', backRays: e.back, frac: +frac.toFixed(2), places: e.owners.size, at: P3(e.at), from: P3(e.from) });
    }
    found.backfaces.sort((a, b) => b.backRays - a.backRays);
    found.stats.views = views.length;
    // vertex normals against the winding (inverted normals): per owner, area-weighted
    const seenG = new Set();
    for (const ow of owners) {
      const g = ow.geo; const na = g.attributes.normal; if (!na || ow.t1 <= ow.t0) continue;
      const kk = g.uuid + ':' + ow.start; if (seenG.has(kk)) continue; seenG.add(kk);
      const idx = g.index; let bad = 0, all = 0;
      const step = Math.max(1, Math.floor((ow.t1 - ow.t0) / 3000));
      for (let t = ow.t0; t < ow.t1; t += step) {
        const tri = (t - ow.t0) * 3 + ow.start;
        const i0 = idx ? idx.getX(tri) : tri;
        // the vertex normal in world space (rotation part of M; scale sign handled by det)
        va.set(na.getX(i0), na.getY(i0), na.getZ(i0)).transformDirection(ow.M);
        if (ow.det < 0) va.negate();
        let d = va.x * TN[t * 3] + va.y * TN[t * 3 + 1] + va.z * TN[t * 3 + 2];
        if (ow.det < 0) d = -d; // the stored winding was flipped for a mirrored mesh
        all++; if (d < -0.2) bad++;
      }
      if (all >= 8 && bad / all > 0.3 && !ow.flags.double) {
        const c = [(ow.lo[0] + ow.hi[0]) / 2, (ow.lo[1] + ow.hi[1]) / 2, (ow.lo[2] + ow.hi[2]) / 2];
        if (middleIn(c)) found.normalsFlipped.push({ what: ow.name, src: ow.src, frac: +(bad / all).toFixed(2), at: P3(c) });
      }
    }
  }
  const tB = performance.now();

  // (d) shadows: the sun's settings, and open surfaces that cast and receive (self-shadowing at zero thickness)
  {
    scene.traverse((l) => {
      if (!l.isLight || !l.castShadow || !l.shadow) return;
      const s = l.shadow, c = s.camera;
      const texel = c.isOrthographicCamera ? (c.right - c.left) / s.mapSize.x : null;
      const depthRange = c.far - c.near;
      found.shadow.lights.push({ what: l.name || l.type, mapSize: s.mapSize.x, texelCm: texel && +(texel * 100).toFixed(2), bias: s.bias, biasCm: +(Math.abs(s.bias) * depthRange * 100).toFixed(2), normalBias: s.normalBias, normalBiasTexels: texel && +(s.normalBias / texel).toFixed(2), radius: s.radius, frustum: c.isOrthographicCamera ? [c.left, c.right, c.near, c.far] : null });
    });
    // open surfaces: welded edges used once (a wall that is one quad, a two-sided plane)
    const byObj = new Map();
    for (const ow of owners) {
      if (!ow.o.castShadow || !ow.o.receiveShadow || !solid(ow) || ow.t1 <= ow.t0) continue;
      const k0 = ow.o.uuid + ':' + ow.start; if (byObj.has(k0)) continue;
      const wk = (x, y, q) => Math.round(x * 200) + ',' + Math.round(y * 200) + ',' + Math.round(q * 200);
      const edges = new Map(); let area = 0, openArea = 0;
      const n = Math.min(ow.t1 - ow.t0, 20000);
      const keyV = [];
      for (let t = ow.t0; t < ow.t0 + n; t++) { const k = t * 9; keyV[t - ow.t0] = [wk(T[k], T[k + 1], T[k + 2]), wk(T[k + 3], T[k + 4], T[k + 5]), wk(T[k + 6], T[k + 7], T[k + 8])]; for (let e = 0; e < 3; e++) { const a = keyV[t - ow.t0][e], b = keyV[t - ow.t0][(e + 1) % 3]; const ek = a < b ? a + '|' + b : b + '|' + a; edges.set(ek, (edges.get(ek) || 0) + 1); } }
      for (let t = ow.t0; t < ow.t0 + n; t++) {
        const k = t * 9; e1.set(T[k + 3] - T[k], T[k + 4] - T[k + 1], T[k + 5] - T[k + 2]); e2.set(T[k + 6] - T[k], T[k + 7] - T[k + 1], T[k + 8] - T[k + 2]);
        const a = nn.crossVectors(e1, e2).length() / 2; area += a;
        if (Math.abs(TN[t * 3 + 1]) > 0.8) continue; // upright surfaces: walls (flat ground cannot shadow itself)
        let open = 0; for (let e = 0; e < 3; e++) { const p = keyV[t - ow.t0][e], q = keyV[t - ow.t0][(e + 1) % 3]; if (edges.get(p < q ? p + '|' + q : q + '|' + p) === 1) open++; }
        if (open) openArea += a;
      }
      byObj.set(k0, 1);
      if (openArea > 4) {
        const c = [(ow.lo[0] + ow.hi[0]) / 2, (ow.lo[1] + ow.hi[1]) / 2, (ow.lo[2] + ow.hi[2]) / 2];
        if (middleIn(c)) found.shadow.openCasters.push({ what: ow.name, src: ow.src, double: ow.flags.double, shadowSide: ow.m.shadowSide ?? null, openWallArea: +openArea.toFixed(1), area: +area.toFixed(1), at: P3(c) });
      }
    }
    found.shadow.openCasters.sort((a, b) => (b.double - a.double) || b.openWallArea - a.openWallArea);
  }

  // (e) duplicates: one geometry placed twice at the same place (1 cm, same rotation)
  {
    const seen = new Map();
    for (const ow of owners) {
      if (ow.t1 <= ow.t0 && ow.inst == null) continue;
      const e = ow.M.elements;
      const k = ow.geo.uuid + ':' + ow.start + ':' + [12, 13, 14].map((i) => Math.round(e[i] * 100)).join(',') + ':' + [0, 1, 2, 4, 5, 6, 8, 9, 10].map((i) => Math.round(e[i] * 50)).join(',');
      const prev = seen.get(k);
      if (prev && prev.o !== ow.o || prev && prev.inst !== ow.inst) {
        const c = [e[12], e[13], e[14]];
        const cc = [(ow.lo[0] + ow.hi[0]) / 2, (ow.lo[1] + ow.hi[1]) / 2, (ow.lo[2] + ow.hi[2]) / 2];
        if (middleIn(cc)) found.duplicates.push({ what: ow.name, other: prev.name, src: ow.src, inst: ow.inst, otherInst: prev.inst, at: P3(cc), origin: P3(c), tris: triCountOf(ow.geo, ow.start, ow.count) });
      } else seen.set(k, ow);
    }
    // the same shape built twice by different steps: identical world bounds and triangle count
    const bb = new Map();
    for (const ow of owners) {
      if (ow.t1 - ow.t0 < 2) continue;
      const k = ow.lo.concat(ow.hi).map((x) => Math.round(x * 50)).join(',') + ':' + (ow.t1 - ow.t0);
      const prev = bb.get(k);
      if (prev && prev.geo.uuid !== ow.geo.uuid) {
        const cc = [(ow.lo[0] + ow.hi[0]) / 2, (ow.lo[1] + ow.hi[1]) / 2, (ow.lo[2] + ow.hi[2]) / 2];
        if (middleIn(cc)) found.duplicates.push({ what: ow.name, other: prev.name, src: ow.src, at: P3(cc), sameShape: true, tris: ow.t1 - ow.t0 });
      } else if (!prev) bb.set(k, ow);
    }
  }

  // (k) flat facades: a building wall over 4 m tall and 5 m wide that is one flat plane: rays sent at it on a
  // 1.2 m grid all stop on the plane (within 3 cm), so it has no window reveal, no sill, no pilaster, no
  // cornice: whatever windows it shows are painted on (textured) or there are none
  {
    found.flatFacades = [];
    const BLD = /plain-|shophouses|edge-sites|keong-saik|peoples-park|chinatown-complex|ccx|civic|landmark|skyline|corner-features|static-batches|bayShell|heroShopFar|templeKit|temple_/i;
    const planes = new Map();
    for (const ow of owners) {
      if (!BLD.test(ow.name) || !solid(ow) || ow.t1 <= ow.t0) continue;
      for (let t = ow.t0; t < ow.t1; t++) {
        const ny = TN[t * 3 + 1]; if (Math.abs(ny) > 0.15) continue;
        const k = t * 9;
        e1.set(T[k + 3] - T[k], T[k + 4] - T[k + 1], T[k + 5] - T[k + 2]); e2.set(T[k + 6] - T[k], T[k + 7] - T[k + 1], T[k + 8] - T[k + 2]);
        const a = nn.crossVectors(e1, e2).length() / 2; if (a < 0.8) continue;
        const nx = TN[t * 3], nz = TN[t * 3 + 2];
        const d = nx * T[k] + nz * T[k + 2];
        const pk = ow.o.uuid + ':' + Math.round(Math.atan2(nx, nz) * 30) + ':' + Math.round(d * 10);
        let g = planes.get(pk); if (!g) planes.set(pk, (g = { ow, tris: [], area: 0, nx, nz, y0: 1e9, y1: -1e9, mat: ow.m }));
        g.tris.push(t); g.area += a;
        for (let p = 0; p < 3; p++) { g.y0 = Math.min(g.y0, T[k + p * 3 + 1]); g.y1 = Math.max(g.y1, T[k + p * 3 + 1]); }
      }
    }
    for (const g of planes.values()) {
      if (g.area < 20 || g.y1 - g.y0 < 4) continue;
      // only walls the street sees: at least 12 view rays from the street-level viewpoints land on it
      let seen = 0; for (const t of g.tris) seen += triSeen ? triSeen[t] : 0;
      if (seen < 12) continue;
      // a 1.2 m grid over the wall's rectangle (rays at its own triangles would never fall in an opening): a
      // ray that stops on the plane is flat wall, one that goes deeper found a recess, one that stops short a relief
      const ux = -g.nz, uz = g.nx;
      let u0 = 1e9, u1 = -1e9, d0 = 0, cnt = 0;
      for (const t of g.tris) for (let p = 0; p < 3; p++) { const k = t * 9 + p * 3; const u = T[k] * ux + T[k + 2] * uz; u0 = Math.min(u0, u); u1 = Math.max(u1, u); d0 += T[k] * g.nx + T[k + 2] * g.nz; cnt++; }
      d0 /= cnt;
      let flat = 0, n = 0, cx = 0, cy = 0, cz = 0;
      for (let u = u0 + 0.3; u < u1 - 0.2; u += 1.2) for (let y = Math.max(3.4, g.y0 + 0.3); y < g.y1 - 0.2; y += 1.2) {
        const px = ux * u + g.nx * d0, pz = uz * u + g.nz * d0;
        const h = cast(px + g.nx * 0.6, y, pz + g.nz * 0.6, -g.nx, 0, -g.nz, 1.4, skipSeeThrough);
        if (!h) continue;
        n++; cx += px; cy += y; cz += pz;
        if (Math.abs(h.t - 0.6) < 0.03) flat++;
      }
      if (n < 10) continue;
      const fr = flat / n;
      const at = [cx / n, cy / n, cz / n];
      if (fr > 0.93 && middleIn(at)) found.flatFacades.push({ what: g.ow.name, src: g.ow.src, area: +g.area.toFixed(0), height: +(g.y1 - g.y0).toFixed(1), flat: +fr.toFixed(2), painted: !!g.mat.map, seen, at: P3(at), nrm: [+g.nx.toFixed(2), 0, +g.nz.toFixed(2)] });
    }
    found.flatFacades.sort((a, b) => b.area - a.area);
  }

  // ground under a point: the first solid upward-facing surface below, skipping some owners
  const groundBelow = (x, y, zz, skip) => { const h = cast(x, y, zz, 0, -1, 0, 6, (o2) => skip(o2) || skipSeeThrough(o2)); if (!h) return null; return y - h.t; };

  // (h) floating and sunk: cars, street furniture, people
  {
    const KIND = [
      ['car', /car|Car|vehicle|Vehicle|taxi|Taxi|sedan|bus|Bus|lorry|Lorry|motorcycle|Motorcycle|coach|Coach|traffic/, [1.0, 13]],
      ['furniture', /table|Table|chair|Chair|stool|Stool|bench|Bench|bin|Bin|bollard|Bollard|planter|Planter|kiosk|Kiosk|lamp|Lamp|signal|Signal|hydrant|pole|Pole|busstop|Busstop/, [0.25, 12]],
    ];
    const done = new Set();
    for (const ow of owners) {
      const kind = KIND.find(([, re]) => re.test(ow.name));
      if (!kind || /Wheel|wheel|interior|Interior|glow|light|Light|lens|Lens|digits|glass|Glass|led|Led|shadow|Shadow|steering|Steering|seat|Seat|panel|Panel|roof|Roof|door|Door|far|Far|trim|Trim/.test(ow.name) && kind[0] === 'car') continue;
      const sx = ow.hi[0] - ow.lo[0], sy = ow.hi[1] - ow.lo[1], sz = ow.hi[2] - ow.lo[2];
      const foot = Math.max(sx, sz);
      if (foot < kind[2][0] || foot > kind[2][1] || sy > 14) continue;
      const cx = (ow.lo[0] + ow.hi[0]) / 2, cz = (ow.lo[2] + ow.hi[2]) / 2;
      if (!middleIn([cx, 0, cz])) continue;
      if (ow.lo[1] > 0.7) continue; // held by something (a lamp on its shelter, glass on its kiosk): standins checks those
      if (/glass|Glass|lamp|Lamp|lens|Lens|digits|led|Led|face|Face/.test(ow.name)) continue;
      const dk = ow.name + '#' + ow.inst + ':' + Math.round(cx * 10) + ',' + Math.round(cz * 10); if (done.has(dk)) continue; done.add(dk);
      // ground at the centre and the four corners inset 15%: the object (and its own mesh family) skipped
      const self = (o2) => o2.o === ow.o && o2.inst === ow.inst || KIND.some(([, re]) => re.test(o2.name)) && Math.max(o2.hi[0] - o2.lo[0], o2.hi[2] - o2.lo[2]) < 14 && !(o2.hi[0] - o2.lo[0] > 20);
      const pts = [[cx, cz], [ow.lo[0] + sx * 0.15, ow.lo[2] + sz * 0.15], [ow.hi[0] - sx * 0.15, ow.hi[2] - sz * 0.15], [ow.lo[0] + sx * 0.15, ow.hi[2] - sz * 0.15], [ow.hi[0] - sx * 0.15, ow.lo[2] + sz * 0.15]];
      let gmax = -Infinity, gmin = Infinity, any = 0;
      for (const [px, pz] of pts) { const g = groundBelow(px, ow.lo[1] + 1.0, pz, self); if (g == null) continue; any++; gmax = Math.max(gmax, g); gmin = Math.min(gmin, g); }
      if (!any) continue;
      const gap = ow.lo[1] - gmax;
      if (gap > 0.05) found.floating.push({ kind: kind[0], what: ow.name, src: ow.src, inst: ow.inst, gap: +gap.toFixed(3), at: P3([cx, ow.lo[1], cz]) });
      else if (gap < -0.1 && ow.lo[1] < gmin - 0.1) found.floating.push({ kind: kind[0], what: ow.name, src: ow.src, inst: ow.inst, sunk: +(-gap).toFixed(3), at: P3([cx, ow.lo[1], cz]) });
    }
    // people: the feet are the lowest point of the skinned body (bones' world positions)
    for (const p of people) {
      const sk = p.skeleton; if (!sk) continue;
      let ymin = Infinity, ymax = -Infinity, bx = 0, bz = 0;
      for (const b of sk.bones) { const w = b.getWorldPosition(new V()); ymin = Math.min(ymin, w.y); ymax = Math.max(ymax, w.y); bx += w.x; bz += w.z; }
      bx /= sk.bones.length; bz /= sk.bones.length;
      if (!middleIn([bx, 0, bz])) continue;
      const nm = pathName(p);
      if (/bus|Bus|seat|sit|drive|Drive|car/.test(nm)) continue;
      const g = groundBelow(bx, ymin + 1.0, bz, (o2) => o2.o === p);
      const h = ymax - ymin;
      // feet bones sit ~6-10 cm above the sole
      if (g != null) { const gap = ymin - g; if (gap > 0.2) found.floating.push({ kind: 'person', what: nm, src: srcOf(p), gap: +(gap - 0.08).toFixed(3), at: P3([bx, ymin, bz]) }); else if (gap < -0.08) found.floating.push({ kind: 'person', what: nm, src: srcOf(p), sunk: +(-gap).toFixed(3), at: P3([bx, ymin, bz]) }); }
      // (i) people's height: head-top bone to foot bone, about 92% of standing height
      if (h > 0.5) { const stand = h / 0.92; if (stand < 1.05 || stand > 2.1) found.scale.push({ kind: 'person', what: nm, src: srcOf(p), size: +stand.toFixed(2), expect: '1.05-2.1 m tall (bones)', at: P3([bx, ymin, bz]) }); }
    }
    found.stats.people = people.length;
  }

  // (i) scale outliers by name
  {
    const RULES = [
      ['door', /(^|[^a-z])door(?!way)|Door(?!way)/, (s) => s.h >= 1.85 && s.h <= 4.2 && s.w >= 0.6 && s.w <= 4.2, 'door 1.85-4.2 m tall, 0.6-4.2 m wide'],
      ['chair', /chair|Chair|stool|Stool/, (s) => s.h >= 0.35 && s.h <= 1.15 && s.w >= 0.28 && s.w <= 0.75, 'seat 0.35-1.15 m tall, 0.28-0.75 m wide'],
      ['table', /(^|[^a-z])table|Table/, (s) => s.h >= 0.4 && s.h <= 1.15 && s.w >= 0.45 && s.w <= 3.5, 'table 0.4-1.15 m tall, 0.45-3.5 m wide'],
      ['car', /sedan|Sedan|taxi|Taxi|parkedCar|heroTrafficVehicle/, (s) => s.w >= 3.2 && s.w <= 6.2 && s.h >= 1.2 && s.h <= 2.4, 'car 3.2-6.2 m long, 1.2-2.4 m tall'],
      ['bus', /(^|[^a-z])bus(?!Stop|stop|People|Interior|NamePlate|NextStop)|Bus(?!Stop|stop|People|Interior|NamePlate|NextStop)/, (s) => s.w >= 9 && s.w <= 15 && s.h >= 2.6 && s.h <= 4.6, 'bus 9-15 m long, 2.6-4.6 m tall'],
    ];
    const seenS = new Set();
    for (const ow of owners) {
      const r = RULES.find(([, re]) => re.test(ow.name.split(' < ')[0]));
      if (!r) continue;
      if (/far|Far|L2|shadow|Shadow|glass|Glass|frame|Frame|handle|Handle|leg|Leg|top|Top|wheel|Wheel|light|Light|lens|seat|Seat|Kit|kit|cloth|Cloth|sign|Sign|Stud|stud|Shelter|shelter|Face|Info|Notice|Lamp|lamp|Sides|Stop|Plate/.test(ow.name.split(' < ')[0])) continue;
      if (ow.hi[1] - ow.lo[1] < 0.3) continue; // one flat part of a bigger thing
      const sx = ow.hi[0] - ow.lo[0], sy = ow.hi[1] - ow.lo[1], sz = ow.hi[2] - ow.lo[2];
      const s = { w: Math.max(sx, sz), h: sy };
      const c = [(ow.lo[0] + ow.hi[0]) / 2, ow.lo[1], (ow.lo[2] + ow.hi[2]) / 2];
      if (!middleIn(c)) continue;
      const k = ow.name + ':' + Math.round(s.w * 10) + ':' + Math.round(s.h * 10); if (seenS.has(k)) continue; seenS.add(k);
      if (!r[2](s)) found.scale.push({ kind: r[0], what: ow.name, src: ow.src, inst: ow.inst, size: [+s.w.toFixed(2), +s.h.toFixed(2)], expect: r[3], at: P3(c) });
    }
  }

  // (j) levels of detail: parts named ...L0 / L1 / L2 whose levels differ in size or place; building walls that
  // stop short of the ground
  {
    const fam = new Map();
    scene.traverse((o) => {
      if (!(o.isInstancedMesh || o.isMesh) || !o.geometry?.attributes?.position) return;
      const m = /^(.*?)(?:L|_lod|Lod|:L)([0-3])$/.exec(o.name || '');
      if (!m) return;
      const g = o.geometry; if (!g.boundingBox) g.computeBoundingBox();
      let f = fam.get(m[1]); if (!f) fam.set(m[1], (f = []));
      f.push({ lod: +m[2], name: o.name, bb: g.boundingBox, o });
    });
    for (const [base, f] of fam) {
      if (f.length < 2) continue;
      f.sort((a, b) => a.lod - b.lod);
      const a = f[0];
      for (const b of f.slice(1)) {
        const sa = a.bb.getSize(new V()), sb = b.bb.getSize(new V());
        const ca = a.bb.getCenter(new V()), cb = b.bb.getCenter(new V());
        const dSize = Math.max(Math.abs(sa.x - sb.x), Math.abs(sa.y - sb.y), Math.abs(sa.z - sb.z));
        const dPos = ca.distanceTo(cb);
        const rel = dSize / Math.max(sa.x, sa.y, sa.z, 0.05);
        if ((rel > 0.12 && dSize > 0.04) || dPos > 0.06) found.lod.push({ what: base, near: a.name, far: b.name, sizeNear: P3(sa), sizeFar: P3(sb), shift: +dPos.toFixed(3), grow: +rel.toFixed(2), at: (() => { const io = a.o; if (io.isInstancedMesh && io.count) { io.getMatrixAt(0, IM); return P3(new V().setFromMatrixPosition(new M4().multiplyMatrices(io.matrixWorld, IM))); } return P3(new V().setFromMatrixPosition(io.matrixWorld)); })() });
      }
    }
    // building walls: owners over 4 m tall from a building step; the lowest edge's vertices vs the ground under them
    const done = new Set();
    for (const ow of owners) {
      if (!SHELL.test(ow.name) && !isFront(ow)) continue;
      if (/props|prop|pot|trim|interior|timber|metal|glass|sign|goods|shrub|tile|decal|floor|awning|shutter|leaves/i.test(ow.name.split(' < ')[0])) continue;
      if (ow.hi[1] - ow.lo[1] < 4 || ow.t1 <= ow.t0) continue;
      let gaps = 0, worst = 0, at = null, tested = 0;
      const step = Math.max(1, Math.floor((ow.t1 - ow.t0) / 4000));
      for (let t = ow.t0; t < ow.t1; t += step) {
        if (Math.abs(TN[t * 3 + 1]) > 0.3) continue; // walls only
        const k = t * 9;
        for (let p = 0; p < 3; p++) {
          const x = T[k + p * 3], y = T[k + p * 3 + 1], zz = T[k + p * 3 + 2];
          if (y > 1.2) continue; // only the wall's foot
          const vk = Math.round(x * 20) + ',' + Math.round(zz * 20); if (done.has(vk)) continue; done.add(vk);
          if (!middleIn([x, 0, zz])) continue;
          // the ground just outside the wall (along its outward normal)
          const ox = x + TN[t * 3] * 0.06, oz = zz + TN[t * 3 + 2] * 0.06;
          const g = groundBelow(ox, y + 0.5, oz, (o2) => o2 === ow); if (g == null) continue;
          tested++;
          const gap = y - g;
          if (gap > 0.03 && gap < 1.0) { gaps++; if (gap > worst) { worst = gap; at = [x, y, zz]; } }
        }
      }
      if (gaps >= 2) found.groundGaps.push({ what: ow.name, src: ow.src, gaps, tested, worst: +worst.toFixed(3), at: P3(at) });
    }
    found.groundGaps.sort((a, b) => b.worst * b.gaps - a.worst * a.gaps);
  }
  // a street viewpoint for every case: a walkable spot 6-16 m off (in front of the surface when it has a normal)
  // from which the case is in plain sight, so its crop shows it as a player would see it
  {
    const city = z.city;
    const viewFor = (at, nrm) => {
      if (!at) return null;
      const base = nrm && Math.hypot(nrm[0], nrm[2]) > 0.3 ? Math.atan2(nrm[0], nrm[2]) : 0;
      for (const d of [8, 6, 11, 14, 16]) for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.4, -2.4, Math.PI]) {
        const a = base + da;
        const x = at[0] + Math.sin(a) * d, zz = at[2] + Math.cos(a) * d;
        if (city.isPointBlocked(x, zz, 0.3)) continue;
        const y = city.getWalkableFloorY(x, zz) + 1.6;
        if (!(y < 3)) continue;
        const dx = at[0] - x, dy = at[1] - y, dz = at[2] - zz, L = Math.hypot(dx, dy, dz);
        const h = cast(x, y, zz, dx / L, dy / L, dz / L, L + 1, skipSeeThrough);
        if (h && Math.abs(h.t - L) < 0.35) return P3([x, y, zz]);
      }
      return null;
    };
    for (const k of ['occluders', 'zfight', 'flatFacades', 'groundGaps', 'floating', 'helpersVisible']) for (const c of found[k].slice(0, 12)) c.from = viewFor(c.at, c.nrm);
    for (const c of found.shadow.openCasters.slice(0, 12)) c.from = viewFor(c.at, null);
  }
  found.stats.ms = { collect: Math.round(tCollect - t0), occluders: Math.round(tOcc - tCollect), zfight: Math.round(tZ - tOcc), backfaces: Math.round(tB - tZ), total: Math.round(performance.now() - t0) };
  return found;
};

/** Ray probe for the report's screenshots: is the point visible from the camera spot? */
window.__sceneAuditDump = function dump(opt) {
  const z = window.__zb, scene = z.scene;
  const [CX, CZ] = opt.centre; const R = opt.radius;
  const out = new Map();
  scene.updateMatrixWorld(true);
  scene.traverse((o) => {
    if (!(o.isMesh || o.isInstancedMesh || o.isBatchedMesh || o.isSkinnedMesh)) return;
    let vis = true; for (let p = o; p; p = p.parent) if (!p.visible) vis = false;
    if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere();
    const c = o.geometry.boundingSphere.center.clone().applyMatrix4(o.matrixWorld);
    if (!(o.isInstancedMesh || o.isBatchedMesh) && (Math.abs(c.x - CX) > R || Math.abs(c.z - CZ) > R)) return;
    const n = []; for (let p = o; p && n.length < 5; p = p.parent) if (p.name) n.push(p.name);
    const k = n.join(' < ') || '(unnamed ' + o.type + ')';
    const m = Array.isArray(o.material) ? o.material[0] : o.material;
    let e = out.get(k); if (!e) out.set(k, (e = { k, type: o.type, n: 0, vis: 0, tris: 0, mat: m && (m.name || m.type), side: m && m.side, cast: o.castShadow, recv: o.receiveShadow }));
    e.n++; if (vis) e.vis++;
    const g = o.geometry; e.tris += Math.floor((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
  });
  return [...out.values()].sort((a, b) => b.tris - a.tris);
};
