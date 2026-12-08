// React hook over the live weather store (./liveWeather). UI only; the renderer should read
// getLiveWeather() directly in its frame loop.
import { useEffect, useState } from 'react';
import { getLiveWeather, subscribeLiveWeather, type LiveWeather } from './liveWeather';

export function useLiveWeather(): LiveWeather {
  const [w, setW] = useState<LiveWeather>(getLiveWeather);
  useEffect(() => subscribeLiveWeather(setW), []);
  return w;
}
