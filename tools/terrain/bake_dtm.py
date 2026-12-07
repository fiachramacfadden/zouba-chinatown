#!/usr/bin/env python3
"""Bake the Chinatown bare-earth heightfield: public/data/terrain/chinatown_dtm.bin

Reproducible: run from the repo root (network needed on the first run only)

    pip install numpy pillow tifffile imagecodecs
    python3 tools/terrain/bake_dtm.py            # writes the .bin, a .json sidecar and preview PNGs
    python3 tools/terrain/bake_dtm.py --report   # also prints the street profiles

Method (see docs/terrain/DATA.md for the reasoning and the licences):
  1. Copernicus DEM GLO-30 (DSM, 1 arc-second, EGM2008 heights, commercial use allowed) is read
     from the public AWS bucket and cut to the play area. It sees roofs and canopy, not the street.
  2. Bare earth from the DSM: every DEM cell gets an obstruction weight from the building
     footprints the game already ships (OSM / URA, see SOURCES.md) and the NParks tree
     inventory. An iterative, weighted lower-envelope fit (Gaussian normalised convolution that
     keeps down-weighting cells standing above the current surface) removes roofs and canopy.
  3. Open-licence corrections, all in tools/terrain/anchors.json: relative street gradients from
     OSM (incline=*, highway=steps: one 15 cm riser per step), surveyed facts with an open source,
     and the shoreline/reclamation rule (Telok Ayer St, the 1820s shore, sits within ~1 m of the
     coastal plain). Each anchor pulls the surface with a Gaussian of its own radius.
  4. Streets: every road centre line is sampled and smoothed along its length (a vertical curve,
     the way a road is graded), the carriageway gets a 2.5 % parabolic camber (crown at the centre
     line, zero at the kerb, so kerb heights stay consistent) and the footpaths beyond take the
     road edge height, easing back into the bare earth over 8 m.
  5. Heights are made relative to the street at the game origin (South Bridge Rd / Maxwell Rd /
     Neil Rd junction), quantised to centimetres and written as delta-coded, deflated int16 on a
     2 m grid (format: src/game/terrain/heightfield.ts).

Downloads are cached in tools/terrain/.cache (git-ignored). Raw DEMs are never committed.
"""
import argparse
import json
import math
import os
import struct
import sys
import urllib.request
import zlib

import numpy as np
from PIL import Image, ImageDraw

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))
CACHE = os.path.join(ROOT, 'tools', 'terrain', '.cache')
OUT_BIN = os.path.join(ROOT, 'public', 'data', 'terrain', 'chinatown_dtm.bin')
OUT_META = os.path.join(ROOT, 'public', 'data', 'terrain', 'chinatown_dtm.json')
UA = 'zouba-build/1.0'

# game frame (src/game/chinatownGps.ts)
LAT0, LNG0 = 1.28098, 103.84452
MX = 111320 * math.cos(math.radians(LAT0))  # metres per degree of longitude (x = -dlng * MX: x points WEST)
MZ = 110574  # metres per degree of latitude (z north)

# output grid (matches the 1200 m street mask, src/game/singaporeWorld.ts maskBounds)
MIN_X, MIN_Z, SIZE, CELL = -600.0, -600.0, 1200.0, 2.0
N = int(SIZE / CELL) + 1  # 601

COP_URL = 'https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N01_00_E103_00_DEM/Copernicus_DSM_COG_10_N01_00_E103_00_DEM.tif'
SRTM_URL = 'https://elevation-tiles-prod.s3.amazonaws.com/skadi/N01/N01E103.hgt.gz'

CAMBER = 0.025  # crossfall of a two-way carriageway (LTA Standard Details: 2.5 %)
CAMBER_ONEWAY = 0.02  # one-way: same crown, gentler (most Chinatown one-ways are crowned, not tilted)
MAX_GRADE = 0.12  # steepest street grade kept (Singapore's steepest town streets are ~10-12 %)
ROAD_SIGMA = 10.0  # metres: longitudinal smoothing of the road profile (a vertical curve)
ENV_SIGMA = (1.2, 0.85)  # DEM cells: envelope kernel, coarse then fine passes
STEP_RISE = 0.15  # metres per step (OSM step_count anchors)
EASE = 8.0  # metres: footpath edge back into bare earth


def to_local(lat, lng):
    return -(lng - LNG0) * MX, (lat - LAT0) * MZ


def fetch(url, name):
    os.makedirs(CACHE, exist_ok=True)
    path = os.path.join(CACHE, name)
    if not os.path.exists(path):
        print('download', url, file=sys.stderr)
        req = urllib.request.Request(url, headers={'User-Agent': UA})
        with urllib.request.urlopen(req, timeout=120) as r, open(path + '.part', 'wb') as f:
            while True:
                b = r.read(1 << 20)
                if not b:
                    break
                f.write(b)
        os.replace(path + '.part', path)
    return path


def gauss_kernel(sigma_px):
    r = max(1, int(math.ceil(sigma_px * 3)))
    x = np.arange(-r, r + 1, dtype=np.float64)
    k = np.exp(-0.5 * (x / sigma_px) ** 2)
    return k / k.sum()


def blur(a, sigma_px):
    """separable Gaussian, edge-normalised (zero padding divided by the blurred ones)"""
    k = gauss_kernel(sigma_px)
    def conv(v):
        out = np.apply_along_axis(lambda r: np.convolve(r, k, mode='same'), 1, v)
        return np.apply_along_axis(lambda c: np.convolve(c, k, mode='same'), 0, out)
    return conv(a.astype(np.float64)) / np.maximum(conv(np.ones_like(a, dtype=np.float64)), 1e-9)


def wblur(v, w, sigma_px):
    """normalised convolution: weighted Gaussian mean of v with weights w"""
    k = gauss_kernel(sigma_px)
    def conv(a):
        out = np.apply_along_axis(lambda r: np.convolve(r, k, mode='same'), 1, a)
        return np.apply_along_axis(lambda c: np.convolve(c, k, mode='same'), 0, out)
    num = conv(v * w)
    den = conv(w)
    return num / np.maximum(den, 1e-9), den


def bilinear(img, fx, fz):
    """sample img (rows = z index, cols = x index) at fractional indices"""
    h, w = img.shape
    fx = np.clip(fx, 0, w - 1.000001)
    fz = np.clip(fz, 0, h - 1.000001)
    i = np.floor(fx).astype(int)
    j = np.floor(fz).astype(int)
    tx = fx - i
    tz = fz - j
    a = img[j, i] * (1 - tx) + img[j, i + 1] * tx
    b = img[j + 1, i] * (1 - tx) + img[j + 1, i + 1] * tx
    return a * (1 - tz) + b * tz


# ---------------------------------------------------------------- inputs

def load_copernicus():
    import tifffile
    path = fetch(COP_URL, 'Copernicus_DSM_COG_10_N01_00_E103_00_DEM.tif')
    with tifffile.TiffFile(path) as t:
        p = t.pages[0]
        a = p.asarray().astype(np.float64)
        tp = p.tags['ModelTiepointTag'].value
        sc = p.tags['ModelPixelScaleTag'].value
    # PixelIsPoint vs Area: Copernicus COGs tie the pixel corner at (103, 2); centres are half a pixel in
    lon0, lat0, dlon, dlat = tp[3], tp[4], sc[0], sc[1]
    return a, lon0 + dlon / 2, lat0 - dlat / 2, dlon, dlat


def load_srtm():
    import gzip
    path = fetch(SRTM_URL, 'N01E103.hgt.gz')
    with gzip.open(path) as f:
        raw = f.read()
    s = int(math.sqrt(len(raw) // 2))
    a = np.frombuffer(raw, '>i2').reshape(s, s).astype(np.float64)
    d = 1 / (s - 1)
    return a, 103.0, 2.0, d, d  # hgt: pixel centres on whole degrees


def crop_dem(a, lonc, latc, dlon, dlat, margin=320):
    """cut the DEM to the window plus a margin; return values and each cell centre's local x, z"""
    lng_w = LNG0 - (MIN_X + SIZE + margin) / MX  # most westerly (largest x)
    lng_e = LNG0 - (MIN_X - margin) / MX
    lat_s = LAT0 + (MIN_Z - margin) / MZ
    lat_n = LAT0 + (MIN_Z + SIZE + margin) / MZ
    c0 = int(math.floor((lng_w - lonc) / dlon))
    c1 = int(math.ceil((lng_e - lonc) / dlon))
    r0 = int(math.floor((latc - lat_n) / dlat))
    r1 = int(math.ceil((latc - lat_s) / dlat))
    sub = a[r0:r1 + 1, c0:c1 + 1]
    cols = lonc + np.arange(c0, c1 + 1) * dlon
    rows = latc - np.arange(r0, r1 + 1) * dlat
    X = -(cols - LNG0) * MX
    Z = (rows - LAT0) * MZ
    return sub, X, Z


def load_json(rel):
    with open(os.path.join(ROOT, rel)) as f:
        return json.load(f)


def footprints():
    """(ring, height m) for every footprint the game ships; unknown heights get a typical value"""
    rings = []
    real = load_json('public/data/chinatown_real.json')
    rings += [(b['p'], b.get('h') or 12) for b in real['buildings']]
    rings += [(h['p'], 15) for h in real['heroes'].values()]
    osm = load_json('public/data/singapore_osm.json')
    rings += [(b['p'], b.get('h') or 12) for b in osm['buildings']]
    mp = load_json('public/data/open/mp25_buildings.json')
    rings += [(it['p'][0], 20) for it in mp['items']]
    hdb = load_json('public/data/open/hdb_blocks.json')
    for it in hdb.get('items', []):
        p = it.get('p') if isinstance(it, dict) else None
        if p and isinstance(p[0][0], list):
            rings.append((p[0], 40))
    return rings


def obstruction_raster(x0, z0, w, h):
    """1 m rasters (rows = z from z0 upward, cols = x from x0): building cover, building height,
    canopy cover and canopy height"""
    hi = Image.new('I', (w, h), 0)
    dr = ImageDraw.Draw(hi)
    rings = footprints()
    # low first, so a tower inside a podium outline keeps its own height
    for r, hgt in sorted(rings, key=lambda t: t[1]):
        if len(r) >= 3:
            dr.polygon([(p[0] - x0, p[1] - z0) for p in r], fill=int(max(1, hgt) * 10))
    bh = np.asarray(hi, dtype=np.float64) / 10.0
    bld = (bh > 0).astype(np.float64)
    can = Image.new('I', (w, h), 0)
    dc = ImageDraw.Draw(can)
    t = load_json('public/data/open/trees.json')
    f = t['fields']
    ix, iz, ih = f.index('x'), f.index('z'), f.index('heightMaxM')
    for it in sorted(t['items'], key=lambda q: q[ih] or 10):
        hgt = it[ih] or 10
        r = max(2.0, min(9.0, hgt * 0.35))
        cx, cz = it[ix] - x0, it[iz] - z0
        dc.ellipse([cx - r, cz - r, cx + r, cz + r], fill=int(hgt * 10))
    ch = np.asarray(can, dtype=np.float64) / 10.0
    canopy = (ch > 0).astype(np.float64) * (1 - bld)
    return bld, bh, canopy, ch * canopy


def roads():
    real = load_json('public/data/chinatown_real.json')
    out = []
    for r in real['roads']:
        if r.get('k') in ('footway', 'steps', 'path', 'pedestrian', 'cycleway'):
            continue
        out.append({'p': r['p'], 'w': r.get('w', 6.0), 'n': r.get('n'), 'ow': r.get('ow', 0), 'k': r.get('k')})
    osm = load_json('public/data/singapore_osm.json')
    # roads beyond the detailed area, so the surface stays road-graded right to the mask edge
    for r in osm['roads']:
        p = r['p']
        if all(abs(q[0]) < 560 and abs(q[1]) < 560 for q in p):
            continue
        if not any(abs(q[0]) < 650 and abs(q[1]) < 650 for q in p):
            continue
        if r.get('k') in ('footway', 'steps', 'path', 'pedestrian', 'cycleway', 'service'):
            continue
        out.append({'p': p, 'w': r.get('w', 7.0), 'n': None, 'ow': 0, 'k': r.get('k')})
    return out


# ---------------------------------------------------------------- bare earth

def bare_earth(dsm, X, Z, label):
    """Bare earth on the DEM grid.

    A 30 m DSM cell in a street of shophouses sees a blend of roofs, street and canopy. With the
    footprints and their heights known, each cell's object load is Hm = mean height of what stands
    in it (buildings, canopy at half weight, as X-band radar partly sees through crowns). Then
    DSM ~ ground + alpha * Hm; alpha is fitted here (least squares against a smooth ground), the
    load removed, and a weighted iterative lower envelope (cells standing above the current
    surface are down-weighted) cleans what is left: towers' radar layover, missing footprints.
    """
    dx = abs(X[1] - X[0])
    dz = abs(Z[1] - Z[0])
    x0, z0 = math.floor(X.min() - dx), math.floor(Z.min() - dz)
    w = int(math.ceil(X.max() + dx - x0)) + 1
    h = int(math.ceil(Z.max() + dz - z0)) + 1
    bld, bh, can, chh = obstruction_raster(x0, z0, w, h)
    load = bh * bld + 0.5 * chh
    cov_b = np.zeros(dsm.shape)
    cov_c = np.zeros(dsm.shape)
    Hm = np.zeros(dsm.shape)
    hx, hz = int(dx / 2), int(dz / 2)
    for j, z in enumerate(Z):
        zi = int(round(z - z0))
        for i, x in enumerate(X):
            xi = int(round(x - x0))
            sl = (slice(max(0, zi - hz), zi + hz + 1), slice(max(0, xi - hx), xi + hx + 1))
            cov_b[j, i] = bld[sl].mean()
            cov_c[j, i] = can[sl].mean()
            Hm[j, i] = load[sl].mean()
    obstr = np.clip(cov_b + 0.6 * cov_c, 0, 1)
    w0 = (1 - obstr) ** 1.5 / (1 + Hm / 15) + 0.02
    # fit alpha: DSM - alpha * Hm should not correlate with Hm once the broad ground is removed
    alpha = 0.6
    for _ in range(6):
        Gs, _ = wblur(dsm - alpha * Hm, w0, 2.5)
        r = dsm - Gs
        m = Hm < 60
        alpha = float(np.clip((r[m] * Hm[m]).sum() / max((Hm[m] ** 2).sum(), 1e-9), 0.2, 1.0))
    R = dsm - alpha * Hm
    G, _ = wblur(R, w0, ENV_SIGMA[0])
    for it in range(12):
        r = R - G
        wr = np.where(r < 0.5, 1.0, np.exp(-((r - 0.5) / 1.5) ** 2))
        # only built-up cells are suspected of standing above the ground: an open hilltop
        # (Pearl's Hill) is the ground, and an envelope would erode every convex top
        wr = 1 - (1 - wr) * np.clip(cov_b / 0.15, 0, 1) * np.clip((Hm - 4) / 12, 0.15, 1)
        G, den = wblur(R, w0 * wr, ENV_SIGMA[0] if it < 6 else ENV_SIGMA[1])
    Gb, _ = wblur(R, w0 * wr, 3.0)
    conf = np.clip(den / 0.25, 0, 1)
    G = conf * G + (1 - conf) * Gb
    stats = {'label': label, 'cells': int(dsm.size), 'alpha': round(alpha, 3), 'meanBuildingCover': round(float(cov_b.mean()), 3), 'meanCanopyCover': round(float(cov_c.mean()), 3)}
    print('bare earth', stats, file=sys.stderr)
    return G, obstr, stats


# ---------------------------------------------------------------- anchors and roads on the 2 m grid

def apply_anchors(H, gx, gz, anchors):
    """anchors: absolute (EGM2008 m) or relative-to-origin pulls, each a Gaussian blend"""
    Xg, Zg = np.meshgrid(gx, gz)
    def h_at(x, z):
        return float(bilinear(H, np.array([(x - MIN_X) / CELL]), np.array([(z - MIN_Z) / CELL]))[0])
    def pull(x, z, s, dh):
        H[...] += dh * np.exp(-((Xg - x) ** 2 + (Zg - z) ** 2) / (2 * s * s))
    osm_ways = {}
    for cls in load_json('public/data/open/osm_lines.json')['items'].values():
        for e in cls:
            osm_ways[e['id']] = e
    for a in anchors:
        if a.get('kind') == 'steps':
            e = osm_ways.get(a['osm'])
            if not e:
                print('anchor: OSM way missing', a['osm'], file=sys.stderr)
                continue
            (x0, z0), (x1, z1) = e['p'][0], e['p'][-1]
            sign = -1 if e['tags'].get('incline') == 'down' else 1
            want = sign * a['steps'] * STEP_RISE
            have = h_at(x1, z1) - h_at(x0, z0)
            c = want - have
            pull(x1, z1, a.get('radius', 10), c / 2)
            pull(x0, z0, a.get('radius', 10), -c / 2)
            continue
        if a.get('kind') not in ('abs', 'rel', 'delta'):
            continue
        x, z = a['x'], a['z']
        s = a.get('radius', 25.0)
        wgt = a.get('weight', 1.0) * np.exp(-((Xg - x) ** 2 + (Zg - z) ** 2) / (2 * s * s))
        if a['kind'] == 'delta':
            H += wgt * a['dh']
            continue
        cur = bilinear(H, np.array([(x - MIN_X) / CELL]), np.array([(z - MIN_Z) / CELL]))[0]
        target = a['h'] if a['kind'] == 'abs' else a['h'] + H_ORIGIN_REF[0]
        H += wgt * (target - cur)
    return H


H_ORIGIN_REF = [0.0]


def resample_line(p, step):
    pts = []
    for (ax, az), (bx, bz) in zip(p[:-1], p[1:]):
        L = math.hypot(bx - ax, bz - az)
        n = max(1, int(math.ceil(L / step)))
        for k in range(n):
            t = k / n
            pts.append((ax + (bx - ax) * t, az + (bz - az) * t))
    pts.append(tuple(p[-1]))
    return np.array(pts)


def smooth_profile(h, s, sigma):
    """Gaussian smoothing along arc length s (non-uniform spacing allowed)"""
    out = np.empty_like(h)
    for i in range(len(h)):
        w = np.exp(-0.5 * ((s - s[i]) / sigma) ** 2)
        out[i] = (w * h).sum() / w.sum()
    return out


def limit_grade(h, s, g):
    """Cap a road profile's grade by cutting, never filling: the profile becomes the lower envelope
    h_i = min_j (h_j + g |s_i - s_j|). The 30 m DEM smears a hillside onto the street at its foot
    (Park Crescent under Pearl's Hill, behind its retaining wall); the street is graded down into
    the slope there, as it is on site, and the bank (pearlsHill.ts) takes the difference."""
    if len(h) < 3:
        return h
    return np.min(h[None, :] + g * np.abs(s[:, None] - s[None, :]), axis=1)


def burn_roads(H, rds, steps_fix):
    """grade every carriageway along its centre line and add camber; footpaths ease into the ground"""
    n = H.shape[0]
    acc = np.zeros_like(H)  # weighted road height
    wsum = np.zeros_like(H)
    camb = np.zeros_like(H)  # weighted camber
    core = np.zeros_like(H)  # 1 on the carriageway / footpath, easing to 0
    cnt = np.zeros_like(H)  # carriageway overlap count (junctions)
    profiles = []
    for r in rds:
        P = resample_line(r['p'], 2.0)
        if len(P) < 2:
            continue
        seg = np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1]))
        s = np.concatenate([[0], np.cumsum(seg)])
        hs = bilinear(H, (P[:, 0] - MIN_X) / CELL, (P[:, 1] - MIN_Z) / CELL)
        # smooth over the piece extended straight on past both ends, so pieces meeting at a
        # junction see the same ground there (one-sided smoothing left steps of up to 2 m)
        ext = 2 * ROAD_SIGMA
        d0 = P[0] - P[1]; d0 = d0 / max(np.hypot(*d0), 1e-9)
        d1 = P[-1] - P[-2]; d1 = d1 / max(np.hypot(*d1), 1e-9)
        k = np.arange(1, int(ext / 2) + 1) * 2.0
        pre = P[0][None, :] + d0[None, :] * k[::-1, None]
        post = P[-1][None, :] + d1[None, :] * k[:, None]
        PE = np.vstack([pre, P, post])
        sE = np.concatenate([-k[::-1], s, s[-1] + k])
        hE = bilinear(H, (PE[:, 0] - MIN_X) / CELL, (PE[:, 1] - MIN_Z) / CELL)
        profE = smooth_profile(hE, sE, ROAD_SIGMA)
        profE = limit_grade(profE, sE, MAX_GRADE)
        prof = profE[len(k):len(k) + len(P)]
        half = max(2.5, r['w'] / 2)
        crown = half * (CAMBER_ONEWAY if r['ow'] else CAMBER)
        reach = half + 4.0 + EASE
        profiles.append({'n': r['n'], 'p': P, 's': s, 'h': prof, 'raw': hs})
        # rasterise: each grid node near a segment takes the profile at its foot point
        x0 = max(0, int((P[:, 0].min() - reach - MIN_X) / CELL))
        x1 = min(n - 1, int((P[:, 0].max() + reach - MIN_X) / CELL) + 1)
        z0 = max(0, int((P[:, 1].min() - reach - MIN_Z) / CELL))
        z1 = min(n - 1, int((P[:, 1].max() + reach - MIN_Z) / CELL) + 1)
        if x0 > x1 or z0 > z1:
            continue
        gx = MIN_X + np.arange(x0, x1 + 1) * CELL
        gz = MIN_Z + np.arange(z0, z1 + 1) * CELL
        Xg, Zg = np.meshgrid(gx, gz)
        best_d = np.full(Xg.shape, np.inf)
        best_h = np.zeros(Xg.shape)
        for k in range(len(P) - 1):
            ax, az = P[k]
            bx, bz = P[k + 1]
            ddx, ddz = bx - ax, bz - az
            L2 = ddx * ddx + ddz * ddz
            if L2 < 1e-6:
                continue
            t = np.clip(((Xg - ax) * ddx + (Zg - az) * ddz) / L2, 0, 1)
            d = np.hypot(ax + ddx * t - Xg, az + ddz * t - Zg)
            m = d < best_d
            best_d[m] = d[m]
            best_h[m] = prof[k] + (prof[k + 1] - prof[k]) * t[m]
        # weights: full on the carriageway and footpath, Hermite ease beyond
        u = np.clip((best_d - half - 4.0) / EASE, 0, 1)
        wgt = 1 - u * u * (3 - 2 * u)
        prox = 1.0 / (1.0 + best_d) ** 2
        on = best_d < half
        cam = np.where(on, crown * (1 - (best_d / half) ** 2), 0.0)
        sl = (slice(z0, z1 + 1), slice(x0, x1 + 1))
        # weights fade with the ease, so a road's influence ends smoothly where another's takes over
        acc[sl] += best_h * prox * wgt
        wsum[sl] += prox * wgt
        camb[sl] += cam * prox * wgt
        core[sl] = np.maximum(core[sl], wgt)
        cnt[sl] += on
    road_h = np.where(wsum > 0, acc / np.maximum(wsum, 1e-12), H)
    cam = np.where(wsum > 0, camb / np.maximum(wsum, 1e-12), 0)
    # junctions (two carriageways overlap): the crowns merge into a flat table
    cam = np.where(cnt > 1, cam * 0.35, cam)
    out = H * (1 - core) + road_h * core + cam
    return out, profiles


def burn_steps(H):
    """Grade a straight ramp under every surface OSM flight of steps (the game builds the treads on
    it, src/game/terrain/steps.ts): the ground between the flight's two ends rises linearly with
    arc length inside a 2 m corridor, easing back to the surface over 3 m."""
    n = H.shape[0]
    flights = 0
    for e in load_json('public/data/open/osm_lines.json')['items'].get('steps', []):
        t = e['tags']
        try:
            layer = float(t.get('layer', 0) or 0)
            level = float(str(t.get('level', 0)).split(';')[0] or 0)
        except ValueError:
            layer, level = 0, 0
        if layer != 0 or level < 0:
            continue
        P = resample_line(e['p'], 1.0)
        if len(P) < 2:
            continue
        seg = np.hypot(np.diff(P[:, 0]), np.diff(P[:, 1]))
        s = np.concatenate([[0], np.cumsum(seg)])
        if s[-1] < 1:
            continue
        hs = bilinear(H, (P[:, 0] - MIN_X) / CELL, (P[:, 1] - MIN_Z) / CELL)
        prof = hs[0] + (hs[-1] - hs[0]) * s / s[-1]
        flights += 1
        reach = 1.0 + 3.0
        x0 = max(0, int((P[:, 0].min() - reach - MIN_X) / CELL)); x1 = min(n - 1, int((P[:, 0].max() + reach - MIN_X) / CELL) + 1)
        z0 = max(0, int((P[:, 1].min() - reach - MIN_Z) / CELL)); z1 = min(n - 1, int((P[:, 1].max() + reach - MIN_Z) / CELL) + 1)
        gx = MIN_X + np.arange(x0, x1 + 1) * CELL
        gz = MIN_Z + np.arange(z0, z1 + 1) * CELL
        Xg, Zg = np.meshgrid(gx, gz)
        best_d = np.full(Xg.shape, np.inf)
        best_h = np.zeros(Xg.shape)
        for k in range(len(P) - 1):
            ax, az = P[k]; bx, bz = P[k + 1]
            ddx, ddz = bx - ax, bz - az
            L2 = ddx * ddx + ddz * ddz
            if L2 < 1e-9:
                continue
            tt = np.clip(((Xg - ax) * ddx + (Zg - az) * ddz) / L2, 0, 1)
            d = np.hypot(ax + ddx * tt - Xg, az + ddz * tt - Zg)
            m = d < best_d
            best_d[m] = d[m]
            best_h[m] = prof[k] + (prof[k + 1] - prof[k]) * tt[m]
        u = np.clip((best_d - 1.0) / 3.0, 0, 1)
        w = 1 - u * u * (3 - 2 * u)
        sl = (slice(z0, z1 + 1), slice(x0, x1 + 1))
        H[sl] = H[sl] * (1 - w) + best_h * w
    print('step flights graded', flights, file=sys.stderr)
    return H


# ---------------------------------------------------------------- output

def write_bin(Hrel, origin_offset):
    q = np.clip(np.round(Hrel * 100), -32768, 32767).astype(np.int32)
    d = np.zeros_like(q)
    d[:, 0] = q[:, 0]
    d[:, 1:] = q[:, 1:] - q[:, :-1]
    d16 = ((d + 32768) % 65536 - 32768).astype('<i2')
    payload = zlib.compress(d16.tobytes(), 9)
    head = b'ZBTH' + struct.pack('<IiifffffI', 1, N, N, MIN_X, MIN_Z, CELL, 0.01, origin_offset, len(payload))
    assert len(head) == 40
    os.makedirs(os.path.dirname(OUT_BIN), exist_ok=True)
    with open(OUT_BIN, 'wb') as f:
        f.write(head + payload)
    return len(head) + len(payload)


def preview(Hrel, rds, path, lo=None, hi=None):
    lo = Hrel.min() if lo is None else lo
    hi = Hrel.max() if hi is None else hi
    v = np.clip((Hrel - lo) / max(hi - lo, 1e-6), 0, 1)
    # hillshade from the north-west (the grid's +x is west)
    gzv, gxv = np.gradient(Hrel, CELL)
    shade = np.clip(0.6 + 0.4 * (gxv * 0.7 + gzv * 0.7) * 4, 0.2, 1.0)
    rgb = np.stack([v * 0.9 + 0.1, 0.35 + 0.5 * (1 - abs(v - 0.5) * 2), 1 - v], -1) * shade[..., None]
    # contours every metre
    c = np.floor(Hrel)
    edge = (np.diff(c, axis=0, prepend=c[:1]) != 0) | (np.diff(c, axis=1, prepend=c[:, :1]) != 0)
    rgb[edge] = rgb[edge] * 0.45
    img = (rgb * 255).astype(np.uint8)
    # image: north up, east right -> rows reversed (z up), cols reversed (x west)
    im = Image.fromarray(img[::-1, ::-1]).resize((N * 2, N * 2), Image.NEAREST)
    dr = ImageDraw.Draw(im)
    sc = 2 / CELL
    def px(x, z):
        return ((MIN_X + SIZE - x) * sc, (MIN_Z + SIZE - z) * sc)
    for r in rds:
        dr.line([px(*q) for q in r['p']], fill=(255, 255, 255), width=1)
    im.save(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--report', action='store_true')
    ap.add_argument('--preview', default=os.path.join(CACHE, 'preview'))
    args = ap.parse_args()

    a, lonc, latc, dlon, dlat = load_copernicus()
    dsm, X, Z = crop_dem(a, lonc, latc, dlon, dlat)
    G, obstr, st = bare_earth(dsm, X, Z, 'copernicus-glo30')
    # DEM grid -> 2 m output grid (X decreases with column: the DEM's columns run east)
    gx = MIN_X + np.arange(N) * CELL
    gz = MIN_Z + np.arange(N) * CELL
    Xg, Zg = np.meshgrid(gx, gz)
    fx = (Xg - X[0]) / (X[1] - X[0])
    fz = (Zg - Z[0]) / (Z[1] - Z[0])
    H = bilinear(G, fx, fz)
    Hdsm = bilinear(dsm, fx, fz)
    # a light blur removes the 30 m bilinear facets (the DEM carries no detail finer than ~60 m)
    H = blur(H, 6.0)

    anchors_path = os.path.join(ROOT, 'tools', 'terrain', 'anchors.json')
    anchors = json.load(open(anchors_path))['anchors'] if os.path.exists(anchors_path) else []
    ox, oz = 0.0, 0.0
    H_ORIGIN_REF[0] = float(bilinear(H, np.array([(ox - MIN_X) / CELL]), np.array([(oz - MIN_Z) / CELL]))[0])
    H = apply_anchors(H, gx, gz, anchors)
    rds = roads()
    H, profiles = burn_roads(H, rds, None)
    H = burn_steps(H)
    origin = float(bilinear(H, np.array([(ox - MIN_X) / CELL]), np.array([(oz - MIN_Z) / CELL]))[0])
    Hrel = H - origin
    nbytes = write_bin(Hrel, origin)

    os.makedirs(args.preview, exist_ok=True)
    preview(Hrel, rds, os.path.join(args.preview, 'dtm.png'))
    preview(Hdsm - origin, rds, os.path.join(args.preview, 'dsm.png'))

    def at(x, z):
        return float(bilinear(Hrel, np.array([(x - MIN_X) / CELL]), np.array([(z - MIN_Z) / CELL]))[0])
    probes = {}
    for k, (la, lo) in REF_POINTS.items():
        x, z = to_local(la, lo)
        probes[k] = {'x': round(x, 1), 'z': round(z, 1), 'h': round(at(x, z), 2)}
    meta = {
        'file': 'chinatown_dtm.bin',
        'grid': {'minX': MIN_X, 'minZ': MIN_Z, 'cell': CELL, 'n': N},
        'datum': 'metres relative to the street at the game origin (lat 1.28098, lng 103.84452); add originOffset for EGM2008 (~ Singapore Height Datum, see docs/terrain/DATA.md)',
        'originOffset': round(origin, 2),
        'range': [round(float(Hrel.min()), 2), round(float(Hrel.max()), 2)],
        'bytes': nbytes,
        'sources': [
            {'name': 'Copernicus DEM GLO-30 (DSM)', 'url': COP_URL, 'licence': 'Copernicus DEM licence (ESA/EU, free incl. commercial, attribution)', 'attribution': 'Produced using Copernicus WorldDEM-30 (c) DLR e.V. 2010-2014 and (c) Airbus Defence and Space GmbH 2014-2018 provided under COPERNICUS by the European Union and ESA; all rights reserved'},
            {'name': 'Building footprints (bare-earth mask)', 'licence': 'ODbL 1.0 (OSM), Singapore Open Data Licence v1.0 (URA MP25, HDB)'},
            {'name': 'NParks Trees.SG (canopy mask)', 'licence': 'see public/data/open/SOURCES.md'},
            {'name': 'Road centre lines', 'licence': 'ODbL 1.0 (OSM)'},
            {'name': 'Anchors', 'file': 'tools/terrain/anchors.json'},
        ],
        'method': 'weighted iterative lower envelope of the DSM (buildings/canopy masked), open-licence anchors, roads graded along centre lines with 2.5% camber',
        'bareEarthStats': st,
        'probes': probes,
    }
    with open(OUT_META, 'w') as f:
        json.dump(meta, f, indent=1)
    print(json.dumps({k: meta[k] for k in ('originOffset', 'range', 'bytes')}))
    for k, v in probes.items():
        print(f'  {k:34s} x {v["x"]:7.1f} z {v["z"]:7.1f}  h {v["h"]:6.2f}')
    if args.report:
        for p in profiles:
            if p['n'] in ('Ann Siang Road', 'Club Street', 'Erskine Road', 'Bukit Pasoh Road', 'Keong Saik Road', 'South Bridge Road', 'Telok Ayer Street', "Pearl's Hill Terrace", 'Duxton Road', 'Neil Road'):
                h = p['h'] - origin
                g = np.diff(p['h']) / np.maximum(np.diff(p['s']), 1e-6)
                print(f"{p['n']:22s} L {p['s'][-1]:6.1f} m  h {h[0]:5.2f} -> {h[-1]:5.2f}  max grade {abs(g).max() * 100:4.1f}%")


REF_POINTS = {
    'origin (SBR/Maxwell/Neil)': (1.28098, 103.84452),
    'Ann Siang Hill (OSM peak node)': (1.2807767, 103.8464305),
    "Pearl's Hill (OSM peak node)": (1.2845482, 103.8399396),
    'Duxton Plain Park': (1.28006, 103.84131),
    'Telok Ayer St (Thian Hock Keng)': (1.28075, 103.84765),
    'Keong Saik Rd': (1.27990, 103.84160),
    'Erskine Rd': (1.28091, 103.84536),
    'Pagoda St': (1.28390, 103.84440),
    'Tanjong Pagar MRT': (1.27650, 103.84590),
    'Cross St / South Bridge Rd': (1.2826, 103.8466),
    'Club St (top)': (1.2817, 103.8462),
}

if __name__ == '__main__':
    main()
