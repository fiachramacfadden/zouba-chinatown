"""Second step of a scan: put bl_scanrig.py's output on the crowd skeleton and write the game GLB.

  python3 assemble_scan.py <work dir> <out.glb> [--sex m|f] [--tex 2048] [--no-normal]

Reuses tools/people/crowd/assemble.py: the crowd skeleton (Rocketbox biped, engine bone names) fitted to the
joints with the same swing method, the texture bleed, glbio and gltfpack. Opaque, single-sided, no alpha anywhere.
"""
import json, os, subprocess, sys
import numpy as np
from PIL import Image

CROWD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'crowd')
sys.path.insert(0, CROWD)
import assemble as A  # noqa: E402
glbio = A.glbio


def main():
    work, dst = sys.argv[1], sys.argv[2]
    arg = lambda k, d: type(d)(sys.argv[sys.argv.index(k) + 1]) if k in sys.argv else d
    sex, tex = arg('--sex', 'm'), arg('--tex', 2048)
    d = np.load(os.path.join(work, 'mesh.npz'))
    jj = json.load(open(os.path.join(work, 'joints.json')))
    J = jj['joints']
    joints = {k: {'head': v, 'tail': v} for k, v in J.items()}
    for side in 'LR':
        for f in range(1, 6):
            joints[f'finger{f}-3.{side}']['tail'] = J[f'tip{f}.{side}']
    top_y = float(d['pos'][:, 1].max())
    skel = A.skeleton(joints, top_y, sex)
    g = glbio.GlbWriter()
    g.j['asset']['generator'] = 'zouba crowd people (scan)'
    name = os.path.splitext(os.path.basename(dst))[0]
    root, sc, skin = A.write_skeleton(g, skel, name)

    # per-corner -> indexed
    pos, nrm, uv, vid = d['pos'], d['nrm'], d['uv'], d['vid']
    key = np.concatenate([vid[:, None].astype(np.float64), np.round(uv * 8192), np.round(nrm * 64)], axis=1)
    uniq, inv = np.unique(key, axis=0, return_inverse=True)
    inv = inv.ravel()
    first = np.zeros(len(uniq), np.int64)
    first[inv[::-1]] = np.arange(len(inv))[::-1]
    P, N, U, V = pos[first], nrm[first], uv[first], vid[first]
    N = N / np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-8)
    wn = [str(x) for x in d['wnames']]
    Wc = np.zeros((d['w'].shape[0], len(A.BONE_NAMES)), np.float32)
    for i, b in enumerate(wn):
        Wc[:, A.BONE_NAMES.index(b)] += d['w'][:, i]
    # any vertex the heat solve missed follows the nearest weighted vertex
    zero = Wc.sum(1) == 0
    if zero.any():
        vp = np.zeros((Wc.shape[0], 3))
        vp[vid] = pos
        ok = np.where(~zero)[0]
        for z in np.where(zero)[0]:
            Wc[z] = Wc[ok[np.argmin(((vp[ok] - vp[z]) ** 2).sum(1))]]
    Wv = Wc[V]
    idx = np.argsort(-Wv, axis=1)[:, :4]
    w = np.take_along_axis(Wv, idx, axis=1)
    w = w / np.maximum(w.sum(axis=1, keepdims=True), 1e-9)
    idx[w == 0] = 0
    T = inv.reshape(-1, 3)

    cov = A.raster(U, T, ['x'] * len(T), {'x': (255, 255, 255)}, tex, grow=1)
    alb = A.bleed(Image.open(os.path.join(work, 'albedo.png')).convert('RGB').resize((tex, tex), Image.LANCZOS), cov, steps=48)
    images = [A.png_bytes(alb)]
    use_n = '--no-normal' not in sys.argv and os.path.exists(os.path.join(work, 'normal.png'))
    if use_n:
        images.append(A.png_bytes(A.bleed(Image.open(os.path.join(work, 'normal.png')).convert('RGB').resize((tex, tex), Image.LANCZOS), cov, steps=48)))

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
    g.j['materials'][mi] = {'name': 'rb_body', 'pbrMetallicRoughness': {'baseColorTexture': {'index': ti[0]}, 'metallicFactor': 0, 'roughnessFactor': 0.82}}
    if use_n:
        g.j['materials'][mi]['normalTexture'] = {'index': ti[1], 'scale': 0.6}
    m = g.mesh('body', P, N, T, uv=U, joints=idx, weights=w, material='rb_body')
    g.node('body', root, mesh=m, skin=skin)
    raw = os.path.join(work, name + '.raw.glb')
    g.save(raw)
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    subprocess.run([A.GLTFPACK, '-i', raw, '-o', dst, '-c', '-kn', '-km', '-ke', '-vp', '14'], check=True, stdout=subprocess.DEVNULL)
    print(json.dumps({'name': name, 'tris': int(len(T)), 'kb': os.path.getsize(dst) // 1024, 'height': round(top_y, 3), 'refilled': int(zero.sum())}))


if __name__ == '__main__':
    main()
