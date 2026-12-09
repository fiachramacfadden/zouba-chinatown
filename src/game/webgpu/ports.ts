import type * as THREE from 'three';

/**
 * Materials whose look is made in GLSL (onBeforeCompile) register here with the uniforms their shader reads. The
 * WebGL path ignores this. The WebGPU path (webgpuPipeline.ts portMaterial) builds a TSL version from the same
 * uniforms on the material's first draw, since the WebGPU renderer never runs onBeforeCompile. No TSL here: this
 * module is in the main bundle.
 */
export type PortKind = 'asphalt' | 'pave';
export interface Port {
  kind: PortKind;
  uniforms: Record<string, { value: unknown }>;
}
export const ports = new WeakMap<THREE.Material, Port>();
export function registerPort(m: THREE.Material, kind: PortKind, uniforms: Port['uniforms']) {
  ports.set(m, { kind, uniforms });
}
