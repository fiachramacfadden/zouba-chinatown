"""Draw the skin's curve network (tools/vehicles/hero/netdump.ts) over a photograph through its solved camera, or
as orthographic wire views.   python3 overlay.py net.json front|rear|side|top|frontv|rearv out.png [crop|-] [scale] [opts]"""
import json, sys, numpy as np
from PIL import Image, ImageDraw, ImageFont
# overlay.py net.json front|rear|side|top|frontv|rearv out.png [crop x0,y0,x1,y1] [scale] [opts: n=nodes l=labels m=mirror h=hidden]
net=json.load(open(sys.argv[1])); which=sys.argv[2]; out=sys.argv[3]
crop=list(map(int,sys.argv[4].split(','))) if len(sys.argv)>4 and sys.argv[4]!='-' else None; sc=float(sys.argv[5]) if len(sys.argv)>5 else 1
opts=sys.argv[6] if len(sys.argv)>6 else 'nl'
import os
S=os.path.dirname(os.path.abspath(__file__))+'/'
f=ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf',12)
COLS=[(255,255,255),(160,160,255),(255,60,60),(255,160,0),(255,255,0),(120,255,120),(0,255,0),(255,0,255),(0,255,255),(255,120,200),(255,255,255),(120,120,120)]
eye=None
if which in('front','rear'):
    cam=json.load(open(S+which+'_cam.json')); R=np.array(cam['R']).reshape(3,3); t=np.array(cam['t']); fl=cam['f']; W,H=cam['W'],cam['H']
    im=Image.open(os.environ.get('REFS','/tmp/refs')+('/set2/taxi_other/taxi_other_09.jpg' if which=='front' else '/set2/taxi_ioniq/taxi_ioniq_09.jpg')).convert('RGB')
    eye=-R.T@t
    def P(p):
        q=np.array(p[:3])@R.T+t; return (fl*q[0]/q[2]+W/2, fl*q[1]/q[2]+H/2)
    def vis(p): return np.dot(np.array(p[3:6]),np.array(p[:3])-eye)<0
else:
    W,H=1800,(760 if which=='side' else 900); im=Image.new('RGB',(W,H),(20,20,24)); s=370
    if which=='side': P=lambda p:(W/2-p[2]*s, H-40-p[1]*s); vis=lambda p:True
    elif which=='top': P=lambda p:(W/2-p[2]*s, H/2+p[0]*s); vis=lambda p:p[4]>-0.05
    elif which=='frontv': s=700; P=lambda p:(W/2+p[0]*s, H-40-p[1]*s*1.0); vis=lambda p:p[5]>0
    elif which=='rearv': s=700; P=lambda p:(W/2+p[0]*s, H-40-p[1]*s*1.0); vis=lambda p:p[5]<0
if crop:
    x0,y0,x1,y1=crop; im=im.crop((x0,y0,x1,y1)).resize((int((x1-x0)*sc),int((y1-y0)*sc)),Image.LANCZOS)
    P0=P; P=lambda p:((P0(p)[0]-x0)*sc,(P0(p)[1]-y0)*sc)
d=ImageDraw.Draw(im)
def line(l,c,w=1):
    for a,b in zip(l[:-1],l[1:]):
        if 'h' in opts or (vis(a) and vis(b)): d.line([P(a),P(b)],fill=c,width=w)
    if 'm' in opts:
        for a,b in zip(l[:-1],l[1:]):
            a2=[-a[0],a[1],a[2],-a[3],a[4],a[5]]; b2=[-b[0],b[1],b[2],-b[3],b[4],b[5]]
            if vis(a2) and vis(b2): d.line([P(a2),P(b2)],fill=tuple(int(v*0.6) for v in c),width=1)
for i,l in enumerate(net['rows']): line(l,(70,190,255),1)
for j,l in enumerate(net['cols']): line(l,COLS[j],2 if j in(2,6,7,9,10) else 1)
N=(len(net['rows'][0])-1)//(len(net['nodes'][0])-1)
for i,r in enumerate(net['nodes']):
    for j,p in enumerate(r):
        sp=net['rows'][i][j*N]
        if not vis(sp) and 'h' not in opts: continue
        x,y=P(p)
        if 'n' in opts: d.ellipse([x-2,y-2,x+2,y+2],fill=(255,255,255))
        if 'l' in opts and (j==10 or (which=='top' and j==4) or 'L' in opts): d.text((x+4,y-6),net['names'][i].split(' ')[0]+('.%d'%j if 'L' in opts else ''),fill=(255,255,0),font=f)
im.save(out)
