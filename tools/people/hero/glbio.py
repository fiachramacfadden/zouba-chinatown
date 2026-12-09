"""Minimal GLB reader (node tree) and writer (skinned meshes with morph targets). No dependencies beyond numpy."""
import json
import struct

import numpy as np


def read_json(path):
    b = open(path, "rb").read()
    n = struct.unpack_from("<I", b, 12)[0]
    return json.loads(b[20:20 + n].decode())


def quat_mat(q):
    x, y, z, w = q
    return np.array([
        [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
        [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
        [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
    ])


def mat_quat(m):
    t = np.trace(m)
    if t > 0:
        s = np.sqrt(t + 1.0) * 2
        q = [(m[2, 1] - m[1, 2]) / s, (m[0, 2] - m[2, 0]) / s, (m[1, 0] - m[0, 1]) / s, 0.25 * s]
    elif m[0, 0] > m[1, 1] and m[0, 0] > m[2, 2]:
        s = np.sqrt(1.0 + m[0, 0] - m[1, 1] - m[2, 2]) * 2
        q = [0.25 * s, (m[0, 1] + m[1, 0]) / s, (m[0, 2] + m[2, 0]) / s, (m[2, 1] - m[1, 2]) / s]
    elif m[1, 1] > m[2, 2]:
        s = np.sqrt(1.0 + m[1, 1] - m[0, 0] - m[2, 2]) * 2
        q = [(m[0, 1] + m[1, 0]) / s, 0.25 * s, (m[1, 2] + m[2, 1]) / s, (m[0, 2] - m[2, 0]) / s]
    else:
        s = np.sqrt(1.0 + m[2, 2] - m[0, 0] - m[1, 1]) * 2
        q = [(m[0, 2] + m[2, 0]) / s, (m[1, 2] + m[2, 1]) / s, 0.25 * s, (m[1, 0] - m[0, 1]) / s]
    q = np.array(q)
    return q / np.linalg.norm(q)


def node_world(j):
    """World 4x4 of every node of a glTF JSON (rest pose), and parent indices."""
    N = len(j["nodes"])
    parent = [-1] * N
    for i, n in enumerate(j["nodes"]):
        for c in n.get("children", []):
            parent[c] = i
    local = []
    for n in j["nodes"]:
        m = np.eye(4)
        if "matrix" in n:
            m = np.array(n["matrix"]).reshape(4, 4).T
        else:
            m[:3, :3] = quat_mat(n.get("rotation", [0, 0, 0, 1])) * np.array(n.get("scale", [1, 1, 1]))[None, :]
            m[:3, 3] = n.get("translation", [0, 0, 0])
        local.append(m)
    world = [None] * N

    def w(i):
        if world[i] is None:
            world[i] = local[i] if parent[i] < 0 else w(parent[i]) @ local[i]
        return world[i]

    for i in range(N):
        w(i)
    return world, parent


class GlbWriter:
    def __init__(self):
        self.bin = bytearray()
        self.j = {"asset": {"version": "2.0", "generator": "zouba hero pipeline"}, "scene": 0, "scenes": [{"nodes": []}], "nodes": [], "meshes": [],
                  "accessors": [], "bufferViews": [], "buffers": [{}], "materials": [], "skins": []}

    def _view(self, data, target=None):
        while len(self.bin) % 4:
            self.bin.append(0)
        off = len(self.bin)
        self.bin += data
        v = {"buffer": 0, "byteOffset": off, "byteLength": len(data)}
        if target:
            v["target"] = target
        self.j["bufferViews"].append(v)
        return len(self.j["bufferViews"]) - 1

    def acc(self, arr, ctype, kind, target=None, minmax=False, normalized=False):
        arr = np.ascontiguousarray(arr)
        v = self._view(arr.tobytes(), target)
        a = {"bufferView": v, "componentType": ctype, "count": int(arr.shape[0]), "type": kind}
        if normalized:
            a["normalized"] = True
        if minmax:
            a["min"] = arr.min(axis=0).astype(float).tolist()
            a["max"] = arr.max(axis=0).astype(float).tolist()
        self.j["accessors"].append(a)
        return len(self.j["accessors"]) - 1

    def sparse(self, arr, eps=1e-7):
        """A VEC3 float accessor that stores only its non-zero rows (morph targets touch a small part of the mesh)."""
        arr = np.ascontiguousarray(arr, np.float32)
        nz = np.nonzero(np.abs(arr).max(axis=1) > eps)[0]
        if len(nz) == 0:
            nz = np.array([0])
        if len(nz) > 0.6 * len(arr):
            return self.acc(arr, 5126, "VEC3", 34962, minmax=True)
        iv = self._view(nz.astype(np.uint32).tobytes())
        vv = self._view(arr[nz].tobytes())
        self.j["accessors"].append({"componentType": 5126, "count": int(len(arr)), "type": "VEC3", "min": arr.min(axis=0).astype(float).tolist(), "max": arr.max(axis=0).astype(float).tolist(),
                                    "sparse": {"count": int(len(nz)), "indices": {"bufferView": iv, "componentType": 5125}, "values": {"bufferView": vv}}})
        return len(self.j["accessors"]) - 1

    def node(self, name, parent=None, t=None, r=None, s=None, **extra):
        n = {"name": name, **extra}
        if t is not None:
            n["translation"] = [float(x) for x in t]
        if r is not None:
            n["rotation"] = [float(x) for x in r]
        if s is not None:
            n["scale"] = [float(x) for x in s]
        self.j["nodes"].append(n)
        i = len(self.j["nodes"]) - 1
        if parent is None:
            self.j["scenes"][0]["nodes"].append(i)
        else:
            self.j["nodes"][parent].setdefault("children", []).append(i)
        return i

    def material(self, name):
        for i, m in enumerate(self.j["materials"]):
            if m["name"] == name:
                return i
        self.j["materials"].append({"name": name, "pbrMetallicRoughness": {"baseColorFactor": [0.8, 0.8, 0.8, 1], "metallicFactor": 0, "roughnessFactor": 0.7}})
        return len(self.j["materials"]) - 1

    def mesh(self, name, pos, nrm, tris, uv=None, uv2=None, color=None, joints=None, weights=None, morphs=None, material="default", extras=None):
        """morphs: dict name -> (position deltas, normal deltas or None), dense float arrays."""
        attr = {"POSITION": self.acc(pos.astype(np.float32), 5126, "VEC3", 34962, minmax=True), "NORMAL": self.acc(nrm.astype(np.float32), 5126, "VEC3", 34962)}
        if uv is not None:
            attr["TEXCOORD_0"] = self.acc(uv.astype(np.float32), 5126, "VEC2", 34962)
        if uv2 is not None:
            attr["TEXCOORD_1"] = self.acc(uv2.astype(np.float32), 5126, "VEC2", 34962)
        if color is not None:
            attr["COLOR_0"] = self.acc((np.clip(color, 0, 1) * 255 + 0.5).astype(np.uint8), 5121, "VEC4", 34962, normalized=True)
        if joints is not None:
            attr["JOINTS_0"] = self.acc(joints.astype(np.uint8), 5121, "VEC4", 34962)
            attr["WEIGHTS_0"] = self.acc(weights.astype(np.float32), 5126, "VEC4", 34962)
        idx = self.acc(tris.astype(np.uint32).ravel(), 5125, "SCALAR", 34963)
        prim = {"attributes": attr, "indices": idx, "material": self.material(material)}
        m = {"name": name, "primitives": [prim]}
        if morphs:
            prim["targets"] = []
            names = []
            for k, (dp, dn) in morphs.items():
                t = {"POSITION": self.sparse(dp)}
                if dn is not None:
                    t["NORMAL"] = self.sparse(np.where(np.abs(dn) > 2e-4, dn, 0))
                prim["targets"].append(t)
                names.append(k)
            m["extras"] = {"targetNames": names}
            m["weights"] = [0.0] * len(names)
        if extras:
            m.setdefault("extras", {}).update(extras)
        self.j["meshes"].append(m)
        return len(self.j["meshes"]) - 1

    def skin(self, joint_nodes, inverse_bind):
        ibm = np.stack([m.T for m in inverse_bind]).astype(np.float32).reshape(-1, 16)
        self.j["skins"].append({"joints": joint_nodes, "inverseBindMatrices": self.acc(ibm, 5126, "MAT4")})
        return len(self.j["skins"]) - 1

    def save(self, path):
        j = dict(self.j)
        for k in ("skins", "materials", "meshes"):
            if not j[k]:
                del j[k]
        while len(self.bin) % 4:
            self.bin.append(0)
        j["buffers"] = [{"byteLength": len(self.bin)}]
        js = json.dumps(j, separators=(",", ":")).encode()
        while len(js) % 4:
            js += b" "
        with open(path, "wb") as f:
            f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.bin)))
            f.write(struct.pack("<II", len(js), 0x4E4F534A))
            f.write(js)
            f.write(struct.pack("<II", len(self.bin), 0x004E4942))
            f.write(self.bin)
