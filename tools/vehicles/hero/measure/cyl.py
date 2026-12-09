"""Pixel rays met with the nose or tail plan curve (a vertical cylinder).   python3 cyl.py front|rear <set-back> u,v ..."""
import sys, numpy as np
from ray import cam
# cyl.py front|rear back  u,v ...  -> pixel rays met with the nose/tail plan cylinder z = plan(|x|) -/+ back
NOSE=[[0,2.3],[0.15,2.298],[0.3,2.288],[0.45,2.258],[0.56,2.212],[0.66,2.14],[0.74,2.045],[0.8,1.94],[0.845,1.83],[0.87,1.73],[0.88,1.6]]
TAIL=[[0,-2.24],[0.2,-2.24],[0.4,-2.237],[0.55,-2.226],[0.66,-2.2],[0.74,-2.155],[0.79,-2.1],[0.825,-2.0],[0.85,-1.87],[0.868,-1.74],[0.88,-1.6]]
which=sys.argv[1]; back=float(sys.argv[2]); f,R,t,W,H=cam(which); eye=-R.T@t
K=np.array(NOSE if which=='front' else TAIL)
def plan(x): return np.interp(abs(x),K[:,0],K[:,1])
for a in sys.argv[3:]:
    u,v=map(float,a.split(',')); d=R.T@np.array([(u-W/2)/f,(v-H/2)/f,1.0])
    lo,hi=3.0,30.0
    g=lambda s:(eye+s*d)[2]-(plan((eye+s*d)[0])+(-back if which=='front' else back))
    for it in range(80):
        m=(lo+hi)/2
        if g(m)*g(lo)>0: lo=m
        else: hi=m
    p=eye+lo*d; print(a,'-> x %.3f y %.3f z %.3f'%tuple(p))
