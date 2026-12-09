import * as THREE from 'three';
import { arrayDropped } from './gpuMemory';

/**
 * Test builds only (automated browsers and localhost). three throws "The size of the buffer
 * attribute's array buffer does not match the original size" from inside the render call when an
 * attribute that is already on the GPU is marked for update with an array of another length (for
 * example one whose page copy was dropped after upload, gpuMemory.ts). The throw names nothing and
 * kills the frame. This records who asks: every `needsUpdate = true` on an attribute whose array
 * length has changed since the first time is reported once, with the owning geometry, the mesh and
 * its parents, the attribute's name, both lengths and the caller's stack, to /api/clientlog (via
 * window.__zbReport) and on window.__zbAttrTrap. Nothing is installed in normal play.
 */
type Trapped = { __zbLen?: number; __zbTold?: boolean };

export function installAttributeGuard(scene: () => THREE.Object3D | null) {
  const w = window as unknown as { __zbAttrTrap?: unknown[]; __zbReport?: (kind: string, msg: string, stack?: string) => void; __zbAttrGuard?: boolean };
  const test = typeof navigator !== 'undefined' && (navigator.webdriver || /^(localhost|127\.)/.test(location.hostname));
  if (!test || w.__zbAttrGuard) return;
  w.__zbAttrGuard = true;
  const hits: unknown[] = (w.__zbAttrTrap = []);

  const owner = (attr: object) => {
    let found = 'not in the scene';
    scene()?.traverse((o) => {
      const m = o as THREE.Mesh & { instanceMatrix?: object; instanceColor?: object };
      const g = m.geometry as THREE.BufferGeometry | undefined;
      let name = '';
      if (g) {
        for (const [k, a] of Object.entries(g.attributes)) if (a === attr || (a as { data?: object }).data === attr) name = k;
        if (g.index === attr) name = 'index';
      }
      if (m.instanceMatrix === attr) name = 'instanceMatrix';
      if (m.instanceColor === attr) name = 'instanceColor';
      if (!name || found !== 'not in the scene') return;
      const chain: string[] = [];
      for (let p: THREE.Object3D | null = o; p && chain.length < 6; p = p.parent) chain.push(p.name || p.type);
      const mat = ([] as THREE.Material[]).concat(m.material ?? [])[0];
      found = `attribute "${name}" of geometry "${g?.name ?? ''}" ${g?.uuid ?? ''} on ${chain.join(' < ')} (material ${mat?.name || mat?.type || '?'})`;
    });
    return found;
  };

  const tell = (a: Trapped & { array?: ArrayBufferView }, was: number, now: number, stack: string, why: string) => {
    if (a.__zbTold || hits.length >= 8) return;
    a.__zbTold = true;
    const msg = `attribute array changed size after upload (${why}): ${was} -> ${now} bytes; ${owner(a)}`;
    hits.push({ msg, stack });
    console.error('[attr] ' + msg);
    w.__zbReport?.('attr', msg, stack.split('\n').slice(2, 9).join(' | '));
  };

  for (const proto of [THREE.BufferAttribute.prototype, THREE.InterleavedBuffer.prototype] as object[]) {
    const d = Object.getOwnPropertyDescriptor(proto, 'needsUpdate');
    if (!d?.set) continue;
    const set = d.set;
    Object.defineProperty(proto, 'needsUpdate', {
      configurable: true,
      set(this: Trapped & { array?: ArrayBufferView }, v: boolean) {
        if (v === true && arrayDropped(this)) {
          // marked for upload without having been read: the writer edited a copy of its own, and
          // the upload will send the GPU's old data (gpuMemory.ts drops arrays after upload)
          tell(this, this.__zbLen ?? -1, 0, new Error('needsUpdate').stack ?? '', 'needsUpdate set on an array dropped after upload: the edit is lost; mark the mesh userData.keepArrays');
        } else if (v === true) {
          const len = this.array?.byteLength ?? -1;
          if (this.__zbLen === undefined) this.__zbLen = len;
          else if (this.__zbLen !== len) tell(this, this.__zbLen, len, new Error('needsUpdate').stack ?? '', 'needsUpdate set');
        }
        set.call(this, v);
      },
    });
  }

  // the throw itself: name every attribute in the scene whose array is not the length first seen
  window.addEventListener('error', (e) => {
    if (!/Resizing buffer attributes is not supported/.test(e.message || '')) return;
    scene()?.traverse((o) => {
      const m = o as THREE.Mesh & { instanceMatrix?: Trapped; instanceColor?: Trapped };
      const list: (Trapped & { array?: ArrayBufferView; version?: number })[] = [];
      const g = m.geometry as THREE.BufferGeometry | undefined;
      if (g) list.push(...(Object.values(g.attributes) as object[]), ...(g.index ? [g.index] : []));
      if (m.instanceMatrix) list.push(m.instanceMatrix);
      if (m.instanceColor) list.push(m.instanceColor);
      for (const a of list) if (a.__zbLen !== undefined && !arrayDropped(a) && a.array && a.__zbLen !== a.array.byteLength) tell(a, a.__zbLen, a.array.byteLength, '', 'found after the render error');
    });
  });
}
