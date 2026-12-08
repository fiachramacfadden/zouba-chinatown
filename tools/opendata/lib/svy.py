from pyproj import Transformer
_t = Transformer.from_crs(3414, 4326, always_xy=True)
def svy_to_ll(e, n):
    lng, lat = _t.transform(e, n)
    return lat, lng
