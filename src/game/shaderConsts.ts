import * as THREE from 'three';

/**
 * Numbers a shader hook used to write into its GLSL as literals (a building's storey height, a grime
 * amount), passed as uniforms instead.
 *
 * Each distinct literal made a distinct program: three keys programs by the hook's cache key, and the key
 * had to carry every number, so a street of buildings each with its own storey height compiled one program
 * per building (hundreds of programs, most of the GPU process's own memory). With the numbers in uniforms,
 * every material with the same hook shares one program, and each keeps its own values: three calls
 * onBeforeCompile once per material and keeps the uniforms it returns with that material, while the
 * compiled program is shared by key.
 *
 * The value is the literal's own rounding (toFixed), so the shader computes exactly what it did. The floats
 * are packed four to a vec4 of one array uniform (a phone has as few as 224 fragment uniform vectors).
 *
 *   const C = new ShaderConsts('fkC');
 *   sh.fragmentShader = ... `float hh = vFkW.y - ${C.f(floor0, 2)};` ...;
 *   C.install(sh, 'fragment');   // declares `uniform vec4 fkC[n];` after <common> and adds the uniform
 *
 * Calls must come in the same order for every material of a hook (they do: the template is the same),
 * so the same names mean the same values' slots.
 */
export class ShaderConsts {
  private values: number[] = [];
  constructor(private readonly name: string) {}

  /** GLSL expression reading `v` rounded to `digits` decimals, as `v.toFixed(digits)` would have written it. */
  f(v: number, digits: number): string {
    const i = this.values.length;
    this.values.push(Number(v.toFixed(digits)));
    return `${this.name}[${i >> 2}].${'xyzw'[i & 3]}`;
  }

  /** Declares the array in the given stage (after `#include <common>`) and adds its uniform. */
  install(sh: { uniforms: Record<string, THREE.IUniform>; vertexShader: string; fragmentShader: string }, stage: 'fragment' | 'vertex' | 'both' = 'fragment') {
    if (!this.values.length) return;
    const n = Math.ceil(this.values.length / 4);
    const vecs: THREE.Vector4[] = [];
    for (let k = 0; k < n; k++) vecs.push(new THREE.Vector4(this.values[k * 4] ?? 0, this.values[k * 4 + 1] ?? 0, this.values[k * 4 + 2] ?? 0, this.values[k * 4 + 3] ?? 0));
    sh.uniforms[this.name] = { value: vecs };
    const decl = `#include <common>\nuniform vec4 ${this.name}[${n}];`;
    if (stage !== 'vertex') sh.fragmentShader = sh.fragmentShader.replace('#include <common>', decl);
    if (stage !== 'fragment') sh.vertexShader = sh.vertexShader.replace('#include <common>', decl);
  }
}
