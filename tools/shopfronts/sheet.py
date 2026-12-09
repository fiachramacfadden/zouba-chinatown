#!/usr/bin/env python3
"""Review sheets of the hero shop fronts: a game frame beside the dated photograph at the same
framing, numbers, and the 'still differs' list.

  ZB_REFS=<checkout of refs-lookonly> python3 tools/shopfronts/sheet.py tools/shopfronts/sheets.json [name ...]

sheets.json: { "<name>": { "title", "score", "rows": [[label, [cell, ...]], ...], "numbers": [...],
"differs": [...], "untouched": [...] } }. A cell is {"img": path under $ZB_OUT} or {"ref": path
under $ZB_REFS, "crop": [x0, y0, x1, y1]} with "cap". Photographs are look-only: they are read
from ZB_REFS and only their crops go into the sheet; without ZB_REFS a grey panel names the file.
Output: docs/playbook/shots/shopfronts/<name>.jpg, both sides under 2000 px. Needs Pillow."""
import io, json, os, sys, textwrap
from PIL import Image, ImageDraw, ImageFont

REPO = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.environ.get('ZB_OUT', os.path.join(REPO, 'out'))
REFS = os.environ.get('ZB_REFS')
DEST = os.path.join(REPO, 'docs', 'playbook', 'shots', 'shopfronts')

def font(size, bold=False):
    try:
        return ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''), size)
    except Exception:
        return ImageFont.load_default()

W, PAD, BG, FG, DIM = 1960, 10, (24, 25, 27), (236, 236, 232), (160, 162, 160)
F, FB, FS, FT = font(20), font(28, True), font(17), font(22, True)

def cell_image(c, w, h):
    if 'img' in c:
        p = os.path.join(OUT, c['img'])
        if not os.path.exists(p):
            im = Image.new('RGB', (w, h), (50, 50, 52)); ImageDraw.Draw(im).text((16, 16), 'missing: ' + c['img'], font=F, fill=FG); return im
        im = Image.open(p).convert('RGB')
    else:
        if not REFS or not os.path.exists(os.path.join(REFS, c['ref'])):
            im = Image.new('RGB', (w, h), (44, 45, 48)); d = ImageDraw.Draw(im)
            d.text((16, 16), 'PHOTO (look-only, not stored in this branch)', font=FS, fill=FG)
            for i, line in enumerate(textwrap.wrap(c['ref'] + '  crop ' + str(c.get('crop')), 60)): d.text((16, 48 + i * 22), line, font=FS, fill=DIM)
            return im
        im = Image.open(os.path.join(REFS, c['ref'])).convert('RGB')
    if c.get('crop'):
        im = im.crop(tuple(c['crop']))
    # fit inside w x h, keeping the whole picture
    s = min(w / im.width, h / im.height)
    im = im.resize((max(1, int(im.width * s)), max(1, int(im.height * s))), Image.LANCZOS)
    bg = Image.new('RGB', (w, h), (14, 14, 15)); bg.paste(im, ((w - im.width) // 2, (h - im.height) // 2))
    return bg

def build(name, cfg):
    blocks = []  # PIL images stacked
    def text_block(lines, f=F, colour=FG, indent=0):
        wrapped = []
        for l in lines:
            wrapped += textwrap.wrap(l, int((W - 2 * PAD - indent) / (f.size * (0.66 if f is FT else 0.56))), subsequent_indent='    ') or ['']
        im = Image.new('RGB', (W, len(wrapped) * (f.size + 6) + 8), BG); d = ImageDraw.Draw(im)
        for i, l in enumerate(wrapped): d.text((PAD + indent, 4 + i * (f.size + 6)), l, font=f, fill=colour)
        return im
    head = Image.new('RGB', (W, 46), BG); d = ImageDraw.Draw(head)
    d.text((PAD, 8), cfg['title'], font=FB, fill=FG)
    blocks.append(head)
    if cfg.get('score'): blocks.append(text_block([cfg['score']], FT, (240, 170, 60)))
    for label, cells in cfg['rows']:
        if label: blocks.append(text_block([label], FT))
        n = len(cells); cw = (W - PAD * (n + 1)) // n; ch = int(cw * cfg.get('aspect', 0.625))
        row = Image.new('RGB', (W, ch + 30), BG); d = ImageDraw.Draw(row)
        for i, c in enumerate(cells):
            x = PAD + i * (cw + PAD)
            row.paste(cell_image(c, cw, ch), (x, 0))
            d.text((x + 2, ch + 5), c.get('cap', ''), font=FS, fill=DIM)
        blocks.append(row)
    for title, key, col in (('Numbers', 'numbers', FG), ('Still differs from the photograph, worst first', 'differs', (255, 200, 190)), ('Old objects in these frames, untouched by this work', 'untouched', DIM), ('References still missing', 'missing', DIM)):
        if cfg.get(key):
            blocks.append(text_block([title], FT))
            blocks.append(text_block([('%d. ' % (i + 1) if key == 'differs' else '- ') + l for i, l in enumerate(cfg[key])], FS, col, 8))
    H = sum(b.height for b in blocks) + PAD
    sheet = Image.new('RGB', (W, H), BG); y = 0
    for b in blocks: sheet.paste(b, (0, y)); y += b.height
    # both sides stay under 2000 px: a taller sheet is scaled down as a whole
    if H > 1990:
        sheet = sheet.resize((int(W * 1990 / H), 1990), Image.LANCZOS)
    os.makedirs(DEST, exist_ok=True)
    out = os.path.join(DEST, name + '.jpg')
    limit = cfg.get('maxKB', 900) * 1024
    for q in (88, 84, 80, 76, 72, 68, 62, 56, 50):
        buf = io.BytesIO(); sheet.save(buf, 'JPEG', quality=q, optimize=True)
        if buf.tell() <= limit: break
    open(out, 'wb').write(buf.getvalue())
    print('%s: %dx%d, %d kB (q%d)' % (os.path.relpath(out, REPO), sheet.width, sheet.height, buf.tell() // 1024, q))

def main():
    cfg = json.load(open(sys.argv[1]))
    for name in (sys.argv[2:] or cfg.keys()):
        build(name, cfg[name])

if __name__ == '__main__':
    main()
