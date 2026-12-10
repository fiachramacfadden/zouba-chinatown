/// <reference lib="webworker" />
// Car body texture bake off the main thread (see carBakePool.ts). The layers are drawn on the main
// thread (canvas text and shapes); the per-texel compositing over the lofted body, the slow part,
// runs here. Same code as the main-thread bake, so the texels are identical.
import { bakeArrays, bakeKeys, makeShape, type BodyShape, type Layer, type Orm } from './carBody';
import { SPECS, regionFn, type ModelStyle } from './carModels';

interface Job {
  id: number;
  style: ModelStyle;
  width: number;
  height: number;
  layers: Layer[];
  paintOrm: Orm;
}

const shapes = new Map<ModelStyle, BodyShape>();

self.onmessage = (e: MessageEvent<Job>) => {
  const { id, style, width, height, layers, paintOrm } = e.data;
  try {
    let shape = shapes.get(style);
    if (!shape) shapes.set(style, (shape = makeShape(SPECS[style])));
    const out = bakeArrays({ shape, width, height, region: regionFn(style, shape), layers, paintOrm });
    out.keys = bakeKeys(out);
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, out }, [out.col.buffer, out.orm.buffer, out.emi.buffer]);
  } catch (err) {
    (self as unknown as DedicatedWorkerGlobalScope).postMessage({ id, error: String(err) });
  }
};
