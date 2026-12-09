// A plain Singapore roadside for the hero workshop (env=street), built in code: asphalt with lane and kerb
// lines, a granite kerb, a paved footpath behind a green pedestrian railing, a grass verge with rain trees,
// slab blocks beyond on both sides, and the sun. It exists so that paint, glass and chrome have a street to
// reflect and the car has ground to stand on when it is compared with a roadside photograph; it is a set,
// not part of the game. The reflections come from a cube map photographed from the car's own position.
import * as THREE from 'three';

const NOISE = /* glsl */ `
float stH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
float stN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(stH(i), stH(i + vec2(1, 0)), f.x), mix(stH(i + vec2(0, 1)), stH(i + vec2(1, 1)), f.x), f.y); }
float stF(vec2 p){ return stN(p) * 0.5 + stN(p * 2.03) * 0.25 + stN(p * 4.1) * 0.125 + stN(p * 8.3) * 0.0625; }`;

let keyN = 0;
function worldPos(m: THREE.Material, body: string, extra = '') {
  const key = 'heroStreet' + keyN++;
  m.customProgramCacheKey = () => key;
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vStP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvStP = (modelMatrix * vec4(position, 1.0)).xyz;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vStP;\n${NOISE}\nfloat stRough;`).replace('#include <color_fragment>', `#include <color_fragment>\nstRough = 0.0;\n{ ${body} }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\nroughnessFactor = clamp(roughnessFactor + stRough, 0.04, 1.0);${extra}`);
  };
  return m;
}

/** Window bands of a slab block, drawn once. */
function blockTexture(storeys: number, bays: number, wall: string, band: string) {
  const c = document.createElement('canvas');
  c.width = 1024; c.height = 1024;
  const g = c.getContext('2d')!;
  g.fillStyle = wall; g.fillRect(0, 0, 1024, 1024);
  const sh = 1024 / storeys, bw = 1024 / bays;
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let s = 0; s < storeys; s++) {
    g.fillStyle = band; g.fillRect(0, s * sh, 1024, sh * 0.16);
    for (let b = 0; b < bays; b++) {
      const lit = rnd();
      g.fillStyle = lit < 0.5 ? '#2a3438' : lit < 0.8 ? '#3d4a4f' : '#57636a';
      g.fillRect(b * bw + bw * 0.14, s * sh + sh * 0.3, bw * 0.72, sh * 0.5);
      g.fillStyle = 'rgba(0,0,0,0.35)'; g.fillRect(b * bw + bw * 0.14, s * sh + sh * 0.3, bw * 0.72, sh * 0.08);
      if (rnd() < 0.3) { g.fillStyle = ['#b8c0c4', '#8d5a4a', '#56708a', '#c9b98a'][Math.floor(rnd() * 4)]; g.fillRect(b * bw + bw * 0.2, s * sh + sh * 0.5, bw * 0.3, sh * 0.3); }
      g.fillStyle = 'rgba(40,40,40,0.5)'; g.fillRect(b * bw, s * sh, 2, sh);
    }
  }
  // rain streaks down the wall
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(30,30,28,${0.03 + rnd() * 0.05})`; g.fillRect(rnd() * 1024, rnd() * 400, 2 + rnd() * 5, 200 + rnd() * 700); }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  return t;
}

function tree(seed: number): THREE.Group {
  let s = seed * 9301 + 49297;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const g = new THREE.Group();
  const h = 4.5 + rnd() * 2;
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, h, 12).translate(0, h / 2, 0), new THREE.MeshStandardMaterial({ color: '#4a4036', roughness: 0.95 }));
  trunk.castShadow = true;
  g.add(trunk);
  const leaf = new THREE.MeshStandardMaterial({ roughness: 0.75, vertexColors: true });
  for (let k = 0; k < 9; k++) {
    const r = 1.5 + rnd() * 1.6;
    const geo = new THREE.SphereGeometry(r, 56, 40);
    const p = geo.getAttribute('position') as THREE.BufferAttribute;
    const col = new Float32Array(p.count * 3);
    const base = new THREE.Color().setHSL(0.27 + rnd() * 0.05, 0.42, 0.2 + rnd() * 0.06);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      // lumpy outline: three octaves of a cheap lattice wobble
      const w = 1 + 0.2 * Math.sin(x * 3.1 + k) * Math.cos(z * 2.7 - k) + 0.12 * Math.sin(y * 7.3 + x * 5.1) + 0.08 * Math.sin(z * 13.7 + y * 11.3 + k) + 0.05 * Math.sin(x * 31 + y * 27 + z * 29);
      p.setXYZ(i, x * w, y * w * 0.62, z * w);
      const lightUp = 0.5 + 0.5 * Math.max(0, y / r) + 0.22 * Math.sin(x * 19 + z * 23 + y * 17) + 0.2 * Math.sin(x * 53 + z * 47 - y * 61);
      col[i * 3] = base.r * lightUp; col[i * 3 + 1] = base.g * lightUp; col[i * 3 + 2] = base.b * lightUp;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, leaf);
    const a = rnd() * 6.283, d = k === 0 ? 0 : 1.2 + rnd() * 2.6;
    m.position.set(Math.cos(a) * d, h + 0.4 + rnd() * 1.6, Math.sin(a) * d);
    m.castShadow = true;
    g.add(m);
  }
  return g;
}

export interface StreetOpts { sunAz?: number; sunEl?: number; sunPower?: number }

/** Builds the set into `scene`, lights it, and returns a function that photographs the surroundings from the
 *  car's position into `scene.environment` (call it with the car hidden). */
export function streetSet(renderer: THREE.WebGLRenderer, scene: THREE.Scene, sky: THREE.Texture, o: StreetOpts = {}) {
  const set = new THREE.Group();
  set.name = 'streetSet';
  const KERB = -1.62; // the car stands at the kerb on its own right-hand side (x is the car's left)

  // ---- carriageway
  const road = worldPos(new THREE.MeshStandardMaterial({ color: '#6f7072', roughness: 0.9 }), /* glsl */ `
    vec2 p = vStP.xz;
    float w = length(fwidth(p * 240.0));
    float stone = mix(0.5, stH(floor(p * 240.0)), clamp(1.0 - w * 0.7, 0.0, 1.0));
    float patchy = stF(p * 0.6);
    vec3 c = diffuseColor.rgb * (0.74 + 0.46 * stone) * (0.78 + 0.4 * patchy);
    // wheel tracks polished darker, an oil line between them, per lane
    float lane = mod(vStP.x - 1.95, 3.4) - 1.7;
    float track = smoothstep(0.32, 0.0, abs(abs(lane) - 0.78));
    c *= 1.0 - 0.1 * track * (0.6 + 0.4 * stN(p * vec2(2.0, 0.3)));
    c *= 1.0 - 0.14 * smoothstep(0.3, 0.0, abs(lane)) * stN(p * vec2(5.0, 0.5));
    stRough = -0.12 * track;
    // old trench reinstatement: a darker, smoother strip across the lane
    float trench = step(abs(vStP.z + 3.3 + 0.15 * (vStP.x)), 0.5) * step(-1.5, vStP.x) * step(vStP.x, 5.3);
    c = mix(c, c * 0.72 + 0.02, trench * 0.8);
    // markings: dashed white lane lines, double yellow at the kerb, worn by traffic
    float wear = 0.55 + 0.45 * stF(p * 6.0);
    float dash = step(mod(vStP.z + 1.0, 6.0), 2.0);
    float white = (smoothstep(0.065, 0.055, abs(vStP.x - 1.95)) + smoothstep(0.065, 0.055, abs(vStP.x - 5.35))) * dash;
    float yel = smoothstep(0.052, 0.045, abs(vStP.x + 1.2)) + smoothstep(0.052, 0.045, abs(vStP.x + 1.38));
    c = mix(c, vec3(0.74, 0.74, 0.7) * (0.75 + 0.25 * stone), clamp(white, 0.0, 1.0) * smoothstep(0.25, 0.6, wear + 0.25));
    c = mix(c, vec3(0.78, 0.6, 0.06) * (0.75 + 0.25 * stone), clamp(yel, 0.0, 1.0) * smoothstep(0.2, 0.55, wear + 0.2));
    // dirt and leaf litter gathered along the kerb channel
    float gutter = smoothstep(-1.0, -1.6, vStP.x);
    c = mix(c, vec3(0.2, 0.18, 0.15), gutter * 0.5 * stF(p * 3.0));
    diffuseColor.rgb = c;`);
  const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(26, 240).rotateX(-Math.PI / 2).translate(KERB + 13, 0, 0), road);
  roadMesh.receiveShadow = true;
  set.add(roadMesh);

  // ---- kerb and footpath
  const kerbMat = worldPos(new THREE.MeshStandardMaterial({ color: '#9a9892', roughness: 0.85 }), /* glsl */ `
    float j = smoothstep(0.012, 0.0, abs(mod(vStP.z, 0.9) - 0.45));
    float sp = stH(floor(vStP.xz * 300.0) + floor(vStP.y * 300.0));
    diffuseColor.rgb *= (0.8 + 0.3 * sp) * (0.8 + 0.3 * stF(vStP.zy * 4.0)) * (1.0 - 0.6 * j);
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.1), smoothstep(0.07, 0.0, vStP.y) * 0.5);`);
  const kerb = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 240).translate(KERB - 0.08, 0.075, 0), kerbMat);
  kerb.castShadow = kerb.receiveShadow = true;
  set.add(kerb);
  const pave = worldPos(new THREE.MeshStandardMaterial({ color: '#a39f97', roughness: 0.92 }), /* glsl */ `
    vec2 q = vStP.xz / vec2(0.3, 0.6); q.y += 0.5 * floor(q.x);
    vec2 f = fract(q); float joint = smoothstep(0.03, 0.0, min(min(f.x, 1.0 - f.x) * 0.3, min(f.y, 1.0 - f.y) * 0.6));
    float tone = 0.86 + 0.2 * stH(floor(q)) ;
    diffuseColor.rgb *= tone * (0.8 + 0.3 * stF(vStP.xz * 2.5)) * (1.0 - 0.45 * joint);`);
  const path = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 240).rotateX(-Math.PI / 2).translate(KERB - 0.16 - 1.3, 0.15, 0), pave);
  path.receiveShadow = true;
  set.add(path);

  // ---- pedestrian railing: posts every 2 m, two rails, uprights at 120 mm
  const green = new THREE.MeshStandardMaterial({ color: '#2f7b4a', roughness: 0.5, metalness: 0.1 });
  const RX = KERB - 0.5, N = 60;
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.07, 1.08, 0.07).translate(0, 0.69, 0), green, N * 2 + 1);
  const caps = new THREE.InstancedMesh(new THREE.SphereGeometry(0.05, 12, 8).translate(0, 1.25, 0), green, N * 2 + 1);
  const bars = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.009, 0.009, 0.74, 6).translate(0, 0.68, 0), green, N * 2 * 16);
  const M = new THREE.Matrix4();
  let nb = 0;
  for (let i = -N; i <= N; i++) {
    M.makeTranslation(RX, 0, i * 2); posts.setMatrixAt(i + N, M); caps.setMatrixAt(i + N, M);
    if (i < N) for (let k = 1; k <= 15; k++) { M.makeTranslation(RX, 0, i * 2 + k * 0.125); bars.setMatrixAt(nb++, M); }
  }
  bars.count = nb;
  for (const y of [0.3, 1.06]) { const rail = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.045, N * 4).translate(RX, y, 0), green); rail.castShadow = true; set.add(rail); }
  posts.castShadow = bars.castShadow = true;
  set.add(posts, caps, bars);

  // ---- verge and trees, both sides
  const grass = worldPos(new THREE.MeshStandardMaterial({ color: '#4d6a33', roughness: 1 }), /* glsl */ `
    float w = length(fwidth(vStP.xz * 90.0));
    float bl = mix(0.5, stH(floor(vStP.xz * vec2(90.0, 40.0))), clamp(1.0 - w, 0.0, 1.0));
    diffuseColor.rgb *= (0.65 + 0.6 * bl) * (0.7 + 0.55 * stF(vStP.xz * 0.8));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.3, 0.25, 0.17), smoothstep(0.62, 0.8, stF(vStP.xz * 0.5 + 9.0)) * 0.6);`);
  for (const [x0, w] of [[KERB - 2.76 - 20, 40], [KERB + 26 + 20, 40]] as const) {
    const v = new THREE.Mesh(new THREE.PlaneGeometry(w, 240).rotateX(-Math.PI / 2).translate(x0 + (x0 < 0 ? 0 : 0), 0.14, 0), grass);
    v.receiveShadow = true;
    set.add(v);
  }
  let ti = 0;
  for (let z = -100; z <= 100; z += 11) {
    const a = tree(++ti); a.position.set(KERB - 5.2 + Math.sin(ti * 1.7) * 0.6, 0.14, z + Math.sin(ti * 2.3) * 1.5); set.add(a);
    const a2 = tree(++ti + 90); a2.position.set(KERB - 14 + Math.sin(ti * 1.3) * 2, 0.14, z + 5 + Math.sin(ti * 2.9) * 2); a2.scale.setScalar(1.5); set.add(a2);
    const b = tree(++ti + 40); b.position.set(KERB + 29 + Math.sin(ti * 1.1) * 0.8, 0.14, z + 5 + Math.sin(ti * 3.1) * 1.5); set.add(b);
  }
  // far kerb
  const kerb2 = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.15, 240).translate(KERB + 26.08, 0.075, 0), kerbMat);
  set.add(kerb2);

  // ---- slab blocks beyond the trees
  const blocks: [number, number, number, number, number, string, string][] = [
    // x, z, length, height, depth, wall, band
    [KERB - 52, 18, 70, 38, 12, '#d9d4c6', '#b9654a'],
    [KERB - 46, -62, 54, 12, 16, '#cfcabd', '#7a8790'],
    [KERB + 48, -10, 84, 44, 12, '#dcd8cc', '#5f7f9a'],
    [KERB + 50, 84, 60, 30, 12, '#d2cdbf', '#8a9a6a'],
  ];
  for (const [x, z, len, hh, dep, wall, band] of blocks) {
    const t = blockTexture(Math.round(hh / 2.9), Math.round(len / 3.4), wall, band);
    const side = new THREE.MeshStandardMaterial({ map: t, roughness: 0.85 });
    const plain = new THREE.MeshStandardMaterial({ color: wall, roughness: 0.9 });
    const m = new THREE.Mesh(new THREE.BoxGeometry(dep, hh, len), [side, side, plain, plain, plain, plain]);
    m.position.set(x, hh / 2, z);
    set.add(m);
  }

  scene.add(set);
  scene.background = sky;
  scene.backgroundBlurriness = 0;

  // ---- sun and sky fill
  const az = THREE.MathUtils.degToRad(o.sunAz ?? 105), el = THREE.MathUtils.degToRad(o.sunEl ?? 52);
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el));
  const sun = new THREE.DirectionalLight('#fff3e2', o.sunPower ?? 9);
  sun.position.copy(dir).multiplyScalar(30);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const c = sun.shadow.camera;
  c.left = -14; c.right = 14; c.bottom = -14; c.top = 14; c.near = 1; c.far = 80;
  c.updateProjectionMatrix();
  sun.shadow.bias = -0.00025;
  sun.shadow.normalBias = 0.006;
  sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);

  /** Photograph the surroundings from the car's place; `hide` is left out of the picture. */
  const reflect = (hide: THREE.Object3D[]) => {
    const was = hide.map((h) => h.visible);
    hide.forEach((h) => (h.visible = false));
    const rt = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
    const cc = new THREE.CubeCamera(0.3, 400, rt);
    cc.position.set(0, 0.95, 0);
    const tm = renderer.toneMapping;
    renderer.toneMapping = THREE.NoToneMapping;
    // the sky alone lights the set for this picture, then the picture lights everything
    scene.environment = new THREE.PMREMGenerator(renderer).fromEquirectangular(sky).texture;
    cc.update(renderer, scene);
    const pm = new THREE.PMREMGenerator(renderer);
    scene.environment = pm.fromCubemap(rt.texture).texture;
    renderer.toneMapping = tm;
    hide.forEach((h, i) => (h.visible = was[i]));
  };
  return { set, sun, reflect };
}
