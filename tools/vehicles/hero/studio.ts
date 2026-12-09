// Studio for the hero workshop: an environment built in code (a dark room with soft boxes, a long overhead
// bank and a pale cyclorama floor), pre-filtered for image-based lighting, and a blurred contact shadow.
import * as THREE from 'three';

export function studioEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const room = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(40, 16, 40), new THREE.MeshBasicMaterial({ color: '#23252a', side: THREE.BackSide }));
  box.position.y = 7.5;
  room.add(box);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#3b3c40' }));
  floor.position.y = -0.4;
  room.add(floor);
  const panel = (w: number, h: number, pos: [number, number, number], look: [number, number, number], power: number, tint = '#ffffff') => {
    // a soft box, not a hard-edged card: full strength over the middle, feathered over the outer part of the
    // diffuser (the feather is the same width on all four sides), so a highlight's edge on the paint is a
    // short gradient as in a studio photograph
    const feather = Math.min(0.45, 0.22 * Math.max(1, Math.min(w, h)) / Math.min(w, h) * 0.5 + 0.08);
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.ShaderMaterial({
      side: THREE.DoubleSide, toneMapped: false,
      uniforms: { c: { value: new THREE.Color(tint).multiplyScalar(power) }, f: { value: new THREE.Vector2(feather * Math.min(w, h) / w, feather * Math.min(w, h) / h) }, dark: { value: new THREE.Color('#23252a') } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: 'uniform vec3 c; uniform vec3 dark; uniform vec2 f; varying vec2 vUv; void main(){ vec2 d = min(vUv, 1.0 - vUv); float k = smoothstep(0.0, f.x, d.x) * smoothstep(0.0, f.y, d.y); gl_FragColor = vec4(mix(dark, c, k), 1.0); }',
    }));
    m.position.set(...pos);
    m.lookAt(...look);
    room.add(m);
  };
  // a long overhead box (the highlight that runs down the roof and bonnet) flanked by two thinner strips,
  // tall side boxes for the body side, a front fill, a warm rear kicker and a faint horizon band
  panel(1.7, 10, [0, 7.0, 0], [0, 0, 0], 5.5);
  panel(0.5, 9, [-3.0, 6.6, 0], [0, 0, 0], 4);
  panel(0.5, 9, [3.0, 6.6, 0], [0, 0, 0], 4);
  panel(9, 3.2, [-10, 2.8, 0.5], [0, 0.8, 0], 4.2);
  panel(9, 3.2, [10, 3.0, -0.5], [0, 0.8, 0], 3.4);
  panel(4.5, 2.2, [0, 2.4, 12], [0, 0.8, 0], 2.4);
  panel(4.5, 2.2, [1, 2.6, -12], [0, 0.8, 0], 2.2, '#ffe9d2');
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    panel(40, 0.5, [Math.sin(a) * 19.5, 0.3, Math.cos(a) * 19.5], [0, 0.3, 0], 0.5);
  }
  // the room is photographed into a 1024 cube first: the generator's own scene capture is 256 a face, and
  // on near-mirror clear coat its texels showed as steps along every highlight's edge in the close-ups
  const cube = new THREE.WebGLCubeRenderTarget(1024, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  const cubeCam = new THREE.CubeCamera(0.1, 100, cube);
  cubeCam.position.set(0, 0.8, 0);
  const tm = renderer.toneMapping;
  renderer.toneMapping = THREE.NoToneMapping;
  cubeCam.update(renderer, room);
  renderer.toneMapping = tm;
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromCubemap(cube.texture);
  scene.environment = rt.texture;
  scene.background = new THREE.Color('#1b1c1f');
  const key = new THREE.DirectionalLight('#ffffff', 1.5);
  key.position.set(-6, 9, 5);
  key.castShadow = true;
  key.shadow.mapSize.set(4096, 4096);
  const c = key.shadow.camera;
  c.left = c.bottom = -4; c.right = c.top = 4; c.near = 1; c.far = 30;
  key.shadow.bias = -0.0002;
  key.shadow.normalBias = 0.004;
  key.shadow.radius = 6;
  scene.add(key);
  // studio floor
  const g = new THREE.Mesh(new THREE.CircleGeometry(30, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#2e3033', roughness: 0.5, metalness: 0 }));
  g.receiveShadow = true;
  g.position.y = -0.001;
  scene.add(g);
}

/** Soft contact shadow: the car's depth seen from below, blurred, laid on the floor. */
export function contactShadow(renderer: THREE.WebGLRenderer, scene: THREE.Scene, car: THREE.Object3D, opt: { road?: boolean; skip?: THREE.Object3D } = {}): THREE.Object3D {
  const size = 1024, ext = 3.2;
  const rt = new THREE.WebGLRenderTarget(size, size), rt2 = new THREE.WebGLRenderTarget(size, size);
  const cam = new THREE.OrthographicCamera(-ext, ext, ext, -ext, 0, 0.42);
  cam.position.set(0, -0.001, 0);
  cam.up.set(0, 0, 1);
  cam.lookAt(0, 1, 0);
  const depthMat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    vertexShader: 'varying float vY; void main(){ vec4 w = modelMatrix * vec4(position,1.0); vY = w.y; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: 'varying float vY; void main(){ float d = 1.0 - clamp(vY / 0.42, 0.0, 1.0); gl_FragColor = vec4(vec3(d * d), 1.0); }',
  });
  const bg = scene.background, ov = scene.overrideMaterial;
  scene.background = new THREE.Color(0);
  scene.overrideMaterial = depthMat;
  const hidden: THREE.Object3D[] = [];
  scene.traverse((o) => { if (o !== car && (o as THREE.Mesh).isMesh && !isUnder(o, car) && o.visible) { o.visible = false; hidden.push(o); } });
  renderer.setRenderTarget(rt);
  renderer.render(scene, cam);
  scene.overrideMaterial = ov;
  scene.background = bg;
  for (const o of hidden) o.visible = true;
  // separable blur, twice
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    uniforms: { t: { value: null }, d: { value: new THREE.Vector2() } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'uniform sampler2D t; uniform vec2 d; varying vec2 vUv; void main(){ vec4 s = vec4(0.0); float w = 0.0; for (int i = -12; i <= 12; i++){ float k = exp(-float(i*i)/50.0); s += texture2D(t, vUv + d * float(i)) * k; w += k; } gl_FragColor = s / w; }',
  }));
  const qs = new THREE.Scene();
  qs.add(quad);
  const qc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const u = (quad.material as THREE.ShaderMaterial).uniforms;
  let src = rt, dst = rt2;
  for (const step of [3, 3, 1.2, 1.2]) for (const dir of [[1, 0], [0, 1]]) {
    u.t.value = src.texture;
    u.d.value.set((dir[0] * step) / size, (dir[1] * step) / size);
    renderer.setRenderTarget(dst);
    renderer.render(qs, qc);
    [src, dst] = [dst, src];
  }
  renderer.setRenderTarget(null);
  const plane = new THREE.Mesh(new THREE.PlaneGeometry(ext * 2, ext * 2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { t: { value: src.texture } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ float s = texture2D(t, vec2(vUv.x, 1.0 - vUv.y)).r; gl_FragColor = vec4(0.0, 0.0, 0.0, min(0.92, s * 1.7)); }',
  }));
  plane.position.y = 0.002;
  plane.renderOrder = 2;
  // under the outdoor sky (the background is the HDR, not a colour) the car would hang in the air: lay a
  // patch of worn asphalt under it, speckled from the position and faded out into the panorama
  if (opt.road !== false && bg && !(bg as THREE.Color).isColor) {
    const road = new THREE.MeshStandardMaterial({ color: '#77787a', roughness: 0.93, metalness: 0, transparent: true });
    road.onBeforeCompile = (sh) => {
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vRoadP;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvRoadP = (modelMatrix * vec4(position, 1.0)).xyz;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vRoadP;
        float roadH(vec2 p){ vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float roadN(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(roadH(i), roadH(i + vec2(1, 0)), f.x), mix(roadH(i + vec2(0, 1)), roadH(i + vec2(1, 1)), f.x), f.y); }`)
        .replace('#include <color_fragment>', `#include <color_fragment>
        {
          vec2 p = vRoadP.xz;
          float w = length(fwidth(p * 260.0));
          float stone = mix(0.5, roadH(floor(p * 260.0)), clamp(1.0 - w * 0.7, 0.0, 1.0));
          float patchy = roadN(p * 1.7) * 0.6 + roadN(p * 9.0) * 0.4;
          diffuseColor.rgb *= (0.72 + 0.5 * stone) * (0.93 + 0.12 * patchy);
          // the darker band the tyres and the oil leave down the middle of a lane
          diffuseColor.rgb *= 1.0 - 0.1 * smoothstep(1.3, 0.2, abs(p.x)) * roadN(p * vec2(3.0, 0.4));
          diffuseColor.a = smoothstep(26.0, 9.0, length(p));
        }`);
    };
    const g = new THREE.Mesh(new THREE.CircleGeometry(26, 96).rotateX(-Math.PI / 2), road);
    g.position.y = -0.001;
    g.renderOrder = 1;
    g.receiveShadow = true;
    const both = new THREE.Group();
    both.add(g, plane);
    // the 1k panorama, once filtered, has no sun left in it: a high, slightly hazy sun from the front left
    // gives the glints on the clear coat and the short shadow under the car that both photographs show
    const sun = new THREE.DirectionalLight('#fff4e2', 1.1);
    sun.position.set(2.2, 9, 3.2);
    sun.castShadow = true;
    sun.shadow.mapSize.set(4096, 4096);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -4; sc.right = sc.top = 4; sc.near = 1; sc.far = 30;
    sun.shadow.bias = -0.0002;
    sun.shadow.normalBias = 0.004;
    sun.shadow.radius = 8;
    both.add(sun);
    return both;
  }
  return plane;
}
function isUnder(o: THREE.Object3D, root: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}
