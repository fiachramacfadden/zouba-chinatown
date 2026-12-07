import math,sys
from PIL import Image
R=sys.argv[1]
pts={'origin':(1.28098,103.84452),'Ann Siang peak':(1.2807767,103.8464305),"Pearl's Hill":(1.2845482,103.8399396),'Duxton Plain':(1.28006,103.84131),'Telok Ayer':(1.28075,103.84765),'Boat Quay':(1.28620,103.84950)}
z=15;n=2**z
for k,(la,lo) in pts.items():
    fx=(lo+180)/360*n; fy=(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n
    x,y=int(fx),int(fy); px,py=int((fx-x)*256),int((fy-y)*256)
    try: im=Image.open(f'{R}/terrarium_{z}_{x}_{y}.png').convert('RGB')
    except Exception as e: print(k,'missing',x,y); continue
    r,g,b=im.getpixel((px,py)); print(f'{k:16s} {r*256+g+b/256-32768:.2f}')
