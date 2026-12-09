import * as THREE from 'three';

/**
 * A shader that fails to compile or link draws nothing, and nothing else complains: a material over
 * the 16-sampler limit once left the whole street blank white while every screenshot "passed". This
 * reports each failure once, with the material's name, to /api/clientlog (via window.__zbReport) and as
 * one console error tagged [shader], which the browser gates fail on.
 *
 * WebGL2 guarantees only 16 texture units per fragment shader, and phones often have exactly 16:
 * see the sampler budget in docs/perf/BUDGETS.md and samplerAudit() below.
 */
export function installShaderGuard(renderer: THREE.WebGLRenderer, scene: () => THREE.Object3D | null) {
  const seen = new Set<string>();
  renderer.debug.checkShaderErrors = true;
  renderer.debug.onShaderError = (gl, program, vs, fs) => {
    const log = (sh: WebGLShader) => (gl.getShaderInfoLog(sh) || '').trim();
    const detail = [gl.getProgramInfoLog(program) || '', log(fs), log(vs)].map((s) => s.trim()).filter(Boolean).join(' | ').slice(0, 600);
    // the material is found once three has made the program current for it (after this call)
    window.setTimeout(() => {
      const names = materialsUsing(renderer, scene(), program);
      const what = names.length ? names.slice(0, 4).join(', ') : programName(renderer, program);
      const key = what + detail.slice(0, 80);
      if (seen.has(key)) return;
      seen.add(key);
      console.error(`[shader] compile failed: ${what}: ${detail}`);
      (window as any).__zbReport?.('shader', `shader compile failed: ${what}`, detail);
    }, 0);
  };
}

function programName(renderer: THREE.WebGLRenderer, program: WebGLProgram): string {
  const p = ((renderer.info as any).programs || []).find((q: any) => q.program === program);
  return p ? `${p.name} (program ${p.id})` : 'unknown material';
}

function materialsUsing(renderer: THREE.WebGLRenderer, root: THREE.Object3D | null, program: WebGLProgram): string[] {
  const out = new Set<string>();
  root?.traverse((o: any) => {
    for (const m of o.material ? [].concat(o.material) : []) {
      const cp = (renderer.properties.get(m as THREE.Material) as any)?.currentProgram;
      if (cp?.program === program) out.add(`${(m as THREE.Material).name || (m as THREE.Material).type} on ${o.name || o.parent?.name || o.type}`);
    }
  });
  return [...out];
}

/**
 * Texture units each compiled program uses (active sampler uniforms, arrays counted in full), worst
 * first, with the materials using it. For the budget table and the gates: window.__zbSamplers().
 */
export function samplerAudit(renderer: THREE.WebGLRenderer, root: THREE.Object3D | null) {
  const gl = renderer.getContext() as WebGL2RenderingContext;
  const SAMPLERS = new Set<number>([
    gl.SAMPLER_2D, gl.SAMPLER_CUBE, gl.SAMPLER_3D, gl.SAMPLER_2D_SHADOW, gl.SAMPLER_2D_ARRAY, gl.SAMPLER_2D_ARRAY_SHADOW, gl.SAMPLER_CUBE_SHADOW,
    gl.INT_SAMPLER_2D, gl.INT_SAMPLER_3D, gl.INT_SAMPLER_CUBE, gl.INT_SAMPLER_2D_ARRAY,
    gl.UNSIGNED_INT_SAMPLER_2D, gl.UNSIGNED_INT_SAMPLER_3D, gl.UNSIGNED_INT_SAMPLER_CUBE, gl.UNSIGNED_INT_SAMPLER_2D_ARRAY,
  ]);
  const byProgram = new Map<WebGLProgram, string[]>();
  root?.traverse((o: any) => {
    for (const m of o.material ? [].concat(o.material) : []) {
      const cp = (renderer.properties.get(m as THREE.Material) as any)?.currentProgram;
      if (!cp?.program) continue;
      const list = byProgram.get(cp.program) ?? [];
      const n = (m as THREE.Material).name || (m as THREE.Material).type;
      if (!list.includes(n)) list.push(n);
      byProgram.set(cp.program, list);
    }
  });
  const rows: { samplers: number; program: string; materials: string[]; names: string[] }[] = [];
  for (const p of ((renderer.info as any).programs || []) as any[]) {
    if (!p.program || !gl.getProgramParameter(p.program, gl.LINK_STATUS)) continue;
    let samplers = 0;
    const names: string[] = [];
    const nu = gl.getProgramParameter(p.program, gl.ACTIVE_UNIFORMS) as number;
    for (let i = 0; i < nu; i++) {
      const u = gl.getActiveUniform(p.program, i);
      if (u && SAMPLERS.has(u.type)) {
        samplers += u.size;
        names.push(u.name.replace(/\[0\]$/, u.size > 1 ? `[${u.size}]` : ''));
      }
    }
    rows.push({ samplers, program: `${p.name} #${p.id}`, materials: (byProgram.get(p.program) ?? []).slice(0, 6), names });
  }
  return { maxUnits: gl.getParameter(gl.MAX_TEXTURE_IMAGE_UNITS) as number, rows: rows.sort((a, b) => b.samplers - a.samplers) };
}
