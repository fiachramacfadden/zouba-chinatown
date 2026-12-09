// Studio for the hero workshop: an environment built in code (a dark room with soft boxes, a long overhead
// bank and a pale cyclorama floor), pre-filtered for image-based lighting, and a blurred contact shadow.
import * as THREE from 'three';

export function studioEnvironment(renderer: THREE.WebGLRenderer, scene: THREE.Scene) {
  const room = new THREE.Scene();
  const box = new THREE.Mesh(new THREE.BoxGeometry(40, 16, 40), new THREE.MeshBasicMaterial({ color: '#0b0c0e', side: THREE.BackSide }));
  box.position.y = 7.5;
  room.add(box);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#2a2b2e' }));
  floor.position.y = -0.4;
  room.add(floor);
  const panel = (w: number, h: number, pos: [number, number, number], look: [number, number, number], power: number, tint = '#ffffff') => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(tint).multiplyScalar(power), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(...look);
    room.add(m);
  };
  // a long overhead box (the highlight that runs down the roof and bonnet) flanked by two thinner strips,
  // tall side boxes for the body side, a front fill, a warm rear kicker and a faint horizon band
  panel(1.7, 10, [0, 7.0, 0], [0, 0, 0], 5.5);
  panel(0.5, 9, [-3.0, 6.6, 0], [0, 0, 0], 4);
  panel(0.5, 9, [3.0, 6.6, 0], [0, 0, 0], 4);
  panel(8, 2.6, [-10, 2.6, 0.5], [0, 0.8, 0], 3.6);
  panel(8, 2.6, [10, 2.8, -0.5], [0, 0.8, 0], 2.6);
  panel(4.5, 2.2, [0, 2.4, 12], [0, 0.8, 0], 2.4);
  panel(4.5, 2.2, [1, 2.6, -12], [0, 0.8, 0], 2.2, '#ffe9d2');
  for (let k = 0; k < 4; k++) {
    const a = (k * Math.PI) / 2;
    panel(40, 0.5, [Math.sin(a) * 19.5, 0.3, Math.cos(a) * 19.5], [0, 0.3, 0], 0.5);
  }
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(room, 0, 0.1, 100);
  scene.environment = rt.texture;
  scene.background = new THREE.Color('#1b1c1f');
  const key = new THREE.DirectionalLight('#ffffff', 1.1);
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
export function contactShadow(renderer: THREE.WebGLRenderer, scene: THREE.Scene, car: THREE.Object3D) {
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
    fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ float s = texture2D(t, vec2(1.0 - vUv.x, 1.0 - vUv.y)).r; gl_FragColor = vec4(0.0, 0.0, 0.0, min(0.92, s * 1.7)); }',
  }));
  plane.position.y = 0.002;
  plane.renderOrder = 2;
  return plane;
}
function isUnder(o: THREE.Object3D, root: THREE.Object3D) {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p === root) return true;
  return false;
}
