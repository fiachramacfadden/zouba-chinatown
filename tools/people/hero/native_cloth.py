"""Builds and loads the cloth solver (native/cloth.c). Needs a C compiler (cc)."""
import ctypes
import os
import subprocess

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
_lib = None


def lib():
    global _lib
    if _lib is None:
        src = f"{HERE}/native/cloth.c"
        out_dir = os.environ.get("HERO_OUT", os.path.abspath(f"{HERE}/../../../out/hero"))
        os.makedirs(out_dir, exist_ok=True)
        so = f"{out_dir}/hero_cloth.so"
        if not os.path.exists(so) or os.path.getmtime(so) < os.path.getmtime(src):
            subprocess.check_call(["cc", "-O3", "-fopenmp", "-shared", "-fPIC", "-o", so, src, "-lm"])
        _lib = ctypes.CDLL(so)
        _lib.cloth_sim.restype = ctypes.c_float
    return _lib


def _p(a, t):
    return a.ctypes.data_as(ctypes.POINTER(t))


def simulate(x, invm, thick, cons, rest, compliance, sdf, origin, voxel, frames=120, substeps=12, dt=1 / 60, gravity=9.81, damping=0.02, friction=0.6, floor_y=-1.0):
    """Runs the cloth and returns (new positions, mean speed at the end). sdf: (nz, ny, nx) float32 grid of signed
    distance to the body in metres, origin its corner (x, y, z), voxel its spacing."""
    x = np.ascontiguousarray(x, np.float32).copy()
    invm = np.ascontiguousarray(invm, np.float32)
    thick = np.ascontiguousarray(np.broadcast_to(thick, (len(x),)), np.float32)
    cons = np.ascontiguousarray(cons, np.int32)
    rest = np.ascontiguousarray(rest, np.float32)
    compliance = np.ascontiguousarray(np.broadcast_to(compliance, (len(cons),)), np.float32)
    sdf = np.ascontiguousarray(sdf, np.float32)
    nz, ny, nx = sdf.shape
    f = ctypes.c_float
    sp = lib().cloth_sim(_p(x, f), _p(invm, f), _p(thick, f), len(x), _p(cons, ctypes.c_int), _p(rest, f), _p(compliance, f), len(cons),
                         _p(sdf, f), nx, ny, nz, f(origin[0]), f(origin[1]), f(origin[2]), f(voxel),
                         frames, substeps, f(dt), f(gravity), f(damping), f(friction), f(floor_y))
    return x.astype(np.float64), float(sp)
