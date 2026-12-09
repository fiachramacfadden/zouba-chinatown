// A stand-in for the browser's canvas, so the hero builders run under node (tsx): textures get their real
// sizes (the memory count needs them) but nothing is drawn. Import this file before the builders: some of
// them look for `document` as they load.
export function installDomStub() {
  const g = globalThis as unknown as Record<string, unknown>;
  if (g.document) return;
  const makeCanvas = () => {
    const canvas: Record<string, unknown> = { width: 300, height: 150, style: {} };
    const image = (w: number, h: number) => ({ data: new Uint8ClampedArray(Math.max(1, w * h * 4)), width: w, height: h });
    const special: Record<string, unknown> = {
      canvas,
      measureText: (s: string) => ({ width: String(s).length * 10 }),
      createImageData: image,
      getImageData: (_x: number, _y: number, w: number, h: number) => image(w, h),
      createLinearGradient: () => ({ addColorStop() {} }),
      createRadialGradient: () => ({ addColorStop() {} }),
      createConicGradient: () => ({ addColorStop() {} }),
      createPattern: () => ({ setTransform() {} }),
    };
    const store: Record<string | symbol, unknown> = {};
    const ctx = new Proxy(store, {
      get: (t, k) => (k in special ? special[k as string] : k in t ? t[k] : () => undefined),
      set: (t, k, v) => { t[k] = v; return true; },
    });
    canvas.getContext = () => ctx;
    canvas.toDataURL = () => '';
    return canvas;
  };
  g.document = { createElement: () => makeCanvas(), createElementNS: () => makeCanvas() };
}
installDomStub();
