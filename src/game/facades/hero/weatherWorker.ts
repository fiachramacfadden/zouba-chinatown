// Runs the hero shophouse weathering pass (weather.ts, weatherCore) off the main thread.
import { weatherCore, type WeatherOpts, type WeatherTarget } from './weather';

self.onmessage = (e: MessageEvent<{ id: number; t: WeatherTarget[]; occ: Float32Array; o: WeatherOpts }>) => {
  const { id, t, occ, o } = e.data;
  try {
    const r = weatherCore(t, occ, o);
    (self as unknown as Worker).postMessage({ id, r }, [...r.ao, ...r.aw].map((a) => a.buffer));
  } catch (err) {
    (self as unknown as Worker).postMessage({ id, err: String(err) });
  }
};
