"""Build one crowd person in Blender from a recipe: MakeHuman base (MPFB2, CC0), skin, hair, clothes.

  blender -b -t 6 --python tools/people/crowd/bl_build.py -- <recipe.json> <work dir>

Writes into <work dir>/<name>/:
  mesh.npz      two parts (opaque: skin, eyes, clothes, shoes; alpha: hair, brows, lashes), per-corner positions,
                normals and atlas UVs (glTF axes, metres), per-vertex MakeHuman bone weights
  joints.json   MakeHuman default-rig bone heads and tails (glTF axes, metres)
  albedo.png    opaque atlas colour (baked from the assets' own textures, ambient occlusion folded in)
  normal.png    opaque atlas tangent-space normal (the assets' normal maps; flat elsewhere)
  hair.png      alpha atlas colour + alpha
  preview.png   a quick render (only with --preview)
The skeleton swap to the crowd rig, masks and the GLB are made by assemble.py (plain Python).
Nothing is drawn by hand: every choice is in the recipe.
"""
import bpy, bmesh, json, math, os, sys
import numpy as np

argv = sys.argv[sys.argv.index('--') + 1:]
RECIPE, WORK = argv[0], argv[1]
PREVIEW = '--preview' in argv
R = json.load(open(RECIPE))
NAME = R['name']
OUT = os.path.join(WORK, NAME)
os.makedirs(OUT, exist_ok=True)
ATLAS = R.get('atlas', 2048)       # bake size (downsampled by assemble.py)
HAIR_ATLAS = R.get('hair_atlas', 1024)

from bl_ext.user_default.mpfb.services.humanservice import HumanService  # noqa: E402

bpy.ops.wm.read_factory_settings(use_empty=True)
info = HumanService._create_default_human_info_dict()
info['phenotype'].update(R['phenotype'])
info['skin_mhmat'] = R['skin']
info['skin_material_type'] = 'MAKESKIN'
info['eyes'] = R.get('eyes', 'low-poly/low-poly.mhclo')
info['eyebrows'] = R.get('eyebrows', '')
info['eyelashes'] = R.get('eyelashes', '')
info['hair'] = R.get('hair', '')
info['proxy'] = R.get('proxy', '')
info['clothes'] = [c['asset'] for c in R.get('clothes', [])]
info['rig'] = 'default'
st = HumanService.get_default_deserialization_settings()
st['subdiv_levels'] = 0
basemesh = HumanService.deserialize_from_dict(info, st)
rig = next(o for o in bpy.data.objects if o.type == 'ARMATURE')
meshes = [o for o in bpy.data.objects if o.type == 'MESH']


def kind_of(o):
    n = o.name.lower()
    if o is basemesh:
        return 'skin'
    for k in ('eyebrow', 'eyelash'):
        if k in n:
            return 'alpha'
    if R.get('hair') and os.path.basename(R['hair']).split('.')[0].lower() in n:
        return 'alpha'
    for c in R.get('clothes', []):
        stem = os.path.basename(c['asset']).split('.')[0].lower()
        if stem in n:
            return c.get('slot', 'other')  # top / bottom / shoes / other / alphaCloth
    if 'low-poly' in n or 'high-poly' in n:
        return 'eyes'
    return 'other'


# ---------------------------------------------------------------- bake the shape, cut hidden skin
bpy.context.view_layer.objects.active = basemesh
for o in meshes:
    o.select_set(False)
basemesh.select_set(True)
if basemesh.data.shape_keys:
    bpy.ops.object.shape_key_remove(all=True, apply_mix=True)
for m in list(basemesh.modifiers):
    if m.type == 'MASK':
        bpy.ops.object.modifier_move_to_index(modifier=m.name, index=0)
        bpy.ops.object.modifier_apply(modifier=m.name)
for o in meshes:
    if o.data.shape_keys:
        bpy.context.view_layer.objects.active = o
        bpy.ops.object.shape_key_remove(all=True, apply_mix=True)

# ---------------------------------------------------------------- skin nobody sees; hair colour on the scalp
from mathutils.bvhtree import BVHTree  # noqa: E402

dg = bpy.context.evaluated_depsgraph_get()


def bvh_of(o):
    return BVHTree.FromObject(o, dg)


cloth = [o for o in meshes if kind_of(o) in ('top', 'bottom', 'shoes', 'other')]
hair_obj = next((o for o in meshes if kind_of(o) == 'alpha' and 'eyebrow' not in o.name.lower() and 'eyelash' not in o.name.lower()), None)
trees = [bvh_of(o) for o in cloth]
hair_tree = bvh_of(hair_obj) if hair_obj else None
bm = bmesh.new()
bm.from_mesh(basemesh.data)
bm.verts.ensure_lookup_table()
mw = basemesh.matrix_world
hidden = set()
scalp = set()
eye_z = max((v.co.z for v in bm.verts), default=0) - 0.13  # (metres below the crown)
for v in bm.verts:
    p = mw @ v.co
    for t in trees:
        hit = t.find_nearest(p, 0.035)
        # under the cloth: the nearest cloth point lies straight out along the cloth's normal (past a hem or a
        # sleeve end it lies along the cloth instead, and that skin shows)
        if hit[0] is not None and (p - hit[0]).dot(hit[1]) < 0.006 and (hit[2] < 0.004 or abs((hit[0] - p).normalized().dot(hit[1])) > 0.75):
            hidden.add(v.index)
            break
    n = (mw.to_3x3() @ v.normal).normalized()
    # scalp: under the hair, above the brows, not the face (which faces -y, forward)
    if hair_tree and p.z > eye_z + 0.03 and n.y > -0.45:
        hit = hair_tree.find_nearest(p, 0.018)
        if hit[0] is not None and (hit[0] - p).dot(n) > -0.002:
            scalp.add(v.index)
# keep a margin of skin under every hem, collar and cuff: cloth moves off the skin as the body animates, and a cut
# right at the edge shows as a hole into the garment's dark inside
for _ in range(2):
    edge = {v.index for v in bm.verts if v.index in hidden and any(e.other_vert(v).index not in hidden for e in v.link_edges)}
    hidden -= edge
gone = [f for f in bm.faces if all(v.index in hidden for v in f.verts)]
bmesh.ops.delete(bm, geom=gone, context='FACES')
scalp_mat = None
if scalp and hair_obj:
    scalp_mat = bpy.data.materials.new('scalp')
    scalp_mat.use_nodes = True
    hc = R.get('hair_colour', [0.06, 0.045, 0.035])
    next(n for n in scalp_mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED').inputs['Base Color'].default_value = (*[c * 0.8 for c in hc], 1)
    basemesh.data.materials.append(scalp_mat)
    mi = len(basemesh.data.materials) - 1
    for f in bm.faces:
        if sum(v.index in scalp for v in f.verts) >= 3:
            f.material_index = mi
bm.to_mesh(basemesh.data)
bm.free()
print('HIDDEN', len(gone), 'SCALP', len(scalp))

# a lower garment under an untucked top: its waistband and belt would show through the top's hem
tops = [o for o in meshes if kind_of(o) == 'top']
for o in meshes:
    if kind_of(o) != 'bottom' or not tops:
        continue
    tt = [bvh_of(t) for t in tops]
    bm = bmesh.new()
    bm.from_mesh(o.data)
    under = set()
    for v in bm.verts:
        p = o.matrix_world @ v.co
        for t in tt:
            hit = t.find_nearest(p, 0.045)
            if hit[0] is not None and (hit[2] < 0.004 or abs((hit[0] - p).normalized().dot(hit[1])) > 0.75):
                under.add(v.index)
                break
    # pushed in under the top rather than cut away: a cut leaves see-through gaps at the hem as the body moves
    bm.normal_update()
    for v in bm.verts:
        if v.index in under:
            v.co -= v.normal * 0.016
    bm.to_mesh(o.data)
    bm.free()
    print('UNDER TOP', o.name, len(under))

# face contrast and per-person skin: at street distance a face reads by its darks (brows, lashes, the eye sockets,
# the lips), not by pores. Lips and lids are found with the base mesh's own region masks (MPFB, CC0), then tinted;
# a broad, low-frequency mottling varies redness and tan from person to person (seeded by the recipe name).
MASKS = os.path.join(os.path.dirname(bpy.utils.user_resource('EXTENSIONS')), 'extensions', 'user_default', 'mpfb', 'data', 'textures')
if not os.path.isdir(MASKS):
    import glob as _g
    MASKS = next(iter(_g.glob(os.path.join(bpy.utils.user_resource('EXTENSIONS'), '*', 'mpfb', 'data', 'textures'))), MASKS)


def load_mask(name):
    f = os.path.join(MASKS, name)
    if not os.path.exists(f):
        print('NO MASK', f)
        return None
    im = bpy.data.images.load(f, check_existing=True)
    im.colorspace_settings.name = 'Non-Color'
    return im


def skin_detail(mat, seed):
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None or not bsdf.inputs['Base Color'].links:
        print('SKIN DETAIL skipped', mat.name, [n.type for n in nt.nodes])
        return
    src = bsdf.inputs['Base Color'].links[0].from_socket
    uv = nt.nodes.new('ShaderNodeUVMap')
    uv.uv_map = basemesh.data.uv_layers[0].name
    cur = src
    for mask, col, strength in (('mpfb_lips.jpg', R.get('lip_tint', (0.72, 0.42, 0.42)), 0.85),
                                ('mpfb_eyelids.jpg', (0.62, 0.52, 0.5), 0.6)):
        im = load_mask(mask)
        if im is None:
            continue
        tx = nt.nodes.new('ShaderNodeTexImage')
        tx.image = im
        nt.links.new(uv.outputs['UV'], tx.inputs['Vector'])
        f = nt.nodes.new('ShaderNodeMath')
        f.operation = 'MULTIPLY'
        f.inputs[1].default_value = strength
        nt.links.new(tx.outputs['Color'], f.inputs[0])
        mx = nt.nodes.new('ShaderNodeMix')
        mx.data_type = 'RGBA'
        mx.blend_type = 'MULTIPLY'
        nt.links.new(f.outputs[0], mx.inputs['Factor'])
        nt.links.new(cur, mx.inputs[6])
        mx.inputs[7].default_value = (*col, 1.0)
        cur = mx.outputs[2]
    # mottling: redder and browner patches a hand across, a few percent either way
    tc = nt.nodes.new('ShaderNodeTexCoord')
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 9.0
    nz.inputs['Detail'].default_value = 2.0
    nz.noise_dimensions = '4D'
    nz.inputs['W'].default_value = seed % 97
    nt.links.new(tc.outputs['Object'], nz.inputs['Vector'])
    rp = nt.nodes.new('ShaderNodeMapRange')
    rp.data_type = 'FLOAT_VECTOR'
    nt.links.new(nz.outputs['Color'], next(i for i in rp.inputs if i.identifier == 'Vector'))
    ins = {i.identifier: i for i in rp.inputs}
    ins['From_Min_FLOAT3'].default_value = (0.4, 0.4, 0.4)
    ins['From_Max_FLOAT3'].default_value = (0.6, 0.6, 0.6)
    ins['To_Min_FLOAT3'].default_value = (0.97, 0.94, 0.94)
    ins['To_Max_FLOAT3'].default_value = (1.04, 1.02, 1.0)
    mx = nt.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.blend_type = 'MULTIPLY'
    mx.inputs['Factor'].default_value = 1.0
    nt.links.new(cur, mx.inputs[6])
    nt.links.new(rp.outputs['Vector'], mx.inputs[7])
    # the MakeHuman skin maps are saturated orange-pink; skin in the street photos is paler and more neutral
    hsv = nt.nodes.new('ShaderNodeHueSaturation')
    hsv.inputs['Saturation'].default_value = R.get('skin_saturation', 0.78)
    nt.links.new(mx.outputs[2], hsv.inputs['Color'])
    nt.links.new(hsv.outputs['Color'], bsdf.inputs['Base Color'])
    print('SKIN DETAIL', mat.name)


_seed = sum(ord(ch) * (i + 1) for i, ch in enumerate(NAME))
for mat in basemesh.data.materials:
    if mat is not None and mat.name != 'scalp' and mat.node_tree and 'eye' not in mat.name.lower():
        skin_detail(mat, _seed)

# brows and lashes as dark as the hair (the asset textures are mid brown; at 10 m a face is mostly its brows)
for o in meshes:
    n = o.name.lower()
    if 'eyebrow' in n or 'eyelash' in n:
        for mat in o.data.materials:
            nt = mat.node_tree
            bsdf = next((x for x in nt.nodes if x.type == 'BSDF_PRINCIPLED'), None)
            if bsdf is None or not bsdf.inputs['Base Color'].links:
                continue
            mx = nt.nodes.new('ShaderNodeMix')
            mx.data_type = 'RGBA'
            mx.blend_type = 'MULTIPLY'
            mx.inputs['Factor'].default_value = 1.0
            nt.links.new(bsdf.inputs['Base Color'].links[0].from_socket, mx.inputs[6])
            hc = R.get('hair_colour', [0.05, 0.04, 0.035])
            k = 0.5 if max(hc) < 0.12 else 1.0
            mx.inputs[7].default_value = (k, k, k, 1.0)
            nt.links.new(mx.outputs[2], bsdf.inputs['Base Color'])


# tee prints: a plain graphic on the chest (no words, no logos), painted in code and projected from the front
def print_image(kind, col, size=512):
    import numpy as np
    y, x = np.mgrid[0:size, 0:size].astype(np.float32) / size * 2 - 1
    a = np.zeros((size, size), np.float32)
    if kind == 'sun':      # a sun over the sea: disc cut by horizontal bands
        r = np.sqrt(x * x + (y + 0.1) ** 2)
        a = ((r < 0.62) & ((y < -0.1) | (np.sin(y * 34) > -0.2))).astype(np.float32)
    elif kind == 'bands':  # three chest bands
        a = ((np.abs(y) < 0.5) & (np.sin((y + 0.5) * np.pi * 3) > 0) & (np.abs(x) < 0.95)).astype(np.float32)
    elif kind == 'dots':   # a block of dots
        a = (((np.sin(x * 18) * np.sin(y * 18)) > 0.45) & (np.abs(x) < 0.7) & (np.abs(y) < 0.7)).astype(np.float32)
    elif kind == 'ring':
        r = np.sqrt(x * x + y * y)
        a = ((r < 0.7) & (r > 0.45)).astype(np.float32)
    elif kind == 'wave':   # a wave line motif
        a = (np.abs(y - 0.25 * np.sin(x * 6)) % 0.4 < 0.12).astype(np.float32) * (np.abs(x) < 0.85) * (np.abs(y) < 0.6)
    im = bpy.data.images.new(f'print_{kind}', size, size, alpha=True)
    px = np.zeros((size, size, 4), np.float32)
    px[..., 0], px[..., 1], px[..., 2] = col[0], col[1], col[2]
    px[..., 3] = a[::-1]
    im.pixels.foreach_set(px.ravel())
    return im


def add_print(o, mat, pr):
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        return
    zs = [(o.matrix_world @ v.co).z for v in o.data.vertices]
    top = max(zs)
    size = pr.get('size', 0.22)
    cz = top - pr.get('drop', 0.1) - size / 2  # chest: a hand below the collar
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Location'].default_value = (0.5, 0.5, 0)
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    # object x, z (front view) -> image u, v around the chest centre
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])
    u = nt.nodes.new('ShaderNodeMath'); u.operation = 'MULTIPLY_ADD'
    nt.links.new(sep.outputs['X'], u.inputs[0]); u.inputs[1].default_value = 1 / size; u.inputs[2].default_value = 0.5
    v = nt.nodes.new('ShaderNodeMath'); v.operation = 'MULTIPLY_ADD'
    nt.links.new(sep.outputs['Z'], v.inputs[0]); v.inputs[1].default_value = 1 / size; v.inputs[2].default_value = 0.5 - cz / size
    comb = nt.nodes.new('ShaderNodeCombineXYZ')
    nt.links.new(u.outputs[0], comb.inputs['X']); nt.links.new(v.outputs[0], comb.inputs['Y'])
    tx = nt.nodes.new('ShaderNodeTexImage')
    tx.image = print_image(pr.get('kind', 'sun'), pr.get('colour', (0.9, 0.5, 0.2)))
    tx.extension = 'CLIP'
    nt.links.new(comb.outputs[0], tx.inputs['Vector'])
    # front only: the cloth's normal faces forward (-y)
    geo = nt.nodes.new('ShaderNodeNewGeometry')
    sn = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(geo.outputs['Normal'], sn.inputs[0])
    fr = nt.nodes.new('ShaderNodeMapRange')
    fr.inputs['From Min'].default_value = -0.3
    fr.inputs['From Max'].default_value = -0.6
    nt.links.new(sn.outputs['Y'], fr.inputs['Value'])
    fa = nt.nodes.new('ShaderNodeMath'); fa.operation = 'MULTIPLY'
    nt.links.new(tx.outputs['Alpha'], fa.inputs[0]); nt.links.new(fr.outputs['Result'], fa.inputs[1])
    mx = nt.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    nt.links.new(fa.outputs[0], mx.inputs['Factor'])
    nt.links.new(bsdf.inputs['Base Color'].links[0].from_socket, mx.inputs[6])
    nt.links.new(tx.outputs['Color'], mx.inputs[7])
    nt.links.new(mx.outputs[2], bsdf.inputs['Base Color'])
    print('PRINT', mat.name, pr.get('kind'))


def add_pattern(nt, src, bsdf, pt):
    """A woven pattern over the tinted cloth, in the garment's own 3D space (no seams across UV islands):
    stripes {"type": "stripes", "per_m": 22, "colour": [r,g,b], "duty": 0.5}, gingham/plaid {"type": "checks", ...}
    (two crossed stripe sets; where they cross the colour doubles, as in a real weave)."""
    tc = nt.nodes.new('ShaderNodeTexCoord')
    sep = nt.nodes.new('ShaderNodeSeparateXYZ')
    nt.links.new(tc.outputs['Object'], sep.inputs[0])

    def bands(axis):
        m = nt.nodes.new('ShaderNodeMath')
        m.operation = 'MULTIPLY'
        nt.links.new(sep.outputs[axis], m.inputs[0])
        m.inputs[1].default_value = pt.get('per_m', 22.0)
        fr = nt.nodes.new('ShaderNodeMath')
        fr.operation = 'FRACT'
        nt.links.new(m.outputs[0], fr.inputs[0])
        lt = nt.nodes.new('ShaderNodeMapRange')  # soft-edged band: thread edges, and no aliasing in the bake
        lt.inputs['From Min'].default_value = pt.get('duty', 0.5) - 0.04
        lt.inputs['From Max'].default_value = pt.get('duty', 0.5) + 0.04
        lt.inputs['To Min'].default_value = 1.0
        lt.inputs['To Max'].default_value = 0.0
        nt.links.new(fr.outputs[0], lt.inputs['Value'])
        return lt.outputs['Result']

    f = bands('Z')
    if pt.get('type') == 'checks':
        add = nt.nodes.new('ShaderNodeMath')
        add.operation = 'ADD'
        nt.links.new(f, add.inputs[0])
        nt.links.new(bands('X'), add.inputs[1])
        half = nt.nodes.new('ShaderNodeMath')
        half.operation = 'MULTIPLY'
        half.inputs[1].default_value = 0.5
        nt.links.new(add.outputs[0], half.inputs[0])
        f = half.outputs[0]
    mx = nt.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.blend_type = 'MULTIPLY'
    nt.links.new(f, mx.inputs['Factor'])
    nt.links.new(src.outputs[2], mx.inputs[6])
    mx.inputs[7].default_value = (*pt['colour'], 1.0)
    nt.links.new(mx.outputs[2], bsdf.inputs['Base Color'])


def upstream_image(node, depth=0):
    """The colour texture feeding a node (MPFB puts a MIX_RGB with the .mhmat diffuse colour in between)."""
    if node.type == 'TEX_IMAGE' and node.image is not None and node.image.colorspace_settings.name != 'Non-Color':
        return node
    if depth > 4:
        return None
    for i in node.inputs:
        for l in i.links:
            t = upstream_image(l.from_node, depth + 1)
            if t is not None:
                return t
    return None


def median_lum(img, o=None, mi=None):
    """Median linear luminance of an image where the garment's own UVs fall (an asset's texture sheet may be
    mostly unused padding or other parts); the whole image's opaque texels when no mesh is given."""
    import numpy as np
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    if o is not None and o.data.uv_layers:
        uvl = o.data.uv_layers[0].data
        pts = []
        for poly in o.data.polygons:
            if mi is not None and poly.material_index != mi:
                continue
            for li in poly.loop_indices:
                pts.append(uvl[li].uv[:])
        if pts:
            uv = np.array(pts, np.float32) % 1.0
            xs = np.clip((uv[:, 0] * w).astype(int), 0, w - 1)
            ys = np.clip((uv[:, 1] * h).astype(int), 0, h - 1)
            px = px[ys, xs][None]
    px = px.reshape(-1, 4)
    if o is None:
        px = px[::7]
        px = px[px[:, 3] > 0.5]
    if not len(px):
        return 0.5
    rgb = px[:, :3]
    if img.colorspace_settings.name.lower().startswith('srgb'):
        rgb = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    lum = rgb @ np.array([0.2126, 0.7152, 0.0722], dtype=np.float32)
    lum = lum[lum > 0.002]  # (black atlas padding)
    return float(np.median(lum)) if len(lum) else 0.5


# clothes recolour: tint the garment's own texture (multiply), keeping its weave, folds and prints
for o in meshes:
    k = kind_of(o)
    for c in R.get('clothes', []):
        stem = os.path.basename(c['asset']).split('.')[0].lower()
        if stem in o.name.lower() and c.get('tint'):
            for mat in o.data.materials:
                nt = mat.node_tree
                bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
                link = bsdf.inputs['Base Color'].links[0] if bsdf.inputs['Base Color'].links else None
                mix = nt.nodes.new('ShaderNodeMix')
                mix.data_type = 'RGBA'
                mix.blend_type = 'MULTIPLY'
                mix.inputs['Factor'].default_value = 1.0
                mix.inputs[7].default_value = (*c['tint'], 1.0)
                tex = upstream_image(link.from_node) if link else None
                if tex is not None:
                    # dye: the tint is the garment's colour. Its texture (from near black to white, by asset) is
                    # taken to grey and scaled to a median of 1, so only its folds, seams and weave remain.
                    med = median_lum(tex.image, o, list(o.data.materials).index(mat))
                    bw = nt.nodes.new('ShaderNodeRGBToBW')
                    nt.links.new(tex.outputs['Color'], bw.inputs[0])
                    sc_ = nt.nodes.new('ShaderNodeMath')
                    sc_.operation = 'MULTIPLY'
                    sc_.use_clamp = False
                    sc_.inputs[1].default_value = 1.0 / max(med, 0.01)
                    nt.links.new(bw.outputs[0], sc_.inputs[0])
                    nt.links.new(sc_.outputs[0], mix.inputs[6])
                    print('DYE', mat.name, round(med, 4))
                elif link:
                    nt.links.new(link.from_socket, mix.inputs[6])
                else:
                    mix.inputs[6].default_value = (1, 1, 1, 1)
                nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
                if c.get('pattern'):
                    add_pattern(nt, mix, bsdf, c['pattern'])
                if c.get('print'):
                    add_print(o, mat, c['print'])

# skin tone: the CC0 MakeHuman skins come in three tones; Malay and Indian tones are one of them multiplied
if R.get('skin_tint'):
    for mat in basemesh.data.materials:
        if mat is None or mat.name == 'scalp' or not mat.node_tree:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if bsdf is None:
            # MakeSkin keeps its principled BSDF inside a group: tint whatever feeds the group's colour input
            continue
        link = bsdf.inputs['Base Color'].links[0] if bsdf.inputs['Base Color'].links else None
        mix = nt.nodes.new('ShaderNodeMix')
        mix.data_type = 'RGBA'
        mix.blend_type = 'MULTIPLY'
        mix.inputs['Factor'].default_value = 1.0
        mix.inputs[7].default_value = (*R['skin_tint'], 1.0)
        if link:
            nt.links.new(link.from_socket, mix.inputs[6])
        else:
            mix.inputs[6].default_value = bsdf.inputs['Base Color'].default_value
        nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])
        print('SKIN TINT', mat.name)

# hair colour: MakeHuman hair textures are mid-brown; a recipe colour multiplies a desaturated copy
if R.get('hair_colour'):
    for o in meshes:
        if kind_of(o) == 'alpha' and 'eyelash' not in o.name.lower():
            for mat in o.data.materials:
                nt = mat.node_tree
                bsdf = next(n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED')
                if not bsdf.inputs['Base Color'].links:
                    continue
                src = bsdf.inputs['Base Color'].links[0].from_socket
                hsv = nt.nodes.new('ShaderNodeHueSaturation')
                hsv.inputs['Saturation'].default_value = 0.0
                hsv.inputs['Value'].default_value = 2.2
                nt.links.new(src, hsv.inputs['Color'])
                mix = nt.nodes.new('ShaderNodeMix')
                mix.data_type = 'RGBA'
                mix.blend_type = 'MULTIPLY'
                mix.inputs['Factor'].default_value = 1.0
                mix.inputs[7].default_value = (*R['hair_colour'], 1.0)
                nt.links.new(hsv.outputs['Color'], mix.inputs[6])
                nt.links.new(mix.outputs[2], bsdf.inputs['Base Color'])

# ---------------------------------------------------------------- joints (rest pose, glTF axes)


def gl(v):
    return [float(v[0]), float(v[2]), float(-v[1])]


bones = {}
for b in rig.data.bones:
    h = rig.matrix_world @ b.head_local
    t = rig.matrix_world @ b.tail_local
    bones[b.name] = {'head': gl(h), 'tail': gl(t)}
json.dump({'bones': bones}, open(os.path.join(OUT, 'joints.json'), 'w'))

# ---------------------------------------------------------------- join into the two parts


def join(objs, name):
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
        # weights keep their bone names; the armature itself is not exported
        for m in list(o.modifiers):
            if m.type == 'ARMATURE':
                o.modifiers.remove(m)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = name
    return o


slot_of = {}
for o in meshes:
    k = kind_of(o)
    for mat in o.data.materials:
        slot_of[mat.name] = 'alpha' if k in ('alpha', 'alphaCloth') else ('hair' if mat.name == 'scalp' else k)
opaque = join([o for o in meshes if kind_of(o) not in ('alpha', 'alphaCloth')], 'opaque')
alpha_objs = [o for o in bpy.data.objects if o.type == 'MESH' and o is not opaque]
alpha = join(alpha_objs, 'alpha') if alpha_objs else None


# ---------------------------------------------------------------- atlas UVs


def make_atlas_uv(o, face_boost):
    me = o.data
    src = me.uv_layers[0]
    uv = me.uv_layers.new(name='atlas')
    for i, l in enumerate(src.data):
        uv.data[i].uv = l.uv
    me.uv_layers.active = uv
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    # more texels for the face and hands (what a viewer reads first)
    if face_boost:
        bm = bmesh.new()
        bm.from_mesh(me)
        layer = bm.loops.layers.uv['atlas']
        dl = bm.verts.layers.deform.active
        boost = {}
        for gname, k in face_boost.items():
            g = o.vertex_groups.get(gname)
            if g is not None:
                boost[g.index] = k
        # islands by UV connectivity
        faces = list(bm.faces)
        seen = set()
        for f in faces:
            if f.index in seen:
                continue
            stack, isl = [f], []
            seen.add(f.index)
            while stack:
                g = stack.pop()
                isl.append(g)
                for e in g.edges:
                    for h in e.link_faces:
                        if h.index in seen:
                            continue
                        # same island if the shared edge has the same UVs on both faces
                        a = [l for l in g.loops if l.edge == e][0]
                        b = [l for l in h.loops if l.edge == e]
                        if not b:
                            continue
                        b = b[0]
                        ua0, ua1 = a[layer].uv, a.link_loop_next[layer].uv
                        ub0, ub1 = b[layer].uv, b.link_loop_next[layer].uv
                        if ((ua0 - ub1).length < 1e-5 and (ua1 - ub0).length < 1e-5) or ((ua0 - ub0).length < 1e-5 and (ua1 - ub1).length < 1e-5):
                            seen.add(h.index)
                            stack.append(h)
            k = 1.0
            if dl is not None and boost:
                tot, n = 0.0, 0
                for g in isl:
                    for v in g.verts:
                        w = max((v[dl].get(gi, 0.0) * kk for gi, kk in boost.items()), default=0.0)
                        tot += w
                        n += 1
                k = 1.0 + (tot / max(n, 1))
            if abs(k - 1) > 0.05:
                ls = [l for g in isl for l in g.loops]
                cx = sum(l[layer].uv.x for l in ls) / len(ls)
                cy = sum(l[layer].uv.y for l in ls) / len(ls)
                for l in ls:
                    l[layer].uv.x = cx + (l[layer].uv.x - cx) * k
                    l[layer].uv.y = cy + (l[layer].uv.y - cy) * k
        bm.to_mesh(me)
        bm.free()
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.uv.select_all(action='SELECT')
    bpy.ops.uv.pack_islands(rotate=True, margin=0.004)
    bpy.ops.object.mode_set(mode='OBJECT')
    me.uv_layers.active = me.uv_layers[0]
    me.uv_layers[0].active_render = True


make_atlas_uv(opaque, {'head': 0.9, 'neck03': 0.5, 'wrist.L': 0.3, 'wrist.R': 0.3})
if alpha:
    make_atlas_uv(alpha, None)

# ---------------------------------------------------------------- bake
sc = bpy.context.scene
sc.render.engine = 'CYCLES'
sc.cycles.device = 'CPU'
sc.cycles.samples = 1
sc.render.bake.margin = 6
sc.render.bake.use_clear = True


def bake_into(o, img, btype, **kw):
    for mat in o.data.materials:
        nt = mat.node_tree
        for n in [n for n in nt.nodes if n.name in ('zb_bake', 'zb_uv')]:
            nt.nodes.remove(n)
        uvn = nt.nodes.new('ShaderNodeUVMap')
        uvn.name = 'zb_uv'
        uvn.uv_map = 'atlas'
        tn = nt.nodes.new('ShaderNodeTexImage')
        tn.name = 'zb_bake'
        tn.image = img
        nt.links.new(uvn.outputs['UV'], tn.inputs['Vector'])
        for n in nt.nodes:
            n.select = False
        tn.select = True
        nt.nodes.active = tn
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.bake(type=btype, uv_layer='atlas', **kw)


def new_img(name, size, alpha=False, non_color=False):
    img = bpy.data.images.new(name, size, size, alpha=alpha, float_buffer=False)
    if non_color:
        img.colorspace_settings.name = 'Non-Color'
    return img


def save(img, path):
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()


def add_folds(mat, depth):
    """Cloth folds the MakeHuman garments (fitted shells) lack: soft drape running down the body plus a fine weave,
    from one 3D noise in the garment's own space, baked into both the normal map (bump) and the colour (the
    folds' shaded hollows, which still read under flat overcast or shade light)."""
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if bsdf is None:
        return
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Scale'].default_value = (11.0, 11.0, 2.6)  # long vertical folds
    nt.links.new(tc.outputs['Object'], mp.inputs['Vector'])
    nz = nt.nodes.new('ShaderNodeTexNoise')
    nz.inputs['Scale'].default_value = 1.0
    nz.inputs['Detail'].default_value = 3.0
    nz.inputs['Roughness'].default_value = 0.45
    nz.inputs['Distortion'].default_value = 0.25
    nt.links.new(mp.outputs['Vector'], nz.inputs['Vector'])
    weave = nt.nodes.new('ShaderNodeTexNoise')
    weave.inputs['Scale'].default_value = 900.0
    weave.inputs['Detail'].default_value = 0.0
    nt.links.new(tc.outputs['Object'], weave.inputs['Vector'])
    h = nt.nodes.new('ShaderNodeMath')
    h.operation = 'MULTIPLY_ADD'
    nt.links.new(weave.outputs['Fac'], h.inputs[0])
    h.inputs[1].default_value = 0.08
    nt.links.new(nz.outputs['Fac'], h.inputs[2])
    bump = nt.nodes.new('ShaderNodeBump')
    bump.inputs['Strength'].default_value = 0.55
    bump.inputs['Distance'].default_value = depth
    nt.links.new(h.outputs[0], bump.inputs['Height'])
    if bsdf.inputs['Normal'].links:
        nt.links.new(bsdf.inputs['Normal'].links[0].from_socket, bump.inputs['Normal'])
    nt.links.new(bump.outputs['Normal'], bsdf.inputs['Normal'])
    # hollows darker: 0.8 at the deepest fold, 1.04 on the ridges
    rp = nt.nodes.new('ShaderNodeMapRange')
    rp.inputs['From Min'].default_value = 0.3
    rp.inputs['From Max'].default_value = 0.7
    rp.inputs['To Min'].default_value = 0.8
    rp.inputs['To Max'].default_value = 1.04
    nt.links.new(nz.outputs['Fac'], rp.inputs['Value'])
    mx = nt.nodes.new('ShaderNodeMix')
    mx.data_type = 'RGBA'
    mx.blend_type = 'MULTIPLY'
    mx.inputs['Factor'].default_value = 1.0
    if bsdf.inputs['Base Color'].links:
        nt.links.new(bsdf.inputs['Base Color'].links[0].from_socket, mx.inputs[6])
    else:
        mx.inputs[6].default_value = bsdf.inputs['Base Color'].default_value
    nt.links.new(rp.outputs['Result'], mx.inputs[7])
    nt.links.new(mx.outputs[2], bsdf.inputs['Base Color'])


for mat in opaque.data.materials:
    if slot_of.get(mat.name) in ('top', 'bottom'):
        add_folds(mat, 0.012 if slot_of[mat.name] == 'top' else 0.009)

alb = new_img('albedo', ATLAS)
bake_into(opaque, alb, 'DIFFUSE', pass_filter={'COLOR'})
save(alb, os.path.join(OUT, 'albedo_raw.png'))
sc.cycles.samples = 64
sc.world = bpy.data.worlds.new('w') if not sc.world else sc.world
sc.world.use_nodes = True
sc.world.light_settings.distance = 0.15
ao = new_img('ao', ATLAS // 2, non_color=True)
bake_into(opaque, ao, 'AO')
save(ao, os.path.join(OUT, 'ao.png'))

# occlusion as the person stands and walks: arms down at the sides, so the torso's flanks, the inner arms, the
# armpits and the hands at the thighs are shaded (in the bind pose the arms stand out and nothing is). The game
# applies it to the sky and bounce light only (glTF occlusion), so the sun still reaches whatever it hits.
from mathutils import Matrix  # noqa: E402

arm_mod = opaque.modifiers.new('pose', 'ARMATURE')
arm_mod.object = rig
for side, sgn in (('L', 1), ('R', -1)):
    pb = rig.pose.bones.get(f'upperarm01.{side}')
    if pb is None:
        continue
    bpy.context.view_layer.update()
    head = pb.head.copy()  # armature space
    # down to the side: about the body's forward axis, through the shoulder
    rot = Matrix.Translation(head) @ Matrix.Rotation(sgn * 0.72, 4, 'Y') @ Matrix.Translation(-head)
    pb.matrix = rot @ pb.matrix
    bpy.context.view_layer.update()
sc.world.light_settings.distance = 0.35
ao_pose = new_img('ao_pose', ATLAS // 4, non_color=True)
sc.cycles.samples = 48
bake_into(opaque, ao_pose, 'AO')
save(ao_pose, os.path.join(OUT, 'ao_pose.png'))
opaque.modifiers.remove(arm_mod)
for pb in rig.pose.bones:
    pb.matrix_basis = Matrix.Identity(4)
bpy.context.view_layer.update()
sc.cycles.samples = 1
nrm = new_img('normal', ATLAS, non_color=True)
bake_into(opaque, nrm, 'NORMAL', normal_space='TANGENT')
save(nrm, os.path.join(OUT, 'normal.png'))
if alpha:
    hc = new_img('hair', HAIR_ATLAS, alpha=True)
    bake_into(alpha, hc, 'DIFFUSE', pass_filter={'COLOR'})
    save(hc, os.path.join(OUT, 'hair_rgb.png'))
    # alpha: emit the textures' alpha as grey
    for mat in alpha.data.materials:
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        out = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
        em = nt.nodes.new('ShaderNodeEmission')
        a = bsdf.inputs['Alpha'] if bsdf else None
        if a is not None and a.links:
            nt.links.new(a.links[0].from_socket, em.inputs['Color'])
        else:
            em.inputs['Color'].default_value = (1, 1, 1, 1)
        nt.links.new(em.outputs[0], out.inputs['Surface'])
    ha = new_img('hair_a', HAIR_ATLAS, non_color=True)
    bake_into(alpha, ha, 'EMIT')
    save(ha, os.path.join(OUT, 'hair_a.png'))

# ---------------------------------------------------------------- reduce


def decimate(o, target):
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    if n <= target:
        return n
    bpy.ops.object.select_all(action='DESELECT')
    o.select_set(True)
    bpy.context.view_layer.objects.active = o
    m = o.modifiers.new('dec', 'DECIMATE')
    m.ratio = target / n
    m.use_collapse_triangulate = True
    bpy.ops.object.modifier_apply(modifier=m.name)
    return sum(len(p.vertices) - 2 for p in o.data.polygons)


tri_o = decimate(opaque, R.get('tris', 11000))
tri_a = decimate(alpha, R.get('hair_tris', 5000)) if alpha else 0
print('TRIS', tri_o, tri_a)

# ---------------------------------------------------------------- export


def export(o):
    me = o.data
    me.calc_loop_triangles()
    uvl = me.uv_layers['atlas'].data
    nt = len(me.loop_triangles)
    pos = np.zeros((nt * 3, 3), np.float32)
    nrm_ = np.zeros((nt * 3, 3), np.float32)
    uv = np.zeros((nt * 3, 2), np.float32)
    vid = np.zeros(nt * 3, np.int32)
    slot = np.zeros(nt, np.int16)
    mats = [m.name for m in me.materials]
    cn = me.corner_normals
    for i, t in enumerate(me.loop_triangles):
        slot[i] = t.material_index
        for k in range(3):
            li = t.loops[k]
            v = me.vertices[t.vertices[k]].co
            pos[i * 3 + k] = gl(o.matrix_world @ v)
            nn = cn[li].vector
            nrm_[i * 3 + k] = (nn[0], nn[2], -nn[1])
            u = uvl[li].uv
            uv[i * 3 + k] = (u[0], 1 - u[1])
            vid[i * 3 + k] = t.vertices[k]
    # weights: MakeHuman bone groups only
    names = {g.index: g.name for g in o.vertex_groups if g.name in bones}
    W = {}
    for v in me.vertices:
        ws = [(names[g.group], g.weight) for g in v.groups if g.group in names and g.weight > 1e-4]
        W[v.index] = ws
    gl_names = sorted({n for ws in W.values() for n, _ in ws})
    gi = {n: i for i, n in enumerate(gl_names)}
    wm = np.zeros((len(me.vertices), len(gl_names)), np.float32)
    for vi, ws in W.items():
        for n, w in ws:
            wm[vi, gi[n]] += w
    return dict(pos=pos, nrm=nrm_, uv=uv, vid=vid, slot=slot, mats=np.array([slot_of.get(m, 'other') for m in mats]), wm=wm, wnames=np.array(gl_names))


data = {}
for k, o in (('o', opaque), ('a', alpha)):
    if o is None:
        continue
    for kk, v in export(o).items():
        data[f'{k}_{kk}'] = v
np.savez_compressed(os.path.join(OUT, 'mesh.npz'), **data)
print('EXPORTED', OUT)

if PREVIEW:
    sc.render.engine = 'BLENDER_EEVEE'
    sc.render.resolution_x, sc.render.resolution_y = 500, 900
    cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam'))
    sc.collection.objects.link(cam)
    sc.camera = cam
    cam.location = (0, -4.0, 0.95)
    cam.rotation_euler = (math.radians(90), 0, 0)
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sc.collection.objects.link(sun)
    sun.data.energy = 4
    sun.rotation_euler = (math.radians(40), math.radians(15), math.radians(30))
    sc.render.filepath = os.path.join(OUT, 'preview.png')
    bpy.ops.render.render(write_still=True)
