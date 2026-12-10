"""Top-down plot of the game's map around a point, for picking camera correspondences.

    python3 tools/framematch/mapplot.py <x> <z> <half-size m> <out.png> [--labels]

Game frame: x = metres WEST of the origin, z = metres north. The plot is drawn north up, east right
(so screen-right is decreasing x). Building outlines (chinatown_real + URA conserved units), surveyed kerb
lines, lamp posts (index L#), trees (green dots), road centrelines with names, a 10 m grid with coordinates.
"""
import json, sys, os
from PIL import Image, ImageDraw, ImageFont

REPO = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
D = os.path.join(REPO, 'public', 'data')


def load(p):
    return json.load(open(os.path.join(D, p)))


def main():
    cx, cz, half, out = float(sys.argv[1]), float(sys.argv[2]), float(sys.argv[3]), sys.argv[4]
    S = 1400
    k = S / (2 * half)
    to = lambda x, z: ((cx - x) * k + S / 2, (cz - z) * k + S / 2)
    im = Image.new('RGB', (S, S), 'white')
    d = ImageDraw.Draw(im)
    try:
        f = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 13)
    except OSError:
        f = ImageFont.load_default()
    step = 10 if half <= 120 else 50
    g0x = int((cx - half) // step) * step
    for gx in range(g0x, int(cx + half) + step, step):
        a = to(gx, cz - half)[0]
        d.line([(a, 0), (a, S)], fill=(235, 235, 235))
        d.text((a + 2, 2), str(gx), fill=(150, 150, 150), font=f)
    g0z = int((cz - half) // step) * step
    for gz in range(g0z, int(cz + half) + step, step):
        b = to(cx, gz)[1]
        d.line([(0, b), (S, b)], fill=(235, 235, 235))
        d.text((2, b + 2), str(gz), fill=(150, 150, 150), font=f)
    real = load('chinatown_real.json')
    for b in real['buildings']:
        pts = [to(*p) for p in b['p']]
        if len(pts) > 2:
            d.polygon(pts, outline=(60, 60, 60), fill=(225, 220, 210))
            mx = sum(p[0] for p in pts) / len(pts); my = sum(p[1] for p in pts) / len(pts)
            if 0 < mx < S and 0 < my < S:
                d.text((mx - 8, my - 6), f"{b['h']:.0f}", fill=(120, 80, 40), font=f)
    for it in load('open/conserved_buildings.json')['items']:
        for ring in it['p']:
            d.polygon([to(*p) for p in ring], outline=(170, 120, 200))
    for it in load('open/kerb_lines.json')['items']:
        d.line([to(*p) for p in it['p']], fill=(30, 110, 220), width=2)
    for r in real['roads']:
        d.line([to(*p) for p in r['p']], fill=(240, 160, 160), width=1)
        if r.get('n'):
            p = r['p'][len(r['p']) // 2]
            q = to(*p)
            if 0 < q[0] < S and 0 < q[1] < S:
                d.text(q, r['n'], fill=(200, 40, 40), font=f)
    trees = load('open/trees.json')
    for t in trees['items']:
        q = to(t[0], t[1])
        d.ellipse([q[0] - 3, q[1] - 3, q[0] + 3, q[1] + 3], fill=(60, 170, 60))
    for i, l in enumerate(load('open/lamp_posts.json')['items']):
        q = to(l[0], l[1])
        if 0 < q[0] < S and 0 < q[1] < S:
            d.ellipse([q[0] - 4, q[1] - 4, q[0] + 4, q[1] + 4], fill=(250, 170, 0))
            d.text((q[0] + 5, q[1] - 5), f'L{i}', fill=(180, 110, 0), font=f)
    d.text((S - 160, S - 40), 'N up, E right', fill='black', font=f)
    im.save(out)


if __name__ == '__main__':
    main()
