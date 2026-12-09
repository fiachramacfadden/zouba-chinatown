#!/usr/bin/env python3
"""Pagoda Street built by the hero method, seen in the running game: docs/facades/shots/hero/hero_street.jpg
(under 2000 px a side and 600 kB).

  npm run build && bash tools/gates/serve.sh start
  ZB_QUERY=hero=street ZB_SOFTWARE_GL=1 node tools/facades/street_shots.mjs out/shots/street tools/facades/views.street.json
  ZB_SOFTWARE_GL=1 node tools/facades/street_shots.mjs out/shots/kit tools/facades/views.street.json westEnd,mid    (the old system, for the numbers)
  python3 tools/facades/street_sheet.py

With ZB_REFS=<checkout of refs-lookonly> it also writes $ZB_OUT/facades/hero_street_with_photo.jpg: each
frame beside the dated photograph it was framed to. That file is never committed (photographs are
look-only). Numbers come from the *_stats.json files the capture tool writes. Needs Pillow."""
import io, json, os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
ZOUT = os.environ.get('ZB_OUT', os.path.join(REPO, 'out'))
SRC = os.environ.get('ZB_SHOTS', os.path.join(ZOUT, 'shots'))
OUT = os.path.join(REPO, 'docs', 'facades', 'shots', 'hero', 'hero_street.jpg')
REFS = os.environ.get('ZB_REFS')
BG, FG, DIM, HI = (24, 25, 27), (236, 236, 232), (165, 167, 165), (255, 214, 120)

def font(size, bold=False):
    try:
        return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), size)
    except Exception:
        return ImageFont.load_default()

F, FB, FS = font(15), font(23, True), font(13)
PANELS = [('westEnd', 'From the station end (framing of the 2025-02-24 photograph 01): cream row left'),
          ('mid', 'Mid street looking to South Bridge Road (framing of photograph 02)'),
          ('trengganu', 'At Trengganu Street (framing of photograph 03)'),
          ('row71', 'Nos. 69 to 75, the measured row, from across the street'),
          ('eastward', 'Towards New Bridge Road'),
          ('night', 'Night')]
PAIRS = [('westEnd', 'set7/street/Pagoda_Street,_Singapore,_2025_(01).jpg', 'Pagoda Street, Singapore, 2025 (01), Bahnfrend, 2025-02-24, CC BY-SA 4.0'),
         ('mid', 'set7/street/Pagoda_Street,_Singapore,_2025_(02).jpg', 'Pagoda Street, Singapore, 2025 (02), Bahnfrend, 2025-02-24, CC BY-SA 4.0'),
         ('trengganu', 'set7/street/Pagoda_Street,_Singapore,_2025_(03).jpg', 'Pagoda Street, Singapore, 2025 (03), Bahnfrend, 2025-02-24, CC BY-SA 4.0')]
SCORE = 'Score: facades on Pagoda Street 4 / 10 on the ledger scale (was 3). Gap to 10: 6. No frame here would be taken for a photograph.'
DIFFERS = [
    'Which plot carries which design is a reading of photographs taken along the street: the rows, their order and their paints are from dated photographs, but only nos. 69 to 75 are measured; the storey levels of every other row are estimates from oblique views (about 0.4 m either way), and the two east-end rows have no photograph at all.',
    'Every row is the one measured elevation (no. 71) re-proportioned: three bays, the same capitals, entablature and eave. The real street has Transitional and Art Deco fronts, two-storey units, gables and parapets; none of those types is built, so the skyline is far more even than the photographs.',
    'Ground storeys: the shop behind each opening is a plain lit room with a few shelves (shop interiors and goods belong to the shopfront job; the openings are left for it). Beside the photographs, with their packed stalls, the ground level is the emptiest part of the frame.',
    'Light: there is no overcast state in this build (weather=cloudy changes nothing in the picture), so the 2019 overcast photographs have no matching frame. In sun, shaded fronts are darker and more yellow than the photographs: a camera would open up for them, the game holds one exposure.',
    'Corner plots: the return front on Trengganu Street and New Bridge Road is still the old system, at its own storey heights, behind a hero front.',
    'Surface at arm\'s length is still procedural: mouldings now shade as if under paint and walls swim a little, but there is no real trowel work, no brush drag that follows a member, and capitals are smooth leaves, not carving.',
    'Cost: against the old system at the same camera and tier, draw calls run from 3 % fewer to 30 % more and triangles 9 to 14 % more (numbers on the left), and the page heap is about 250 MB larger. The mid level is still 14,000 triangles a unit; thinning it to about 5,000 would put the street under the old cost. Memory on a GPU was not measured.',
    'Levels swap whole, with no cross-fade, and a unit shows a coarser level until its finer one has been built (seconds on a fast machine, far longer under the software renderer these frames were made with).',
    'At night the fronts are dim and grey, as the rest of the street is; lamps on the units glow but do not light the paving or the stalls. Not checked on a real GPU: the over-exposure reported there could not be reproduced here.',
    'Untouched and in frame: market kiosks, the glass canopy and its posts, the station escalator, lamp posts, hanging signs, paving, trees, people.',
]

def wrap(d, text, f, width):
    out, line = [], ''
    for word in text.split(' '):
        t = (line + ' ' + word).strip()
        if d.textlength(t, font=f) > width and line:
            out.append(line); line = word
        else:
            line = t
    return out + [line]

def stats(name):
    p = os.path.join(SRC, name + '_stats.json')
    return json.load(open(p)) if os.path.exists(p) else {}

def numbers():
    st, kit, low, klow, high = stats('street'), stats('kit'), stats('low'), stats('kitlow'), stats('high')
    out = ['Switch: ?hero=street (off by default). %s plots on Pagoda Street, both sides; the old system draws no front, pier or roof on the street.' % (next(iter(st.values()))['hero']['units'] if st else '?')]
    def line(tag, s, k):
        h = s['hero']
        t = '%s: %d draw calls, %.1f M triangles a frame' % (tag, s['calls'], s['tris'] / 1e6)
        if k:
            t += ' (old system, same camera: %d and %.1f M)' % (k['calls'], k['tris'] / 1e6)
        t += '; units at hero / near / mid / far: %s; of the draw calls %d are the batched levels and %d the hero units, tiles and signs; buffers %.0f MB batched (allocated) + %.0f MB fine; page heap %s MB.' % (
            ' / '.join(str(x) for x in h['shown']), h['batchDraws'], h['fineDraws'], h['batchMB'], h['fineMB'], s.get('heapMB'))
        return t
    for v in ('westEnd', 'mid'):
        if v in st:
            out.append(line('Medium tier, %s' % v, st[v], kit.get(v)))
    if 'westEnd' in low:
        out.append(line('Low tier, westEnd', low['westEnd'], klow.get('westEnd')))
    if 'mid' in high:
        out.append(line('High tier, mid', high['mid'], None))
    out.append('Per unit: far 156 triangles (0.02 MB), mid 14,200 (1.4 MB), near 49,000 (4.8 MB), hero 90,000 (9.6 MB): half the bytes of the last round (16-bit colour, 8-bit normals and weights). Hero-method textures: 45 MB once for the district.')
    out.append('Frames: the running game under software rendering (no GPU), 1280 x 800, cameras in tools/facades/views.street.json. Memory on a GPU was not measured; draw calls and triangles do not depend on it.')
    return out

def fit(im, w):
    return im.resize((w, round(im.height * w / im.width)), Image.LANCZOS)

def save(sheet, path, limit=600):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for q in (88, 84, 80, 76, 72, 68, 62, 56, 50):
        buf = io.BytesIO()
        sheet.save(buf, 'JPEG', quality=q, optimize=True)
        if buf.tell() < limit * 1000:
            break
    open(path, 'wb').write(buf.getvalue())
    print('%s %dx%d %d kB q%d' % (path, sheet.width, sheet.height, buf.tell() // 1000, q))

def text_block(d, x, y, width, title, lines, numbered=False):
    d.text((x, y), title, fill=HI, font=font(17, True)); y += 24
    for i, t in enumerate(lines):
        pre = ('%d. ' % (i + 1)) if numbered else '- '
        for j, l in enumerate(wrap(d, pre + t, F, width)):
            d.text((x + (0 if j == 0 else 16), y), l, fill=FG, font=F); y += 19
        y += 2
    return y + 8

def main():
    W, pad = 1960, 10
    cw = (W - pad * 4) // 3
    ims = []
    for n, cap in PANELS:
        p = os.path.join(SRC, 'street_%s.png' % n)
        if os.path.exists(p):
            ims.append((fit(Image.open(p).convert('RGB'), cw), cap))
    rows = (len(ims) + 2) // 3
    ih = ims[0][0].height if ims else 0
    sheet = Image.new('RGB', (W, 1990), BG)
    d = ImageDraw.Draw(sheet)
    d.text((pad, 8), 'hero_street: Pagoda Street rebuilt by the hero method, in the running game (?hero=street)', fill=FG, font=FB)
    y0 = 42
    for i, (im, cap) in enumerate(ims):
        x, y = pad + (i % 3) * (cw + pad), y0 + (i // 3) * (ih + 24)
        sheet.paste(im, (x, y))
        d.text((x, y + ih + 3), cap, fill=DIM, font=FS)
    y = y0 + rows * (ih + 24) + 6
    half = (W - pad * 3) // 2
    ya = text_block(d, pad, y, half - 10, 'Numbers', numbers())
    ya = text_block(d, pad, ya, half - 10, 'Score', [SCORE])
    yb = text_block(d, pad * 2 + half, y, half - 10, 'Still differs, worst first', DIFFERS, True)
    sheet = sheet.crop((0, 0, W, min(1990, max(ya, yb) + 6)))
    save(sheet, OUT)

    if REFS:
        # look-only: each frame beside the photograph it was framed to
        Wp, cwp = 1900, (1900 - pad * 3) // 2
        tiles = []
        for n, ref, credit in PAIRS:
            p, r = os.path.join(SRC, 'street_%s.png' % n), os.path.join(REFS, ref)
            if os.path.exists(p) and os.path.exists(r):
                a, b = fit(Image.open(r).convert('RGB'), cwp), fit(Image.open(p).convert('RGB'), cwp)
                h = min(a.height, b.height, 560)
                crop = lambda im: im.crop((0, (im.height - h) // 2, im.width, (im.height - h) // 2 + h))
                tiles.append((crop(a), crop(b), credit))
        if tiles:
            H = 40 + sum(t[0].height + 22 for t in tiles) + 230
            sh = Image.new('RGB', (Wp, min(H, 1990)), BG)
            d = ImageDraw.Draw(sh)
            d.text((pad, 8), 'hero_street beside the dated photographs (look-only: never committed). Photograph left, game right.', fill=FG, font=font(20, True))
            y = 40
            for a, b, credit in tiles:
                sh.paste(a, (pad, y)); sh.paste(b, (pad * 2 + cwp, y))
                d.text((pad, y + a.height + 3), 'Photograph: ' + credit, fill=DIM, font=FS)
                d.text((pad * 2 + cwp, y + a.height + 3), 'Game, same standpoint and heading (the photograph\'s lens and height are estimated)', fill=DIM, font=FS)
                y += a.height + 22
            y = text_block(d, pad, y + 4, Wp - pad * 2, 'Score', [SCORE])
            text_block(d, pad, y, Wp - pad * 2, 'Still differs, worst first (first five)', DIFFERS[:5], True)
            save(sh, os.path.join(ZOUT, 'facades', 'hero_street_with_photo.jpg'), 900)

if __name__ == '__main__':
    main()
