// Hold-to-talk microphone capture for the optional "say it" (T key). Returns the clip and a level
// callback; nothing is uploaded here (speak.ts grades it).
export interface Recording {
  stop: () => Promise<Blob | null>;
}

export async function startRecording(onLevel?: (v: number) => void, maxMs = 4000): Promise<Recording> {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
  const actx = new AudioContext();
  const an = actx.createAnalyser();
  an.fftSize = 1024;
  actx.createMediaStreamSource(stream).connect(an);
  const buf = new Float32Array(an.fftSize);
  let peak = 0;
  let raf = 0;
  const tick = () => {
    an.getFloatTimeDomainData(buf);
    let s = 0;
    for (const v of buf) s += v * v;
    const rms = Math.sqrt(s / buf.length);
    peak = Math.max(peak, rms);
    onLevel?.(rms);
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  const rec = new MediaRecorder(stream);
  const chunks: BlobPart[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<Blob | null>((res) => {
    rec.onstop = () => {
      cancelAnimationFrame(raf);
      actx.close().catch(() => undefined);
      stream.getTracks().forEach((t) => t.stop());
      const blob = new Blob(chunks, { type: rec.mimeType || 'audio/webm' });
      res(blob.size < 350 || peak < 0.02 ? null : blob);
    };
  });
  rec.start();
  const cap = setTimeout(() => rec.state === 'recording' && rec.stop(), maxMs);
  return {
    stop: () => {
      clearTimeout(cap);
      if (rec.state === 'recording') rec.stop();
      return done;
    },
  };
}
