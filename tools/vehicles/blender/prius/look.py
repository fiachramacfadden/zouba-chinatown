"""Materials, world and render settings for the Prius (Cycles reference and the bake/export materials).

Car paint: ComfortDelGro blue base with fine metallic flake under a clear coat with orange peel. In Cycles the
flake and peel are procedural; for the game they are baked into small tiling normal maps (bake.py)."""
import math
import bpy

PAINT_BLUE = (0.0, 0.066, 0.63)  # linear; sRGB ~ #0049d0, the value the owner's livery uses


def _nodes(mat):
    mat.use_nodes = True
    nt = mat.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    nt.links.new(bsdf.outputs[0], out.inputs[0])
    return nt, bsdf, out


def principled(name, color, rough=0.5, metal=0.0, coat=0.0, coat_rough=0.03, alpha=1.0, transmission=0.0, ior=1.5, emission=None, estr=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    nt, b, _ = _nodes(m)
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = coat_rough
    b.inputs['IOR'].default_value = ior
    b.inputs['Transmission Weight'].default_value = transmission
    b.inputs['Alpha'].default_value = alpha
    if emission:
        b.inputs['Emission Color'].default_value = (*emission, 1)
        b.inputs['Emission Strength'].default_value = estr
    if alpha < 1:
        m.surface_render_method = 'BLENDED'
    return m


def paint_material(name='paint', color=PAINT_BLUE, dirt=False):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    nt, b, _ = _nodes(m)
    L = nt.links
    b.inputs['Base Color'].default_value = (*color, 1)
    b.inputs['Metallic'].default_value = 0.5
    b.inputs['Roughness'].default_value = 0.3
    b.inputs['Coat Weight'].default_value = 1.0
    b.inputs['Coat Roughness'].default_value = 0.025
    b.inputs['Coat IOR'].default_value = 1.5
    tc = nt.nodes.new('ShaderNodeTexCoord')
    # metallic flake: tiny Voronoi cells tilting the base layer's normal
    vor = nt.nodes.new('ShaderNodeTexVoronoi'); vor.voronoi_dimensions = '3D'; vor.feature = 'F1'
    vor.inputs['Scale'].default_value = 9000.0
    L.new(tc.outputs['Object'], vor.inputs['Vector'])
    sep = nt.nodes.new('ShaderNodeMapRange'); sep.data_type = 'FLOAT_VECTOR'
    sep.inputs[9].default_value = (-0.12, -0.12, -0.12); sep.inputs[10].default_value = (0.12, 0.12, 0.12)
    L.new(vor.outputs['Color'], sep.inputs[6])
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    add = nt.nodes.new('ShaderNodeVectorMath'); add.operation = 'ADD'
    L.new(geo.outputs['Normal'], add.inputs[0]); L.new(sep.outputs[1], add.inputs[1])
    nrm = nt.nodes.new('ShaderNodeVectorMath'); nrm.operation = 'NORMALIZE'
    L.new(add.outputs[0], nrm.inputs[0]); L.new(nrm.outputs[0], b.inputs['Normal'])
    # orange peel: soft long-wave noise in the clear coat only
    noi = nt.nodes.new('ShaderNodeTexNoise'); noi.inputs['Scale'].default_value = 260.0; noi.inputs['Detail'].default_value = 2.0
    L.new(tc.outputs['Object'], noi.inputs['Vector'])
    bump = nt.nodes.new('ShaderNodeBump'); bump.inputs['Strength'].default_value = 0.035; bump.inputs['Distance'].default_value = 0.0004
    L.new(noi.outputs['Fac'], bump.inputs['Height']); L.new(bump.outputs[0], b.inputs['Coat Normal'])
    if dirt:
        _road_dirt(nt, b, color)
    return m


def _road_dirt(nt, b, color):
    """Road film low on the body: a grey-brown haze rising from the sills and bumpers, streaked by noise."""
    L = nt.links
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ'); L.new(geo.outputs['Position'], sep.inputs[0])
    ramp = nt.nodes.new('ShaderNodeMapRange'); ramp.inputs['From Min'].default_value = 0.42; ramp.inputs['From Max'].default_value = 0.12
    L.new(sep.outputs['Z'], ramp.inputs['Value'])
    noi = nt.nodes.new('ShaderNodeTexNoise'); noi.inputs['Scale'].default_value = 18; noi.inputs['Detail'].default_value = 8
    mul = nt.nodes.new('ShaderNodeMath'); mul.operation = 'MULTIPLY'
    L.new(ramp.outputs[0], mul.inputs[0]); L.new(noi.outputs['Fac'], mul.inputs[1])
    pw = nt.nodes.new('ShaderNodeMath'); pw.operation = 'MULTIPLY'; pw.inputs[1].default_value = 0.9
    L.new(mul.outputs[0], pw.inputs[0])
    mix = nt.nodes.new('ShaderNodeMix'); mix.data_type = 'RGBA'
    mix.inputs['A'].default_value = (*color, 1); mix.inputs['B'].default_value = (0.11, 0.1, 0.085, 1)
    L.new(pw.outputs[0], mix.inputs['Factor']); L.new(mix.outputs['Result'], b.inputs['Base Color'])
    rr = nt.nodes.new('ShaderNodeMapRange'); rr.inputs['To Min'].default_value = 0.025; rr.inputs['To Max'].default_value = 0.35
    L.new(pw.outputs[0], rr.inputs['Value']); L.new(rr.outputs[0], b.inputs['Coat Roughness'])


def world_hdri(path, strength=1.0, rot_deg=0.0, sun=True, sun_strength=4.0, sun_dir=(35.0, 0.0, 130.0), bg=None):
    w = bpy.data.worlds.new('world')
    bpy.context.scene.world = w
    w.use_nodes = True
    nt = w.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputWorld')
    env = nt.nodes.new('ShaderNodeTexEnvironment'); env.image = bpy.data.images.load(path, check_existing=True)
    tc = nt.nodes.new('ShaderNodeTexCoord'); mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = (0, 0, math.radians(rot_deg))
    nt.links.new(tc.outputs['Generated'], mp.inputs['Vector']); nt.links.new(mp.outputs[0], env.inputs[0])
    bgn = nt.nodes.new('ShaderNodeBackground'); bgn.inputs['Strength'].default_value = strength
    nt.links.new(env.outputs[0], bgn.inputs[0])
    nt.links.new(bgn.outputs[0], out.inputs[0])
    if sun:
        ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = sun_strength; ld.angle = math.radians(0.53); ld.color = (1.0, 0.96, 0.9)
        so = bpy.data.objects.new('sun', ld); bpy.context.scene.collection.objects.link(so)
        so.rotation_euler = tuple(math.radians(a) for a in sun_dir)
    return w


def cycles(s, w, h, samples=64, denoise=True, transparent=False):
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = denoise
    s.cycles.max_bounces = 8
    s.cycles.glossy_bounces = 4
    s.cycles.transparent_max_bounces = 8
    s.render.resolution_x, s.render.resolution_y = w, h
    s.render.resolution_percentage = 100
    s.render.film_transparent = transparent
    s.view_settings.view_transform = 'AgX'
    s.view_settings.look = 'AgX - Medium High Contrast'
    s.render.image_settings.file_format = 'PNG'
    s.render.threads_mode = 'AUTO'


def thin_glass(name, tint=(0.86, 0.9, 0.88), dark=0.0, rough=0.0, ior=1.52):
    """Window glass as a thin sheet: tinted transmission mixed with a mirror by Fresnel (a laminated pane seen as
    one surface). `dark` darkens the transmission (privacy tint)."""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    for n in list(nt.nodes):
        nt.nodes.remove(n)
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    tr = nt.nodes.new('ShaderNodeBsdfTransparent'); tr.inputs[0].default_value = (*(t * (1 - dark) for t in tint), 1)
    gl = nt.nodes.new('ShaderNodeBsdfGlossy'); gl.inputs['Roughness'].default_value = rough; gl.inputs['Color'].default_value = (1, 1, 1, 1)
    fr = nt.nodes.new('ShaderNodeFresnel'); fr.inputs['IOR'].default_value = ior
    mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(fr.outputs[0], mx.inputs[0]); nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(gl.outputs[0], mx.inputs[2])
    nt.links.new(mx.outputs[0], out.inputs[0])
    m.surface_render_method = 'BLENDED'
    return m


def image_material(name, path, rough=0.3, coat=0.0, alpha=True, emission=0.0):
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    nt, b, _ = _nodes(m)
    tex = nt.nodes.new('ShaderNodeTexImage'); tex.image = bpy.data.images.load(path, check_existing=True)
    nt.links.new(tex.outputs['Color'], b.inputs['Base Color'])
    if alpha:
        nt.links.new(tex.outputs['Alpha'], b.inputs['Alpha'])
        m.surface_render_method = 'BLENDED' if False else 'DITHERED'
    if emission:
        nt.links.new(tex.outputs['Color'], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = emission
    b.inputs['Roughness'].default_value = rough
    b.inputs['Coat Weight'].default_value = coat
    return m


def materials():
    P = principled
    return {
        'paint': paint_material(dirt=True),
        'glass': thin_glass('glass', dark=0.0),
        'glassTint': thin_glass('glassTint', dark=0.55),
        'lensClear': thin_glass('lensClear', tint=(0.97, 0.97, 0.97)),
        'lensRed': thin_glass('lensRed', tint=(0.75, 0.02, 0.02)),
        'frit': P('frit', (0.01, 0.01, 0.01), rough=0.08, coat=1.0, coat_rough=0.0),
        'lampBack': P('lampBack', (0.85, 0.86, 0.88), rough=0.06, metal=1.0),
        'lampBlack': P('lampBlack', (0.03, 0.03, 0.032), rough=0.25),
        'lampRed': P('lampRed', (0.7, 0.03, 0.03), rough=0.15, metal=0.6),
        'guideRed': P('guideRed', (0.6, 0.02, 0.02), rough=0.15, transmission=0.6, emission=(1.0, 0.05, 0.03), estr=0.4),
        'guideWhite': P('guideWhite', (0.9, 0.9, 0.92), rough=0.2, emission=(1.0, 1.0, 1.0), estr=0.2),
        'chrome': P('chrome', (0.92, 0.93, 0.95), rough=0.04, metal=1.0),
        'blackGrain': P('blackGrain', (0.018, 0.018, 0.019), rough=0.75),
        'blackGloss': P('blackGloss', (0.008, 0.008, 0.009), rough=0.06, coat=0.8),
        'blackSatin': P('blackSatin', (0.012, 0.012, 0.013), rough=0.4),
        'tyre': P('tyre', (0.022, 0.022, 0.023), rough=0.85),
        'alloy': P('alloy', (0.62, 0.6, 0.56), rough=0.28, metal=1.0, coat=0.6, coat_rough=0.08),
        'alloyDark': P('alloyDark', (0.3, 0.3, 0.3), rough=0.3, metal=1.0),
        'steelDark': P('steelDark', (0.05, 0.05, 0.055), rough=0.55, metal=0.6),
        'disc': P('disc', (0.42, 0.42, 0.42), rough=0.35, metal=1.0),
        'caliper': P('caliper', (0.12, 0.12, 0.12), rough=0.6, metal=0.4),
        'fabric': P('fabric', (0.035, 0.036, 0.04), rough=0.95),
        'headliner': P('headliner', (0.42, 0.41, 0.38), rough=0.95),
        'dash': P('dash', (0.02, 0.02, 0.022), rough=0.7),
        'underbody': P('underbody', (0.01, 0.01, 0.01), rough=0.95),
    }
