"""Game local frame (src/game/chinatownGps.ts gpsToLocalXZ): +Z north, +X WEST (x = -east)."""
import math
ORIGIN_LAT, ORIGIN_LNG = 1.28098, 103.84452
M_LAT = 110574.0
M_LNG = 111320.0 * math.cos(math.radians(ORIGIN_LAT))
CENTER_LAT, CENTER_LNG = 1.2805, 103.8445   # play-area centre (Maxwell MRT)
BBOX = (1.2755, 103.8395, 1.2875, 103.8500)  # S,W,N,E fetch box (covers chinatown_real.json extent)

def to_local(lat, lng):
    return (round(-(lng - ORIGIN_LNG) * M_LNG, 1), round((lat - ORIGIN_LAT) * M_LAT, 1))

def in_bbox(lat, lng, b=BBOX):
    return b[0] <= lat <= b[2] and b[1] <= lng <= b[3]

# local-frame window to keep (matches chinatown_real.json building extent + margin)
XMIN, XMAX, ZMIN, ZMAX = -560, 420, -540, 670
def in_window(x, z):
    return XMIN <= x <= XMAX and ZMIN <= z <= ZMAX
