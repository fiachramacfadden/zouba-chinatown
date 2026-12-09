"""Cycles materials for the baked pilot.

Scanned CC0 sets (already in the repo, logged in CREDITS.md and docs/pipeline/bakedpilot/SOURCES.md) tile in
metres on the 'tile' UV map; paint comes from the per-vertex 'paint' colour; weathering is procedural and
driven by geometry, so it lands where it would on the real wall:

- dirt in corners and recesses: Ambient Occlusion node (outside, 0.25 m)
- wear on edges: Ambient Occlusion node (inside, 2 cm) finds convex arrises; paint is chipped there
- rain streaks: vertical streak noise under each ledge (beam, entablature, sills, top cornice) fading down
  the wall; heights from the unit frame ('lp' attribute, z)
- soot under the eaves: a sheltered band under the top cornice and in the walkway ceiling
- splash-back and algae at the foot of piers and walls
- age: per-unit 'wear' attribute scales everything

All of it is baked to the atlas (albedo, roughness, normal) by bake.py, so none of it is computed in the game.
"""
import os
import bpy

TEX = None  # set by init(repo)


def init(repo):
    global TEX
    TEX = os.path.join(repo, 'public', 'textures', 'pbr')


_img_cache = {}


def img(name, colour=True):
    key = (name, colour)
    if key in _img_cache:
        return _img_cache[key]
    im = bpy.data.images.load(os.path.join(TEX, name), check_existing=True)
    im.colorspace_settings.name = 'sRGB' if colour else 'Non-Color'
    _img_cache[key] = im
    return im


class NB:
    """Tiny node-building helper."""

    def __init__(self, mat):
        self.m = mat
        self.nt = mat.node_tree
        self.n = self.nt.nodes
        self.l = self.nt.links
        self.x = -1200

    def node(self, t, **kw):
        nd = self.n.new(t)
        nd.location = (self.x, 0)
        self.x += 40
        for k, v in kw.items():
            if k.startswith('in_'):
                key = k[3:]
                try:
                    idx = int(key)
                    nd.inputs[idx].default_value = v
                except ValueError:
                    nd.inputs[key].default_value = v
            else:
                setattr(nd, k, v)
        return nd

    def link(self, a, b):
        self.l.new(a, b)

    def math(self, op, a, b=None, c=None, clamp=False):
        if isinstance(c, bool):
            c, clamp = None, c
        nd = self.node('ShaderNodeMath', operation=op, use_clamp=clamp)
        self._in(nd.inputs[0], a)
        if b is not None:
            self._in(nd.inputs[1], b)
        if c is not None:
            self._in(nd.inputs[2], c)
        return nd.outputs[0]

    def _in(self, sock, v):
        if isinstance(v, (int, float)):
            sock.default_value = v
        else:
            self.link(v, sock)

    def mix(self, fac, a, b, blend='MIX'):
        nd = self.node('ShaderNodeMix', data_type='RGBA', blend_type=blend)
        self._in(nd.inputs['Factor'], fac)
        for sock, v in ((nd.inputs[6], a), (nd.inputs[7], b)):
            if isinstance(v, tuple):
                sock.default_value = v + (1.0,) if len(v) == 3 else v
            else:
                self.link(v, sock)
        return nd.outputs[2]

    def attr(self, name, kind='GEOMETRY'):
        nd = self.node('ShaderNodeAttribute', attribute_name=name, attribute_type=kind)
        return nd

    def tex(self, name, colour=True, uv='tile', scale=1.0):
        uvn = self.node('ShaderNodeUVMap', uv_map=uv)
        mp = self.node('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (scale, scale, scale)
        self.link(uvn.outputs[0], mp.inputs[0])
        t = self.node('ShaderNodeTexImage', image=img(name, colour), interpolation='Cubic')
        self.link(mp.outputs[0], t.inputs[0])
        return t

    def sep(self, v):
        nd = self.node('ShaderNodeSeparateXYZ')
        self.link(v, nd.inputs[0])
        return nd

    def ao(self, dist, inside=False, samples=16):
        nd = self.node('ShaderNodeAmbientOcclusion', samples=samples, inside=inside, only_local=False)
        nd.inputs['Distance'].default_value = dist
        return nd.outputs['AO']

    def noise(self, vec, scale, detail=4.0, rough=0.55, dims='3D'):
        nd = self.node('ShaderNodeTexNoise', noise_dimensions=dims)
        nd.inputs['Scale'].default_value = scale
        nd.inputs['Detail'].default_value = detail
        nd.inputs['Roughness'].default_value = rough
        if vec is not None:
            self.link(vec, nd.inputs['Vector'])
        return nd.outputs['Fac']

    def vec_scale(self, v, s):
        nd = self.node('ShaderNodeVectorMath', operation='MULTIPLY')
        self.link(v, nd.inputs[0])
        nd.inputs[1].default_value = s
        return nd.outputs[0]

    def ramp(self, fac, a, b):
        """smoothstep-like remap of fac from [a, b] to [0, 1]."""
        nd = self.node('ShaderNodeMapRange', interpolation_type='SMOOTHSTEP')
        self._in(nd.inputs['Value'], fac)
        nd.inputs['From Min'].default_value = a
        nd.inputs['From Max'].default_value = b
        return nd.outputs[0]


def new_mat(name):
    m = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    m.use_nodes = True
    m.node_tree.nodes.clear()
    nb = NB(m)
    out = nb.node('ShaderNodeOutputMaterial')
    bsdf = nb.node('ShaderNodeBsdfPrincipled')
    nb.link(bsdf.outputs[0], out.inputs[0])
    return m, nb, bsdf, out


def weathering(nb, base, wear_k=1.0, streaks=True, ledges=(3.26, 6.33, 6.76, 9.53), under=None):
    """Darken/discolour a base colour with corner dirt, rain streaks, soot and splash-back.
    Returns (colour socket, dirt factor socket) - dirt also raises roughness."""
    lp = nb.attr('lp').outputs['Vector']
    lps = nb.sep(lp)
    z = lps.outputs['Z']
    wear = nb.attr('wear').outputs['Fac']
    age = nb.math('MULTIPLY_ADD', wear, 0.9, 0.35)
    # dirt in corners
    ao = nb.ao(0.25)
    corner = nb.math('POWER', nb.math('SUBTRACT', 1.0, ao, clamp=True), 1.4)
    dirt = nb.math('MULTIPLY', corner, 0.55)
    # rain streaks under ledges
    if streaks:
        sv = nb.node('ShaderNodeVectorMath', operation='MULTIPLY')
        nb.link(lp, sv.inputs[0])
        sv.inputs[1].default_value = (26.0, 26.0, 0.9)
        st = nb.noise(sv.outputs[0], 1.0, 6.0, 0.62)
        streak = nb.ramp(st, 0.5, 0.72)
        prof = None
        for zl in ledges:
            dzl = nb.math('SUBTRACT', zl, z)  # metres below the ledge
            band = nb.math('MULTIPLY', nb.ramp(dzl, -0.02, 0.05), nb.math('EXPONENT', nb.math('MULTIPLY', dzl, -1.6)))
            prof = band if prof is None else nb.math('MAXIMUM', prof, band)
        sk = nb.math('MULTIPLY', nb.math('MULTIPLY', streak, prof), 0.55)
        dirt = nb.math('ADD', dirt, sk)
        # sheltered soot band right under each ledge (no streak noise: an even grey veil)
        soot = nb.math('MULTIPLY', prof, nb.math('MULTIPLY', nb.math('SUBTRACT', 1.0, ao, clamp=True), 1.2))
        dirt = nb.math('ADD', dirt, nb.math('MULTIPLY', soot, 0.4))
    # splash-back near the paving
    spl = nb.math('MULTIPLY', nb.ramp(z, 0.75, 0.05), nb.math('ADD', 0.35, nb.math('MULTIPLY', nb.noise(nb.vec_scale(lp, (6.0, 6.0, 3.0)), 1.0, 5.0, 0.6), 0.9)))
    dirt = nb.math('ADD', dirt, nb.math('MULTIPLY', spl, 0.45))
    # large mottle
    mot = nb.noise(nb.vec_scale(lp, (1.0, 1.0, 1.0)), 0.9, 3.0, 0.5)
    dirt = nb.math('ADD', dirt, nb.math('MULTIPLY', nb.math('SUBTRACT', mot, 0.45), 0.25))
    dirt = nb.math('MULTIPLY', nb.math('MULTIPLY', dirt, age), wear_k, clamp=True)
    grime = (0.20, 0.19, 0.165)
    col = nb.mix(nb.math('MULTIPLY', dirt, 0.85), base, grime, 'MULTIPLY')
    # greenish algae near the ground on top of the darkening
    alg = nb.math('MULTIPLY', nb.math('MULTIPLY', spl, age), 0.35)
    col = nb.mix(alg, col, (0.16, 0.17, 0.12))
    return col, dirt


def edge_chips(nb, col, under_col, amount=0.6, scale=40.0):
    """Paint chipped off convex arrises, showing the coat underneath."""
    inside = nb.ao(0.02, inside=True, samples=8)
    edge = nb.math('SUBTRACT', 1.0, inside, clamp=True)
    lp = nb.attr('lp').outputs['Vector']
    n = nb.noise(nb.vec_scale(lp, (scale, scale, scale)), 1.0, 6.0, 0.7)
    wear = nb.attr('wear').outputs['Fac']
    m = nb.math('MULTIPLY', nb.ramp(nb.math('ADD', nb.math('MULTIPLY', edge, 1.6), nb.math('MULTIPLY', n, 0.9)), 1.05, 1.25), nb.math('MULTIPLY', wear, amount * 1.6), clamp=True)
    return nb.mix(m, col, under_col), m


def paint_socket(nb):
    return nb.attr('paint').outputs['Color']


def build_all():
    mats = {}

    # ---------------------------------------------------------- plaster (lime render, emulsion paint)
    m, nb, b, _ = new_mat('plaster')
    t = nb.tex('facade_plaster_diff.jpg', True, scale=0.45)
    tl = nb.node('ShaderNodeRGBToBW')
    nb.link(t.outputs[0], tl.inputs[0])
    # scanned luminance around its mean modulates the paint (the scan's own colour is not used)
    var = nb.math('ADD', 0.62, nb.math('MULTIPLY', tl.outputs[0], 0.75))
    base = nb.mix(1.0, paint_socket(nb), var, 'MULTIPLY')
    base, _ = edge_chips(nb, base, (0.74, 0.70, 0.60), 0.5, 22.0)
    col, dirt = weathering(nb, base)
    nb.link(col, b.inputs['Base Color'])
    nb.link(nb.math('ADD', 0.82, nb.math('MULTIPLY', dirt, 0.15), clamp=True), b.inputs['Roughness'])
    nt = nb.tex('facade_plaster_nor_gl.jpg', False, scale=0.45)
    nm = nb.node('ShaderNodeNormalMap', uv_map='tile')
    nm.inputs['Strength'].default_value = 0.8
    nb.link(nt.outputs[0], nm.inputs['Color'])
    bump = nb.node('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.15
    bump.inputs['Distance'].default_value = 0.002
    nb.link(nb.noise(nb.vec_scale(nb.attr('lp').outputs['Vector'], (60.0, 60.0, 60.0)), 1.0, 8.0, 0.7), bump.inputs['Height'])
    nb.link(nm.outputs[0], bump.inputs['Normal'])
    nb.link(bump.outputs[0], b.inputs['Normal'])
    mats['plaster'] = m

    # ---------------------------------------------------------- trim (mouldings: the same render, more wear)
    m, nb, b, _ = new_mat('trim')
    t = nb.tex('civ_render_diff.jpg', True, scale=0.7)
    tl = nb.node('ShaderNodeRGBToBW')
    nb.link(t.outputs[0], tl.inputs[0])
    var = nb.math('ADD', 0.55, nb.math('MULTIPLY', tl.outputs[0], 0.7))
    base = nb.mix(1.0, paint_socket(nb), var, 'MULTIPLY')
    base, _ = edge_chips(nb, base, (0.70, 0.66, 0.56), 0.9, 30.0)
    col, dirt = weathering(nb, base, 1.15)
    nb.link(col, b.inputs['Base Color'])
    nb.link(nb.math('ADD', 0.78, nb.math('MULTIPLY', dirt, 0.18), clamp=True), b.inputs['Roughness'])
    nt = nb.tex('civ_render_nor.jpg', False, scale=0.7)
    nm = nb.node('ShaderNodeNormalMap', uv_map='tile')
    nm.inputs['Strength'].default_value = 0.6
    nb.link(nt.outputs[0], nm.inputs['Color'])
    nb.link(nm.outputs[0], b.inputs['Normal'])
    mats['trim'] = m

    # ---------------------------------------------------------- painted timber (shutters, frames, joists)
    m, nb, b, _ = new_mat('timber')
    t = nb.tex('tpl_timber_diff.jpg', True, scale=1.6)
    tl = nb.node('ShaderNodeRGBToBW')
    nb.link(t.outputs[0], tl.inputs[0])
    var = nb.math('ADD', 0.75, nb.math('MULTIPLY', tl.outputs[0], 0.45))
    base = nb.mix(1.0, paint_socket(nb), var, 'MULTIPLY')
    bare = nb.mix(0.6, t.outputs[0], (0.42, 0.40, 0.36))
    base, chip = edge_chips(nb, base, bare, 1.0, 55.0)
    col, dirt = weathering(nb, base, 0.8, streaks=False)
    nb.link(col, b.inputs['Base Color'])
    nb.link(nb.math('ADD', 0.5, nb.math('ADD', nb.math('MULTIPLY', chip, 0.3), nb.math('MULTIPLY', dirt, 0.2)), clamp=True), b.inputs['Roughness'])
    nt = nb.tex('tpl_timber_nor.jpg', False, scale=1.6)
    nm = nb.node('ShaderNodeNormalMap', uv_map='tile')
    nm.inputs['Strength'].default_value = 0.5
    nb.link(nt.outputs[0], nm.inputs['Color'])
    nb.link(nm.outputs[0], b.inputs['Normal'])
    mats['timber'] = m

    # ---------------------------------------------------------- glass (the bake sees a dark, glossy pane)
    m, nb, b, _ = new_mat('glass')
    b.inputs['Base Color'].default_value = (0.035, 0.04, 0.042, 1)
    b.inputs['Roughness'].default_value = 0.08
    b.inputs['Specular IOR Level'].default_value = 0.5
    mats['glass'] = m

    # ---------------------------------------------------------- clay roof tiles
    m, nb, b, _ = new_mat('clay')
    t = nb.tex('clay_roof_diff.jpg', True, scale=0.5)
    tl = nb.node('ShaderNodeRGBToBW')
    nb.link(t.outputs[0], tl.inputs[0])
    base = nb.mix(1.0, paint_socket(nb), nb.math('ADD', 0.5, nb.math('MULTIPLY', tl.outputs[0], 0.9)), 'MULTIPLY')
    lp = nb.attr('lp').outputs['Vector']
    blk = nb.ramp(nb.noise(nb.vec_scale(lp, (3.0, 0.6, 3.0)), 1.0, 5.0, 0.6), 0.45, 0.75)
    base = nb.mix(nb.math('MULTIPLY', blk, 0.65), base, (0.07, 0.065, 0.055))
    ao = nb.ao(0.1)
    base = nb.mix(nb.math('MULTIPLY', nb.math('SUBTRACT', 1.0, ao), 0.7), base, (0.05, 0.045, 0.04))
    nb.link(base, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.85
    nt = nb.tex('clay_roof_nor_gl.jpg', False, scale=0.5)
    nm = nb.node('ShaderNodeNormalMap', uv_map='tile')
    nm.inputs['Strength'].default_value = 0.5
    nb.link(nt.outputs[0], nm.inputs['Color'])
    nb.link(nm.outputs[0], b.inputs['Normal'])
    mats['clay'] = m

    # ---------------------------------------------------------- painted metal (gutter, downpipe, brackets)
    m, nb, b, _ = new_mat('metal')
    base = paint_socket(nb)
    lp = nb.attr('lp').outputs['Vector']
    rust = nb.ramp(nb.noise(nb.vec_scale(lp, (8.0, 8.0, 2.0)), 1.0, 6.0, 0.6), 0.6, 0.75)
    base = nb.mix(nb.math('MULTIPLY', rust, 0.6), base, (0.25, 0.13, 0.07))
    col, dirt = weathering(nb, base, 0.7, streaks=False)
    nb.link(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.45
    mats['metal'] = m

    # ---------------------------------------------------------- walkway floor tiles (quarry tiles, grout)
    m, nb, b, _ = new_mat('floor_tile')
    uvn = nb.node('ShaderNodeUVMap', uv_map='tile')
    br = nb.node('ShaderNodeTexBrick', offset=0.0, squash=1.0)
    br.inputs['Scale'].default_value = 1.0
    br.inputs['Mortar Size'].default_value = 0.006
    br.inputs['Mortar Smooth'].default_value = 0.3
    br.inputs['Brick Width'].default_value = 0.3
    br.inputs['Row Height'].default_value = 0.3
    br.inputs['Bias'].default_value = 0.0
    nb.link(uvn.outputs[0], br.inputs['Vector'])
    pc = paint_socket(nb)
    br_c1 = nb.mix(0.0, pc, pc)
    nb.link(br_c1, br.inputs['Color1'])
    nb.link(nb.mix(0.12, pc, (0.05, 0.04, 0.035)), br.inputs['Color2'])
    br.inputs['Mortar'].default_value = (0.30, 0.29, 0.27, 1)
    t = nb.tex('tpl_terracotta_diff.jpg', True, scale=1.0)
    tl = nb.node('ShaderNodeRGBToBW')
    nb.link(t.outputs[0], tl.inputs[0])
    base = nb.mix(1.0, br.outputs['Color'], nb.math('ADD', 0.6, nb.math('MULTIPLY', tl.outputs[0], 0.8)), 'MULTIPLY')
    ao = nb.ao(0.35)
    worn = nb.noise(nb.vec_scale(nb.attr('lp').outputs['Vector'], (1.5, 1.5, 1.5)), 1.0, 4.0, 0.5)
    base = nb.mix(nb.math('MULTIPLY', nb.math('SUBTRACT', 1.0, ao, clamp=True), 0.9), base, (0.08, 0.07, 0.06))
    base = nb.mix(nb.math('MULTIPLY', nb.ramp(worn, 0.45, 0.7), 0.25), base, (0.55, 0.5, 0.45))
    nb.link(base, b.inputs['Base Color'])
    nb.link(nb.math('ADD', 0.45, nb.math('MULTIPLY', br.outputs['Fac'], 0.4)), b.inputs['Roughness'])
    bump = nb.node('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.6
    bump.inputs['Distance'].default_value = 0.003
    nb.link(br.outputs['Fac'], bump.inputs['Height'])
    nb.link(bump.outputs[0], b.inputs['Normal'])
    mats['floor_tile'] = m

    # ---------------------------------------------------------- granite kerbs and steps
    m, nb, b, _ = new_mat('granite')
    t = nb.tex('tpl_granite_diff.jpg', True, scale=1.2)
    base = nb.mix(0.55, t.outputs[0], paint_socket(nb))
    col, dirt = weathering(nb, base, 0.6, streaks=False)
    nb.link(col, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.6
    nt = nb.tex('tpl_granite_nor.jpg', False, scale=1.2)
    nm = nb.node('ShaderNodeNormalMap', uv_map='tile')
    nb.link(nt.outputs[0], nm.inputs['Color'])
    nb.link(nm.outputs[0], b.inputs['Normal'])
    mats['granite'] = m

    # ---------------------------------------------------------- simple painted surfaces
    for name, rough in (('interior', 0.9), ('sign', 0.35), ('stock', 0.55), ('shopfront', 0.6)):
        m, nb, b, _ = new_mat(name)
        base = paint_socket(nb)
        if name == 'interior':
            ao = nb.ao(0.6)
            base = nb.mix(nb.math('MULTIPLY', nb.math('SUBTRACT', 1.0, ao, clamp=True), 0.8), base, (0.05, 0.045, 0.04))
        nb.link(base, b.inputs['Base Color'])
        b.inputs['Roughness'].default_value = rough
        mats[name] = m

    # ---------------------------------------------------------- glowing tube lights (emission only)
    m, nb, b, _ = new_mat('glow')
    b.inputs['Base Color'].default_value = (0.9, 0.9, 0.9, 1)
    b.inputs['Emission Color'].default_value = (1.0, 0.97, 0.92, 1)
    b.inputs['Emission Strength'].default_value = 6.0
    mats['glow'] = m

    # ---------------------------------------------------------- street pavers (grey concrete herringbone)
    m, nb, b, _ = new_mat('paving')
    uvn = nb.node('ShaderNodeUVMap', uv_map='tile')
    # rotate 45 degrees and scale to the 3.5 m repeat of the scan (as streetscape.ts does)
    mp = nb.node('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = (0, 0, 0.7853982)
    mp.inputs['Scale'].default_value = (1 / 3.5, 1 / 3.5, 1)
    nb.link(uvn.outputs[0], mp.inputs[0])
    # grey half of the atlas: u in [0, 0.5)
    sx = nb.node('ShaderNodeSeparateXYZ')
    nb.link(mp.outputs[0], sx.inputs[0])
    fu = nb.math('MULTIPLY', nb.math('FRACT', sx.outputs['X']), 0.5)
    fv = nb.math('FRACT', sx.outputs['Y'])
    cv = nb.node('ShaderNodeCombineXYZ')
    nb.link(fu, cv.inputs[0])
    nb.link(fv, cv.inputs[1])
    tc = nb.node('ShaderNodeTexImage', image=img('pave_atlas_diff.jpg', True), interpolation='Cubic', extension='EXTEND')
    nb.link(cv.outputs[0], tc.inputs[0])
    tn = nb.node('ShaderNodeTexImage', image=img('pave_atlas_nr.jpg', False), interpolation='Cubic', extension='EXTEND')
    nb.link(cv.outputs[0], tn.inputs[0])
    # paveGrey(c) = max(0.185 + (c - 0.185) * 1.7, 0.02) * (1.66, 1.6, 1.5) (streetscape.ts)
    c1 = nb.node('ShaderNodeVectorMath', operation='SUBTRACT')
    nb.link(tc.outputs[0], c1.inputs[0])
    c1.inputs[1].default_value = (0.185, 0.185, 0.185)
    c2 = nb.node('ShaderNodeVectorMath', operation='MULTIPLY_ADD')
    nb.link(c1.outputs[0], c2.inputs[0])
    c2.inputs[1].default_value = (1.7, 1.7, 1.7)
    c2.inputs[2].default_value = (0.185, 0.185, 0.185)
    c3 = nb.node('ShaderNodeVectorMath', operation='MAXIMUM')
    nb.link(c2.outputs[0], c3.inputs[0])
    c3.inputs[1].default_value = (0.02, 0.02, 0.02)
    c4 = nb.node('ShaderNodeVectorMath', operation='MULTIPLY')
    nb.link(c3.outputs[0], c4.inputs[0])
    c4.inputs[1].default_value = (1.66, 1.6, 1.5)
    base = c4.outputs[0]
    lp = nb.attr('lp').outputs['Vector']
    # traffic polish down the middle, dirt at the edges and kiosk feet (from occlusion), gum and stains
    ao = nb.ao(0.5)
    base = nb.mix(nb.math('MULTIPLY', nb.math('SUBTRACT', 1.0, ao, clamp=True), 0.9), base, (0.09, 0.085, 0.08))
    stains = nb.ramp(nb.noise(nb.vec_scale(lp, (0.8, 0.8, 0.8)), 1.0, 4.0, 0.55), 0.5, 0.7)
    base = nb.mix(nb.math('MULTIPLY', stains, 0.3), base, (0.16, 0.15, 0.14))
    vor = nb.node('ShaderNodeTexVoronoi', feature='F1')
    vor.inputs['Scale'].default_value = 9.0
    vor.inputs['Randomness'].default_value = 1.0
    nb.link(nb.vec_scale(lp, (1.0, 1.0, 1.0)), vor.inputs['Vector'])
    gum = nb.math('MULTIPLY', nb.ramp(vor.outputs['Distance'], 0.035, 0.015), nb.ramp(nb.noise(nb.vec_scale(lp, (3.1, 3.1, 3.1)), 1.0, 2.0, 0.5), 0.55, 0.65))
    base = nb.mix(nb.math('MULTIPLY', gum, 0.8), base, (0.07, 0.068, 0.066))
    nb.link(base, b.inputs['Base Color'])
    rsep = nb.node('ShaderNodeSeparateColor')
    nb.link(tn.outputs[0], rsep.inputs[0])
    nb.link(nb.math('ADD', nb.math('MULTIPLY', rsep.outputs['Blue'], 0.6), 0.35), b.inputs['Roughness'])
    # normal from the packed XY
    nmix = nb.node('ShaderNodeCombineColor')
    nb.link(rsep.outputs['Red'], nmix.inputs[0])
    nb.link(rsep.outputs['Green'], nmix.inputs[1])
    nmix.inputs[2].default_value = 1.0
    nm = nb.node('ShaderNodeNormalMap', uv_map='tile')
    nm.inputs['Strength'].default_value = 1.0
    nb.link(nmix.outputs[0], nm.inputs['Color'])
    nb.link(nm.outputs[0], b.inputs['Normal'])
    mats['paving'] = m

    # ---------------------------------------------------------- drain gratings and covers (galvanised steel)
    m, nb, b, _ = new_mat('grating')
    uvn = nb.node('ShaderNodeUVMap', uv_map='tile')
    wv = nb.node('ShaderNodeTexWave', wave_type='BANDS', bands_direction='X')
    wv.inputs['Scale'].default_value = 1.0
    nb.link(nb.vec_scale(uvn.outputs[0], (1 / 0.032 / 3.14159 * 3.14159, 1.0, 1.0)), wv.inputs['Vector'])
    slot = nb.ramp(wv.outputs['Fac'], 0.55, 0.7)
    base = nb.mix(slot, (0.32, 0.32, 0.31), (0.015, 0.014, 0.013))
    lp = nb.attr('lp').outputs['Vector']
    base = nb.mix(nb.math('MULTIPLY', nb.ramp(nb.noise(nb.vec_scale(lp, (5.0, 5.0, 5.0)), 1.0, 4.0, 0.6), 0.45, 0.7), 0.6), base, (0.12, 0.09, 0.06))
    nb.link(base, b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.5
    b.inputs['Metallic'].default_value = 0.0
    bump = nb.node('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 1.0
    bump.inputs['Distance'].default_value = 0.01
    nb.link(nb.math('SUBTRACT', 1.0, slot), bump.inputs['Height'])
    nb.link(bump.outputs[0], b.inputs['Normal'])
    mats['grating'] = m

    # ---------------------------------------------------------- kiosk proxies (bake only: occluders)
    m, nb, b, _ = new_mat('proxy')
    b.inputs['Base Color'].default_value = (0.35, 0.35, 0.34, 1)
    b.inputs['Roughness'].default_value = 0.8
    mats['proxy'] = m
    return mats
