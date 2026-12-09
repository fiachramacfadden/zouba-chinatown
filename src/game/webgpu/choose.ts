/**
 * Which renderer this page uses. WebGL (WebGLRenderer + EffectComposer, renderPipeline.ts) is the default and
 * the fallback everywhere. ?renderer=webgpu asks for the WebGPU path (webgpuPipeline.ts); it is used only when
 * the browser has WebGPU and hands out an adapter, otherwise the page runs on WebGL and says why in the console
 * (Safari without WebGPU, older devices, a blocklisted GPU). Resolved once, before the engine is created.
 */
export type RendererKind = 'webgl' | 'webgpu';

let kind: RendererKind = 'webgl';
let reason = 'default';
let mod: typeof import('./webgpuPipeline') | null = null;
let gpuRenderer: import('three/webgpu').WebGPURenderer | null = null;

export function rendererKind(): RendererKind {
  return kind;
}
export function rendererReason(): string {
  return reason;
}
/** The WebGPU module, loaded only when that path was chosen. */
export function webgpuModule() {
  return mod;
}
/** The WebGPU renderer, already initialised (device up), when that path was chosen. */
export function webgpuRenderer() {
  return gpuRenderer;
}

export async function chooseRenderer(): Promise<RendererKind> {
  const want = typeof location !== 'undefined' ? new URLSearchParams(location.search).get('renderer') : null;
  if (want !== 'webgpu') {
    reason = want ? `?renderer=${want}` : 'default';
    return (kind = 'webgl');
  }
  try {
    const gpu = (navigator as Navigator & { gpu?: { requestAdapter(o?: object): Promise<unknown> } }).gpu;
    if (!gpu) throw new Error('no navigator.gpu');
    const adapter = await gpu.requestAdapter({ powerPreference: 'high-performance' });
    if (!adapter) throw new Error('no WebGPU adapter');
    mod = await import('./webgpuPipeline');
    // the device must be up before the engine exists: several systems read the context as they are built
    const r = mod.createWebGPURenderer();
    try {
      await r.init();
    } catch (e) {
      r.dispose();
      throw e;
    }
    // WebGPURenderer drops to its own WebGL2 backend when WebGPU fails; that is not this path: use the real WebGL one
    if (!(r.backend as unknown as { isWebGPUBackend?: boolean }).isWebGPUBackend) {
      r.dispose();
      throw new Error('WebGPU backend did not start');
    }
    gpuRenderer = r;
    reason = 'requested';
    kind = 'webgpu';
  } catch (e) {
    reason = `fallback: ${(e as Error).message}`;
    kind = 'webgl';
    mod = null;
    console.warn(`[renderer] WebGPU unavailable (${(e as Error).message}); using WebGL`);
  }
  return kind;
}
