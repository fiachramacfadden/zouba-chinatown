"""Frame-match sheets (JPG, under 2000 px wide) and the scoreboard."""
import json
import os
from PIL import Image, ImageDraw, ImageFont

import fmlib as L
import camera as C

ASSESS = os.path.join(L.HERE, 'assessments.json')
SHEET_W = 1920
BG = (24, 24, 26)
FG = (235, 235, 235)
DIM = (160, 160, 165)
TAGS = ['buildings', 'ground', 'people', 'vehicles', 'signs', 'lighting', 'camera', 'clutter']


def font(size, bold=False):
    for p in ([os.environ.get('ZB_SHEET_FONT')] if os.environ.get('ZB_SHEET_FONT') else []) + [
        '/usr/share/fonts/truetype/dejavu/DejaVuSans%s.ttf' % ('-Bold' if bold else ''),
        '/System/Library/Fonts/Helvetica.ttc',
    ]:
        try:
            return ImageFont.truetype(p, size)
        except OSError:
            pass
    return ImageFont.load_default()


def load_assessments():
    return json.load(open(ASSESS)) if os.path.exists(ASSESS) else {}


def _fit(im, w):
    return im.resize((w, round(im.size[1] * w / im.size[0])), Image.LANCZOS)


def _wrap(d, text, f, width):
    words, lines, cur = text.split(), [], ''
    for w in words:
        t = (cur + ' ' + w).strip()
        if d.textlength(t, font=f) > width and cur:
            lines.append(cur)
            cur = w
        else:
            cur = t
    if cur:
        lines.append(cur)
    return lines


def _cam_line(rec):
    c = rec.get('cam')
    if not c:
        return 'camera: not solved'
    s = f"camera x {c['x']:.1f} z {c['z']:.1f} h {c['h']:.2f} m, heading {c['yaw'] % 360:.1f}, pitch {c['pitch']:.1f}, roll {c['roll']:.1f}, {rec.get('f35', '?')} mm eq."
    if rec.get('sky_iou_after') is not None:
        s += f"  sky IoU {rec['sky_iou_before']:.2f} -> {rec['sky_iou_after']:.2f}"
    return s


def _numbers_block(d, x, y, nums, cols, f, fb):
    """Region table: one row per region, one column group per image."""
    hdr = ['region'] + [f'{c}: L  spread  sat' for c in cols]
    cw = [130] + [300] * len(cols)
    xx = x
    for h, w in zip(hdr, cw):
        d.text((xx, y), h, font=fb, fill=FG)
        xx += w
    y += 24
    for reg in ['top', 'middle', 'bottom', 'frame']:
        xx = x
        d.text((xx, y), reg, font=f, fill=DIM)
        xx += cw[0]
        for c, w in zip(cols, cw[1:]):
            s = nums.get(c, {}).get('regions', {}).get(reg)
            if s:
                r, g, b = [int(v) for v in s['rgb']]
                d.rectangle([xx, y + 2, xx + 16, y + 16], fill=(r, g, b), outline=(90, 90, 90))
                ref = nums['reference']['regions'][reg]
                delta = '' if c == 'reference' else f" ({s['L'] - ref['L']:+.0f})"
                d.text((xx + 22, y), f"{s['L']:.0f}{delta}  {s['spread']:.0f}  {s['sat']:.2f}", font=f, fill=FG)
            xx += w
        y += 22
    return y


def frame_sheet(vp, camrec, nums, assess):
    ref = L.ref_image(vp)
    W, H = L.frame_size(vp, 1280)
    ref = ref.resize((W, H), Image.LANCZOS)
    rp = os.path.join(L.WORK, 'renders', f"{vp['id']}__game.png")
    game = Image.open(rp).convert('RGB') if os.path.exists(rp) else Image.new('RGB', (W, H), (60, 0, 0))
    pw = (SHEET_W - 30) // 2
    a, b = _fit(ref, pw), _fit(game, pw)
    if a.size[1] > 900:  # portrait frames: keep the sheet a sensible height
        a, b = a.resize((round(a.size[0] * 900 / a.size[1]), 900)), b.resize((round(b.size[0] * 900 / b.size[1]), 900))
    f, fb, ft = font(17), font(17, True), font(24, True)
    notes = []
    if assess:
        notes.append(f"Could a stranger mistake the game frame for a real photo of the place? {assess.get('score', '?')}/10")
        for i, g in enumerate(assess.get('gaps', [])[:5], 1):
            notes.append(f"{i}. [{g['area']}] {g['text']}")
        if assess.get('note'):
            notes.append(assess['note'])
    dummy = ImageDraw.Draw(Image.new('RGB', (10, 10)))
    note_lines = sum((_wrap(dummy, n, f, SHEET_W - 40) for n in notes), [])
    Ht = 120 + max(a.size[1], b.size[1]) + 30 + 24 + 22 * 4 + 20 + 22 * len(note_lines) + 30
    sh = Image.new('RGB', (SHEET_W, Ht), BG)
    d = ImageDraw.Draw(sh)
    d.text((10, 8), f"{vp['id']}  -  {vp['where']}", font=ft, fill=FG)
    d.text((10, 42), f"Reference: {os.path.basename(vp['photo'])}, {vp['date']}, {vp['licence']}, {vp['author']} (look-only crop)", font=f, fill=DIM)
    d.text((10, 64), f"Game: light {vp['light']}, weather {vp.get('weather', '-')}{' wet' if vp.get('wet') else ''}, season {vp.get('season', 'baseline')}, tier medium, photo camera off.  {_cam_line(camrec)}", font=f, fill=DIM)
    d.text((10, 90), 'REAL PHOTO', font=fb, fill=(120, 200, 255))
    d.text((20 + pw, 90), 'GAME FRAME (same camera, time and weather)', font=fb, fill=(255, 180, 90))
    y0 = 116
    sh.paste(a, (10, y0))
    sh.paste(b, (20 + pw, y0))
    y = y0 + max(a.size[1], b.size[1]) + 14
    y = _numbers_block(d, 10, y, nums, ['reference', 'game'], f, fb)
    d.text((10, y + 2), 'L = mean luma 0-255 (delta to the photo), spread = p95 - p5 luma, sat = mean saturation; swatch = mean colour. Game frames measured after a JPEG q88 re-encode like the references.', font=font(14), fill=DIM)
    y += 26
    for line in note_lines:
        d.text((10, y), line, font=f, fill=FG)
        y += 22
    sh = sh.crop((0, 0, SHEET_W, y + 12))
    sh.save(os.path.join(L.SHEETS, f"{vp['id']}.jpg"), quality=84, optimize=True)


def camera_sheet(vp, nums):
    ref = L.ref_image(vp)
    W, H = L.frame_size(vp, 1280)
    ref = ref.resize((W, H), Image.LANCZOS)
    d0 = os.path.join(L.WORK, 'renders')
    ims = [ref] + [Image.open(os.path.join(d0, f"{vp['id']}__{v}.png")).convert('RGB') if os.path.exists(os.path.join(d0, f"{vp['id']}__{v}.png")) else Image.new('RGB', (W, H)) for v in ('game', 'photocam')]
    pw = (SHEET_W - 40) // 3
    ims = [_fit(i, pw) for i in ims]
    if ims[0].size[1] > 760:
        ims = [i.resize((round(i.size[0] * 760 / i.size[1]), 760)) for i in ims]
    # 1:1 crops (200 px) from the frame centre-right, to show grain, sharpening and CA at pixel scale
    crops = []
    for i, src in enumerate([ref] + [Image.open(os.path.join(d0, f"{vp['id']}__{v}.png")).convert('RGB') if os.path.exists(os.path.join(d0, f"{vp['id']}__{v}.png")) else Image.new('RGB', (W, H)) for v in ('game', 'photocam')]):
        cx, cy = int(W * 0.78), int(H * 0.3)
        crops.append(src.crop((cx - 100, cy - 100, cx + 100, cy + 100)).resize((300, 300), Image.NEAREST))
    f, fb, ft = font(16), font(16, True), font(24, True)
    rows = [
        ('noise sigma @ luma 0.35/0.55', lambda s: f"{s['noise'].get(0.35, s['noise'].get('0.35', '-'))} / {s['noise'].get(0.55, s['noise'].get('0.55', '-'))}"),
        ('grain ratio (hi/mid freq)', lambda s: s['grain_ratio']),
        ('clipped share', lambda s: s['highlights']['clipped']),
        ('highlight sat / mid sat', lambda s: f"{s['highlights']['sat_hi']} / {s['highlights']['sat_mid']}"),
        ('edge/centre luma (vignette)', lambda s: round(s['vignette_edge_ratio'], 3) if s['vignette_edge_ratio'] else '-'),
        ('lateral CA at corner (px)', lambda s: s['ca_px']),
        ('neutral cast r/g, b/g', lambda s: s['neutral_rb']),
        ('frame L / spread / sat', lambda s: f"{s['regions']['frame']['L']} / {s['regions']['frame']['spread']} / {s['regions']['frame']['sat']}"),
    ]
    Ht = 110 + ims[0].size[1] + 20 + 300 + 20 + 24 * (len(rows) + 1) + 60
    sh = Image.new('RGB', (SHEET_W, Ht), BG)
    d = ImageDraw.Draw(sh)
    d.text((10, 8), f"Photo camera before/after - {vp['id']}", font=ft, fill=FG)
    d.text((10, 42), f"{vp['where']}.  Reference {os.path.basename(vp['photo'])} ({vp['date']}, {vp['licence']}).", font=f, fill=DIM)
    labels = ['REAL PHOTO', 'GAME, photo camera OFF', 'GAME, photo camera ON (stills)']
    for i, (im, lab) in enumerate(zip(ims, labels)):
        x = 10 + i * (pw + 10)
        d.text((x, 76), lab, font=fb, fill=[(120, 200, 255), (255, 180, 90), (140, 230, 140)][i])
        sh.paste(im, (x, 100))
    y = 100 + ims[0].size[1] + 12
    d.text((10, y), '200 px crops at 1.5x (nearest neighbour): grain, sharpening halo, aberration', font=f, fill=DIM)
    y += 22
    for i, c in enumerate(crops):
        sh.paste(c, (10 + i * (pw + 10), y))
    y += 312
    cols = [('reference', 'photo'), ('game', 'game (off)'), ('photocam', 'game (camera on)')]
    d.text((10, y), 'measure', font=fb, fill=FG)
    for j, (_, lab) in enumerate(cols):
        d.text((420 + j * 480, y), lab, font=fb, fill=FG)
    y += 24
    for name, fn in rows:
        d.text((10, y), name, font=f, fill=DIM)
        for j, (k, _) in enumerate(cols):
            s = nums.get(k)
            try:
                v = fn(s) if s else '-'
            except Exception:
                v = '-'
            d.text((420 + j * 480, y), str(v), font=f, fill=FG)
        y += 24
    sh = sh.crop((0, 0, SHEET_W, y + 10))
    sh.save(os.path.join(L.SHEETS, f"camera_{vp['id']}.jpg"), quality=86, optimize=True)


def scoreboard(vps, cams, assess):
    p = os.path.join(L.WORK, 'numbers.json')
    nums = json.load(open(p)) if os.path.exists(p) else {}
    lines = [
        '# Frame-match scoreboard',
        '',
        'Each row is one dated reference photograph and the game rendered at the solved camera, light, weather and',
        'season (tier medium, photo camera off unless stated). The score answers one question for the WHOLE frame:',
        '**could a stranger shown the game frame mistake it for a real photo or Street View of the place?**',
        '0 = obviously a game, 5 = reads as a good game, 8 = fools a casual glance, 10 = cannot be told apart.',
        'Scores are a person\'s judgement from the sheets, not a metric; the numbers beside them are measured.',
        '',
        'Rerun everything: `tools/framematch/run.sh` (see `tools/framematch/README.md`). Sheets: `docs/framematch/sheets/`.',
        '',
        '| Viewpoint | Light | Score | dL frame | Camera solve | Worst gap |',
        '|---|---|---|---|---|---|',
    ]
    tally = {}
    for vp in vps:
        a = assess.get(vp['id'], {})
        n = nums.get(vp['id'], {})
        dl = '-'
        if n.get('game') and n.get('reference'):
            dl = f"{n['game']['regions']['frame']['L'] - n['reference']['regions']['frame']['L']:+.0f}"
        c = cams.get(vp['id'], {})
        solve = 'by hand' if vp.get('refine') != 'sky' else (f"sky IoU {c.get('sky_iou_after', '-')}" if c else '-')
        g0 = a.get('gaps', [{}])[0] if a.get('gaps') else {}
        lines.append(f"| [{vp['id']}](sheets/{vp['id']}.jpg) | {vp['light']}{' wet' if vp.get('wet') else ''}{', ' + vp['season'] if vp.get('season') not in (None, 'baseline') else ''} | {a.get('score', '-')} | {dl} | {solve} | {('[' + g0['area'] + '] ' + g0['text']) if g0 else '-'} |")
        for g in a.get('gaps', []):
            tally[g['area']] = tally.get(g['area'], 0) + 1
    scores = [assess[v['id']]['score'] for v in vps if v['id'] in assess and isinstance(assess[v['id']].get('score'), (int, float))]
    if scores:
        lines += ['', f"Mean score {sum(scores) / len(scores):.1f} / 10 over {len(scores)} viewpoints; best {max(scores)}, worst {min(scores)}."]
    if tally:
        lines += ['', 'Gaps by owning area (count of top-5 gaps across all viewpoints): ' + ', '.join(f'{k} {v}' for k, v in sorted(tally.items(), key=lambda kv: -kv[1])) + '.']
    summary = os.path.join(L.HERE, 'summary.md')  # the person-written reading of the board (update with the scores)
    if os.path.exists(summary):
        lines += ['', open(summary).read().rstrip()]
    lines += ['', '## Per viewpoint: the five worst gaps', '']
    for vp in vps:
        a = assess.get(vp['id'], {})
        lines.append(f"### {vp['id']}: {a.get('score', '-')}/10")
        lines.append('')
        lines.append(f"{vp['where']}. Reference: `{os.path.basename(vp['photo'])}` ({vp['date']}, {vp['licence']}). "
                     f"Light {vp['light']}, weather {vp.get('weather', '-')}{', wet' if vp.get('wet') else ''}, season {vp.get('season', 'baseline')}.")
        c = cams.get(vp['id'], {})
        if c.get('cam'):
            lines.append(f"Camera: {_cam_line(c)}.")
        if vp.get('note'):
            lines.append(f"Note: {vp['note']}.")
        lines.append('')
        for i, g in enumerate(a.get('gaps', [])[:5], 1):
            lines.append(f"{i}. **{g['area']}**: {g['text']}")
        if a.get('note'):
            lines += ['', a['note']]
        if a.get('photocam'):
            lines += ['', f"With the photo camera on: {a['photocam']}"]
        lines.append('')
    with open(os.path.join(L.REPO, 'docs', 'framematch', 'SCOREBOARD.md'), 'w') as fh:
        fh.write('\n'.join(lines).rstrip() + '\n')
