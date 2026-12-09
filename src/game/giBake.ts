/**
 * Offline GI bake (dev tool, loaded with import() only for ?bakegi): path-traces an irradiance volume
 * over the hero streets on the GPU and hands back the two slice atlases giVolume.ts loads.
 *
 * - The static city (everything worldAO.ts bakes, within reach of the box) is flattened into one
 *   world-space triangle soup with a per-vertex albedo (material colour x vertex/instance colour x the
 *   texture's mean, read back from the GPU's smallest mip) and a BVH (three-mesh-bvh).
 * - Every probe casts stratified rays over the sphere. A ray that escapes sees the game's own sky:
 *   the processed day HDRI (processDayHdr) plus the hemisphere fill. A ray that hits returns the
 *   surface's albedo / pi times the light arriving there: the sun (with a shadow ray) and the sky,
 *   the latter darkened by the world-AO field at that spot, which stands in for further bounces.
 * - Each probe keeps L1 spherical harmonics of that radiance. Probes inside solid geometry (most rays
 *   meet back faces) are marked invalid and filled from their neighbours, so the trilinear lookup
 *   on a wall never mixes in the dark inside of the building.
 *
 * Output (giVolume.ts reads it): atlas 0 RGB = sqrt(DC irradiance / E_MAX), A = fraction of rays that
 * reached the sky; atlas 1 RGB = luminance direction r / 2 * 0.5 + 0.5 so E(n) = E0 * max(0, 1 + r.n).
 * Layers are laid side by side: x = layer * nx + i, y = k (z index).
 */
import * as THREE from 'three';
import { MeshBVH, MeshBVHUniformStruct, FloatVertexAttributeTexture, BVHShaderGLSL } from 'three-mesh-bvh';
import { RGBELoader } from 'three/examples/jsm/loaders/RGBELoader.js';
import { DAY_HDRI_URL, processDayHdr } from './renderPipeline';
import { restoreGeometry, dropRestored } from './gpuMemory';
import { GI_E_MAX, type GiBox } from './giVolume';
import { waoTexture } from './worldAO';

export interface GiBakeHost {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  sun: THREE.DirectionalLight;
  hemi: THREE.HemisphereLight;
  envIntensity: number;
  exclude: (o: THREE.Object3D) => boolean;
  log?: (s: string) => void;
}

const MARGIN = 70; // geometry this far outside the box still shades and occludes it

/** Mean colour of a texture, read from the GPU (works after the page copy has been released). */
function texMean(renderer: THREE.WebGLRenderer, tex: THREE.Texture, cache: Map<THREE.Texture, THREE.Vector3>) {
  let v = cache.get(tex);
  if (v) return v;
  const rt = new THREE.WebGLRenderTarget(4, 4, { type: THREE.FloatType });
  const mat = new THREE.ShaderMaterial({
    uniforms: { t: { value: tex } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; varying vec2 vUv; void main(){
      vec3 s = vec3(0.0); for (int j = 0; j < 4; j++) for (int i = 0; i < 4; i++) s += texture2D(t, (vec2(i, j) + 0.5) / 4.0 * 0.98 + 0.01, 4.0).rgb;
      gl_FragColor = vec4(s / 16.0, 1.0); }`,
  });
  const q = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  const prev = renderer.getRenderTarget();
  renderer.setRenderTarget(rt);
  renderer.render(q, new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1));
  const px = new Float32Array(16 * 4);
  renderer.readRenderTargetPixels(rt, 0, 0, 4, 4, px);
  renderer.setRenderTarget(prev);
  let r = 0, g = 0, b = 0;
  for (let i = 0; i < 16; i++) { r += px[i * 4]; g += px[i * 4 + 1]; b += px[i * 4 + 2]; }
  v = new THREE.Vector3(r / 16, g / 16, b / 16);
  // sRGB colour maps are sampled raw here: linearise
  if (tex.colorSpace === THREE.SRGBColorSpace) v.set(Math.pow(v.x, 2.2), Math.pow(v.y, 2.2), Math.pow(v.z, 2.2));
  if (!(v.x + v.y + v.z > 0.003)) v.set(0.5, 0.5, 0.5); // unreadable: neutral
  cache.set(tex, v);
  rt.dispose(); mat.dispose(); q.geometry.dispose();
  return v;
}

/** World-space triangles with albedo (rgb) and double-sided flag (a), clipped to the box + margin. */
function flatten(host: GiBakeHost, GI_BOX: GiBox) {
  const { scene, renderer } = host;
  const x0 = GI_BOX.x0 - MARGIN, x1 = GI_BOX.x0 + GI_BOX.nx * GI_BOX.step + MARGIN;
  const z0 = GI_BOX.z0 - MARGIN, z1 = GI_BOX.z0 + GI_BOX.nz * GI_BOX.step + MARGIN;
  const pos: number[] = [];
  const col: number[] = [];
  const emi: number[] = [];
  const means = new Map<THREE.Texture, THREE.Vector3>();
  const box = new THREE.Box3(new THREE.Vector3(x0, -20, z0), new THREE.Vector3(x1, 400, z1));
  const sph = new THREE.Sphere();
  const m4 = new THREE.Matrix4(), mi = new THREE.Matrix4(), nm = new THREE.Matrix3();
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3();
  const ic = new THREE.Color();
  let meshes = 0;
  scene.updateMatrixWorld(true);
  const walk = (o: THREE.Object3D) => {
    if (!o.visible || host.exclude(o)) return;
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !(mesh as THREE.SkinnedMesh).isSkinnedMesh && mesh.geometry?.attributes?.position) {
      const mat = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
      const skip = !mat || mat.transparent || mat.alphaTest > 0 || mat.visible === false || (mat as any).colorWrite === false;
      if (!skip) {
        const g = mesh.geometry;
        if (!g.boundingSphere) g.computeBoundingSphere();
        const inst = (mesh as THREE.InstancedMesh).isInstancedMesh ? (mesh as THREE.InstancedMesh) : null;
        sph.copy(g.boundingSphere!).applyMatrix4(mesh.matrixWorld);
        if (inst) { if (!inst.boundingSphere) inst.computeBoundingSphere(); sph.copy(inst.boundingSphere!).applyMatrix4(mesh.matrixWorld); }
        if (box.intersectsSphere(sph)) {
          restoreGeometry(g);
          const P = g.attributes.position as THREE.BufferAttribute;
          const C = (mat.vertexColors && g.attributes.color) as THREE.BufferAttribute | undefined;
          const idx = g.index;
          const base = new THREE.Vector3(1, 1, 1);
          if (mat.color) base.set(mat.color.r, mat.color.g, mat.color.b);
          if (mat.map) base.multiply(texMean(renderer, mat.map, means));
          // materials coloured in their shader (the paving) say what they look like
          const hint = mat.userData?.giAlbedo as THREE.Color | undefined;
          if (hint) base.set(hint.r, hint.g, hint.b);
          const ds = mat.side === THREE.DoubleSide ? 1 : 0;
          // light sources (tubes, lit signs, lanterns); materials whose emissive is only day bounce are not
          const e = new THREE.Vector3();
          const dayOnly = /\|db/.test(mat.customProgramCacheKey?.() ?? '');
          const basic = (mat as unknown as THREE.MeshBasicMaterial).isMeshBasicMaterial === true;
          if (basic) {
            // unlit surfaces (lamp discs, lightboxes, menu boards) show their colour as-is: that is their radiance
            e.copy(base);
            base.set(0, 0, 0);
          } else if (mat.emissive && mat.emissiveIntensity > 0 && !dayOnly) {
            e.set(mat.emissive.r, mat.emissive.g, mat.emissive.b).multiplyScalar(mat.emissiveIntensity);
            if (mat.emissiveMap) e.multiply(texMean(renderer, mat.emissiveMap, means));
          }
          const n = idx ? idx.count : P.count;
          const count = inst ? inst.count : 1;
          for (let k = 0; k < count; k++) {
            if (inst) { inst.getMatrixAt(k, mi); m4.multiplyMatrices(mesh.matrixWorld, mi); } else m4.copy(mesh.matrixWorld);
            const flip = m4.determinant() < 0;
            let tint = base;
            if (inst && inst.instanceColor) { inst.getColorAt(k, ic); tint = new THREE.Vector3(base.x * ic.r, base.y * ic.g, base.z * ic.b); }
            for (let t = 0; t + 2 < n; t += 3) {
              const i0 = idx ? idx.getX(t) : t, i1 = idx ? idx.getX(t + 1) : t + 1, i2 = idx ? idx.getX(t + 2) : t + 2;
              a.fromBufferAttribute(P, i0).applyMatrix4(m4);
              b.fromBufferAttribute(P, i1).applyMatrix4(m4);
              c.fromBufferAttribute(P, i2).applyMatrix4(m4);
              const cx = (a.x + b.x + c.x) / 3, cz = (a.z + b.z + c.z) / 3;
              if (cx < x0 || cx > x1 || cz < z0 || cz > z1) continue;
              if (flip) pos.push(a.x, a.y, a.z, c.x, c.y, c.z, b.x, b.y, b.z);
              else pos.push(a.x, a.y, a.z, b.x, b.y, b.z, c.x, c.y, c.z);
              for (const vi of flip ? [i0, i2, i1] : [i0, i1, i2]) {
                const r = C ? C.getX(vi) : 1, gg = C ? C.getY(vi) : 1, bb = C ? C.getZ(vi) : 1;
                col.push(Math.min(0.92, tint.x * r), Math.min(0.92, tint.y * gg), Math.min(0.92, tint.z * bb), ds);
                emi.push(e.x * (C ? r : 1), e.y * (C ? gg : 1), e.z * (C ? bb : 1), 0);
              }
            }
          }
          meshes++;
        }
      }
    }
    for (const ch of o.children) walk(ch);
  };
  walk(scene);
  dropRestored();
  void nm;
  host.log?.(`gi: flattened ${meshes} meshes, ${pos.length / 9} triangles`);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  geo.setAttribute('emit', new THREE.Float32BufferAttribute(emi, 4));
  return geo;
}

/** L1 SH (cosine-convolved, as irradiance) of the processed sky plus hemisphere fill, for hit-point sky light. */
function skyIrradianceSH(data: Float32Array, W: number, H: number, hemiSky: THREE.Color, hemiGround: THREE.Color, hemiI: number, envI: number) {
  const L0 = new THREE.Vector3(), L1x = new THREE.Vector3(), L1y = new THREE.Vector3(), L1z = new THREE.Vector3();
  let wsum = 0;
  for (let y = 0; y < H; y += 2) {
    const th = ((y + 0.5) / H) * Math.PI; // 0 at zenith
    const sinT = Math.sin(th);
    for (let x = 0; x < W; x += 2) {
      const ph = ((x + 0.5) / W) * Math.PI * 2 - Math.PI;
      const dx = sinT * Math.cos(ph), dy = Math.cos(th), dz = sinT * Math.sin(ph);
      const i = (y * W + x) * 4;
      const hc = dy > 0 ? hemiSky : hemiGround;
      const r = data[i] * envI + (hc.r * hemiI) / Math.PI, g = data[i + 1] * envI + (hc.g * hemiI) / Math.PI, b = data[i + 2] * envI + (hc.b * hemiI) / Math.PI;
      const w = sinT;
      wsum += w;
      L0.x += r * w; L0.y += g * w; L0.z += b * w;
      L1x.x += r * w * dx; L1x.y += g * w * dx; L1x.z += b * w * dx;
      L1y.x += r * w * dy; L1y.y += g * w * dy; L1y.z += b * w * dy;
      L1z.x += r * w * dz; L1z.y += g * w * dz; L1z.z += b * w * dz;
    }
  }
  // mean radiance -> irradiance: E(n) = pi * Lmean + 2 pi * (L1 . n) * (3/(4 pi)) ... using A0 = pi, A1 = 2 pi / 3 with SH normalisation
  const k = 4 * Math.PI / wsum;
  const Y0 = 0.282095, Y1 = 0.488603;
  const e0 = L0.multiplyScalar(k * Y0 * Y0 * Math.PI);
  const e1 = (v: THREE.Vector3) => v.multiplyScalar(k * Y1 * Y1 * (2 * Math.PI) / 3);
  return { e0, ex: e1(L1x), ey: e1(L1y), ez: e1(L1z) };
}

export async function bakeGI(host: GiBakeHost, GI_BOX: GiBox): Promise<{ atlas0: string; atlas1: string; ms: number; stats: string }> {
  const t0 = performance.now();
  const { renderer } = host;
  const log = host.log ?? (() => {});
  const geo = flatten(host, GI_BOX);
  const tb = performance.now();
  const bvh = new MeshBVH(geo, { maxLeafTris: 4, strategy: 0 });
  log(`gi: BVH ${(performance.now() - tb).toFixed(0)} ms`);
  const bvhU = new MeshBVHUniformStruct();
  bvhU.updateFrom(bvh);
  const albedo = new FloatVertexAttributeTexture();
  albedo.updateFrom(geo.attributes.color as THREE.BufferAttribute);
  const emitTex = new FloatVertexAttributeTexture();
  emitTex.updateFrom(geo.attributes.emit as THREE.BufferAttribute);

  // the game's sky, as the IBL sees it
  const hdr = await new RGBELoader().setDataType(THREE.FloatType).loadAsync(DAY_HDRI_URL);
  const img = hdr.image as { data: Float32Array; width: number; height: number };
  const skyData = processDayHdr(img.data, img.width, img.height);
  const skyTex = new THREE.DataTexture(skyData, img.width, img.height, THREE.RGBAFormat, THREE.FloatType);
  skyTex.wrapS = THREE.RepeatWrapping;
  skyTex.minFilter = skyTex.magFilter = THREE.NearestFilter; // float textures need not be filterable
  skyTex.needsUpdate = true;
  const sh = skyIrradianceSH(skyData, img.width, img.height, host.hemi.color, host.hemi.groundColor, host.hemi.intensity, host.envIntensity);

  const { nx, nz, ny, step, x0, z0, y0 } = GI_BOX;
  const W = nx * ny, H = nz;
  const mrt = new THREE.WebGLRenderTarget(W, H, { count: 4, type: THREE.FloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const sunDir = host.sun.position.clone().sub(host.sun.target.position).normalize();
  const sunE = new THREE.Vector3(host.sun.color.r, host.sun.color.g, host.sun.color.b).multiplyScalar(host.sun.intensity);
  log(`gi: sky E0 ${sh.e0.toArray().map((v) => v.toFixed(2))} sunE ${sunE.toArray().map((v) => v.toFixed(2))} env ${host.envIntensity} hemi ${host.hemi.intensity.toFixed(2)}`);
  const TOTAL_RAYS = 256;
  const RAYS_PER_DRAW = 16; // per draw: Metal kills command buffers that run too long
  const mat = new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneFactor,
    blendSrcAlpha: THREE.OneFactor,
    blendDstAlpha: THREE.OneFactor,
    depthTest: false,
    depthWrite: false,
    uniforms: {
      bvh: { value: bvhU },
      albedoTex: { value: albedo },
      emitTex: { value: emitTex },
      skyTex: { value: skyTex },
      wao: { value: waoTexture },
      sunDir: { value: sunDir },
      sunE: { value: sunE },
      shE0: { value: sh.e0 }, shEx: { value: sh.ex }, shEy: { value: sh.ey }, shEz: { value: sh.ez },
      envI: { value: host.envIntensity },
      hemiSky: { value: new THREE.Vector3(host.hemi.color.r, host.hemi.color.g, host.hemi.color.b).multiplyScalar(host.hemi.intensity / Math.PI) },
      hemiGround: { value: new THREE.Vector3(host.hemi.groundColor.r, host.hemi.groundColor.g, host.hemi.groundColor.b).multiplyScalar(host.hemi.intensity / Math.PI) },
      skyYaw: { value: 0 },
      rayBase: { value: 0 },
      prevE: { value: null as THREE.DataTexture | null },
      prevR: { value: null as THREE.DataTexture | null },
      usePrev: { value: 0 },
    },
    vertexShader: /* glsl */ `
      precision highp float;
      in vec3 position;
      void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader: /* glsl */ `
      precision highp float;
      precision highp isampler2D;
      precision highp usampler2D;
      ${BVHShaderGLSL.common_functions}
      ${BVHShaderGLSL.bvh_struct_definitions}
      ${BVHShaderGLSL.bvh_ray_functions}
      uniform BVH bvh;
      uniform sampler2D albedoTex, emitTex, skyTex, wao;
      uniform vec3 sunDir, sunE, shE0, shEx, shEy, shEz, hemiSky, hemiGround;
      uniform float envI, rayBase, usePrev;
      uniform sampler2D prevE, prevR;
      layout(location = 0) out vec4 o0;
      layout(location = 1) out vec4 o1;
      layout(location = 2) out vec4 o2;
      layout(location = 3) out vec4 o3;
      float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
      vec3 sky(vec3 d) {
        // the processed equirect: u from atan(z, x) like three's equirect lookup, v from the zenith
        float u = atan(d.z, d.x) * 0.15915494 + 0.5;
        float v = acos(clamp(d.y, -1.0, 1.0)) * 0.31830989;
        vec3 c = texture(skyTex, vec2(u, v)).rgb * envI;
        return c + (d.y > 0.0 ? hemiSky : hemiGround);
      }
      float skyVis(vec3 q) {
        vec2 uv = (q.xz - vec2(-672.0, -533.0)) / 1200.0;
        vec4 h = texture(wao, uv) * 64.0;
        float cov = smoothstep(0.35, 1.4, h.r - q.y);
        vec3 e = max(h.gba - vec3(q.y), vec3(0.0));
        vec3 r = vec3(3.0, 9.0, 24.0);
        vec3 s = e / sqrt(e * e + r * r);
        float sm = max(s.x * 0.7, max(s.y, s.z * 0.9));
        return mix(1.0 - sm * sm, 0.25, cov);
      }
      // Irradiance on a surface at q with normal n from the previous iteration's volume (trilinear by hand:
      // the layers lie side by side in the atlas). w = 0 outside the box.
      vec4 prevIrr(vec3 q, vec3 n) {
        vec3 g = (q - vec3(${x0.toFixed(2)}, ${y0.toFixed(2)}, ${z0.toFixed(2)})) / ${step.toFixed(2)};
        if (g.x < 0.0 || g.y < 0.0 || g.z < 0.0 || g.x > ${(nx - 1).toFixed(1)} || g.y > ${(ny - 1).toFixed(1)} || g.z > ${(nz - 1).toFixed(1)}) return vec4(0.0);
        vec3 f = fract(g); ivec3 b = ivec3(floor(g));
        vec3 e = vec3(0.0);
        for (int c = 0; c < 8; c++) {
          ivec3 o = ivec3(c & 1, (c >> 1) & 1, (c >> 2) & 1);
          ivec3 p = min(b + o, ivec3(${nx - 1}, ${ny - 1}, ${nz - 1}));
          float w = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) * (o.z == 1 ? f.z : 1.0 - f.z);
          ivec2 t = ivec2(p.y * ${nx} + p.x, p.z);
          vec3 e0 = texelFetch(prevE, t, 0).rgb;
          vec3 r = texelFetch(prevR, t, 0).rgb;
          e += w * e0 * max(0.0, 1.0 + dot(r, n));
        }
        return vec4(e, 1.0);
      }
      void main() {
        ivec2 px = ivec2(gl_FragCoord.xy);
        int layer = px.x / ${nx};
        int i = px.x - layer * ${nx};
        vec3 p = vec3(${x0.toFixed(2)} + float(i) * ${step.toFixed(2)}, ${y0.toFixed(2)} + float(layer) * ${step.toFixed(2)}, ${z0.toFixed(2)} + float(px.y) * ${step.toFixed(2)});
        float rot = hash(vec2(px)) * 6.2831853;
        vec3 L0 = vec3(0.0), Lx = vec3(0.0), Ly = vec3(0.0), Lz = vec3(0.0);
        float back = 0.0, open = 0.0;
        for (int r = 0; r < ${RAYS_PER_DRAW}; r++) {
          float k = rayBase + float(r) + 0.5;
          // spherical Fibonacci, rotated per probe
          float z = 1.0 - 2.0 * k / ${TOTAL_RAYS.toFixed(1)};
          float rr = sqrt(max(0.0, 1.0 - z * z));
          float ph = k * 2.39996323 + rot;
          vec3 d = vec3(rr * cos(ph), z, rr * sin(ph));
          uvec4 fi; vec3 fn, bc; float side, dist;
          vec3 L;
          bool hit = bvhIntersectFirstHit(bvh, p, d, fi, fn, bc, side, dist);
          if (!hit) {
            L = sky(d);
            open += 1.0;
          } else {
            vec4 al = textureSampleBarycoord(albedoTex, bc, fi.xyz);
            if (side < 0.0 && al.a < 0.5) { back += 1.0; continue; }
            vec3 n = fn * side;
            if (dot(n, d) > 0.0) n = -n;
            vec3 hp = p + d * dist + n * 0.02;
            vec3 E = vec3(0.0);
            float ndl = dot(n, sunDir);
            if (ndl > 0.0) {
              uvec4 fi2; vec3 fn2, bc2; float s2, d2;
              if (!bvhIntersectFirstHit(bvh, hp, sunDir, fi2, fn2, bc2, s2, d2)) E += sunE * ndl;
            }
            // everything but the sun arriving at the hit: the previous iteration's volume where it covers
            // the hit (sky and the bounces so far), the sky estimate elsewhere and on the first iteration
            vec4 pv = usePrev > 0.5 ? prevIrr(hp + n * 0.5, n) : vec4(0.0);
            if (pv.w > 0.5) E += pv.rgb;
            else {
              vec3 Es = max(shE0 + shEx * n.x + shEy * n.y + shEz * n.z, vec3(0.0));
              E += Es * skyVis(hp + n * 0.5);
            }
            L = al.rgb * E * 0.31830989 + textureSampleBarycoord(emitTex, bc, fi.xyz).rgb;
          }
          L0 += L;
          Lx += L * d.x; Ly += L * d.y; Lz += L * d.z;
        }
        o0 = vec4(L0, back);
        o1 = vec4(Lx, open);
        o2 = vec4(Ly, 0.0);
        o3 = vec4(Lz, 0.0);
      }`,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
  quad.frustumCulled = false;
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const prevTarget = renderer.getRenderTarget();
  renderer.setRenderTarget(mrt);
  renderer.setClearColor(0x000000, 0);
  renderer.clear();
  const gl = renderer.getContext();
  // one layer-strip at a time (scissored), so no single draw runs long enough to trip the GPU watchdog
  const autoClear = renderer.autoClear;
  renderer.autoClear = false; // render() would otherwise clear each scissored strip
  if (!renderer.extensions.has('EXT_float_blend')) throw new Error('GI bake needs EXT_float_blend');
  // Light bounces more than once in a five-foot way or under a kiosk roof: the trace is repeated, each
  // time lighting the hit points with the volume from the time before (sky plus the bounces so far).
  const ITER = 3;
  const N = W * H;
  const gl2 = gl as WebGL2RenderingContext;
  const E0 = new Float32Array(N * 3), R = new Float32Array(N * 3), V = new Float32Array(N), ok = new Uint8Array(N);
  let invalid = 0;
  let prevE: THREE.DataTexture | null = null, prevR: THREE.DataTexture | null = null;
  for (let iter = 0; iter < ITER; iter++) {
    renderer.setRenderTarget(mrt);
    mrt.scissorTest = false;
    renderer.setClearColor(0x000000, 0);
    renderer.clear();
    mat.uniforms.usePrev.value = iter > 0 ? 1 : 0;
    // passes of 16 rays, accumulated by additive blending, in scissored strips so no draw runs long
    const ROWS = 20; // small strips: a long draw trips the GPU watchdog and loses the context
    for (let rb = 0; rb < TOTAL_RAYS; rb += RAYS_PER_DRAW) {
      mat.uniforms.rayBase.value = rb;
      for (let l = 0; l < ny; l++) {
        for (let zs = 0; zs < nz; zs += ROWS) {
          mrt.scissor.set(l * nx, zs, nx, Math.min(ROWS, nz - zs));
          mrt.scissorTest = true;
          renderer.setRenderTarget(mrt);
          renderer.render(quad, cam);
          if (iter > 0) gl.finish(); // the bounce passes read the volume 8 times a hit: one strip a command buffer
        }
        gl.finish();
      }
      if (gl.isContextLost()) throw new Error('GI bake: WebGL context lost');
      await new Promise((r) => setTimeout(r, 0));
      log(`gi: rays ${rb + RAYS_PER_DRAW}/${TOTAL_RAYS} (${((performance.now() - t0) / 1000).toFixed(1)} s)`);
    }
    mrt.scissorTest = false;

    // read back and encode
    const rd = (k: number) => {
      const a = new Float32Array(N * 4);
      renderer.setRenderTarget(mrt);
      const fb = (renderer.properties.get(mrt) as { __webglFramebuffer: WebGLFramebuffer }).__webglFramebuffer;
      gl2.bindFramebuffer(gl2.READ_FRAMEBUFFER, fb);
      gl2.readBuffer(gl2.COLOR_ATTACHMENT0 + k);
      gl2.readPixels(0, 0, W, H, gl2.RGBA, gl2.FLOAT, a);
      gl2.readBuffer(gl2.COLOR_ATTACHMENT0);
      return a;
    };
    const A0 = rd(0), A1 = rd(1), A2 = rd(2), A3 = rd(3);
    const Y0 = 0.282095, Y1 = 0.488603;
    const wN = (4 * Math.PI) / TOTAL_RAYS;
    ok.fill(0);
    invalid = 0;
    for (let i = 0; i < N; i++) {
      const back = A0[i * 4 + 3] / TOTAL_RAYS;
      ok[i] = back < 0.25 ? 1 : 0;
      if (!ok[i]) invalid++;
      const valid = Math.max(1, TOTAL_RAYS - A0[i * 4 + 3]);
      const w = (4 * Math.PI) / valid;
      // DC irradiance per channel: E0 = pi * Y0 * (sum L * Y0 * w)
      for (let c = 0; c < 3; c++) E0[i * 3 + c] = Math.PI * Y0 * Y0 * A0[i * 4 + c] * w;
      const lum = (v: Float32Array, j: number) => 0.2126 * v[j * 4] + 0.7152 * v[j * 4 + 1] + 0.0722 * v[j * 4 + 2];
      const e0l = Math.max(1e-5, Math.PI * Y0 * Y0 * lum(A0, i) * w);
      const k1 = ((2 * Math.PI) / 3) * Y1 * Y1 * w;
      R[i * 3] = (k1 * lum(A1, i)) / e0l;
      R[i * 3 + 1] = (k1 * lum(A2, i)) / e0l;
      R[i * 3 + 2] = (k1 * lum(A3, i)) / e0l;
      V[i] = A1[i * 4 + 3] / valid;
    }
    void wN;
    // fill invalid probes from valid neighbours (a few dilation sweeps over the 3D grid)
    const at = (i: number, l: number, k: number) => k * W + l * nx + i;
    for (let sweep = 0; sweep < 6; sweep++) {
      const nok = ok.slice();
      for (let l = 0; l < ny; l++) for (let k = 0; k < nz; k++) for (let i = 0; i < nx; i++) {
        const id = at(i, l, k);
        if (ok[id]) continue;
        let n = 0;
        const acc = [0, 0, 0, 0, 0, 0, 0];
        for (const [di, dl, dk] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          const ii = i + di, ll = l + dl, kk = k + dk;
          if (ii < 0 || ll < 0 || kk < 0 || ii >= nx || ll >= ny || kk >= nz) continue;
          const j = at(ii, ll, kk);
          if (!ok[j]) continue;
          n++;
          for (let c = 0; c < 3; c++) { acc[c] += E0[j * 3 + c]; acc[3 + c] += R[j * 3 + c]; }
          acc[6] += V[j];
        }
        if (!n) continue;
        for (let c = 0; c < 3; c++) { E0[id * 3 + c] = acc[c] / n; R[id * 3 + c] = acc[3 + c] / n; }
        V[id] = acc[6] / n;
        nok[id] = 1;
      }
      ok.set(nok);
    }
    if (iter < ITER - 1) {
      const pe = new Float32Array(N * 4), pr = new Float32Array(N * 4);
      for (let i = 0; i < N; i++) {
        pe[i * 4] = E0[i * 3]; pe[i * 4 + 1] = E0[i * 3 + 1]; pe[i * 4 + 2] = E0[i * 3 + 2]; pe[i * 4 + 3] = 1;
        pr[i * 4] = Math.max(-2, Math.min(2, R[i * 3])); pr[i * 4 + 1] = Math.max(-2, Math.min(2, R[i * 3 + 1])); pr[i * 4 + 2] = Math.max(-2, Math.min(2, R[i * 3 + 2])); pr[i * 4 + 3] = 1;
      }
      prevE?.dispose(); prevR?.dispose();
      const mk = (d: Float32Array) => { const t = new THREE.DataTexture(d, W, H, THREE.RGBAFormat, THREE.FloatType); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true; return t; };
      prevE = mk(pe); prevR = mk(pr);
      mat.uniforms.prevE.value = prevE;
      mat.uniforms.prevR.value = prevR;
      log(`gi: bounce pass ${iter + 1}/${ITER} done`);
    }
  }
  prevE?.dispose(); prevR?.dispose();
  renderer.autoClear = autoClear;
  renderer.setRenderTarget(prevTarget);
  const cv0 = document.createElement('canvas'), cv1 = document.createElement('canvas');
  cv0.width = cv1.width = W;
  cv0.height = cv1.height = H;
  const d0 = new ImageData(W, H), d1 = new ImageData(W, H);
  let emax = 0;
  for (let i = 0; i < N; i++) {
    for (let c = 0; c < 3; c++) {
      emax = Math.max(emax, E0[i * 3 + c]);
      d0.data[i * 4 + c] = Math.round(255 * Math.sqrt(Math.min(1, Math.max(0, E0[i * 3 + c] / GI_E_MAX))));
      const r = Math.max(-2, Math.min(2, R[i * 3 + c]));
      d1.data[i * 4 + c] = Math.round(255 * (r / 2 * 0.5 + 0.5));
    }
    d0.data[i * 4 + 3] = 255; // canvas alpha is premultiplied: keep it opaque so RGB survives
    d1.data[i * 4 + 3] = 255;
  }
  // canvas rows run top-down; keep z index = row so the loader can read rows as k directly
  cv0.getContext('2d')!.putImageData(d0, 0, 0);
  cv1.getContext('2d')!.putImageData(d1, 0, 0);
  const stats = `probes ${N}, invalid ${invalid}, max E0 ${emax.toFixed(2)}, tris ${geo.attributes.position.count / 3}`;
  log('gi: ' + stats);
  mrt.dispose(); mat.dispose(); quad.geometry.dispose(); skyTex.dispose(); albedo.dispose(); emitTex.dispose(); bvhU.dispose(); geo.dispose(); hdr.dispose();
  return { atlas0: cv0.toDataURL('image/png'), atlas1: cv1.toDataURL('image/png'), ms: performance.now() - t0, stats };
}
