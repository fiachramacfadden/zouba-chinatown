"""Builds and loads the native helpers (native/hero_native.c). Needs a C compiler (cc)."""
import ctypes
import os
import subprocess

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
_lib = None


def lib():
    global _lib
    if _lib is not None:
        return _lib
    src = f"{HERE}/native/hero_native.c"
    out_dir = os.environ.get("HERO_OUT", os.path.abspath(f"{HERE}/../../../out/hero"))
    os.makedirs(out_dir, exist_ok=True)
    so = f"{out_dir}/hero_native.so"
    if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src):
        subprocess.check_call(["cc", "-O3", "-fopenmp", "-shared", "-fPIC", "-o", so, src, "-lm"])
    _lib = ctypes.CDLL(so)
    return _lib


def _p(a, t):
    return a.ctypes.data_as(ctypes.POINTER(t))


def raster_uv(uv, tris, rw, rh):
    """Per texel of a rw x rh texture: triangle index (-1 where empty) and the first two barycentric weights. uv has v down."""
    uv = np.ascontiguousarray(uv, np.float64)
    tris = np.ascontiguousarray(tris, np.int32)
    face = np.empty(rw * rh, np.int32)
    bary = np.zeros((rw * rh, 2), np.float32)
    lib().raster_uv(_p(uv, ctypes.c_double), _p(tris, ctypes.c_int), len(tris), rw, rh, _p(face, ctypes.c_int), _p(bary, ctypes.c_float))
    return face.reshape(rh, rw), bary.reshape(rh, rw, 2)


def occlusion(v, tris, p, n, rays=64, maxd=0.06, bias=2e-4, thick_max=0.03, want_thick=True):
    """Ambient occlusion (1 open), bent normal and thickness (metres through the solid) at points p with normals n."""
    v = np.ascontiguousarray(v, np.float32)
    tris = np.ascontiguousarray(tris, np.int32)
    p = np.ascontiguousarray(p, np.float32)
    n = np.ascontiguousarray(n, np.float32)
    ao = np.empty(len(p), np.float32)
    bent = np.empty((len(p), 3), np.float32)
    th = np.empty(len(p), np.float32)
    lib().occlusion(_p(v, ctypes.c_float), len(v), _p(tris, ctypes.c_int), len(tris), _p(p, ctypes.c_float), _p(n, ctypes.c_float), len(p), rays,
                    ctypes.c_float(maxd), ctypes.c_float(bias), _p(ao, ctypes.c_float), _p(bent, ctypes.c_float), _p(th, ctypes.c_float) if want_thick else None, ctypes.c_float(thick_max))
    return ao, bent, th


def raycast(v, tris, o, d, maxd=1.0):
    v = np.ascontiguousarray(v, np.float32)
    tris = np.ascontiguousarray(tris, np.int32)
    o = np.ascontiguousarray(o, np.float32)
    d = np.ascontiguousarray(d, np.float32)
    out = np.empty(len(o), np.float32)
    lib().raycast(_p(v, ctypes.c_float), len(v), _p(tris, ctypes.c_int), len(tris), _p(o, ctypes.c_float), _p(d, ctypes.c_float), len(o), ctypes.c_float(maxd), _p(out, ctypes.c_float))
    return out
