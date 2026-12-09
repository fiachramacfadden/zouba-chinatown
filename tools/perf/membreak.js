(() => {
  // look at vertex arrays without making the game read dropped ones back from the GPU (gpuMemory.ts)
  window.__zbNoRestore = true;
  try { return (() => {
  const z = window.__zb;
  const T = window.THREE_REF || null;
  const MB = (x) => Math.round(x / 1048576 * 10) / 10;
  const tilesGroup = z.tiles?.group;
  const tileSet = new Set();
  tilesGroup?.traverse((o) => tileSet.add(o));
  const peopleSet = new Set();
  for (const q of z.people || []) q.obj?.traverse?.((o) => peopleSet.add(o));
  const catOf = new Map();
  // top-level bucket for every scene object
  for (const c of z.scene.children) {
    const name = c === tilesGroup ? 'tiles' : (c.name || c.type || '?').slice(0, 28);
    c.traverse((o) => catOf.set(o, tileSet.has(o) ? 'tiles' : peopleSet.has(o) || o.isSkinnedMesh ? 'people' : name));
  }
  const texInfo = new Map(); // texture -> { cat, gpu, cpu, src }
  const MIPF = new Set([1004, 1005, 1007, 1008]); // Nearest/Linear MipMap* filters
  const bppOf = (t) => {
    const per = t.type === 1016 ? 2 : t.type === 1015 ? 4 : 1; // HalfFloat / Float / byte
    const ch = t.format === 1028 ? 1 : t.format === 1030 ? 2 : 4; // Red / RG / RGBA(+RGB padded)
    return per * ch;
  };
  const sizeOfSrc = (im) => {
    if (!im) return [0, 0, 'none'];
    const k = typeof ImageBitmap !== 'undefined' && im instanceof ImageBitmap ? 'bitmap' : typeof HTMLImageElement !== 'undefined' && im instanceof HTMLImageElement ? 'img' : typeof HTMLCanvasElement !== 'undefined' && im instanceof HTMLCanvasElement ? 'canvas' : typeof OffscreenCanvas !== 'undefined' && im instanceof OffscreenCanvas ? 'offcanvas' : im.data ? 'data' : typeof HTMLVideoElement !== 'undefined' && im instanceof HTMLVideoElement ? 'video' : 'other';
    return [im.width || im.videoWidth || 0, im.height || im.videoHeight || 0, k];
  };
  const addTex = (t, cat) => {
    if (!t || !t.isTexture || texInfo.has(t)) return;
    let gpu = 0, cpu = 0, src = 'none', w = 0, h = 0;
    if (t.isCompressedTexture) {
      for (const m of t.mipmaps || []) gpu += m.data?.byteLength || 0;
      cpu = gpu; src = 'compressed';
      w = t.image?.width || 0; h = t.image?.height || 0;
    } else if (t.isRenderTargetTexture) {
      return;
    } else {
      const ims = Array.isArray(t.image) ? t.image : [t.image];
      for (const im of ims) {
        const [iw, ih, k] = sizeOfSrc(im);
        w = iw; h = ih; src = k;
        const layers = t.isDataArrayTexture || t.isData3DTexture ? im?.depth || 1 : 1;
        gpu += iw * ih * layers * bppOf(t) * (t.generateMipmaps && MIPF.has(t.minFilter) && !t.isDataTexture ? 4 / 3 : 1);
        if (k === 'data') cpu += im.data?.byteLength || 0;
        else if (k === 'bitmap' || k === 'img' || k === 'canvas' || k === 'offcanvas') cpu += iw * ih * 4;
      }
    }
    texInfo.set(t, { owner: curOwner, cat, gpu, cpu, src, w, h, name: (t.name || t.source?.data?.src || '').toString().slice(-60) });
  };
  const geoInfo = new Map();
  const addGeo = (g, cat) => {
    if (!g || !g.isBufferGeometry || geoInfo.has(g)) return;
    let bytes = 0, dropped = 0;
    for (const a of Object.values(g.attributes)) { const arr = a.array ?? a.data?.array; if (arr) bytes += arr.byteLength; else dropped++; }
    for (const list of Object.values(g.morphAttributes || {})) for (const a of list) bytes += a.array?.byteLength || 0;
    if (g.index?.array) bytes += g.index.array.byteLength;
    geoInfo.set(g, { cat, bytes, dropped, owner: curOwner, verts: g.attributes.position?.count || 0, attrs: Object.keys(g.attributes).join(',') });
  };
  const scanMat = (m, cat) => {
    if (!m) return;
    for (const k in m) { const v = m[k]; if (v && v.isTexture) addTex(v, cat); }
    if (m.uniforms) for (const k in m.uniforms) { const v = m.uniforms[k]?.value; if (v?.isTexture) addTex(v, cat); else if (Array.isArray(v)) for (const x of v) if (x?.isTexture) addTex(x, cat); }
  };
  let curOwner = '';
  const ownerName = (o) => { const n = []; let x = o; for (let i = 0; x && i < 4; i++, x = x.parent) n.push(x.name || x.type); return n.join('<'); };
  const scanObj = (o, cat) => {
    curOwner = ownerName(o);
    if (o.geometry) addGeo(o.geometry, cat);
    if (o.material) for (const m of [].concat(o.material)) scanMat(m, cat);
    if (o.customDepthMaterial) scanMat(o.customDepthMaterial, cat);
    if (o.isSkinnedMesh && o.skeleton?.boneTexture) addTex(o.skeleton.boneTexture, cat);
    if (o.isInstancedMesh) { addGeoAttr(o.instanceMatrix, cat); if (o.instanceColor) addGeoAttr(o.instanceColor, cat); }
  };
  let instBytes = 0;
  const seenAttr = new Set();
  function addGeoAttr(a, cat) { if (a && !seenAttr.has(a)) { seenAttr.add(a); instBytes += a.array?.byteLength || 0; } }
  z.scene.traverse((o) => scanObj(o, catOf.get(o) || 'scene'));
  if (z.scene.background?.isTexture) addTex(z.scene.background, 'env');
  if (z.scene.environment?.isTexture) addTex(z.scene.environment, 'env');
  // everything reachable from the engine but not (or not only) in the scene: pools, caches, render targets
  const rts = new Map();
  const bitmapsLoose = new Set();
  const seen = new Set();
  const q = [[z, 'engine', 0]];
  let visited = 0;
  const typed = {};
  let sceneObjs = 0, sceneMeshes = 0;
  z.scene.traverse((o) => { sceneObjs++; if (o.isMesh) sceneMeshes++; });
  while (q.length && visited < 400000) {
    const [v, path, d] = q.shift();
    if (!v || typeof v !== 'object' || seen.has(v)) continue;
    seen.add(v); visited++;
    if (ArrayBuffer.isView(v) || v instanceof ArrayBuffer) { const k = path.split('.').slice(0, 3).join('.').replace(/\[\]/g, ''); typed[k] = (typed[k] || 0) + v.byteLength; continue; }
    if (v.isWebGLRenderTarget) { rts.set(v, path); continue; }
    if (v.isTexture) { addTex(v, 'offscene:' + path.split('.').slice(0, 2).join('.')); continue; }
    if (typeof ImageBitmap !== 'undefined' && v instanceof ImageBitmap) { bitmapsLoose.add(v); continue; }
    if (typeof HTMLCanvasElement !== 'undefined' && v instanceof HTMLCanvasElement) { bitmapsLoose.add(v); continue; }
    if (v instanceof Node || v === window) continue;
    if (v.isObject3D) { if (!catOf.has(v)) scanObj(v, 'offscene:' + path.split('.').slice(0, 2).join('.')); }
    if (v.isBufferGeometry) { addGeo(v, catOf.has(v) ? 'scene' : 'offscene:' + path.split('.').slice(0, 2).join('.')); continue; }
    if (v.isMaterial) { scanMat(v, 'offscene:' + path.split('.').slice(0, 2).join('.')); }
    if (d > 7) continue;
    if (v instanceof Map) { let i = 0; for (const [k, x] of v) { if (i++ > 20000) break; q.push([x, path + '[]', d + 1]); if (k && typeof k === 'object') q.push([k, path + '{k}', d + 1]); } continue; }
    if (v instanceof Set) { let i = 0; for (const x of v) { if (i++ > 20000) break; q.push([x, path + '[]', d + 1]); } continue; }
    if (Array.isArray(v)) { for (let i = 0; i < Math.min(v.length, 20000); i++) q.push([v[i], path + '[]', d + 1]); continue; }
    let keys;
    try { keys = Object.keys(v); } catch { continue; }
    for (const k of keys) { if (k === 'parent' || k === 'renderer' && path !== 'engine') continue; let x; try { x = v[k]; } catch { continue; } if (x && typeof x === 'object') q.push([x, path + '.' + k, d + 1]); }
  }
  // shadow maps
  const shadows = [];
  z.scene.traverse((o) => { if (o.isLight && o.shadow?.map) shadows.push({ light: o.type, w: o.shadow.map.width, h: o.shadow.map.height }); });
  const rtBytes = (rt) => {
    const tex = rt.textures || [rt.texture];
    let px = 0;
    for (const t of tex) px += bppOf(t);
    const depth = rt.depthBuffer ? 4 : 0;
    const s = Math.max(1, rt.samples || 0);
    return rt.width * rt.height * (rt.depth || 1) * (px * (rt.samples ? s + 1 : 1) + depth * s) * (tex[0]?.generateMipmaps ? 4 / 3 : 1);
  };
  const rtList = [...rts.entries()].map(([rt, path]) => ({ path, w: rt.width, h: rt.height, samples: rt.samples || 0, type: rt.texture?.type, n: (rt.textures || [rt.texture]).length, mb: MB(rtBytes(rt)) })).sort((a, c) => c.mb - a.mb);
  const by = (map, f) => { const o = {}; for (const v of map.values()) { const k = v.cat.startsWith('offscene') ? v.cat : v.cat; o[k] = (o[k] || 0) + f(v); } return Object.fromEntries(Object.entries(o).map(([k, x]) => [k, MB(x)]).sort((a, c) => c[1] - a[1]).slice(0, 25)); };
  const texGpu = [...texInfo.values()].reduce((a, x) => a + x.gpu, 0);
  const texCpu = [...texInfo.values()].reduce((a, x) => a + x.cpu, 0);
  const geo = [...geoInfo.values()].reduce((a, x) => a + x.bytes, 0);
  const srcKinds = {};
  for (const v of texInfo.values()) { const e = (srcKinds[v.src] ||= { n: 0, cpuMB: 0, gpuMB: 0 }); e.n++; e.cpuMB += v.cpu / 1048576; e.gpuMB += v.gpu / 1048576; }
  for (const k in srcKinds) { srcKinds[k].cpuMB = Math.round(srcKinds[k].cpuMB); srcKinds[k].gpuMB = Math.round(srcKinds[k].gpuMB); }
  let loose = 0;
  const inTex = new Set([...texInfo.keys()].map((t) => t.image));
  for (const bm of bitmapsLoose) if (!inTex.has(bm)) loose += (bm.width || 0) * (bm.height || 0) * 4;
  const canvas = z.renderer.domElement;
  const heap = performance.memory ? { usedMB: MB(performance.memory.usedJSHeapSize), totalMB: MB(performance.memory.totalJSHeapSize) } : null;
  const topTex = [...texInfo.values()].sort((a, c) => c.gpu - a.gpu).slice(0, 40).map((t) => `${MB(t.gpu)}MB ${t.w}x${t.h} ${t.src} ${t.cat} ${t.owner} ${t.name}`);
  const topGeo = [...geoInfo.values()].sort((a, c) => c.bytes - a.bytes).slice(0, 25).map((g) => `${MB(g.bytes)}MB v${g.verts} ${g.attrs} ${g.cat} ${g.owner}`);
  const catSrc = {};
  for (const v of texInfo.values()) { const k = v.cat + '|' + v.src; const e = (catSrc[k] ||= [0, 0, 0]); e[0]++; e[1] += v.cpu; e[2] += v.gpu; }
  const catSrcTop = Object.entries(catSrc).sort((a, c) => c[1][2] - a[1][2]).slice(0, 30).map(([k, e]) => `${k} n${e[0]} cpu${MB(e[1])} gpu${MB(e[2])}`);
  const sameSize = {};
  for (const v of texInfo.values()) { const k = `${v.w}x${v.h}`; sameSize[k] = (sameSize[k] || 0) + 1; }
  // released page copies whose texture is not on the GPU at its current version: these would draw blank
  const blank = [];
  for (const [t, v] of texInfo) {
    if (!t.source?.data?.zbReleased || v.cat.startsWith('offscene')) continue;
    const pr = z.renderer.properties.get(t);
    if (!pr.__webglTexture || pr.__version !== t.version) blank.push(`${v.w}x${v.h} ${v.cat} ${v.owner}`);
  }
  const summary = {
    canvas: [canvas.width, canvas.height], dpr: z.renderer.getPixelRatio(), tier: z.quality?.tier,
    info: z.renderer.info.memory, programs: z.renderer.info.programs?.length,
    texCount: texInfo.size, texGpuMB: MB(texGpu), texCpuMB: MB(texCpu), geoCount: geoInfo.size, geoMB: MB(geo), instMB: MB(instBytes),
    rtCount: rtList.length, rtMB: Math.round(rtList.reduce((a, x) => a + x.mb, 0)), shadows, looseBitmapMB: MB(loose), heap,
    tilesStats: z.tiles ? { visible: z.tiles.visibleTiles?.size, active: z.tiles.activeTiles?.size, cacheItems: z.tiles.lruCache?.itemSet?.size, cacheBytesMB: MB(z.tiles.lruCache?.cachedBytes || 0), minBytesMB: MB(z.tiles.lruCache?.minBytesSize || 0), maxBytesMB: MB(z.tiles.lruCache?.maxBytesSize || 0), minSize: z.tiles.lruCache?.minSize, maxSize: z.tiles.lruCache?.maxSize } : null,
    srcKinds, visited, sceneObjs, sceneMeshes, typedTop: Object.entries(typed).sort((a, c) => c[1] - a[1]).slice(0, 15).map(([k, v]) => `${MB(v)}MB ${k}`), releasedMB: MB(z.textureBytesReleased || 0), geoReleasedMB: MB(z.geometryBytesReleased || 0), blankN: blank.length, blank: blank.slice(0, 10),
  };
  return { summary, texGpuByCat: by(texInfo, (v) => v.gpu), texCpuByCat: by(texInfo, (v) => v.cpu), geoByCat: by(geoInfo, (v) => v.bytes), rtList: rtList.slice(0, 30), topTex, topGeo, catSrcTop, sizes: Object.entries(sameSize).sort((a, c) => c[1] - a[1]).slice(0, 12) };
})(); } finally { window.__zbNoRestore = false; }
})()
