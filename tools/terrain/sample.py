import sys
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
# args: tif lat0_top lon0_left pixdeg
f,top,left,res=sys.argv[1],float(sys.argv[2]),float(sys.argv[3]),float(sys.argv[4])
im=Image.open(f); print(f.split('/')[-1],im.mode,im.size)
pts={'origin Club St/Ann Siang':(1.28098,103.84452),'Ann Siang Hill peak node':(1.2807767,103.8464305),"Pearl's Hill peak node":(1.2845482,103.8399396),'Duxton Plain Park':(1.28006,103.84131),'Telok Ayer St (Thian Hock Keng)':(1.28075,103.84765),'Keong Saik Rd':(1.27990,103.84160),'Erskine Rd':(1.28091,103.84536),'Chinatown MRT/Pagoda St':(1.28390,103.84440),'Tanjong Pagar MRT':(1.27650,103.84590),'Outram Park':(1.28050,103.83950),'Boat Quay/river':(1.28620,103.84950)}
for k,(la,lo) in pts.items():
    x=(lo-left)/res; y=(top-la)/res
    v=im.getpixel((int(x),int(y)))
    print(f'{k:35s} {la:.5f} {lo:.5f} -> {v:.2f}' if isinstance(v,float) else f'{k} {v}')
