"""Gridded enlargement of a photograph for reading pixel coordinates (always read the printed labels).
    python3 grid.py <photo> <out.png> x0 y0 x1 y1 scale step
Keep (x1-x0)*scale under 1900 so the viewer does not shrink the picture."""
import sys
from PIL import Image, ImageDraw, ImageFont
# grid.py src out x0 y0 x1 y1 scale step
src,out=sys.argv[1],sys.argv[2]; x0,y0,x1,y1=map(int,sys.argv[3:7]); sc=float(sys.argv[7]); step=int(sys.argv[8])
im=Image.open(src).convert('RGB').crop((x0,y0,x1,y1)); im=im.resize((int(im.width*sc),int(im.height*sc)),Image.LANCZOS)
d=ImageDraw.Draw(im); f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',13)
for x in range((x0//step+1)*step,x1,step):
    X=(x-x0)*sc; d.line([(X,0),(X,im.height)],fill=(0,255,255) if x%(step*5)==0 else (0,140,140),width=1); [d.text((X+2,yy),str(x),fill=(255,255,0),font=f,stroke_width=2,stroke_fill=(0,0,0)) for yy in (2,im.height//2,im.height-18)]
for y in range((y0//step+1)*step,y1,step):
    Y=(y-y0)*sc; d.line([(0,Y),(im.width,Y)],fill=(0,255,255) if y%(step*5)==0 else (0,140,140),width=1); [d.text((xx,Y+2),str(y),fill=(255,255,0),font=f,stroke_width=2,stroke_fill=(0,0,0)) for xx in (2,im.width//2,im.width-40)]
im.save(out)
