"""Second step of a crowd person: put the Blender build on the crowd's skeleton and write the game GLB.

  python3 tools/people/crowd/assemble.py <work dir> <name> <out dir> [--sex m|f] [--tex 1024]

Reads <work>/<name>/{mesh.npz, joints.json, albedo_raw.png, ao.png, normal.png, hair_rgb.png, hair_a.png}.
Writes <out>/<name>.glb (meshopt geometry, WebP maps; the texture build makes the KTX2 copies) and
<out>/<name>.mask.webp (R top, G bottom, B hair: the crowd's colour variants, src/game/peopleLook.ts).

The skeleton is the crowd's own (the Rocketbox biped with the engine's bone names, centimetres under 'rb_scale'),
fitted to the MakeHuman joints: every crowd clip drives the person unchanged. Each bone keeps the crowd rig's
bind rotation, swung by the smallest rotation that lines it up with the MakeHuman limb (the method of
tools/people/hero/build_body.py), so an animated limb points where a crowd body's would.
"""
import io, json, os, subprocess, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
sys.path.insert(0, os.path.join(ROOT, 'tools', 'people', 'hero'))
import glbio  # noqa: E402

TEMPLATE = {'f': f'{ROOT}/public/models/rb/x/cf_auntie_cardigan.glb', 'm': f'{ROOT}/public/models/rb/x/cm_white_shirt.glb'}
GLTFPACK = os.environ.get('GLTFPACK', 'gltfpack')

SIDES = (('Left', 'L'), ('Right', 'R'))
# crowd bone -> (parent, position spec, mode, aim spec); specs are MakeHuman default-rig bones: 'h:<bone>' head,
# 't:<bone>' tail, or a list (mean)
BONES = [
    ('Bip01', None, 'h:spine05', 'keep', None),
    ('Pelvis', 'Bip01', 'h:spine05', 'keep', None),
    ('Spine', 'Pelvis', ['h:spine04', 'h:spine03'], 'keep', None),
    ('Spine1', 'Spine', 'h:spine02', 'keep', None),
    ('Spine2', 'Spine1', 'h:spine01', 'keep', None),
    ('Neck', 'Spine2', 'h:neck01', 'keep', None),
    ('Head', 'Neck', 'h:head', 'keep', None),
    ('HeadTop_End', 'Head', 'TOP', 'keep', None),
]
FINGERS = {0: 1, 1: 2, 2: 3, 3: 4, 4: 5}
for S, s in SIDES:
    BONES += [
        (f'{S}Shoulder', 'Neck', f'h:clavicle.{s}', 'swing', f'h:upperarm01.{s}'),
        (f'{S}Arm', f'{S}Shoulder', f'h:upperarm01.{s}', 'swing', f'h:lowerarm01.{s}'),
        (f'{S}ForeArm', f'{S}Arm', f'h:lowerarm01.{s}', 'swing', f'h:wrist.{s}'),
        (f'{S}Hand', f'{S}ForeArm', f'h:wrist.{s}', 'swing', f'h:finger3-1.{s}'),
    ]
    for rf, mf in FINGERS.items():
        par = f'{S}Hand'
        for seg in range(3):
            name = f'Bip01_{S[0]}_Finger{rf}{seg if seg else ""}'
            aim = f'h:finger{mf}-{seg + 2}.{s}' if seg < 2 else f't:finger{mf}-3.{s}'
            BONES.append((name, par, f'h:finger{mf}-{seg + 1}.{s}', 'swing', aim))
            par = name
    BONES += [
        (f'{S}UpLeg', 'Pelvis', f'h:upperleg01.{s}', 'swing', f'h:lowerleg01.{s}'),
        (f'{S}Leg', f'{S}UpLeg', f'h:lowerleg01.{s}', 'swing', f'h:foot.{s}'),
        (f'{S}Foot', f'{S}Leg', f'h:foot.{s}', 'yaw', f'h:toe2-1.{s}'),
        (f'{S}ToeBase', f'{S}Foot', [f'h:toe2-1.{s}', f'h:toe3-1.{s}', f'h:toe4-1.{s}'], 'yaw', f'h:toe2-3.{s}'),
    ]
BONE_NAMES = [b[0] for b in BONES]


def weight_map(b):
    side = 'Left' if b.endswith('.L') else 'Right' if b.endswith('.R') else ''
    core = b[:-2] if side else b
    if core in ('root', 'spine05', 'pelvis'):
        return 'Pelvis'
    if core in ('spine04', 'spine03'):
        return 'Spine'
    if core in ('spine02', 'breast'):
        return 'Spine1'
    if core == 'spine01':
        return 'Spine2'
    if core in ('neck01', 'neck02'):
        return 'Neck'
    if core in ('clavicle', 'shoulder01'):
        return side + 'Shoulder'
    if core.startswith('upperarm'):
        return side + 'Arm'
    if core.startswith('lowerarm'):
        return side + 'ForeArm'
    if core == 'wrist' or core.startswith('metacarpal'):
        return side + 'Hand'
    if core.startswith('finger'):
        f, seg = int(core[6]), int(core[8])
        return f'Bip01_{side[0]}_Finger{f - 1}{seg - 1 if seg > 1 else ""}'
    if core.startswith('upperleg'):
        return side + 'UpLeg'
    if core.startswith('lowerleg'):
        return side + 'Leg'
    if core == 'foot':
        return side + 'Foot'
    if core.startswith('toe'):
        return side + 'ToeBase'
    return 'Head'


def swing(a, b):
    a = a / np.linalg.norm(a)
    b = b / np.linalg.norm(b)
    v = np.cross(a, b)
    c = float(a @ b)
    k = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + k + k @ k / (1 + c)


def skeleton(joints, top_y, sex):
    j = glbio.read_json(TEMPLATE[sex])
    W, _ = glbio.node_world(j)
    names = [n.get('name', '') for n in j['nodes']]
    rb_rot = {}
    for n in BONE_NAMES:
        m = W[names.index(n)][:3, :3]
        rb_rot[n] = m / np.linalg.norm(m, axis=0, keepdims=True)

    def jp(spec):
        if spec == 'TOP':
            p = np.array(joints['head']['head'], float)
            p[1] = top_y
            return p
        if isinstance(spec, list):
            return np.mean([jp(s) for s in spec], axis=0)
        k, b = spec.split(':')
        return np.array(joints[b]['head' if k == 'h' else 'tail'], float)

    out = {}
    for name, parent, pos, mode, aim in BONES:
        p = jp(pos)
        R = rb_rot[name]
        if mode == 'swing':
            R = swing(R[:, 0], jp(aim) - p) @ R
        elif mode == 'yaw':
            d = jp(aim) - p
            fwd = R[:, 0] if 'Toe' in name else R[:, 1]
            a0, a1 = np.arctan2(fwd[0], fwd[2]), np.arctan2(d[0], d[2])
            c, s = np.cos(a1 - a0), np.sin(a1 - a0)
            R = np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]]) @ R
        m = np.eye(4)
        m[:3, :3] = R
        m[:3, 3] = p
        out[name] = (parent, m)
    return out


def write_skeleton(g, skel, name):
    root = g.node('RB_' + name)
    sc = g.node('rb_scale', root, s=[0.01, 0.01, 0.01])
    node = {}
    for n in BONE_NAMES:
        parent, m = skel[n]
        local = np.linalg.inv(skel[parent][1]) @ m if parent else m
        node[n] = g.node(n, node[parent] if parent else sc, t=local[:3, 3] * 100, r=glbio.mat_quat(local[:3, :3]))
    inv = []
    for n in BONE_NAMES:
        m = skel[n][1].copy()
        m[:3, :3] *= 0.01
        inv.append(np.linalg.inv(m))
    return root, sc, g.skin([node[n] for n in BONE_NAMES], inv)


def part(d, k):
    """Per-corner arrays -> indexed vertices, crowd-bone weights."""
    pos, nrm, uv, vid = d[f'{k}_pos'], d[f'{k}_nrm'], d[f'{k}_uv'], d[f'{k}_vid']
    key = np.concatenate([vid[:, None].astype(np.float64), np.round(uv * 8192), np.round(nrm * 64)], axis=1)
    uniq, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    first = np.zeros(len(uniq), np.int64)
    first[inv[::-1]] = np.arange(len(inv))[::-1]
    P, N, U, V = pos[first], nrm[first], uv[first], vid[first]
    N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-8)
    wm, wn = d[f'{k}_wm'], [str(x) for x in d[f'{k}_wnames']]
    Wc = np.zeros((wm.shape[0], len(BONE_NAMES)), np.float32)
    for i, b in enumerate(wn):
        Wc[:, BONE_NAMES.index(weight_map(b))] += wm[:, i]
    Wv = Wc[V]
    idx = np.argsort(-Wv, axis=1)[:, :4]
    w = np.take_along_axis(Wv, idx, axis=1)
    w = w / np.maximum(w.sum(axis=1, keepdims=True), 1e-9)
    idx[w == 0] = 0
    tris = inv.reshape(-1, 3)
    return P, N, U, idx, w, tris


def raster(uv, tris, slot, colours, size, grow=3):
    im = Image.new('RGB', (size, size), (0, 0, 0))
    dr = ImageDraw.Draw(im)
    for t, s in zip(tris, slot):
        c = colours.get(s)
        if c is None:
            continue
        dr.polygon([(float(uv[i, 0] * size), float(uv[i, 1] * size)) for i in t], fill=c)
    return im.filter(ImageFilter.MaxFilter(grow)) if grow > 1 else im


def bleed(im, cov, steps=24):
    """Fills the texels outside the UV islands from their edges outward, so mip levels and filtering near a
    seam never pull in the bake's empty background (dark rims, stray colour at hems and cuffs)."""
    a = np.asarray(im, np.float32)
    m = (np.asarray(cov.resize(im.size, Image.NEAREST).convert('L'), np.float32) > 0)[..., None].astype(np.float32)
    c = a * m
    for _ in range(steps):
        cs = np.zeros_like(c)
        ms = np.zeros_like(m)
        for dy in (-1, 0, 1):
            for dx in (-1, 0, 1):
                cs += np.roll(np.roll(c, dy, 0), dx, 1)
                ms += np.roll(np.roll(m, dy, 0), dx, 1)
        new = (ms > 0) & (m == 0)
        c = np.where(new, cs / np.maximum(ms, 1e-6), c)
        m = np.maximum(m, new.astype(np.float32))
    c = np.where(m > 0, c, a)
    return Image.fromarray(np.clip(c + 0.5, 0, 255).astype(np.uint8))


def png_bytes(im, fmt='WEBP'):
    b = io.BytesIO()
    im.save(b, fmt, quality=92, method=6)
    return b.getvalue()


def main():
    work, name, out = sys.argv[1], sys.argv[2], sys.argv[3]
    sex = sys.argv[sys.argv.index('--sex') + 1] if '--sex' in sys.argv else 'm'
    tex = int(sys.argv[sys.argv.index('--tex') + 1]) if '--tex' in sys.argv else 1024
    src = os.path.join(work, name)
    d = np.load(os.path.join(src, 'mesh.npz'))
    joints = json.load(open(os.path.join(src, 'joints.json')))['bones']
    top_y = float(max(d['o_pos'][:, 1].max(), d['a_pos'][:, 1].max() if 'a_pos' in d else 0))
    skel = skeleton(joints, top_y, sex)

    g = glbio.GlbWriter()
    g.j['asset']['generator'] = 'zouba crowd people'
    root, sc, skin = write_skeleton(g, skel, name)

    # maps: colour with the occlusion folded in, normal, hair colour + alpha
    alb = Image.open(os.path.join(src, 'albedo_raw.png')).convert('RGB')
    ao = Image.open(os.path.join(src, 'ao.png')).convert('L').resize(alb.size, Image.BILINEAR)
    a = np.asarray(alb, np.float32) / 255
    o = np.asarray(ao, np.float32)[..., None] / 255
    # occlusion kept partial on cloth (layered cloth reads black at full strength), deeper on skin: the eye
    # sockets, nostrils, lips and the shade under the chin and the hair that give a face its form at a distance
    P0, _, U0, _, _, T0 = part(d, 'o')
    mats0 = [str(x) for x in d['o_mats']]
    skin_cov = raster(U0, T0, [mats0[i] for i in d['o_slot']], {'skin': (255, 255, 255)}, alb.size[0], grow=3)
    sk = (np.asarray(skin_cov.convert('L'), np.float32) / 255)[..., None]
    floor = 0.42 - 0.24 * sk
    lin = a ** 2.2 * (floor + (1 - floor) * o)
    alb = Image.fromarray((np.clip(lin, 0, 1) ** (1 / 2.2) * 255 + 0.5).astype(np.uint8)).resize((tex, tex), Image.LANCZOS)
    nrm = Image.open(os.path.join(src, 'normal.png')).convert('RGB').resize((tex, tex), Image.LANCZOS)
    P, N, U, J, Wt, T = part(d, 'o')
    mats = [str(x) for x in d['o_mats']]
    slot = [mats[i] for i in d['o_slot']]
    cov = raster(U, T, slot, {k: (255, 255, 255) for k in set(slot)}, tex, grow=1)
    alb = bleed(alb, cov)
    nrm = bleed(nrm, cov)
    images = [png_bytes(alb), png_bytes(nrm)]

    # roughness/metal map (glTF: G roughness): skin, eyes and cloth differ
    rough = {'skin': 0.55, 'eyes': 0.15, 'top': 0.86, 'bottom': 0.88, 'shoes': 0.6, 'other': 0.8, 'hair': 0.8}
    rm = raster(U, T, slot, {k: (255, int(v * 255), 0) for k, v in rough.items()}, 512)
    # R: occlusion as worn (arms down; bl_build ao_pose), glTF ORM packing; the same image is the occlusion map
    ap = os.path.join(src, 'ao_pose.png')
    has_occ = os.path.exists(ap)
    if has_occ:
        occ = bleed(Image.open(ap).convert('RGB').resize(rm.size, Image.BILINEAR), cov).convert('L')
        # softened: the posed bake also darkens where the lowered arm passes into the torso
        occ = occ.point(lambda v: int(90 + v * (255 - 90) / 255))
        rm = Image.merge('RGB', (occ, rm.split()[1], rm.split()[2]))
    images.append(png_bytes(rm))
    mask = raster(U, T, slot, {'top': (255, 0, 0), 'bottom': (0, 255, 0)}, 256)

    def add_image(data):
        v = g._view(data)
        g.j.setdefault('images', []).append({'mimeType': 'image/webp', 'bufferView': v})
        g.j.setdefault('textures', []).append({'sampler': 0, 'extensions': {'EXT_texture_webp': {'source': len(g.j['images']) - 1}}})
        g.j['extensionsUsed'] = ['EXT_texture_webp']
        g.j['extensionsRequired'] = ['EXT_texture_webp']
        return len(g.j['textures']) - 1

    g.j['samplers'] = [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}]
    ti = [add_image(x) for x in images]
    mi = g.material('rb_body')
    g.j['materials'][mi] = {'name': 'rb_body', 'pbrMetallicRoughness': {'baseColorTexture': {'index': ti[0]}, 'metallicRoughnessTexture': {'index': ti[2]},
                                                                        'metallicFactor': 0, 'roughnessFactor': 1},
                            'normalTexture': {'index': ti[1]}}
    if has_occ:
        g.j['materials'][mi]['occlusionTexture'] = {'index': ti[2], 'strength': 1.0}
    meshes = [g.mesh('body', P, N, T, uv=U, joints=J, weights=Wt, material='rb_body')]
    tri_count = len(T)
    if 'a_pos' in d:
        hr = Image.open(os.path.join(src, 'hair_rgb.png')).convert('RGB')
        ha = Image.open(os.path.join(src, 'hair_a.png')).convert('L')
        hs = min(512, hr.size[0])
        hair = hr.resize((hs, hs), Image.LANCZOS)
        hair.putalpha(ha.resize((hs, hs), Image.LANCZOS))
        th = add_image(png_bytes(hair))
        hi = g.material('rb_hair')
        g.j['materials'][hi] = {'name': 'rb_hair', 'alphaMode': 'MASK', 'alphaCutoff': 0.4, 'doubleSided': True,
                                'pbrMetallicRoughness': {'baseColorTexture': {'index': th}, 'metallicFactor': 0, 'roughnessFactor': 0.6}}
        P2, N2, U2, J2, W2, T2 = part(d, 'a')
        meshes.append(g.mesh('hair', P2, N2, T2, uv=U2, joints=J2, weights=W2, material='rb_hair'))
        tri_count += len(T2)
    # one mesh node per part, skinned, under the root (as the crowd GLBs)
    for k, m in enumerate(meshes):
        g.node(['body', 'hair'][k], root, mesh=m, skin=skin)
    os.makedirs(out, exist_ok=True)
    raw = os.path.join(src, f'{name}.raw.glb')
    g.save(raw)
    dst = os.path.join(out, f'{name}.glb')
    subprocess.run([GLTFPACK, '-i', raw, '-o', dst, '-c', '-kn', '-km', '-ke', '-vp', '14'], check=True, stdout=subprocess.DEVNULL)
    mask.save(os.path.join(out, f'{name}.mask.webp'), 'WEBP', quality=90)
    # mean linear luminance of each recolourable garment (the recolour keeps folds and prints relative to it)
    al = (np.asarray(alb.resize(mask.size), np.float32) / 255) ** 2.2
    lum = al @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    mk = np.asarray(mask, np.float32) / 255
    lums = {k: float((lum * mk[..., c]).sum() / max(mk[..., c].sum(), 1)) for k, c in (('topLum', 0), ('bottomLum', 1))}
    stats = {'name': name, 'tris': int(tri_count), 'kb': os.path.getsize(dst) // 1024, 'height': round(top_y, 3), **{k: round(v, 4) for k, v in lums.items()}}
    json.dump(stats, open(os.path.join(src, 'stats.json'), 'w'))
    print(json.dumps(stats))


if __name__ == '__main__':
    main()
