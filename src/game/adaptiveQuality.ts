import * as THREE from 'three';
import type { GfxQuality } from './renderPipeline';

/**
 * Adaptive graphics quality.
 *
 * The setting is 'auto' (default) or a fixed tier (F8, or ?tier=low|medium|high for tests). In auto
 * mode the controller watches frame times once the world has settled: three seconds in a row slower
 * than ~50 fps (two if below ~33 fps) first lower the render resolution, then drop a tier. Climbing back:
 * with a GPU timer, once the GPU is clearly idle (up to high); without one (Safari), as a trial after
 * ten seconds at the display rate (up to medium), and a trial undone within 20 s doubles the wait
 * before the next. The auto result and the manual setting persist. Tiers and budgets:
 * docs/perf/BUDGETS.md.
 */
export type GfxSetting = GfxQuality | 'auto';

const KEY_SETTING = 'zb.gfx';
const KEY_AUTO = 'zb.gfx.auto';
const ORDER: GfxQuality[] = ['low', 'medium', 'high'];
const SCALES = [1, 0.85, 0.72];
/** Average frame time (ms) over a window above which auto mode steps down (~50 fps). */
const SLOW_MS = 20;
/** GPU ms per frame under which the next step up is tried. */
const GPU_FAST_MS = { scale: 7.5, tier: 4.5 };
const WINDOW_MS = 1000;
const WARMUP_MS = 5000;

function readStore(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function writeStore(key: string, v: string) {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* private mode */
  }
}

export interface QualityState {
  setting: GfxSetting;
  tier: GfxQuality;
  scale: number;
}

export class AdaptiveQuality {
  setting: GfxSetting = 'auto';
  tier: GfxQuality = 'medium';
  scaleIdx = 0;
  /** Set by tests/benchmarks to stop automatic changes. */
  frozen = false;

  private startedAt = -1;
  private winStart = 0;
  private winSum = 0;
  private winN = 0;
  private slowWindows = 0;
  private fastWindows = 0;
  private lastChange = 0;
  /** Earliest time of the next trial step up without a GPU timer, and the wait after a failed one. */
  private retryAt = 0;
  private retryDelay = 30000;
  private lastUpAt = -1e9;
  private lastUpWasTier = false;

  // GPU timer (EXT_disjoint_timer_query_webgl2): one query in flight per frame.
  private gl: WebGL2RenderingContext | null = null;
  private ext: any = null;
  private queries: WebGLQuery[] = [];
  private active: WebGLQuery | null = null;
  private gpuSum = 0;
  private gpuN = 0;

  constructor(
    renderer: THREE.WebGLRenderer,
    private apply: (s: QualityState) => void
  ) {
    const gl = renderer.getContext();
    if (typeof WebGL2RenderingContext !== 'undefined' && gl instanceof WebGL2RenderingContext) {
      this.gl = gl;
      this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    }
    const q = new URLSearchParams(location.search);
    const url = q.get('tier') ?? q.get('gfx'); // ?tier=low|medium|high|auto (docs/perf/BUDGETS.md)
    const stored = readStore(KEY_SETTING);
    const valid = (v: string | null): v is GfxSetting => v === 'auto' || v === 'low' || v === 'medium' || v === 'high';
    this.setting = valid(url) ? url : valid(stored) ? stored : 'auto';
    if (this.setting === 'auto') {
      const auto = readStore(KEY_AUTO)?.split(':');
      if (auto && (ORDER as string[]).includes(auto[0])) {
        this.tier = auto[0] as GfxQuality;
        this.scaleIdx = Math.max(0, Math.min(SCALES.length - 1, Number(auto[1]) || 0));
      } else {
        this.tier = this.guessTier(gl);
      }
    } else {
      this.tier = this.setting;
    }
  }

  /**
   * First-run guess before any frame is measured (docs/perf/BUDGETS.md): phones, tablets, software
   * renderers, older Intel graphics and machines reporting 4 GB of memory or less start on low;
   * everything else on medium. Auto mode then moves by measured frame time.
   */
  private guessTier(gl: WebGLRenderingContext | WebGL2RenderingContext): GfxQuality {
    try {
      const mem = (navigator as any).deviceMemory as number | undefined; // Chromium only, capped at 8
      if (mem !== undefined && mem <= 4) return 'low';
      const touch = navigator.maxTouchPoints > 1 && !matchMedia('(pointer: fine)').matches;
      if (touch || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) return 'low';
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const name = String(dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER));
      if (/swiftshader|llvmpipe|software|basic render/i.test(name)) return 'low';
      if (/intel/i.test(name) && !/iris\s*xe|arc/i.test(name)) return 'low';
      if (/mali|adreno|powervr/i.test(name)) return 'low';
    } catch {
      /* ignore */
    }
    return 'medium';
  }

  /** Auto mode climbs to high only on a GPU timer's evidence; without one, to medium. */
  private get ceiling(): GfxQuality {
    return this.ext ? 'high' : 'medium';
  }

  get scale() {
    return this.setting === 'auto' ? SCALES[this.scaleIdx] : 1;
  }

  state(): QualityState {
    return { setting: this.setting, tier: this.tier, scale: this.scale };
  }

  /** Apply the current state (call once after the engine is built). */
  init() {
    this.apply(this.state());
  }

  /** F8: auto -> low -> medium -> high -> auto. */
  cycle(): QualityState {
    const seq: GfxSetting[] = ['auto', 'low', 'medium', 'high'];
    this.setSetting(seq[(seq.indexOf(this.setting) + 1) % seq.length]);
    return this.state();
  }

  setSetting(s: GfxSetting) {
    this.setting = s;
    writeStore(KEY_SETTING, s);
    if (s === 'auto') {
      const auto = readStore(KEY_AUTO)?.split(':');
      this.tier = auto && (ORDER as string[]).includes(auto[0]) ? (auto[0] as GfxQuality) : 'medium';
      this.scaleIdx = 0;
    } else {
      this.tier = s;
      this.scaleIdx = 0;
    }
    this.resetWindow(performance.now());
    this.apply(this.state());
  }

  private persistAuto() {
    writeStore(KEY_AUTO, `${this.tier}:${this.scaleIdx}`);
  }

  private resetWindow(now: number) {
    this.winStart = now;
    this.winSum = 0;
    this.winN = 0;
    this.gpuSum = 0;
    this.gpuN = 0;
    this.slowWindows = 0;
    this.fastWindows = 0;
    this.lastChange = now;
  }

  beginGpu() {
    if (!this.ext || !this.gl || this.active || this.setting !== 'auto' || this.frozen) return;
    const q = this.gl.createQuery();
    if (!q) return;
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.active = q;
  }

  endGpu() {
    const gl = this.gl;
    if (!gl || !this.active) return;
    gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.queries.push(this.active);
    this.active = null;
    while (this.queries.length) {
      const q = this.queries[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      const disjoint = gl.getParameter(this.ext.GPU_DISJOINT_EXT);
      const ns = gl.getQueryParameter(q, gl.QUERY_RESULT) as number;
      if (!disjoint) {
        this.gpuSum += ns / 1e6;
        this.gpuN++;
      }
      gl.deleteQuery(q);
      this.queries.shift();
    }
    if (this.queries.length > 8) {
      for (const q of this.queries) gl.deleteQuery(q);
      this.queries.length = 0;
    }
  }

  /** Per frame, before rendering. `settled` is false while the world is still streaming in. */
  frame(rawDt: number, now: number, settled: boolean) {
    if (this.setting !== 'auto' || this.frozen) return;
    if (!settled) {
      this.startedAt = -1;
      return;
    }
    if (this.startedAt < 0) {
      this.startedAt = now;
      this.resetWindow(now);
    }
    if (now - this.startedAt < WARMUP_MS) {
      this.winStart = now;
      return;
    }
    if (rawDt > 0.1) return; // tab switch / hitch: not representative
    this.winSum += rawDt * 1000;
    this.winN++;
    if (now - this.winStart < WINDOW_MS) return;
    const avg = this.winSum / Math.max(1, this.winN);
    const gpu = this.gpuN >= 10 ? this.gpuSum / this.gpuN : -1;
    this.winStart = now;
    this.winSum = 0;
    this.winN = 0;
    this.gpuSum = 0;
    this.gpuN = 0;
    if (now - this.lastChange < 2000) return;

    if (avg > SLOW_MS) {
      this.fastWindows = 0;
      // Sustained slowness only: three slow seconds in a row (two if very slow). A hitch is not a trend.
      if (++this.slowWindows < (avg > 30 ? 2 : 3)) return;
      this.stepDown(now);
      return;
    }
    this.slowWindows = 0;
    // Climbing back up: with a GPU timer, when the GPU is clearly idle. Without one (Safari), frames
    // holding the display rate is the only signal, so the step up is a trial: after a while at full
    // rate it is tried, and if it has to be undone within 20 s the next trial waits twice as long.
    const idleTier = gpu >= 0 ? gpu < GPU_FAST_MS.tier : avg < 9 || (avg < 17.5 && now >= this.retryAt);
    const idleScale = gpu >= 0 ? gpu < GPU_FAST_MS.scale : avg < 12 || (avg < 17.5 && now >= this.retryAt);
    if (avg < 17.5 && (this.scaleIdx > 0 ? idleScale : idleTier)) {
      if (++this.fastWindows >= (this.scaleIdx > 0 ? 5 : 10)) this.stepUp(now);
    } else {
      this.fastWindows = 0;
    }
  }

  private stepDown(now: number) {
    // A step up that failed quickly: undo it, and wait longer before the next trial.
    if (this.lastUpAt > 0 && now - this.lastUpAt < 20000) {
      this.retryDelay = Math.min(this.retryDelay * 2, 600000);
      if (this.lastUpWasTier) {
        this.tier = ORDER[ORDER.indexOf(this.tier) - 1] ?? 'low';
        this.scaleIdx = 0;
      } else {
        this.scaleIdx = Math.min(SCALES.length - 1, this.scaleIdx + 1);
      }
      this.lastUpWasTier = false;
    } else if (this.tier === 'high') {
      // AO and the 4096 shadow map go before resolution does.
      this.tier = 'medium';
    } else if (this.scaleIdx < SCALES.length - 1) {
      this.scaleIdx++;
    } else if (this.tier === 'medium') {
      this.tier = 'low';
      this.scaleIdx = 1;
    } else {
      return;
    }
    this.lastUpAt = -1e9;
    this.retryAt = now + this.retryDelay;
    this.resetWindow(now);
    this.persistAuto();
    this.apply(this.state());
  }

  private stepUp(now: number) {
    if (this.scaleIdx > 0) {
      this.scaleIdx--;
      this.lastUpWasTier = false;
    } else {
      const next = ORDER[ORDER.indexOf(this.tier) + 1];
      if (!next || ORDER.indexOf(next) > ORDER.indexOf(this.ceiling)) return;
      this.tier = next;
      this.lastUpWasTier = true;
    }
    this.lastUpAt = now;
    this.resetWindow(now);
    this.persistAuto();
    this.apply(this.state());
  }
}

let toastEl: HTMLDivElement | null = null;
let toastTimer = 0;
/** Brief on-screen note after F8 (no other UI). */
export function showQualityToast(s: QualityState) {
  if (!toastEl) {
    toastEl = document.createElement('div');
    Object.assign(toastEl.style, {
      position: 'fixed',
      top: '18px',
      left: '50%',
      transform: 'translateX(-50%)',
      padding: '6px 14px',
      borderRadius: '6px',
      background: 'rgba(0,0,0,0.62)',
      color: '#fff',
      font: '600 13px/1.3 system-ui, -apple-system, sans-serif',
      letterSpacing: '0.02em',
      zIndex: '9999',
      pointerEvents: 'none',
      transition: 'opacity 0.25s',
    } as CSSStyleDeclaration);
    document.body.appendChild(toastEl);
  }
  const name = (t: string) => t[0].toUpperCase() + t.slice(1);
  toastEl.textContent =
    s.setting === 'auto' ? `Graphics: Auto (${name(s.tier)}${s.scale < 1 ? ` ${Math.round(s.scale * 100)}%` : ''})` : `Graphics: ${name(s.tier)}`;
  toastEl.style.opacity = '1';
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    if (toastEl) toastEl.style.opacity = '0';
  }, 1600);
}
