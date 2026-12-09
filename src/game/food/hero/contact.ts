import * as THREE from 'three';
import { HEIGHT_GLSL, HERO_SHARED, cloneHero, type HeightUniforms } from './heroMaterial';

// Contact shadows for the real-time frame. A set of food is a height field: everything stands on
// one level table and nothing hides under anything else that matters. So the set is drawn once,
// from straight above, into a small texture of heights. Every hero material then reads that map
// (heroMaterial.ts hfShade): how much of the sky the neighbours cut off at a point, and whether
// the way to the key light is blocked. The host's table, which is not ours, gets the same shade
// from a decal laid on it. One capture per set, when it is first drawn; nothing per frame but the
// texture reads.

const heightMat = new THREE.ShaderMaterial({
  uniforms: { uInv: { value: new THREE.Matrix4() } },
  vertexShader: /* glsl */ `
    uniform mat4 uInv; varying float vH;
    void main() {
      vec4 p = vec4(position, 1.0);
      #ifdef USE_INSTANCING
      p = instanceMatrix * p;
      #endif
      vec4 w = modelMatrix * p;
      vH = (uInv * w).y;
      gl_Position = projectionMatrix * viewMatrix * w;
    }`,
  fragmentShader: 'varying float vH; void main() { gl_FragColor = vec4(max(vH, 0.0), 0.0, 0.0, 1.0); }',
  side: THREE.DoubleSide,
});

export interface Contact {
  /** the decal that shades the host's table (null when the set brings its own top) */
  decal: THREE.Mesh | null;
  /** capture again on the next frame (something in the set moved) */
  refresh: () => void;
  dispose: () => void;
}

/**
 * Give a built set its contact shading. `extent`: half size of the square of table the map covers
 * (m); `res`: the map's size in texels; `decal`: lay the table decal (the host's own table).
 */
export function attachContact(group: THREE.Group, o: { extent: number; res: number; decal: boolean }): Contact {
  const height: HeightUniforms = { uHf: { value: null }, uHfM: { value: new THREE.Matrix4() }, uHfP: { value: new THREE.Vector4(o.extent, 0, 1, o.res) } };
  const copies = new Map<THREE.Material, THREE.Material>();
  const own = (m: THREE.Material) => {
    if (!m.userData.hero) return m;
    let c = copies.get(m);
    if (!c) copies.set(m, (c = cloneHero(m, height)));
    return c;
  };
  const casters: THREE.Mesh[] = [];
  let sentinel: THREE.Mesh | null = null;
  group.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(own) : own(mesh.material);
    const m0 = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshPhysicalMaterial;
    const clear = m0.transparent || (m0.transmission ?? 0) > 0;
    if (!clear && mesh.userData.noShadow !== true && !mesh.userData.steam && mesh.userData.noHeight !== true) { casters.push(mesh); sentinel ??= mesh; }
  });
  const target = new THREE.WebGLRenderTarget(o.res, o.res, { type: THREE.HalfFloatType, format: THREE.RGBAFormat, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true, generateMipmaps: true });
  target.texture.colorSpace = THREE.NoColorSpace;
  height.uHf.value = target.texture;
  const cam = new THREE.OrthographicCamera(-o.extent, o.extent, o.extent, -o.extent, 0.01, 1.2);
  cam.matrixAutoUpdate = false;
  const local = new THREE.Matrix4().makeRotationX(-Math.PI / 2).setPosition(0, 1, 0); // looking straight down, the picture's up towards -z
  let captured = false, busy = false;
  const clearCol = new THREE.Color();
  const capture = (renderer: THREE.WebGLRenderer) => {
    busy = true;
    group.updateMatrixWorld(true);
    cam.matrix.multiplyMatrices(group.matrixWorld, local);
    cam.updateMatrixWorld(true);
    heightMat.uniforms.uInv.value.copy(group.matrixWorld).invert();
    const keep = casters.map((m) => m.material);
    const vis: [THREE.Object3D, boolean][] = [];
    group.traverse((c) => { if ((c as THREE.Mesh).isMesh && !casters.includes(c as THREE.Mesh)) { vis.push([c, c.visible]); c.visible = false; } });
    casters.forEach((m) => (m.material = heightMat));
    const rt = renderer.getRenderTarget(), auto = renderer.shadowMap.autoUpdate, xr = renderer.xr.enabled, alpha = renderer.getClearAlpha(), autoClear = renderer.autoClear;
    renderer.getClearColor(clearCol);
    renderer.shadowMap.autoUpdate = false;
    renderer.xr.enabled = false;
    renderer.autoClear = true;
    renderer.setRenderTarget(target);
    renderer.setClearColor(0x000000, 1);
    renderer.clear();
    renderer.render(group, cam);
    renderer.setRenderTarget(rt);
    renderer.setClearColor(clearCol, alpha);
    renderer.autoClear = autoClear;
    renderer.shadowMap.autoUpdate = auto;
    renderer.xr.enabled = xr;
    casters.forEach((m, i) => (m.material = keep[i]));
    for (const [c, v] of vis) c.visible = v;
    captured = true;
    busy = false;
    height.uHfP.value.y = 1;
  };
  const tick = (renderer: THREE.WebGLRenderer) => {
    if (busy || HERO_SHARED.uHfOn.value < 0.5) return;
    if (!captured) capture(renderer);
    height.uHfM.value.copy(group.matrixWorld).invert();
  };
  if (sentinel) (sentinel as THREE.Mesh).onBeforeRender = tick;

  let decal: THREE.Mesh | null = null;
  if (o.decal) {
    const mat = new THREE.ShaderMaterial({
      uniforms: { ...height, uHfOn: HERO_SHARED.uHfOn, uKeyDir: HERO_SHARED.uKeyDir },
      vertexShader: 'varying vec3 vW; void main() { vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: /* glsl */ `
        ${HEIGHT_GLSL}
        varying vec3 vW;
        void main() {
          vec3 p = (uHfM * vec4(vW, 1.0)).xyz;
          vec2 s = uHfOn * uHfP.y > 0.5 ? hfShade(vec3(p.x, 0.0, p.z), vec3(0.0, 1.0, 0.0)) : vec2(1.0);
          // the map ends at the decal's edge: fade the shade out before it
          float edge = 1.0 - smoothstep(0.8, 1.0, max(abs(p.x), abs(p.z)) / uHfP.x);
          float k = mix(1.0, (0.3 + 0.7 * s.x) * (0.55 + 0.45 * s.y), edge * uHfP.z);
          gl_FragColor = vec4(vec3(k), 1.0);
        }`,
      transparent: true, blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
    });
    decal = new THREE.Mesh(new THREE.PlaneGeometry(2 * o.extent, 2 * o.extent).rotateX(-Math.PI / 2), mat);
    decal.position.y = 0.0003;
    decal.renderOrder = 1;
    decal.userData.noShadow = true;
    decal.userData.rtOnly = true;
    decal.userData.scatter = true;
    decal.onBeforeRender = tick;
    group.add(decal);
  }
  return {
    decal,
    refresh: () => { captured = false; },
    dispose: () => {
      target.dispose();
      for (const c of copies.values()) c.dispose();
      if (decal) { decal.geometry.dispose(); (decal.material as THREE.Material).dispose(); }
    },
  };
}
