#!/usr/bin/env python3
"""The hero row seen in the running game, as one sheet under 600 kB: docs/facades/shots/hero/hero_row_in_street.jpg.

  npm run build && bash tools/gates/serve.sh start
  ZB_QUERY=hero=row ZB_SOFTWARE_GL=1 node tools/shots/views.mjs out/shots/herorow tools/facades/views.hero.json
  python3 tools/facades/street_sheet.py

Under software rendering the world takes minutes to build: give the first view a long `wait`
(milliseconds) or the frames show an empty ground. Needs Pillow."""
import io, os
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
SRC = os.path.join(os.environ.get('ZB_OUT', os.path.join(REPO, 'out')), 'shots')
OUT = os.path.join(REPO, 'docs', 'facades', 'shots', 'hero', 'hero_row_in_street.jpg')
BG, FG, DIM, HI = (24, 25, 27), (236, 236, 232), (165, 167, 165), (255, 214, 120)

def font(size, bold=False):
    try:
        return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), size)
    except Exception:
        return ImageFont.load_default()

F, FB, FS = font(21), font(30, True), font(18)
PANELS = [('heroFront', 'From across the street: nos. 69, 71, 73, 75 are hero units; the unit at the far left is the old system'),
          ('heroAlong', 'Along the street past a market kiosk: the old system in the foreground, the hero row beyond'),
          ('heroNight', 'Night: the shops lit by their own lamps')]
NUMBERS = [
    'Switch: ?hero=row (off by default; ?hero=1 swaps no. 71 only). The shophouse layer leaves out its own front for the four plots and src/game/facades/hero/place.ts stands the units there.',
    'Four units, sixteen models built at load (four levels each); the level is picked per unit by camera distance: hero to 15 m, near to 40 m, mid to 110 m, far beyond.',
    'Frames are the running game at the medium tier under software rendering, 1280 x 800, fixed cameras (tools/facades/views.hero.json).',
]
DIFFERS = [
    'Beside the old-system neighbours the hero row is a different building: more relief, another plaster tone, and its storey levels (3.26 m, 6.80 m, eave 10.0 m) do not meet the old units (4.2 m and 3.6 m storeys), so cornices and eaves step at each end of the row.',
    'The front is in shade at the game\'s midday and reads grey: the hero plaster takes less sky and bounce light than the old shader gives its walls.',
    'The layer still draws its own roof plane and rear behind the hero units; the pier at each end of the row is built twice (old system and hero).',
    'The plots were taken as one unit pitch (4.6 m) either side of no. 71: which real plot is which number could be one out.',
    'At night the hero units glow by emissive surfaces only: floodlights and shop lamps do not light the street or the kiosks.',
    'Loading with the switch on builds every level of every unit on the main thread (tens of seconds).',
    'Market kiosks, street furniture and the canopy columns in frame are other modules, untouched.',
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

def main():
    W, pad = 2400, 12
    probe = ImageDraw.Draw(Image.new('RGB', (8, 8)))
    cw = (W - pad * 3) // 2
    ims = []
    for n, cap in PANELS:
        p = os.path.join(SRC, 'herorow_%s.png' % n)
        im = Image.open(p).convert('RGB') if os.path.exists(p) else Image.new('RGB', (1280, 800), (60, 40, 40))
        ims.append((im.resize((cw, int(im.height * cw / im.width)), Image.LANCZOS), cap))
    ph = ims[0][0].height
    lines = [('Numbers', F, HI)]
    for n in NUMBERS:
        lines += [(('- ' if k == 0 else '  ') + l, FS, FG) for k, l in enumerate(wrap(probe, n, FS, cw - 30))]
    lines.append(('Still differs, worst first', F, HI))
    for i, n in enumerate(DIFFERS):
        lines += [(('%d. ' % (i + 1) if k == 0 else '   ') + l, FS, FG) for k, l in enumerate(wrap(probe, n, FS, cw - 40))]
    th = sum(f.size + 8 for _, f, _ in lines) + 20
    H = 60 + (ph + 34) * 2 + max(0, th - ph - 34) + pad
    sheet = Image.new('RGB', (W, H), BG)
    d = ImageDraw.Draw(sheet)
    d.text((pad, 12), 'hero_row_in_street: the hero row swapped into Pagoda Street in the running game (?hero=row)', font=FB, fill=FG)
    for i, (im, cap) in enumerate(ims):
        x, y = pad + (i % 2) * (cw + pad), 60 + (i // 2) * (ph + 34)
        sheet.paste(im, (x, y))
        d.text((x + 2, y + ph + 6), cap, font=FS, fill=DIM)
    x, y = pad * 2 + cw, 60 + ph + 34
    for t, f, col in lines:
        d.text((x, y), t, font=f, fill=col)
        y += f.size + 8
    scale = 1.0
    while True:
        im = sheet if scale == 1.0 else sheet.resize((int(W * scale), int(H * scale)), Image.LANCZOS)
        for q in (86, 80, 74, 68, 62, 56):
            buf = io.BytesIO()
            im.save(buf, 'JPEG', quality=q, optimize=True, progressive=True)
            if buf.tell() < 590 * 1024:
                open(OUT, 'wb').write(buf.getvalue())
                print('%s: %dx%d, quality %d, %d kB' % (os.path.relpath(OUT, REPO), im.width, im.height, q, buf.tell() // 1024))
                return
        scale *= 0.9

main()
