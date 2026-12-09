"""Triangulate a point from its pixel and the pixel of its mirror image on the far side of the car.
    python3 tri.py front|rear un,vn:uf,vf ..."""
import json, sys, numpy as np
from ray import cam
# tri.py front|rear  un,vn:uf,vf ...   near-side pixel and its mirror-image (far side) pixel -> the 3D point (x>0)
which=sys.argv[1]; f,R,t,W,H=cam(which)
def proj(p):
    q=R@p+t; return np.array([f*q[0]/q[2]+W/2,f*q[1]/q[2]+H/2])
for a in sys.argv[2:]:
    n,fa=a.split(':'); pn=np.array(list(map(float,n.split(',')))); pf=np.array(list(map(float,fa.split(','))))
    p=np.array([0.4,0.6,2.2 if which=='front' else -2.2])
    for it in range(50):
        def res(p): return np.concatenate([proj(p)-pn, proj(p*np.array([-1,1,1]))-pf])
        r=res(p); J=np.zeros((4,3))
        for k in range(3):
            d=np.zeros(3); d[k]=1e-5; J[:,k]=(res(p+d)-r)/1e-5
        p=p-np.linalg.lstsq(J,r,rcond=None)[0]
    print(a,'-> x %.3f y %.3f z %.3f'%tuple(p),' resid px %.1f'%np.abs(res(p)).max())
