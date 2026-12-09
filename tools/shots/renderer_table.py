"""Markdown table of renderer measurements from tools/shots/renderer.mjs runs.

  python3 tools/shots/renderer_table.py <run>_stats.json [...]

One row per run and view: path actually taken (a fallback shows as webgl with its reason), tier, AA, frames
measured, fps, median and p95 frame time, draw calls and triangles per frame, JS heap, GPU process and renderer
process RSS (MB), and what the WebGPU path skipped.
"""
import json
import sys

print("| run | view | path | tier | aa | frames | fps | p50 ms | p95 ms | draw calls | tris (M) | heap MB | GPU proc MB | renderer MB | skipped on WebGPU |")
print("|---|---|---|---|---|---|---|---|---|---|---|---|---|---|---|")
for path in sys.argv[1:]:
    run = path.split('/')[-1].replace('_stats.json', '')
    for r in json.load(open(path)):
        sk = ', '.join(x.replace('ShaderMaterial ', '') for x in r.get('hiddenWebGPU', [])) or ''
        p = r.get('renderer', '?') + ('' if r.get('reason') in ('default', 'requested', 'unknown') else f" ({r.get('reason')})")
        print(f"| {run} | {r['view']} | {p} | {r.get('tier')} | {r.get('aa')} | {r.get('frames')} | {r.get('fps')} | {r.get('p50ms')} | {r.get('p95ms')} | {r.get('calls')} | {round((r.get('tris') or 0) / 1e6, 2)} | {r.get('heapMB')} | {r.get('gpuMB')} | {r.get('rendererMB')} | {sk} |")
