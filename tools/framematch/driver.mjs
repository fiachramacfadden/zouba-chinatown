// Frame-match render driver: one headless, muted browser page kept open, driven by JSON lines on stdin.
// Every line is one command; every reply is one JSON line on stdout (logs go to stderr).
//
//   node tools/framematch/driver.mjs '<page query>'        e.g. 'gfx=medium&season=baseline&weather=partly-cloudy'
//
// Commands
//   {"cmd":"shot","out":"a.png","w":1280,"h":960,"cam":{x,z,h,yaw,pitch,roll,vfov},"light":"day|dusk|night",
//    "photocam":0|1|{...settings},"sky":"photo|key","frames":8}
//       yaw: compass bearing in degrees (0 = north, +z; 90 = east, -x), the views.json 'hdg' convention.
//       pitch, roll: degrees (roll positive = clockwise as seen in the image). vfov: vertical field of view.
//       sky "key" paints the sky dome pure magenta (camera solving: the sky mask of the render).
//       cam.pan: degrees added to the heading every rendered frame (video-mode motion blur tests).
//   {"cmd":"eval","js":"..."}   run page JS, reply with its JSON-able result
//   {"cmd":"quit"}
//
// The page is the built game on the test server (tools/gates/serve.sh: no Google tiles, no Gemini, no
// speech). Waits until the city, the people and the cars are in before the first reply ({"ready":...}).
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
import readline from 'node:readline';

const query = process.argv[2] || 'gfx=medium';
const say = (o) => process.stdout.write(JSON.stringify(o) + '\n');
const log = (...a) => process.stderr.write(a.join(' ') + '\n');

const b = await puppeteer.launch({
  executablePath: CHROME,
  headless: 'new',
  protocolTimeout: 600000,
  args: ['--mute-audio', ...ANGLE, '--enable-gpu', '--ignore-gpu-blocklist', '--window-size=1280,960'],
});
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 960 });
const errors = [];
p.on('pageerror', (e) => errors.push('PAGEERR: ' + e.message.slice(0, 300)));
p.on('console', (m) => {
  const t = m.text();
  if (m.type() === 'error' || /shader|GLSL|compile/i.test(t)) errors.push(m.type() + ': ' + t.slice(0, 300));
});
const t0 = Date.now();
await p.goto(url(`skipTitle&${query}`), { waitUntil: 'domcontentloaded' });
await p.waitForFunction(`!!window.__zb && !!window.__prog`, { timeout: 240000, polling: 500 });
await p.evaluate(`window.__skipTitle&&window.__skipTitle(); window.__prog&&window.__prog.learn&&window.__prog.learn('zou','che');`);
// the city, people and cars (loadMarks are timestamps, 0 until done)
await p
  .waitForFunction(`(()=>{const m=window.__zb.loadMarks;return m&&m.world&&m.people&&m.cars})()`, { timeout: 420000, polling: 1000 })
  .catch(() => log('[driver] load marks not all set after 7 min; continuing'));

await p.evaluate(() => {
  const z = window.__zb;
  z.playerRoot.visible = false;
  window.__fm = { cam: null, frames: 0 };
  const tick = () => {
    window.__fm.frames++;
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);
  z.updateCamera = () => {
    const V = window.__fm.cam;
    if (!V) return;
    const D = Math.PI / 180;
    if (V.pan) V.yaw += V.pan; // video tests: turn the camera by this many degrees every rendered frame
    z.playerPos.set(V.x, 0.12, V.z);
    const cam = z.camera;
    cam.fov = V.vfov;
    cam.near = 0.1;
    cam.updateProjectionMatrix();
    cam.position.set(V.x, V.h, V.z);
    // yaw is a compass bearing (0 looks north, +z; 90 looks east, -x since x points west); then pitch about
    // the camera's x axis, then roll about its view axis (positive = camera turned clockwise)
    cam.rotation.order = 'YXZ';
    cam.rotation.set(V.pitch * D, Math.PI - V.yaw * D, -(V.roll || 0) * D);
    cam.updateMatrixWorld();
    z.skyDome && z.skyDome.mesh.position.copy(cam.position);
    z.updateSunShadowFollow && z.updateSunShadowFollow();
  };
});
say({ ready: true, loadSeconds: Math.round((Date.now() - t0) / 1000), errors: errors.splice(0) });

const waitFrames = (n) =>
  p.evaluate(
    (n) =>
      new Promise((res) => {
        const start = window.__fm.frames;
        const chk = () => (window.__fm.frames - start >= n ? res(window.__fm.frames) : setTimeout(chk, 20));
        chk();
      }),
    n
  );

async function shot(c) {
  const ts = Date.now();
  const w = c.w || 1280;
  const h = c.h || 960;
  const vp = p.viewport();
  if (vp.width !== w || vp.height !== h) {
    await p.setViewport({ width: w, height: h });
    await waitFrames(2);
  }
  await p.evaluate(
    (c) => {
      const z = window.__zb;
      if (c.light && z.lightState !== c.light) z.setTimeOfDay(c.light);
      const pc = z.pipeline.photoCam;
      if (pc) {
        if (typeof c.photocam === 'object' && c.photocam) {
          pc.setEnabled(true);
          Object.assign(pc.settings, c.photocam);
        } else pc.setEnabled(!!c.photocam);
      }
      // the sky key: the dome drawn flat magenta (and no other change), so the render's sky mask is exact
      const sky = z.scene.getObjectByName('photoSky');
      if (sky) {
        if (c.sky === 'key') {
          if (!sky.userData.fmMat) sky.userData.fmMat = sky.material;
          sky.material = sky.userData.fmKeyMat || (sky.userData.fmKeyMat = sky.material.clone());
          sky.material.fragmentShader = 'void main(){ gl_FragColor = vec4(1.0, 0.0, 1.0, 1.0); }';
          sky.material.needsUpdate = true;
          sky.visible = true;
        } else if (sky.userData.fmMat) {
          sky.material = sky.userData.fmMat;
        }
      }
      window.__fm.cam = c.cam;
      z.cameraInitialized = false;
      // hide every overlay: all page elements except the 3D canvas and its ancestors
      const keep = new Set();
      for (let e = z.renderer.domElement; e; e = e.parentElement) keep.add(e);
      for (const e of document.body.querySelectorAll('*')) {
        if (keep.has(e) || e.contains(z.renderer.domElement)) e.style.removeProperty('visibility');
        else if (e.parentElement && keep.has(e.parentElement)) e.style.setProperty('visibility', 'hidden');
      }
    },
    c
  );
  await waitFrames(c.frames ?? 8);
  // c.clear (m): wait (up to ~10 s) until nobody of the crowd stands inside that distance in front of the lens,
  // as a photographer waits for a passer-by to step out of the frame
  for (let i = 0; c.clear && i < 40; i++) {
    const near = await p.evaluate((d) => {
      const z = window.__zb;
      const ag = window.__crowd && window.__crowd.director && window.__crowd.director.agents;
      if (!ag) return 99;
      const cam = z.camera;
      const fx = -Math.sin(cam.rotation.y), fz = -Math.cos(cam.rotation.y);
      let m = 99;
      for (const a of ag) {
        const dx = a.x - cam.position.x, dz = a.z - cam.position.z;
        const fwd = dx * fx + dz * fz;
        if (fwd < -0.5) continue;
        m = Math.min(m, Math.hypot(dx, dz));
      }
      return m;
    }, c.clear);
    if (near >= c.clear) break;
    await waitFrames(10);
  }
  // the near crowd binds bodies a few per frame and fades each in over 0.6 s: wait (up to ~15 s) until everyone
  // within 40 m has a body at full strength, or the shot catches people half-dissolved
  for (let i = 0; i < 60; i++) {
    const pending = await p.evaluate(() => {
      const d = window.__crowd && window.__crowd.director;
      if (!d) return 0;
      const cp = window.__zb.camera.position;
      let n = 0;
      for (const a of d.agents) if (Math.hypot(a.x - cp.x, a.z - cp.z) < 40 && (!a.body || a.fade < 0.999)) n++;
      return n;
    });
    if (!pending) break;
    await waitFrames(10);
  }
  if (c.settle) await p.evaluate(() => window.__zb.pipeline.photoCam && window.__zb.pipeline.photoCam.settle());
  if (c.settle) await waitFrames(3);
  // overlays that appeared while the frames ran (interaction prompts, toasts): hidden again before the shot
  await p.evaluate(() => {
    const z = window.__zb;
    const keep = new Set();
    for (let e = z.renderer.domElement; e; e = e.parentElement) keep.add(e);
    for (const e of document.body.querySelectorAll('*')) {
      if (!keep.has(e) && !e.contains(z.renderer.domElement) && e.parentElement && keep.has(e.parentElement)) e.style.setProperty('visibility', 'hidden');
    }
  });
  const info = await p.evaluate(() => {
    const z = window.__zb;
    const pc = z.pipeline.photoCam;
    return {
      exposure: z.renderer.toneMappingExposure,
      meter: z.pipeline.meterPass.lum,
      photocam: pc ? pc.state() : null,
      light: z.lightState,
    };
  });
  await p.screenshot({ path: c.out, type: c.out.endsWith('.jpg') ? 'jpeg' : 'png', ...(c.out.endsWith('.jpg') ? { quality: 95 } : {}) });
  return { ok: true, out: c.out, ms: Date.now() - ts, info, errors: errors.splice(0) };
}

const rl = readline.createInterface({ input: process.stdin });
for await (const line of rl) {
  if (!line.trim()) continue;
  let c;
  try {
    c = JSON.parse(line);
  } catch (e) {
    say({ ok: false, error: 'bad json' });
    continue;
  }
  try {
    if (c.cmd === 'quit') break;
    if (c.cmd === 'shot') say(await shot(c));
    else if (c.cmd === 'eval') say({ ok: true, result: await p.evaluate(c.js) });
    else say({ ok: false, error: 'unknown cmd' });
  } catch (e) {
    say({ ok: false, error: String(e && e.message ? e.message : e).slice(0, 400) });
  }
}
await b.close();
process.exit(0);
