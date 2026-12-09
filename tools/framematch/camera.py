"""Camera model shared by the frame-match solver and the sheets.

Same convention as the render driver (driver.mjs) and three.js:
  yaw   compass bearing in degrees (0 = north, +z; 90 = east, which is -x because x points west)
  pitch degrees, positive looks up;  roll degrees, positive = camera turned clockwise
  vfov  vertical field of view in degrees for an image W x H
World point (x, y, z): x metres west, y up, z north.
"""
import math
import numpy as np

D = math.pi / 180


def rot(yaw, pitch, roll):
    """three.js Euler 'YXZ' with (pitch, pi - yaw, -roll): R = Ry @ Rx @ Rz (camera -> world)."""
    ay, ax, az = math.pi - yaw * D, pitch * D, -roll * D
    cy, sy, cx, sx, cz, sz = math.cos(ay), math.sin(ay), math.cos(ax), math.sin(ax), math.cos(az), math.sin(az)
    Ry = np.array([[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]])
    Rx = np.array([[1, 0, 0], [0, cx, -sx], [0, sx, cx]])
    Rz = np.array([[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]])
    return Ry @ Rx @ Rz


def focal_px(vfov, H):
    return (H / 2) / math.tan(vfov * D / 2)


def project(cam, P, W, H):
    """World points (N,3) -> pixels (N,2) and camera-space depth (N,) (depth > 0 in front)."""
    R = rot(cam['yaw'], cam['pitch'], cam.get('roll', 0))
    C = np.array([cam['x'], cam['h'], cam['z']])
    Pc = (np.asarray(P, float) - C) @ R  # = R^T (P - C)
    f = focal_px(cam['vfov'], H)
    depth = -Pc[:, 2]
    u = W / 2 + f * Pc[:, 0] / depth
    v = H / 2 - f * Pc[:, 1] / depth
    return np.stack([u, v], 1), depth


def project_dir(cam, d, W, H):
    """Vanishing point of world direction d (3,)."""
    R = rot(cam['yaw'], cam['pitch'], cam.get('roll', 0))
    dc = np.asarray(d, float) @ R
    f = focal_px(cam['vfov'], H)
    if dc[2] > -1e-9:
        dc = -dc  # the vanishing point of the line, whichever way it is given
    return np.array([W / 2 + f * dc[0] / -dc[2], H / 2 - f * dc[1] / -dc[2]])


def vfov_from_35mm(f35, W, H):
    """35 mm-equivalent focal length (diagonal definition, 43.27 mm) -> vertical fov for a W x H frame."""
    diag = math.hypot(W, H)
    sensor_h = 43.27 * H / diag
    return 2 * math.atan(sensor_h / 2 / f35) / D


def f35_from_vfov(vfov, W, H):
    diag = math.hypot(W, H)
    sensor_h = 43.27 * H / diag
    return sensor_h / 2 / math.tan(vfov * D / 2)


def bearing(dx_west, dz_north):
    """Compass bearing of a ground direction given in the game frame."""
    return (math.atan2(-dx_west, dz_north) / D) % 360
