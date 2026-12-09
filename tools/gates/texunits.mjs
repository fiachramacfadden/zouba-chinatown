// Texture-unit check: walks every material in the built scene and fails if one carries more than
// OWN_MAX textures of its own (default 5), or if a compiled program samples more textures than the
// GPU has units (16 is the floor WebGL 2 guarantees). The engine already binds about ten per lit
// material (shadow maps, the environment, GI volumes, area-light tables); over the limit a shader
// fails to compile and the object draws nothing.
//
//   node tools/gates/texunits.mjs        (ZB_URL, ZB_SOFTWARE_GL as for the other gates)
//   OWN_MAX=5  UNITS=16  V=1 (list every material with 4 or more)
//
// "Own" textures: every texture the material itself or its program's uniforms hold, minus the ones
// the engine binds for everything (shadow maps, the scene environment, light tables, and the
// engine-wide zb* uniforms: world AO, night, glow, GI volumes, room light). Everything in the scene is force-compiled first,
// hidden objects and far levels of detail included, so a material is checked even where the
// camera has not been.
import { CHROME, ANGLE, url } from '../lib/env.mjs';
import puppeteer from 'puppeteer-core';
const OWN_MAX = Number(process.env.OWN_MAX || 5);
const UNITS = Number(process.env.UNITS || 16);
const b = await puppeteer.launch({ executablePath: CHROME, headless: 'new', protocolTimeout: 600000, args: ['--mute-audio', ...ANGLE, '--window-size=1280,800'] });
const p = await b.newPage();
await p.setViewport({ width: 1280, height: 800 });
const errs = [];
p.on('pageerror', (e) => errs.push('PAGEERR ' + e.message));
p.on('console', (m) => { if (m.type() === 'error') errs.push('CONSOLE ' + m.text().slice(0, 300)); });
await p.goto(url('skipTitle' + (process.env.ZB_QUERY ? '&' + process.env.ZB_QUERY : '')), { waitUntil: 'domcontentloaded' });
await p.waitForFunction('!!window.__zb && !!window.__prog', { timeout: 120000, polling: 250 });
await p.evaluate(() => window.__skipTitle && window.__skipTitle());
const t0 = Date.now();
while (Date.now() - t0 < 240000) {
  if (await p.evaluate(() => { const z = window.__zb; const m = z?.getLoadState?.().marks || {}; return !!(m.world && m.people && m.cars && m.batched); }).catch(() => false)) break;
  await new Promise((r) => setTimeout(r, 500));
}
await new Promise((r) => setTimeout(r, 3000));
const res = await p.evaluate(({ OWN_MAX, UNITS }) => {
  const zb = window.__zb, r = zb.renderer, scene = zb.scene, cam = zb.camera;
  const gl = r.getContext();
  const SAMPLER_TYPES = new Set(Object.keys(WebGL2RenderingContext).filter((k) => /SAMPLER_/.test(k) && !/BINDING|SAMPLER_BINDING/.test(k)).map((k) => WebGL2RenderingContext[k]));
  // engine-wide samplers, bound for every lit material: not the content's own
  const ENGINE_KEYS = /^(directionalShadowMap|spotShadowMap|pointShadowMap|spotLightMap|ltc_1|ltc_2|transmissionSamplerMap|envMap|zb[A-Z].*)$/;
  // force-compile everything: hidden objects and every level of detail
  const hidden = [];
  scene.traverse((o) => { if (!o.visible) { hidden.push(o); o.visible = true; } });
  let compileErr = null;
  try { r.compile(scene, cam); } catch (e) { compileErr = String(e); }
  for (const o of hidden) o.visible = false;
  const mats = new Map();
  scene.traverse((o) => {
    const ms = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of ms) if (!mats.has(m)) mats.set(m, o.name || o.parent?.name || o.type);
  });
  const env = scene.environment;
  const rows = [];
  for (const [m, owner] of mats) {
    const own = new Map();
    const add = (k, v) => { if (v && v.isTexture && v !== env) own.set(v, k); };
    for (const k of Object.keys(m)) { if (k === 'envMap' && m[k] === env) continue; add(k, m[k]); }
    const props = r.properties.get(m);
    const scan = (U) => {
      if (!U) return;
      for (const k of Object.keys(U)) {
        if (ENGINE_KEYS.test(k) && !(k === 'envMap' && m.envMap)) continue;
        const v = U[k]?.value;
        if (Array.isArray(v)) v.forEach((x, i) => add(k + '[' + i + ']', x)); else add(k, v);
      }
    };
    scan(m.uniforms); scan(props.uniforms);
    if (m.userData) for (const k of Object.keys(m.userData)) { const u = m.userData[k]; if (u && typeof u === 'object') { if (u.isTexture) add(k, u); else if (u.uniforms) scan(u.uniforms); else if (u.value?.isTexture) add(k, u.value); } }
    // the compiled program's sampler count (engine's included)
    let samplers = null, linked = null;
    const prog = props.currentProgram;
    if (prog && prog.program) {
      linked = gl.getProgramParameter(prog.program, gl.LINK_STATUS);
      if (linked) {
        samplers = 0;
        const n = gl.getProgramParameter(prog.program, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < n; i++) {
          const u = gl.getActiveUniform(prog.program, i);
          if (SAMPLER_TYPES.has(u.type)) samplers += u.size;
        }
      }
    }
    rows.push({ mat: m.name || m.type, owner, own: own.size, keys: [...own.values()], samplers, linked });
  }
  return { n: rows.length, rows, compileErr, maxUnits: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS), programs: r.info.programs.length };
}, { OWN_MAX, UNITS });
await b.close();
const over = res.rows.filter((x) => x.own > OWN_MAX);
const tooMany = res.rows.filter((x) => x.samplers != null && x.samplers > UNITS);
const unlinked = res.rows.filter((x) => x.linked === false);
const shaderErrs = errs.filter((e) => /Shader Error|Program Info Log|VALIDATE_STATUS|shader/i.test(e));
const hist = {};
for (const x of res.rows) hist[x.own] = (hist[x.own] || 0) + 1;
const maxS = Math.max(0, ...res.rows.map((x) => x.samplers ?? 0));
console.log(`materials ${res.n}, programs ${res.programs}, GPU units ${res.maxUnits}; own textures per material: ${JSON.stringify(hist)}; most samplers in one program ${maxS}`);
if (res.compileErr) console.log('compile error', res.compileErr);
const show = (x) => `  ${x.own} own, ${x.samplers ?? '?'} samplers: ${x.mat} on ${x.owner} [${x.keys.join(', ')}]`;
if (process.env.V) res.rows.filter((x) => x.own >= 4).sort((a, b) => b.own - a.own).forEach((x) => console.log(show(x)));
for (const x of res.rows.filter((x) => x.samplers === UNITS)) console.log('WARN at the ' + UNITS + '-sampler limit:' + show(x));
for (const x of over) console.log('FAIL over ' + OWN_MAX + ' own textures:' + show(x));
for (const x of tooMany) console.log('FAIL over ' + UNITS + ' samplers:' + show(x));
for (const x of unlinked) console.log('FAIL program did not link:' + show(x));
for (const e of shaderErrs.slice(0, 5)) console.log('FAIL ' + e);
for (const e of errs.filter((e) => e.startsWith('PAGEERR')).slice(0, 5)) console.log('FAIL ' + e);
const bad = over.length + tooMany.length + unlinked.length + shaderErrs.length + errs.filter((e) => e.startsWith('PAGEERR')).length;
console.log(bad ? `FAIL texunits (${bad})` : 'ALL PASSED');
process.exit(bad ? 1 : 0);
