"""Tier and draw-call sheet: the same views on low, medium and high with the atmosphere on, and the hero ground's
wet mode before (planar mirror) and after (screen-space reflection) with the measured draw calls.

  python3 tools/atmosphere/tiers_sheet.py <out.jpg>

Reads out/atmo/{lo,md,a5,hb,ha}/ (tools/atmosphere/capture.mjs runs; see docs/atmosphere/ATMOSPHERE.md).
"""
import json
import os
import sys

from PIL import Image, ImageDraw

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "shots"))
from _font import font  # noqa: E402

COL, H = 470, 294


def stats(prefix):
    p = prefix + "_stats.json"
    return json.load(open(p)) if os.path.exists(p) else {}


def tile(sheet, d, path, x, y, label, f):
    if os.path.exists(path):
        sheet.paste(Image.open(path).convert("RGB").resize((COL, H), Image.LANCZOS), (x, y))
    else:
        d.rectangle((x, y, x + COL, y + H), outline=(90, 90, 90))
    d.rectangle((x, y + H - 22, x + COL, y + H), fill=(0, 0, 0))
    d.text((x + 6, y + H - 19), label, font=f, fill=(235, 235, 235))


def main():
    out = sys.argv[1]
    f1, f2, f3 = font(24), font(14), font(13)
    W = 16 + 4 * (COL + 8) + 8
    sheet = Image.new("RGB", (W, 70 + 2 * (H + 34) + 230), (24, 24, 26))
    d = ImageDraw.Draw(sheet)
    d.text((16, 14), "Atmosphere: quality tiers, and the wet-mode draw-call fix (SwiftShader, 1280x800)", font=f1, fill=(240, 240, 240))
    lo, md, hi = stats("out/atmo/lo/a"), stats("out/atmo/md/a"), stats("out/atmo/a5/a")
    hb, ha = stats("out/atmo/hb/b"), stats("out/atmo/ha/a")
    y = 56
    v = "nightRainPagoda"
    for c, (pre, st, lab) in enumerate([("out/atmo/lo/a", lo, "low"), ("out/atmo/md/a", md, "medium"), ("out/atmo/a5/a", hi, "high")]):
        s = st.get(v, {})
        a = (s.get("atmo") or {}).get("rain") or {}
        tile(sheet, d, f"{pre}_{v}.png", 16 + c * (COL + 8), y, f"{lab}: {s.get('calls', '?')} calls, drops {a.get('rain', '?')}, drips {a.get('drip', '?')}", f3)
    d.text((16 + 3 * (COL + 8), y), "night rain, Pagoda St, per tier", font=f2, fill=(240, 240, 240))
    tx = 16 + 3 * (COL + 8)
    lines = [
        "low: 1 500 streaks within 10 m, no drips, no ripples,",
        "  no steam, no SSR (wet reflections = baked glow streaks)",
        "medium: 7 000 streaks / 16 m, 500 drips, ripples,",
        "  SSR switched on while the street is wet",
        "high: 14 000 streaks / 20 m, 900 drips, ripples, SSR",
        "counts scale with the rain rate; nothing drawn when dry",
        "",
        "atmosphere's own draw calls: +1 to +7",
        "  (streaks, splashes, drips, bulb cards, steam,",
        "   lamp cones and headlamp beams in night rain)",
        "GPU memory: 0.28 MB of instance data, no textures",
        "CPU: 0.2-0.3 ms a frame on this machine's software GL",
        "  host (cones re-picked every 0.5 s, steam every 1 s)",
    ]
    for i, ln in enumerate(lines):
        d.text((tx, y + 22 + i * 17), ln, font=f3, fill=(200, 200, 205))
    y += H + 34
    v = "heroRainSBR"
    b, a = hb.get(v, {}), ha.get(v, {})
    dry = hb.get("heroDryPagoda", {})
    tile(sheet, d, f"out/atmo/hb/b_{v}.png", 16, y, f"before: planar mirror, {b.get('calls', '?')} calls ({b.get('planarCalls', '?')} in the mirror)", f3)
    tile(sheet, d, f"out/atmo/ha/a_{v}.png", 16 + COL + 8, y, f"atmo: SSR, {a.get('calls', '?')} calls (mirror {a.get('planarCalls', '?')})", f3)
    lr = lo.get("rainPagoda", {})
    tile(sheet, d, "out/atmo/lo/a_rainPagoda.png", 16 + 2 * (COL + 8), y, f"low tier, rain by day: {lr.get('calls', '?')} calls, no SSR", f3)
    lines = [
        "hero ground wet mode (am-heroground), tier high:",
        f"  Pagoda St mouth: dry {dry.get('calls', '?')} -> wet {hb.get('heroRainPagoda', {}).get('calls', '?')} calls (mirror {hb.get('heroRainPagoda', {}).get('planarCalls', '?')})",
        f"  South Bridge Rd: wet {b.get('calls', '?')} calls (mirror {b.get('planarCalls', '?')}), {b.get('tris', 0) / 1e6:.1f} M tris",
        f"atmo on: Pagoda mouth dry {ha.get('heroDryPagoda', {}).get('calls', '?')} -> wet {ha.get('heroRainPagoda', {}).get('calls', '?')};",
        f"  South Bridge Rd wet {a.get('calls', '?')} calls, {a.get('tris', 0) / 1e6:.1f} M tris; no mirror",
        "  (SSR is one full-screen pass)",
        "",
        "lost: what is off screen is not mirrored (a facade",
        "  above the frame's top edge); kept: what is on screen,",
        "  at full resolution instead of the mirror's half",
        "",
        "?atmoPlanar=1 brings the mirror back for A/B",
    ]
    for i, ln in enumerate(lines):
        d.text((tx, y + 4 + i * 17), ln, font=f3, fill=(200, 200, 205))
    y += H + 40
    notes = [
        "Frame time: SwiftShader renders a frame in 3-7 s on this machine, so frame times here only rank costs; GPU frame times and the per-tier",
        "memory totals (low 1.2 GB, medium 2.5 GB, high 4 GB) must be measured on a GPU with npm run perf:mem / perf:frames (not done in this run).",
        "JS heap on this page: 800-940 MB with or without the atmosphere (it adds no textures and 0.28 MB of buffers).",
    ]
    for i, ln in enumerate(notes):
        d.text((16, y + i * 18), ln, font=f3, fill=(240, 190, 150))
    sheet.save(out, quality=84, optimize=True)
    print(out, sheet.size, os.path.getsize(out) // 1024, "KB")


if __name__ == "__main__":
    main()
