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
    reason = new URLSearchParams(location.search).has('gpuLost') ? 'fallback: WebGPU device lost' : want ? `?renderer=${want}` : 'default';
    return (kind = 'webgl');
  }
  try {
    let lost: string | null = null;
    try {
      lost = sessionStorage.getItem('zbWebgpuLost');
    } catch {
      /* private mode */
    }
    if (lost) throw new Error('the WebGPU device was lost earlier in this session');
    // (no adapter of our own: three requests the one it uses; a second, dropped adapter cost the device on Chrome)
    if (!(navigator as Navigator & { gpu?: unknown }).gpu) throw new Error('no navigator.gpu');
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
    // a lost device (driver reset, GPU process crash, out of memory) would leave a black page: go to the WebGL path
    // instead, once per tab session (a second loss on reload stays on WebGL)
    (r as unknown as { onDeviceLost: (info: { message: string }) => void }).onDeviceLost = (info) => {
      console.error(`[renderer] WebGPU device lost (${info?.message}); reloading on WebGL`);
      try {
        sessionStorage.setItem('zbWebgpuLost', String(Date.now()));
      } catch {
        /* private mode */
      }
      const u = new URL(location.href);
      u.searchParams.set('renderer', 'webgl');
      u.searchParams.set('gpuLost', '1');
      location.replace(u.toString());
    };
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
