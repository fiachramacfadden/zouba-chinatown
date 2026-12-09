import type { BakedImage } from './core';

// bake.html?set=<recipe>: runs one recipe and leaves the images in window.__baked as data URLs
// (tools/workshop/bake.mjs writes them to public/textures/objects/).
// every file in recipes/ is a recipe, named by its file name
const found = import.meta.glob('./recipes/*.ts') as Record<string, () => Promise<{ bake(): Promise<BakedImage[]> | BakedImage[] }>>;
const RECIPES = Object.fromEntries(Object.entries(found).map(([p, f]) => [p.replace(/^.*\/|\.ts$/g, ''), f]));

const log = document.getElementById('log')!;
const set = new URLSearchParams(location.search).get('set') || '';
(async () => {
  if (!RECIPES[set]) throw new Error(`unknown recipe "${set}": ${Object.keys(RECIPES).join(', ')}`);
  const t0 = performance.now();
  const images = await (await RECIPES[set]()).bake();
  const out: { file: string; data: string }[] = [];
  for (const im of images) {
    document.body.appendChild(im.canvas);
    const type = im.file.endsWith('.png') ? 'image/png' : 'image/webp';
    out.push({ file: im.file, data: im.canvas.toDataURL(type, im.quality) });
  }
  log.textContent = `${set}: ${images.map((i) => i.file).join(', ')} in ${((performance.now() - t0) / 1000).toFixed(1)} s`;
  (window as any).__baked = out;
})().catch((e) => {
  console.error(e);
  log.textContent = String(e?.stack || e);
  (window as any).__error = String(e?.message || e);
});
